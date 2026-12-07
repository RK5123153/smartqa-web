/**
 * 组织 / 组织成员 / 加入申请 / 智能体共享 —— 类型
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-memory` 的 `com.smartqa.memory.model.vo.org.*`
 * （`OrganizationController` + `OrganizationService`），契约见
 * `smartqa-service/docs/API-UNIFICATION.md` 的「组织成员与设置」。
 *
 * ⚠️ **组织角色只有三档 `admin` / `editor` / `viewer`**
 *    （`owner / admin / contributor / viewer` 那套已作废，lead 拍板）。
 *    非法角色后端报 `20068`；**不能移除 / 降级最后一个 `admin`**（`20067`）。
 *
 * ⚠️ **时间字段是 `LocalDateTime`**，序列化成 `"2026-12-06 18:17:48"`（空格分隔、
 *    无时区后缀），**不是 ISO-8601**。展示统一走 `utils/fileFormat.ts` 的
 *    `formatDateTime`（它手工切字符串，避开浏览器把无时区串当 UTC 的坑）。
 *
 * ⚠️ 本文件**不改动 `src/types/api.d.ts`** —— 组织相关类型前端原本一个都没有，
 *    全部以这里为准。
 */

/* ==================================================================
 * 枚举 / 常量
 * ================================================================== */

/** 组织角色 —— 只有这三档 */
export type OrgRole = 'admin' | 'editor' | 'viewer'

/** 列表筛选范围：`all` 全部 / `mine` 我参与的 / `shared` 别人共享给我的 */
export type OrgScope = 'all' | 'mine' | 'shared'

/** 申请状态 */
export type JoinRequestStatus = 'pending' | 'approved' | 'rejected' | 'canceled'

/** 申请类型：`join` 加入组织 / `upgrade` 升级角色（共用一张表） */
export type JoinRequestType = 'join' | 'upgrade'

/** 合法角色集合（顺序即「权限从高到低」，下拉框照这个顺序渲染） */
export const ORG_ROLES: readonly OrgRole[] = ['admin', 'editor', 'viewer'] as const

/** 角色中文名 */
export const ORG_ROLE_LABELS: Record<OrgRole, string> = {
  admin: '管理员',
  editor: '编辑者',
  viewer: '查看者',
}

/** 角色说明（选择器 / tooltip 用） */
export const ORG_ROLE_HINTS: Record<OrgRole, string> = {
  admin: '完全控制组织：成员、邀请码、共享、设置',
  editor: '可编辑内容，不能管理组织设置',
  viewer: '只能查看 / 搜索',
}

/** 三个范围页签 */
export const ORG_SCOPES: ReadonlyArray<{ value: OrgScope; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'mine', label: '我参与的' },
  { value: 'shared', label: '共享给我的' },
] as const

/** 申请状态中文名 */
export const JOIN_REQUEST_STATUS_LABELS: Record<JoinRequestStatus, string> = {
  pending: '待审批',
  approved: '已通过',
  rejected: '已驳回',
  canceled: '已撤销',
}

/** 申请类型中文名 */
export const JOIN_REQUEST_TYPE_LABELS: Record<JoinRequestType, string> = {
  join: '加入组织',
  upgrade: '升级角色',
}

/**
 * 操作者兜底 ID —— 本轮后端**没有鉴权层**，「我是谁」由请求体 `operatorUserId` 决定，
 * 不传就用这个兜底值。接上鉴权后这里应该改成从登录态取。
 */
export const DEFAULT_OPERATOR_USER_ID = 'default-user'

/** 后端业务错误码（只列组织这块会用到的） */
export const ORG_ERROR_CODES = {
  /** 组织不存在 */
  ORG_NOT_FOUND: '20060',
  /** 组织名为空 */
  ORG_NAME_EMPTY: '20061',
  /** 组织重名 */
  ORG_NAME_DUPLICATED: '20062',
  /** 组织下还有成员，删不掉 */
  ORG_CANT_DELETE: '20063',
  /** 邀请码无效或已过期 */
  ORG_INVITE_CODE_INVALID: '20064',
  /** 成员不存在 */
  ORG_MEMBER_NOT_FOUND: '20065',
  /** 已经是组织成员了 */
  ORG_MEMBER_ALREADY_JOINED: '20066',
  /** 至少要保留一个管理员 */
  ORG_MEMBER_LAST_ADMIN: '20067',
  /** 角色不合法 */
  ORG_ROLE_INVALID: '20068',
  /** 权限不足 */
  ORG_PERMISSION_DENIED: '20069',
  /** 智能体共享记录不存在 */
  AGENT_SHARE_NOT_FOUND: '20037',
  /** 智能体已经共享过了 */
  AGENT_SHARE_DUPLICATED: '20038',
} as const

