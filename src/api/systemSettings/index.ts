/**
 * 组织 / 成员 / 空间 / 设置类 API
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-service/docs/API-UNIFICATION.md` §3.3（模块 smartqa-memory）。
 *
 * ⚠️ 鉴权口径：身份**只来自 JWT**（请求层自动带 `Authorization: Bearer <token>`）。
 *    ⚠️ 请求体 / query 里的 `operatorUserId` 字段**保留但服务端不再当身份依据** ——
 *    前端照传不报错（有些接口的 `@NotBlank` 校验还在），但**它不再决定「我是谁」**。
 *
 * ⚠️ 响应形态有两种，别搞混：
 *   - 单对象 / 数组  → `unwrapEnvelope`
 *   - 页码分页       → `unwrapEnvelopeWithMeta`（`total`/`size`/`current`/`pages` 在**信封顶层**）
 */

import { get, post, unwrapEnvelope, unwrapEnvelopeWithMeta } from '@/utils/request'
import {
  DEFAULT_OPERATOR_USER_ID,
  type AssistantSettings,
  type AssistantSettingsUpdatePayload,
  type MemberIdPayload,
  type MemberInvitePayload,
  type MemberListPayload,
  type MemberRolePayload,
  type MemoryRawConfig,
  type MemorySettings,
  type MemorySettingsUpdatePayload,
  type OperatorPayload,
  type RawUserSettings,
  type TenantInfo,
  type TenantMember,
  type TenantUpdatePayload,
} from '@/types/systemSettings'

/** 路径常量 —— 全模块集中在这里，组件里不许再出现裸路径 */
export const SYSTEM_SETTINGS_API = {
  /** 助手偏好（读） */
  assistant: '/v1/settings/assistant',
  /** 助手偏好（写） */
  assistantUpdate: '/v1/settings/assistant/update',
  /** 记忆设置（读，运行态 6 字段） */
  memory: '/v1/settings/memory',
  /** 记忆配置（写，**整体覆盖**） */
  memoryUpdate: '/v1/settings/memory/update',
  /** 记忆总开关（写，**增量合并**） */
  memoryEnabled: '/v1/settings/memory/enabled',
  /** 系统设置原始配置（读，按 scope 取整块 Map） */
  settings: '/v1/settings',
  /** 空间信息（读） */
  tenantInfo: '/v1/tenants/info',
  /** 空间信息（写） */
  tenantUpdate: '/v1/tenants/update',
  /** 空间成员列表 */
  memberList: '/v1/members/list',
  /** 邀请空间成员 */
  memberInvite: '/v1/members/invite',
  /** 改空间成员角色 */
  memberUpdateRole: '/v1/members/update-role',
  /** 移除空间成员 */
  memberDelete: '/v1/members/delete',
  /** 退出空间 */
  memberLeave: '/v1/members/leave',
} as const

/** 把操作者补齐 —— 后端 `@NotBlank` 的字段不靠这个，但 `platform` 密钥等要显式操作者 */
function withOperator<T extends OperatorPayload>(payload: T): T & { operatorUserId: string } {
  return { ...payload, operatorUserId: payload.operatorUserId || DEFAULT_OPERATOR_USER_ID }
}

/* ==================================================================
 * 助手偏好
 * ================================================================== */

/**
 * 读助手偏好 —— `GET /v1/settings/assistant`。
 *
 * @param operatorUserId 操作者；不给走后端兜底 `default-user`
 */
export async function getAssistantSettings(
  operatorUserId: string = DEFAULT_OPERATOR_USER_ID,
): Promise<AssistantSettings> {
  const res = await get<unknown>(SYSTEM_SETTINGS_API.assistant, {
    params: { operatorUserId },
  })
  return unwrapEnvelope<AssistantSettings>(res)
}

/**
 * 保存助手偏好 —— `POST /v1/settings/assistant/update`。
 *
 * ⚠️ `displayName` 有 `@NotBlank`，**空串会被 `10001` 挡回来**（不能清空显示名）；
 *    `maxAccessLevel` 只接受 `read_only` / `confirm` / `auto_write`。
 */
