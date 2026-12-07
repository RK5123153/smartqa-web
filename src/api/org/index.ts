/**
 * 组织 / 组织成员 / 加入申请 / 智能体共享 API
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-memory` 的 `OrganizationController`（`/v1/organizations/**`，21 个端点）。
 * 契约见 `smartqa-service/docs/API-UNIFICATION.md` §3.3。
 *
 * ⚠️ **鉴权口径**：身份**只来自 JWT**（请求层自动带 `Authorization: Bearer <token>`）。
 *    ⚠️ 请求体里的 `operatorUserId` 字段**保留但服务端已忽略** —— 前端照传不报错，
 *    但**别指望传它能切身份**（那是自我提权漏洞，后端已堵死）。
 *
 * ⚠️ **本模块只做 `/v1/organizations/**`**。`/v1/tenants/**`、`/v1/members/**`（空间成员）、
 *    `/v1/settings/**`、`/v1/api-keys/**`、`/v1/audit-logs/**` 归 fe-settings-org。
 *
 * ⚠️ **分页字段在信封顶层**（`total` / `size` / `current` / `pages`），`data` 只是数组
 *    —— 统一用 `unwrapEnvelopeWithMeta` 拆，不要自己解包。
 */

import { get, post, unwrapEnvelope, unwrapEnvelopeWithMeta, type EnvelopeMeta } from '@/utils/request'
import {
  DEFAULT_OPERATOR_USER_ID,
  type AgentPickerItem,
  type AgentShareCreateReq,
  type AgentShareDeleteReq,
  type AgentShareListReq,
  type AgentShareVO,
  type InviteCodeVO,
  type JoinRequestVO,
  type OrgCreateReq,
  type OrgDetailReq,
  type OrgIdReq,
  type OrgJoinByIdReq,
  type OrgJoinReq,
  type OrgJoinRequestListReq,
  type OrgJoinRequestReviewReq,
  type OrgListReq,
  type OrgMemberDeleteReq,
  type OrgMemberInviteReq,
  type OrgMemberListReq,
  type OrgMemberRoleReq,
  type OrgPreviewReq,
  type OrgRequestUpgradeReq,
  type OrgResourceCounts,
  type OrgSearchReq,
  type OrgTenantSearchReq,
  type OrgUpdateReq,
  type OrganizationMemberVO,
  type OrganizationPreviewVO,
  type OrganizationVO,
  type SearchableOrganizationVO,
  type TenantInviteCandidateVO,
} from '@/types/org'

/* ==================================================================
 * 路径常量
 * ================================================================== */

export const ORG_API = {
  /** 组织列表（scope: all / mine / shared + keyword，页码分页） */
  list: '/v1/organizations/list',
  /** 组织详情 */
  detail: '/v1/organizations/detail',
  /** 新建组织（创建者自动成为 admin） */
  create: '/v1/organizations/create',
  /** 更新组织（只有 admin；null 字段保持原值） */
  update: '/v1/organizations/update',
  /** 删除组织（只有 owner；还有别的成员报 20063） */
  remove: '/v1/organizations/delete',
  /** 重新生成邀请码（只有 admin） */
  inviteCode: '/v1/organizations/invite-code',
  /** 预览邀请码对应的组织（GET，参数走 query） */
  preview: '/v1/organizations/preview',
  /** 搜索可加入的组织（只搜 searchable=true） */
  search: '/v1/organizations/search',
  /** 组织成员列表（不是成员报 20069） */
  memberList: '/v1/organizations/member/list',
  /** 邀请组织成员（幂等：已是成员则更新角色） */
  memberInvite: '/v1/organizations/member/invite',
  /** 改组织成员角色（降级最后一个 admin 报 20067） */
  memberUpdateRole: '/v1/organizations/member/update-role',
  /** 移除组织成员（移除最后一个 admin 报 20067） */
  memberDelete: '/v1/organizations/member/delete',
  /** 用邀请码加入组织（开了「需审批」就只提交申请） */
  join: '/v1/organizations/join',
  /** 按组织 ID 申请加入 */
  joinById: '/v1/organizations/join-by-id',
  /** 退出组织（最后一个 admin / 创建者不能退，报 20067 / 20069） */
  leave: '/v1/organizations/leave',
  /** 加入 / 升级申请列表（只有 admin） */
  joinRequestList: '/v1/organizations/join-request/list',
  /** 审批加入申请（通过就把申请人加进成员表） */
  joinRequestReview: '/v1/organizations/join-request/review',
  /** 申请升级角色（和加入申请共用一张表） */
  requestUpgrade: '/v1/organizations/request-upgrade',
  /** 组织共享的智能体列表 */
  agentShareList: '/v1/organizations/agent-share/list',
  /** 共享智能体到组织（重复共享报 20038） */
  agentShareCreate: '/v1/organizations/agent-share/create',
  /** 取消智能体共享（记录不存在报 20037） */
  agentShareDelete: '/v1/organizations/agent-share/delete',
  /** 搜索可邀请的空间（⚠️ q 必填） */
  tenantSearch: '/v1/organizations/tenant-search',
} as const