/* ==================================================================
 * 出参（VO）
 * ================================================================== */

/** 组织 —— 列表项 / 详情共用（`OrganizationVO`） */
export interface OrganizationVO {
  /** 组织 ID（UUID 字符串） */
  id: string
  name: string
  description: string | null
  avatar: string | null
  /** 创建者用户 ID */
  ownerId: string
  /** owner 所属空间 ID */
  ownerTenantId: number | null
  /** 邀请码（没生成过为 null） */
  inviteCode: string | null
  /** 邀请码过期时间（`"yyyy-MM-dd HH:mm:ss"`；0 天 = 永不过期时为 null） */
  inviteCodeExpiresAt: string | null
  /** 邀请码有效天数（0 = 永不过期） */
  inviteCodeValidityDays: number | null
  /** 加入组织是否需要审批 */
  requireApproval: boolean | null
  /** 是否可被搜索到 */
  searchable: boolean | null
  /** 成员上限（0 = 不限） */
  memberLimit: number | null
  /** 成员数 */
  memberCount: number
  /** 共享的知识库数 —— 本期知识库共享不做，恒为 0 */
  shareCount: number
  /** 共享的智能体数 */
  agentShareCount: number
  /** 待审的加入申请数 */
  pendingJoinRequestCount: number
  /** 是不是我创建的 */
  isOwner: boolean
  /** 我在这个组织里的角色（不是成员时为 null） */
  myRole: OrgRole | null
  /** 我有没有待审的升级申请 */
  hasPendingUpgrade: boolean
  createTime: string | null
  updateTime: string | null
}

/** 可搜索的组织 —— `POST /v1/organizations/search` 的行（`SearchableOrganizationVO`） */
export interface SearchableOrganizationVO {
  id: string
  name: string
  description: string | null
  avatar: string | null
  memberCount: number
  /** 成员上限（0 = 不限） */
  memberLimit: number | null
  /** 本期恒为 0 */
  shareCount: number
  agentShareCount: number
  /** 我是不是已经是成员了 */
  isAlreadyMember: boolean
  requireApproval: boolean | null
}

/** 邀请码预览 —— `GET /v1/organizations/preview`（`OrganizationPreviewVO`） */
export interface OrganizationPreviewVO {
  id: string
  name: string
  description: string | null
  avatar: string | null
  memberCount: number
  /** 本期恒为 0 */
  shareCount: number
  agentShareCount: number
  /** 我是不是已经是成员了 */
  isAlreadyMember: boolean
  requireApproval: boolean | null
  createTime: string | null
}

/** 组织成员 —— `POST /v1/organizations/member/list` 的行（`OrganizationMemberVO`） */
export interface OrganizationMemberVO {
  /** 成员记录 ID（自增） */
  id: number
  userId: string
  /** 代表用户 ID（按空间邀请时后端填的代表） */
  representativeUserId: string | null
  username: string | null
  email: string | null
  avatar: string | null
  role: OrgRole
  /** 成员所属空间 ID */
  tenantId: number | null
  tenantName: string | null
  joinedAt: string | null
}

/** 加入 / 升级申请 —— `POST /v1/organizations/join-request/list` 的行（`JoinRequestVO`） */
export interface JoinRequestVO {
  /** 申请 ID（UUID） */
  id: string
  userId: string
  username: string | null
  email: string | null
  /** 申请附言 */
  message: string | null
  requestType: JoinRequestType
  /** 升级前的角色（`join` 类型为 null） */
  prevRole: OrgRole | null
  /** 申请的角色 */
  requestedRole: OrgRole | null
  status: JoinRequestStatus
  createTime: string | null
  reviewedAt: string | null
}