export async function updateAssistantSettings(
  payload: AssistantSettingsUpdatePayload,
): Promise<AssistantSettings> {
  const res = await post<unknown>(SYSTEM_SETTINGS_API.assistantUpdate, withOperator(payload))
  return unwrapEnvelope<AssistantSettings>(res)
}

/* ==================================================================
 * 记忆设置
 * ================================================================== */

/**
 * 读记忆设置（**运行态 6 字段**）—— `GET /v1/settings/memory`。
 *
 * ⚠️ 只给 `workspaceEnabled` / `userEnabled` / `effective` / `writeMode` /
 *    `itemCount` / `maxItems` —— 抽取模型、延迟、阈值这些**高级字段读不到**，
 *    要读全量配置用 `getRawUserSettings`。
 */
export async function getMemorySettings(
  operatorUserId: string = DEFAULT_OPERATOR_USER_ID,
): Promise<MemorySettings> {
  const res = await get<unknown>(SYSTEM_SETTINGS_API.memory, { params: { operatorUserId } })
  return unwrapEnvelope<MemorySettings>(res)
}

/**
 * 读**完整的原始用户配置** —— `GET /v1/settings?scopeType=user&scopeId=<操作者>`。
 *
 * 用途：`updateMemorySettings` 是**整体覆盖**语义，没传的字段会被写成 null。
 * 保存前先用它把高级字段读出来，再原样回传，才不会静默丢配置。
 *
 * @returns 读不到（后端没这条配置）时返回空对象 `{}`
 */
export async function getRawUserSettings(
  operatorUserId: string = DEFAULT_OPERATOR_USER_ID,
): Promise<RawUserSettings> {
  const res = await get<unknown>(SYSTEM_SETTINGS_API.settings, {
    params: { scopeType: 'user', scopeId: operatorUserId },
  })
  return unwrapEnvelope<RawUserSettings>(res) ?? {}
}

/**
 * 读记忆的完整原始配置（`getRawUserSettings` 的 `memory` 分量）。
 *
 * @returns 读不到时返回空对象 `{}`（表示「后端没有任何高级配置」）
 */
export async function getMemoryRawConfig(
  operatorUserId: string = DEFAULT_OPERATOR_USER_ID,
): Promise<MemoryRawConfig> {
  const raw = await getRawUserSettings(operatorUserId)
  return raw.memory ?? {}
}

/**
 * 保存记忆配置 —— `POST /v1/settings/memory/update`。
 *
 * 🔴 **整体覆盖，不是增量合并**（后端直接 new 一个 Map 再 put 全部字段）——
 *    **没传的字段会被写成 null**。调用方必须把 `getMemoryRawConfig` 读到的
 *    高级字段一起回传，否则会静默丢配置。
 *
 * ⚠️ 后端**不校验** `writeMode`（实测传 `bogus` 也会 200 落库）——
 *    合法值由前端 `MEMORY_WRITE_MODES` 保证。
 */
export async function updateMemorySettings(
  payload: MemorySettingsUpdatePayload,
): Promise<MemorySettings> {
  const res = await post<unknown>(SYSTEM_SETTINGS_API.memoryUpdate, withOperator(payload))
  return unwrapEnvelope<MemorySettings>(res)
}

/**
 * 记忆总开关 —— `POST /v1/settings/memory/enabled`。
 *
 * ✅ 这个接口是**增量合并**语义（先读现有配置再改 `enabled`），不会丢高级字段。
 * `enabled` 有 `@NotNull`，不给会 `10001`。
 */
export async function setMemoryEnabled(
  enabled: boolean,
  operatorUserId: string = DEFAULT_OPERATOR_USER_ID,
): Promise<MemorySettings> {
  const res = await post<unknown>(SYSTEM_SETTINGS_API.memoryEnabled, {
    enabled,
    operatorUserId,
  })
  return unwrapEnvelope<MemorySettings>(res)
}

/* ==================================================================
 * 空间信息
 * ================================================================== */

/**
 * 读空间信息 —— `GET /v1/tenants/info`。
 *
 * ⚠️ `tenantId` 不给则后端解析「当前空间」（按操作者解析）。
 */
