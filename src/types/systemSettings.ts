/**
 * 组织 / 成员 / 空间 / 审计 / 密钥 / 设置 —— 类型定义
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-service/docs/API-UNIFICATION.md` 的「组织成员与设置」章节
 *          （模块 smartqa-memory，前缀 `/v1/{members,tenants,audit-logs,api-keys,settings}/**`）。
 *
 * ⚠️ 前端 `src/types/api.d.ts` 只覆盖 chat / knowledge / catalog / media / SSE，
 *    **这 5 个领域一个类型都没有** —— 字段一律以本文档为准，不要去 api.d.ts 里找。
 *
 * 时间字段：后端 `LocalDateTime`，序列化后是 `yyyy-MM-dd HH:mm:ss` 字符串
 *          （**不是** ISO-8601 的 `Instant`），如 `2026-12-06 14:53:47`。
 */

/* ==================================================================
 * 通用
 * ================================================================== */

/**
 * 「当前操作者是谁」—— 本轮没有鉴权层，由调用方通过**请求体字段**显式传。
 *
 * ⚠️ 接上鉴权层后这个字段会改成服务端从会话取，届时前端统一从登录态拿。
 */
export interface OperatorPayload {
  /** 操作者用户 ID，缺省 `default-user` */
  operatorUserId?: string
}

/** 后端兜底的操作者 ID（`OrgConstants.DEFAULT_OPERATOR`） */
export const DEFAULT_OPERATOR_USER_ID = 'default-user'

/* ==================================================================
 * 助手偏好（`/v1/settings/assistant`）
 * ================================================================== */

/**
 * 权限上限 —— 后端 `@Pattern` 写死的三档。
 *
 * ⚠️ 传别的值会被 `10001` 挡回来（`权限上限只能是 read_only / confirm / auto_write`）。
 */
export type AssistantAccessLevel = 'read_only' | 'confirm' | 'auto_write'

/** 助手偏好 —— 出参 `AssistantSettingsVO` */
export interface AssistantSettings {
  /**
   * 助手显示名。
   *
   * ⚠️ **入参有 `@NotBlank`，空串会被 `10001` 挡回来** —— 虽然出参注释写着
   * 「空串 = 用默认名」，但校验不答应，所以前端**不能把显示名清空**。
   */
  displayName: string
  /** 权限上限 */
  maxAccessLevel: AssistantAccessLevel | string
}

/** 助手偏好 —— 入参 `AssistantSettingsReqVO` */
export interface AssistantSettingsUpdatePayload extends OperatorPayload {
  /** 显示名（**不能为空**） */
  displayName: string
  /** 权限上限（三档之一） */
  maxAccessLevel: AssistantAccessLevel
}

/** 权限上限的可选值（顺序即展示顺序） */
export const ASSISTANT_ACCESS_LEVELS: ReadonlyArray<{
  value: AssistantAccessLevel
  label: string
  desc: string
}> = [
  { value: 'read_only', label: '只读', desc: '助手只能读取内容，任何写入都要人工操作。' },
  { value: 'confirm', label: '需确认', desc: '助手发起写入前先问你确认。' },
  { value: 'auto_write', label: '自动写入', desc: '助手可以直接写入，不再逐次确认。' },
]

/* ==================================================================
 * 记忆设置（`/v1/settings/memory`）
 * ================================================================== */

/** 写入模式 —— 后端不校验，但只有这两个值有语义 */
export type MemoryWriteMode = 'explicit_only' | 'auto'

/** 记忆设置（运行态）—— 出参 `MemorySettingsVO` */
export interface MemorySettings {
  /** 工作区级是否启用（系统级开关，前端只读） */
  workspaceEnabled: boolean
  /** 用户级是否启用（前端可写） */
  userEnabled: boolean
  /** 实际生效状态 = `workspaceEnabled && userEnabled` */
  effective: boolean
  /** 写入模式 */
  writeMode: MemoryWriteMode | string
  /** 已产生的记忆条目数 —— **本期没有条目表，恒为 0** */
  itemCount: number
  /** 最大条数 */
  maxItems: number
}

/**
 * 记忆配置 —— 入参 `MemorySettingsUpdateReqVO`。
 *
 * 🔴 **这个接口是「整体覆盖」不是「增量合并」**（`UserSettingService#saveMemorySettings`
 *    直接 new 一个 Map 再 put 全部字段）—— **没传的字段会被写成 null**。
 *    所以保存时必须把 `MemoryRawConfig` 里读到的全部字段一起回传，否则会静默丢配置。
 */