/** 组织共享的智能体 —— `POST /v1/organizations/agent-share/list` 的行（`AgentShareVO`） */
export interface AgentShareVO {
  /** 共享记录 ID（UUID）—— 取消共享时传这个 */
  id: string
  /** 智能体 ID（不透明字符串） */
  agentId: string
  agentName: string | null
  organizationId: string
  organizationName: string | null
  sharedByUserId: string | null
  sharedByUsername: string | null
  sourceTenantId: number | null
  /** 共享权限：admin / editor / viewer */
  permission: OrgRole
  /** 我在这个组织里的角色 */
  myRoleInOrg: OrgRole | null
  /** 我对这个智能体的权限 */
  myPermission: OrgRole | null
  createTime: string | null
  /** 可见知识库 ID 列表 */
  scopeKb: string[]
  scopeKbCount: number | null
  /** 是否允许联网搜索 */
  scopeWebSearch: boolean | null
  /** 可见 MCP 服务列表 */
  scopeMcp: string[]
  scopeMcpCount: number | null
  agentAvatar: string | null
}

/** 可邀请的空间候选人 —— `POST /v1/organizations/tenant-search`（`TenantInviteCandidateVO`） */
export interface TenantInviteCandidateVO {
  tenantId: number
  tenantName: string | null
  /** 代表人用户 ID —— 邀请成员时当 `userId` 传 */
  representativeUserId: string | null
  representativeUsername: string | null
  representativeEmail: string | null
  representativeAvatar: string | null
}

/** 邀请码 —— `POST /v1/organizations/invite-code`（`InviteCodeVO`） */
export interface InviteCodeVO {
  inviteCode: string
}

/**
 * 组织列表附带的资源计数（`OrganizationPageResponse.resourceCounts`）。
 *
 * ⚠️ 键是组织 ID，值是 `{ kb, agent, member, pending }` 这样的计数对象；
 *    **后端目前从不填它（恒为 null）**，前端只保留字段不做展示。
 */
export type OrgResourceCounts = Record<string, Record<string, number>> | null

/* ==================================================================
 * 入参（ReqVO）
 * ================================================================== */

/** 页码分页入参（后端 `BasePageQuery`：`current` 从 1 开始，`size` 上限 100） */
export interface OrgPageQuery {
  current?: number
  size?: number
}

/** `POST /v1/organizations/list` */
export interface OrgListReq extends OrgPageQuery {
  scope?: OrgScope
  /** 关键字（组织名 / 描述模糊匹配） */
  keyword?: string
  operatorUserId?: string
}

/** `POST /v1/organizations/detail` */
export interface OrgDetailReq {
  id: string
  operatorUserId?: string
}

/** `POST /v1/organizations/create` —— 创建者自动成为 `admin` 成员 */
export interface OrgCreateReq {
  /** 必填，≤120 字符；重名报 20062 */
  name: string
  /** ≤512 字符 */
  description?: string
  /** ≤512 字符 */
  avatar?: string
  /** 邀请码有效天数（0 = 永不过期，0~365，默认 7） */
  inviteCodeValidityDays?: number
  /** 成员上限（0 = 不限，默认 50） */
  memberLimit?: number
  requireApproval?: boolean
  /** 是否可被搜索到（默认 true） */
  searchable?: boolean
  operatorUserId?: string
}

/**
 * `POST /v1/organizations/update` —— 只有 `admin` 能改。
 *
 * ⚠️ 传 `null` 的字段**保持原值不动**（局部更新）。
 */
export interface OrgUpdateReq {
  id: string
  name?: string
  description?: string
  avatar?: string
  inviteCodeValidityDays?: number
  memberLimit?: number
  requireApproval?: boolean
  searchable?: boolean
  operatorUserId?: string
}

/** `POST /v1/organizations/delete` / `invite-code` / `leave` 共用 */
export interface OrgIdReq {
  id: string
  operatorUserId?: string
}

/** `POST /v1/organizations/search` —— 只搜 `searchable=true` 的组织 */
export interface OrgSearchReq {
  q?: string
  /** 条数上限（默认 20，后端封顶 100） */
  limit?: number
  operatorUserId?: string
}

/** `GET /v1/organizations/preview` —— 参数走 query */
export interface OrgPreviewReq {
  inviteCode: string
  operatorUserId?: string
}

/** `POST /v1/organizations/member/list` —— 不是成员看不到（20069） */
export interface OrgMemberListReq extends OrgPageQuery {
  id: string
  operatorUserId?: string
}