/**
 * ⚠️ **只读借调**：`POST /v1/agents/list`（智能体本体归 fe-agents 负责）。
 * 这里只给「共享智能体到组织」的选择器拿候选，**不实现任何 `/v1/agents/**` 的写能力**。
 */
export const AGENT_PICKER_API = {
  list: '/v1/agents/list',
} as const

/* ==================================================================
 * 内部工具
 * ================================================================== */

/** 补上操作者兜底值 —— 每个请求体都带 `operatorUserId` */
function withOperator<T extends { operatorUserId?: string }>(params: T): T {
  return { ...params, operatorUserId: params.operatorUserId || DEFAULT_OPERATOR_USER_ID }
}

/** 分页信封的 `data` 可能是 null，统一兜成空数组 */
function toArray<T>(data: T[] | null | undefined): T[] {
  return Array.isArray(data) ? data : []
}

/* ==================================================================
 * 组织本体
 * ================================================================== */

/** 组织列表的返回 —— 分页信封 + 可选的 `resourceCounts` */
export interface OrgListResult extends EnvelopeMeta<OrganizationVO[]> {
  /**
   * 各组织的资源计数（键是组织 ID）。
   * ⚠️ **后端目前从不填它（恒为 null）**，前端只保留字段不做展示。
   */
  resourceCounts: OrgResourceCounts
}

/**
 * 组织列表 —— 按范围（全部 / 我参与的 / 共享给我的）+ 关键字分页列组织。
 *
 * ⚠️ `OrganizationPageResponse` 比普通 `PageResponse` 多一个顶层 `resourceCounts`，
 *    `unwrapEnvelopeWithMeta` 只认分页字段，所以这里额外从原始响应体里捞一下。
 */
export async function listOrganizations(params: OrgListReq = {}): Promise<OrgListResult> {
  const res = await post<unknown>(ORG_API.list, withOperator(params))
  const meta = unwrapEnvelopeWithMeta<OrganizationVO[]>(res)
  const raw = (res ?? {}) as { resourceCounts?: OrgResourceCounts }
  return { ...meta, data: toArray(meta.data), resourceCounts: raw.resourceCounts ?? null }
}

/** 组织详情 —— 组织不存在后端会抛 20060 */
export async function getOrganizationDetail(params: OrgDetailReq): Promise<OrganizationVO> {
  const res = await post<unknown>(ORG_API.detail, withOperator(params))
  return unwrapEnvelope<OrganizationVO>(res)
}

/** 新建组织 —— 名字为空报 20061，重名报 20062 */
export async function createOrganization(params: OrgCreateReq): Promise<OrganizationVO> {
  const res = await post<unknown>(ORG_API.create, withOperator(params))
  return unwrapEnvelope<OrganizationVO>(res)
}

/** 更新组织 —— 只有 admin 能改；传 `null` 的字段保持原值 */
export async function updateOrganization(params: OrgUpdateReq): Promise<OrganizationVO> {
  const res = await post<unknown>(ORG_API.update, withOperator(params))
  return unwrapEnvelope<OrganizationVO>(res)
}

/** 删除组织 —— 只有 owner 能删；组织下还有别的成员报 20063 */
export async function deleteOrganization(params: OrgIdReq): Promise<boolean> {
  const res = await post<unknown>(ORG_API.remove, withOperator(params))
  return unwrapEnvelope<boolean>(res)
}