export interface MemorySettingsUpdatePayload extends OperatorPayload {
  /** 是否启用记忆 */
  enabled?: boolean
  /** 写入模式 */
  writeMode?: string
  /** 抽取用的模型 ID（不透明字符串） */
  extractModelId?: string | null
  /** 最大条数 */
  maxItems?: number | null
  /** 抽取延迟（秒） */
  extractDelaySeconds?: number | null
  /** 抽取最小间隔（秒） */
  extractMinIntervalSeconds?: number | null
  /** 抽取指令 */
  extractInstructions?: string | null
  /** 兴趣阈值 */
  interestThreshold?: number | null
  /** 是否做检索条件化 */
  retrievalConditioning?: boolean | null
  /** 向量化用的模型 ID（不透明字符串） */
  embeddingModelId?: string | null
  /** 是否开启向量召回 */
  vectorRecall?: boolean | null
}

/**
 * 记忆的**完整原始配置** —— 只有 `GET /v1/settings?scopeType=user&scopeId=<操作者>`
 * 才给（`GET /v1/settings/memory` 只回 6 个运行态字段，读不到这些）。
 *
 * 用途：保存时原样回传，避免上面说的「整体覆盖」把高级字段抹成 null。
 */
export interface MemoryRawConfig {
  enabled?: boolean
  writeMode?: string
  extractModelId?: string | null
  maxItems?: number | null
  extractDelaySeconds?: number | null
  extractMinIntervalSeconds?: number | null
  extractInstructions?: string | null
  interestThreshold?: number | null
  retrievalConditioning?: boolean | null
  embeddingModelId?: string | null
  vectorRecall?: boolean | null
}

/** `GET /v1/settings?scopeType=user` 的原始配置形状（按 key 分组） */
export interface RawUserSettings {
  assistant?: Partial<AssistantSettings>
  memory?: MemoryRawConfig
  [key: string]: unknown
}

/** 记忆写入模式的可选值 */
export const MEMORY_WRITE_MODES: ReadonlyArray<{ value: MemoryWriteMode; label: string; desc: string }> =
  [
    {
      value: 'explicit_only',
      label: '仅显式记忆',
      desc: '只有你明确要求「记住」时才写入记忆。',
    },
    { value: 'auto', label: '自动记忆', desc: '助手在对话中自动抽取值得记住的信息。' },
  ]

/* ==================================================================
 * 空间信息（`/v1/tenants`）
 * ================================================================== */

/** 空间信息 —— 出参 `TenantInfoVO` */
export interface TenantInfo {
  /** 空间 ID */
  id: number
  /** 空间名 */
  name: string
  /** 空间描述 */
  description: string | null
  /** 空间状态（如 `active`） */
  status: string | null
  /** 业务线标识 */
  business: string | null
  /** 存储配额（字节）—— 后端目前给 null */
  storageQuota: number | null
  /** 已用存储（字节）—— 后端目前给 null */
  storageUsed: number | null
  /** 创建时间 `yyyy-MM-dd HH:mm:ss` */
  createTime: string | null
  /** 更新时间 `yyyy-MM-dd HH:mm:ss` */
  updateTime: string | null
}

/**
 * 更新空间信息 —— 入参 `TenantUpdateReqVO`。
 *
 * ⚠️ **只有「名称 + 描述」两个可编辑字段**（和 WeKnora 一致）。
 * `tenantId` 不给就用「当前空间」。
 */
export interface TenantUpdatePayload extends OperatorPayload {
  /** 空间 ID（不给就后端解析当前空间） */
  tenantId?: number
  /** 新名称（≤120 字符） */
  name?: string
  /** 新描述（≤512 字符） */
  description?: string
}

/* ==================================================================
 * 空间成员（`/v1/members`）
 * ================================================================== */

/**
 * 组织角色 —— **只有三档**。
 *
 * ⚠️ 前端 scout 原稿里的 `owner / admin / contributor / viewer` **已作废**，
 *    传别的值会被 `20068`（`角色不合法，只能是 admin / editor / viewer`）挡回来。
 */
export type OrgRole = 'admin' | 'editor' | 'viewer'

/** 成员状态 */
export type MemberStatus = 'active' | 'invited' | 'suspended'

/** 空间成员 —— 出参 `TenantMemberVO` */
export interface TenantMember {
  /** 用户 ID（本项目没有用户目录，由邮箱派生 —— 邮箱相同就是同一个人） */
  userId: string
  /** 邮箱 */
  email: string | null
  /** 用户名 */
  username: string | null
  /** 头像 */
  avatar: string | null
  /** 角色 */
  role: OrgRole | string
  /** 状态 */
  status: MemberStatus | string
  /** 邀请人 */
  invitedBy: string | null
  /** 加入时间 `yyyy-MM-dd HH:mm:ss` */
  joinedAt: string | null
}