export async function getTenantInfo(
  operatorUserId: string = DEFAULT_OPERATOR_USER_ID,
  tenantId?: number,
): Promise<TenantInfo> {
  const params: Record<string, unknown> = { operatorUserId }
  if (typeof tenantId === 'number') params.tenantId = tenantId
  const res = await get<unknown>(SYSTEM_SETTINGS_API.tenantInfo, { params })
  return unwrapEnvelope<TenantInfo>(res)
}

/**
 * 更新空间信息 —— `POST /v1/tenants/update`。
 *
 * ⚠️ **只有「名称 + 描述」两个可编辑字段**；不给的字段后端不改动。
 */
export async function updateTenantInfo(payload: TenantUpdatePayload): Promise<TenantInfo> {
  const res = await post<unknown>(SYSTEM_SETTINGS_API.tenantUpdate, withOperator(payload))
  return unwrapEnvelope<TenantInfo>(res)
}

/* ==================================================================
 * 空间成员
 * ================================================================== */

/** 成员列表的页码分页结果（`PageResponse<TenantMemberVO>` 的拆解结果） */
export interface MemberPage {
  /** 本页数据 */
  data: TenantMember[]
  /** 总条数 */
  total: number
  /** 每页条数 */
  size: number
  /** 当前页号（从 1 开始） */
  current: number
  /** 总页数 —— **一条都没有时是 0（不是 1）** */
  pages: number
}

/**
 * 空间成员列表 —— `POST /v1/members/list`。
 *
 * ⚠️ **页码分页**：`total` / `size` / `current` / `pages` 在信封顶层，
 *    `data` 是裸数组 —— 用 `unwrapEnvelopeWithMeta` 拆。
 */
export async function listMembers(payload: MemberListPayload = {}): Promise<MemberPage> {
  const res = await post<unknown>(SYSTEM_SETTINGS_API.memberList, withOperator(payload))
  const meta = unwrapEnvelopeWithMeta<TenantMember[]>(res)
  return {
    data: Array.isArray(meta.data) ? meta.data : [],
    total: meta.total ?? 0,
    size: meta.size ?? 0,
    current: meta.current ?? 1,
    pages: meta.pages ?? 0,
  }
}

/**
 * 邀请空间成员 —— `POST /v1/members/invite`。
 *
 * ⚠️ 本项目**没有用户目录**（没有 users 表），被邀请人的 `userId` 由邮箱派生
 *    —— 邮箱相同就是同一个人。重复邀请会 `20068`（成员已加入）。
 *    角色只能 `admin` / `editor` / `viewer`，否则 `20068`。
 */
export async function inviteMember(payload: MemberInvitePayload): Promise<TenantMember> {
  const res = await post<unknown>(SYSTEM_SETTINGS_API.memberInvite, withOperator(payload))
  return unwrapEnvelope<TenantMember>(res)
}

/**
 * 改空间成员角色 —— `POST /v1/members/update-role`。
 *
 * ⚠️ **不能把最后一个 `admin` 降级**（`20067`）。
 */
export async function updateMemberRole(payload: MemberRolePayload): Promise<boolean> {
  const res = await post<unknown>(SYSTEM_SETTINGS_API.memberUpdateRole, withOperator(payload))
  return unwrapEnvelope<boolean>(res)
}

/**
 * 移除空间成员 —— `POST /v1/members/delete`。
 *
 * ⚠️ **不能移除最后一个 `admin`**（`20067`）；成员不存在 `20065`。
 */
export async function removeMember(payload: MemberIdPayload): Promise<boolean> {
  const res = await post<unknown>(SYSTEM_SETTINGS_API.memberDelete, withOperator(payload))
  return unwrapEnvelope<boolean>(res)
}

/**
 * 退出空间 —— `POST /v1/members/leave`。
 *
 * ⚠️ `userId` 不给则默认**操作者本人**；同样受「最后一个 admin 不能走」保护（`20067`）。
 */
export async function leaveTenant(payload: MemberIdPayload = {}): Promise<boolean> {
  const res = await post<unknown>(SYSTEM_SETTINGS_API.memberLeave, withOperator(payload))
  return unwrapEnvelope<boolean>(res)
}