/** 重新生成邀请码 —— 只有 admin 能生成；有效天数取组织自己的 `inviteCodeValidityDays` */
export async function generateInviteCode(params: OrgIdReq): Promise<InviteCodeVO> {
  const res = await post<unknown>(ORG_API.inviteCode, withOperator(params))
  return unwrapEnvelope<InviteCodeVO>(res)
}

/**
 * 预览邀请码对应的组织 —— **GET，参数走 query**。
 *
 * ⚠️ 邀请码无效 / 过期都报 20064。
 */
export async function previewOrganization(params: OrgPreviewReq): Promise<OrganizationPreviewVO> {
  const res = await get<unknown>(ORG_API.preview, {
    params: withOperator(params),
  })
  return unwrapEnvelope<OrganizationPreviewVO>(res)
}

/** 搜索可加入的组织 —— 只搜 `searchable=true` 的；`isAlreadyMember` 标出我是不是已经在里面 */
export async function searchOrganizations(
  params: OrgSearchReq = {},
): Promise<EnvelopeMeta<SearchableOrganizationVO[]>> {
  const res = await post<unknown>(ORG_API.search, withOperator(params))
  const meta = unwrapEnvelopeWithMeta<SearchableOrganizationVO[]>(res)
  return { ...meta, data: toArray(meta.data) }
}

/* ==================================================================
 * 组织成员
 * ================================================================== */

/** 组织成员列表 —— 不是成员看不到（20069） */
export async function listOrgMembers(
  params: OrgMemberListReq,
): Promise<EnvelopeMeta<OrganizationMemberVO[]>> {
  const res = await post<unknown>(ORG_API.memberList, withOperator(params))
  const meta = unwrapEnvelopeWithMeta<OrganizationMemberVO[]>(res)
  return { ...meta, data: toArray(meta.data) }
}

/** 邀请组织成员 —— 已经是成员则更新角色（幂等，不报错）；角色非法报 20068 */
export async function inviteOrgMember(params: OrgMemberInviteReq): Promise<boolean> {
  const res = await post<unknown>(ORG_API.memberInvite, withOperator(params))
  return unwrapEnvelope<boolean>(res)
}

/** 改组织成员角色 —— ⚠️ 把最后一个 admin 降级会报 20067 */
export async function updateOrgMemberRole(params: OrgMemberRoleReq): Promise<boolean> {
  const res = await post<unknown>(ORG_API.memberUpdateRole, withOperator(params))
  return unwrapEnvelope<boolean>(res)
}

/** 移除组织成员 —— ⚠️ 移除最后一个 admin 会报 20067；成员不存在报 20065 */
export async function deleteOrgMember(params: OrgMemberDeleteReq): Promise<boolean> {
  const res = await post<unknown>(ORG_API.memberDelete, withOperator(params))
  return unwrapEnvelope<boolean>(res)
}

/* ==================================================================
 * 加入 / 退出 / 申请
 * ================================================================== */

/**
 * 用邀请码加入组织。
 *
 * ⚠️ 组织开了「需审批」的话这一步**只是提交申请**（返回的组织里 `myRole` 是 null），
 *    邀请码无效 / 过期报 20064，已经是成员报 20066。
 */
export async function joinOrganization(params: OrgJoinReq): Promise<OrganizationVO> {
  const res = await post<unknown>(ORG_API.join, withOperator(params))
  return unwrapEnvelope<OrganizationVO>(res)
}

/** 按组织 ID 申请加入 —— 不传 `role` 默认 `viewer`；已经是成员报 20066 */
export async function joinOrganizationById(params: OrgJoinByIdReq): Promise<OrganizationVO> {
  const res = await post<unknown>(ORG_API.joinById, withOperator(params))
  return unwrapEnvelope<OrganizationVO>(res)
}

/** 退出组织 —— 最后一个 admin 报 20067；组织创建者不能退（报 20069） */
export async function leaveOrganization(params: OrgIdReq): Promise<boolean> {
  const res = await post<unknown>(ORG_API.leave, withOperator(params))
  return unwrapEnvelope<boolean>(res)
}