/** 成员列表 —— 入参 `MemberListReqVO`（继承 `BasePageQuery`） */
export interface MemberListPayload extends OperatorPayload {
  /** 关键字（email / 用户名模糊匹配） */
  q?: string
  /** 空间 ID（不给就用当前空间） */
  tenantId?: number
  /** 当前页号，**从 1 开始** */
  current?: number
  /** 每页条数，默认 10，上限 100 */
  size?: number
}

/** 邀请成员 —— 入参 `MemberInviteReqVO` */
export interface MemberInvitePayload extends OperatorPayload {
  /** 被邀请人邮箱（`@Email` 校验） */
  email: string
  /** 角色（三档之一） */
  role: OrgRole
  /** 空间 ID（不给就用当前空间） */
  tenantId?: number
}

/** 改成员角色 —— 入参 `MemberRoleReqVO` */
export interface MemberRolePayload extends OperatorPayload {
  /** 目标成员的用户 ID */
  userId: string
  /** 新角色 */
  role: OrgRole
  /** 空间 ID */
  tenantId?: number
}

/** 移除成员 / 退出空间 —— 入参 `MemberIdReqVO` */
export interface MemberIdPayload extends OperatorPayload {
  /** 目标成员的用户 ID；`leave` 不给则默认操作者本人 */
  userId?: string
  /** 空间 ID */
  tenantId?: number
}

/** 角色可选值（顺序即展示顺序） */
export const ORG_ROLES: ReadonlyArray<{ value: OrgRole; label: string; desc: string }> = [
  { value: 'admin', label: '管理员', desc: '完全控制空间，包括成员与设置。' },
  { value: 'editor', label: '编辑者', desc: '可编辑内容，不能管理设置。' },
  { value: 'viewer', label: '查看者', desc: '只能查看与搜索。' },
]

/** 成员状态的可选值 */
export const MEMBER_STATUSES: ReadonlyArray<{ value: MemberStatus; label: string }> = [
  { value: 'active', label: '已生效' },
  { value: 'invited', label: '待接受' },
  { value: 'suspended', label: '已停用' },
]

/* ==================================================================
 * 平台 API 密钥（`/v1/api-keys`）
 * ================================================================== */

/** 密钥作用域 */
export type ApiKeyScope = 'tenant' | 'platform'

/**
 * API 密钥（列表项）—— 出参 `ApiKeyVO`。
 *
 * 🔴 **`apiKey` 永远是掩码**（前 4 + 后 4，如 `sk-6…adfc`），**不是明文**。
 *    服务端只存 SHA-256 哈希，明文只在签发那一次响应里给（见 `ApiKeyCreated.token`）。
 */
export interface ApiKey {
  /** 密钥 ID */
  id: number
  /** 作用域 */
  scopeType: ApiKeyScope | string
  /** 密钥名称 */
  name: string
  /** 🔒 掩码后的密钥 */
  apiKey: string
  /** 是否全量访问 */
  fullAccess: boolean
  /** 可见知识库 ID 列表 */
  knowledgeBaseIds: string[]
  /** 能力清单（`retrieve` / `chat` / `read_agents` …） */
  capabilities: string[]
  /** 最近使用时间 */
  lastUsedAt: string | null
  /** 过期时间（null = 永不过期） */
  expiresAt: string | null
  /** 签发时间 */
  createTime: string | null
}

/**
 * 新签发的密钥 —— 出参 `ApiKeyCreatedVO`。
 *
 * 🔴 **`token` 是明文，而且只在这一次的响应里出现**：服务端不存明文（只存哈希），
 *    这一次没保存下来就**永远拿不回来了**，只能吊销重发。
 *    前端必须在创建后立刻展示并提示用户复制保存。
 */
export interface ApiKeyCreated extends Omit<ApiKey, 'lastUsedAt'> {
  /** 🔓 密钥明文 —— **只在这里返回一次** */
  token: string
}

/** 密钥列表 —— 入参 `ApiKeyListReqVO` */
export interface ApiKeyListPayload extends OperatorPayload {
  /** 作用域；不给则后端归一化成 `tenant` */
  scopeType?: ApiKeyScope
}