/** `POST /v1/organizations/member/invite` —— 已经是成员则更新角色（幂等） */
export interface OrgMemberInviteReq {
  id: string
  /** 被邀请人用户 ID */
  userId: string
  role: OrgRole
  /** 成员要加入的空间 ID（可空） */
  tenantId?: number | null
  operatorUserId?: string
}

/** `POST /v1/organizations/member/update-role` —— 降级最后一个 admin 报 20067 */
export interface OrgMemberRoleReq {
  id: string
  userId?: string
  role: OrgRole
  tenantId?: number | null
  operatorUserId?: string
}

/** `POST /v1/organizations/member/delete` —— 移除最后一个 admin 报 20067 */
export interface OrgMemberDeleteReq {
  id: string
  userId?: string
  tenantId?: number | null
  operatorUserId?: string
}

/** `POST /v1/organizations/join` —— 凭邀请码加入；开了「需审批」就只是提交申请 */
export interface OrgJoinReq {
  inviteCode: string
  operatorUserId?: string
}

/** `POST /v1/organizations/join-by-id` —— 按组织 ID 申请加入 */
export interface OrgJoinByIdReq {
  organizationId: string
  message?: string
  /** 不传默认 `viewer` */
  role?: OrgRole
  operatorUserId?: string
}

/** `POST /v1/organizations/join-request/list` —— 只有 admin 能看 */
export interface OrgJoinRequestListReq extends OrgPageQuery {
  id: string
  /** 状态过滤；为空则全部 */
  status?: JoinRequestStatus
  operatorUserId?: string
}

/** `POST /v1/organizations/join-request/review` —— 通过就把申请人加进成员表 */
export interface OrgJoinRequestReviewReq {
  id: string
  requestId: string
  approved: boolean
  message?: string
  /** 不传就用申请里的 `requestedRole` */
  role?: OrgRole
  operatorUserId?: string
}

/** `POST /v1/organizations/request-upgrade` —— 和加入申请共用一张表（`requestType=upgrade`） */
export interface OrgRequestUpgradeReq {
  id: string
  requestedRole: OrgRole
  message?: string
  operatorUserId?: string
}

/** `POST /v1/organizations/agent-share/list` */
export interface AgentShareListReq extends OrgPageQuery {
  id: string
  operatorUserId?: string
}

/**
 * `POST /v1/organizations/agent-share/create`
 *
 * ⚠️ `id` 是**智能体 ID**（不是共享记录 ID）；重复共享报 20038。
 * ⚠️ `permission` 走的是组织角色那套（admin / editor / viewer）。
 */
export interface AgentShareCreateReq {
  /** 智能体 ID（数字） */
  id: number
  organizationId: string
  permission: OrgRole
  agentName?: string
  agentAvatar?: string
  /** 可见知识库 ID 列表 */
  scopeKb?: string[]
  scopeWebSearch?: boolean
  /** 可见 MCP 服务列表 */
  scopeMcp?: string[]
  operatorUserId?: string
}

/**
 * `POST /v1/organizations/agent-share/delete`
 *
 * ⚠️ **`id`（智能体 ID）和 `shareId`（共享记录 ID）两个都必填** ——
 *    只传 `shareId` 会报 `10001`「id 智能体 ID 不能为空」。
 */
export interface AgentShareDeleteReq {
  /** 智能体 ID（数字） */
  id: number
  /** 共享记录 ID（`AgentShareVO.id`） */
  shareId: string
  operatorUserId?: string
}

/** `POST /v1/organizations/tenant-search` —— ⚠️ `q` 必填（空串会被校验拦下，报 10001） */
export interface OrgTenantSearchReq {
  id: string
  q: string
  limit?: number
  operatorUserId?: string
}

/* ==================================================================
 * 借用：智能体选择器（只读）
 * ================================================================== */

/**
 * 智能体选择器的行 —— 只取 `id` / `name` / `avatar` 三个字段。
 *
 * ⚠️ 这是**只读借调** `POST /v1/agents/list`（智能体本体归 fe-agents 负责），
 *    本模块不实现任何 `/v1/agents/**` 的写能力，只为「共享智能体到组织」
 *    这个选择器拿候选。智能体列表为空时界面退回手填 ID。
 */
export interface AgentPickerItem {
  id: number
  name: string | null
  avatar: string | null
}