/** 加入 / 升级申请列表 —— 只有 admin 能看；`status` 为空则全部 */
export async function listJoinRequests(
  params: OrgJoinRequestListReq,
): Promise<EnvelopeMeta<JoinRequestVO[]>> {
  const res = await post<unknown>(ORG_API.joinRequestList, withOperator(params))
  const meta = unwrapEnvelopeWithMeta<JoinRequestVO[]>(res)
  return { ...meta, data: toArray(meta.data) }
}

/** 审批加入申请 —— 通过就把申请人加进成员表；不传 `role` 就用申请里的 `requestedRole` */
export async function reviewJoinRequest(params: OrgJoinRequestReviewReq): Promise<boolean> {
  const res = await post<unknown>(ORG_API.joinRequestReview, withOperator(params))
  return unwrapEnvelope<boolean>(res)
}

/** 申请升级角色 —— 和加入申请共用一张表（`requestType=upgrade`）；已有待审申请会刷新而不是重复插 */
export async function requestRoleUpgrade(params: OrgRequestUpgradeReq): Promise<boolean> {
  const res = await post<unknown>(ORG_API.requestUpgrade, withOperator(params))
  return unwrapEnvelope<boolean>(res)
}

/* ==================================================================
 * 智能体共享
 * ================================================================== */

/** 组织共享的智能体列表 —— 不是成员看不到（20069） */
export async function listAgentShares(
  params: AgentShareListReq,
): Promise<EnvelopeMeta<AgentShareVO[]>> {
  const res = await post<unknown>(ORG_API.agentShareList, withOperator(params))
  const meta = unwrapEnvelopeWithMeta<AgentShareVO[]>(res)
  return { ...meta, data: toArray(meta.data) }
}

/**
 * 共享智能体到组织 —— 只有 admin；重复共享报 20038。
 *
 * ⚠️ `id` 是**智能体 ID**（数字），不是共享记录 ID。
 */
export async function createAgentShare(params: AgentShareCreateReq): Promise<AgentShareVO> {
  const res = await post<unknown>(ORG_API.agentShareCreate, withOperator(params))
  return unwrapEnvelope<AgentShareVO>(res)
}

/**
 * 取消智能体共享 —— 只有 admin；记录不存在报 20037。
 *
 * ⚠️ **`id`（智能体 ID）和 `shareId`（共享记录 ID）两个都必填**，
 *    只传 `shareId` 会被参数校验拦下（10001「id 智能体 ID 不能为空」）。
 */
export async function deleteAgentShare(params: AgentShareDeleteReq): Promise<boolean> {
  const res = await post<unknown>(ORG_API.agentShareDelete, withOperator(params))
  return unwrapEnvelope<boolean>(res)
}

/* ==================================================================
 * 空间候选人（定向邀请用）
 * ================================================================== */

/**
 * 搜索可邀请的空间 —— 供「邀请成员」时挑代表用户。
 *
 * ⚠️ **`q` 必填**：传空串会被后端参数校验拦下（10001「q 关键字不能为空」）。
 */
export async function searchInvitableTenants(
  params: OrgTenantSearchReq,
): Promise<TenantInviteCandidateVO[]> {
  const res = await post<unknown>(ORG_API.tenantSearch, withOperator(params))
  return toArray(unwrapEnvelope<TenantInviteCandidateVO[]>(res))
}

/* ==================================================================
 * 只读借调：智能体选择器
 * ================================================================== */

/**
 * 智能体选择器的候选 —— 只读借调 `POST /v1/agents/list`。
 *
 * ⚠️ 智能体本体归 fe-agents 负责，这里**只读不写**；身份同样走 JWT（请求层自动带）。
 * ⚠️ 智能体列表为空（当前环境就是空的）时，界面退回手填智能体 ID。
 */
export async function listAgentPickerItems(): Promise<AgentPickerItem[]> {
  const res = await post<unknown>(AGENT_PICKER_API.list, {})
  const meta = unwrapEnvelopeWithMeta<Array<{ id?: number; name?: string | null; avatar?: string | null }>>(
    res,
  )
  return toArray(meta.data)
    .filter((item) => typeof item?.id === 'number')
    .map((item) => ({
      id: item.id as number,
      name: item.name ?? null,
      avatar: item.avatar ?? null,
    }))
}