/** 签发密钥 —— 入参 `ApiKeyCreateReqVO` */
export interface ApiKeyCreatePayload extends OperatorPayload {
  /** 密钥名称（**必填**，≤120 字符） */
  name: string
  /** 是否全量访问 */
  fullAccess?: boolean
  /** 可见知识库 ID 列表 */
  knowledgeBaseIds?: string[]
  /** 能力清单 */
  capabilities?: string[]
  /** 过期时间（unix **秒**）；不给 = 永不过期 */
  expiresAtUnix?: number
  /**
   * 作用域，默认 `tenant`。
   *
   * ⚠️ `platform` 是全局有效的凭据 —— 后端要求 `operatorUserId` **必须显式非空**
   * （否则 `20069`），前端永远会带上，所以正常不会踩。
   */
  scopeType?: ApiKeyScope
}

/** 更新密钥 —— 入参 `ApiKeyUpdateReqVO`（**改不了凭据本身**） */
export interface ApiKeyUpdatePayload extends OperatorPayload {
  /** 密钥 ID */
  id: number
  /** 新名称 */
  name?: string
  /** 是否全量访问 */
  fullAccess?: boolean
  /** 可见知识库 ID 列表（不给 = 不改） */
  knowledgeBaseIds?: string[]
  /** 能力清单（不给 = 不改） */
  capabilities?: string[]
  /** 过期时间（unix 秒） */
  expiresAtUnix?: number
}

/** 吊销密钥 —— 入参 `ApiKeyIdReqVO` */
export interface ApiKeyIdPayload extends OperatorPayload {
  /** 密钥 ID */
  id: number
}

/* ==================================================================
 * 审计日志（`/v1/audit-logs`）
 * ================================================================== */

/** 审计结果 —— 六档 */
export type AuditOutcome = 'accepted' | 'success' | 'failed' | 'partial' | 'canceled' | 'denied'

/** 审计日志 —— 出参 `AuditLogVO` */
export interface AuditLog {
  /** 审计日志 ID（游标锚点） */
  id: number
  /** 空间 ID（null = 平台级） */
  tenantId: number | null
  /** 操作者用户 ID */
  actorUserId: string | null
  /** 操作者当时的角色 */
  actorRole: string | null
  /** 动作，规范 `<域>.<动作>`（如 `tenant.update`） */
  action: string
  /** 作用域类型 */
  scopeType: string | null
  /** 作用域 ID */
  scopeId: string | null
  /** 目标类型 */
  targetType: string | null
  /** 目标 ID */
  targetId: string | null
  /** 目标用户 ID */
  targetUserId: string | null
  /** 请求路径 */
  requestPath: string | null
  /** 请求方法 */
  requestMethod: string | null
  /** 结果 */
  outcome: AuditOutcome | string
  /**
   * 扩展信息。
   *
   * ⚠️ 后端写进去之前统一过了掩码 —— **不会出现明文密钥 / 密码 / token**。
   */
  details: Record<string, unknown>
  /** 发生时间 `yyyy-MM-dd HH:mm:ss` */
  createTime: string | null
}

/**
 * 审计日志列表 —— 入参 `AuditListReqVO`。
 *
 * ⚠️ **游标分页，不是页码分页**：`afterId` 是「取 id 比它更小的行」。
 */
export interface AuditListPayload extends OperatorPayload {
  /** 游标：取 id < afterId 的行；为空则从头取最新的 */
  afterId?: number
  /** 一页条数（默认 20，上限 100） */
  limit?: number
  /** 动作过滤（精确匹配，如 `org.create`） */
  action?: string
  /** 结果过滤 */
  outcome?: AuditOutcome | string
  /** 操作者过滤（精确匹配 user_id） */
  actor?: string
  /** 空间 ID（不给则查全平台的） */
  tenantId?: number
}

/**
 * 审计日志游标页 —— `CursorResponse<AuditLogVO>` 的拆解结果。
 *
 * ⚠️ 分页字段在**信封顶层**，不在 `data` 里。
 */
export interface AuditCursorPage {
  /** 本页数据（按 id **倒序**，新的在前） */
  data: AuditLog[]
  /** 本页实际条数 */
  size: number
  /** 还有更老的行吗 */
  hasMore: boolean
  /**
   * 下一页游标（**字符串**）。
   *
   * ⚠️ **`"0"` 表示没有更老的行**（不是 null，也不是数字 0）。
   * 只有 `hasMore === true` 时它才是一个可用的 id 锚点。
   */
  nextCursor: string
}

/** 审计结果的可选值 */
export const AUDIT_OUTCOMES: ReadonlyArray<{ value: AuditOutcome; label: string }> = [
  { value: 'accepted', label: '已受理' },
  { value: 'success', label: '成功' },
  { value: 'failed', label: '失败' },
  { value: 'partial', label: '部分成功' },
  { value: 'canceled', label: '已取消' },
  { value: 'denied', label: '被拒绝' },
]
