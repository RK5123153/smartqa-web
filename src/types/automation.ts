/**
 * 自动化 / 站内通知类型
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-service/docs/API-UNIFICATION.md` §自动化与通知（16 条，模块 smartqa-chat）
 *          + `smartqa-chat/.../model/vo/automation/*.java`
 *
 * ⚠️ 本模块**不涉及操作者鉴权字段**（chat 模块，不是 catalog / memory）。
 *
 * 🔴 **两处文档没写、必须照源码的口径**（写代码前已 curl 实测）：
 *   1. `AutomationTrigger` 的 cron 字段叫 **`expr`**，不是 `cron`；触发类型字段叫 `type`。
 *   2. `NotificationList.pending` 是**数组**（`PendingNotification[]`），**不是条数** ——
 *      API-UNIFICATION.md 的 VO 字典把它写成了 `long`，以源码和线上响应为准。
 */

/* ==================================================================
 * 枚举取值域
 * ================================================================== */

/**
 * 一个枚举选项 —— `{value, label}`。
 *
 * 后端 `AutomationOptions.option()` 就是这么造的：`value` 是提交给后端的值，
 * `label` 是给用户看的中文文案。
 */
export interface AutomationOption {
  /** 提交给后端的值 */
  value: string
  /** 中文文案（后端下发，前端不要自己维护一份） */
  label: string
}

/**
 * 自动化四个枚举字段的取值域 —— `GET /v1/automations/options` 的 `data`。
 *
 * ⚠️ 服务端**只在 create / update 时校验**，已落库的行照常读 ——
 *    取值域变了不影响存量数据。
 */
export interface AutomationOptions {
  /** 会话模式：`per_run` 每次运行新建会话 / `persistent` 复用同一个会话 */
  sessionModes: AutomationOption[]
  /** 错过策略：`skip` 跳过 / `run_once` 补跑一次 */
  misfirePolicies: AutomationOption[]
  /** 重叠策略（上一轮没跑完）：`skip` 跳过本次 / `queue` 排队等待 */
  overlapPolicies: AutomationOption[]
  /** 权限档位：`read_only` 只读 / `confirm` 需要确认 / `auto_write` 可自动写入 */
  accessLevels: AutomationOption[]
}

/* ==================================================================
 * 触发条件 / 运行限制
 * ================================================================== */

/** 触发类型：`cron` = 周期跑；`once` = 只跑一次 */
export type AutomationTriggerType = 'cron' | 'once'

/**
 * 触发条件 —— 自动化「什么时候跑」。
 *
 * 🔴 **cron 一律 6 段（秒起）**：`秒 分 时 日 月 周`，例 `0 0 9 * * MON-FRI`。
 *    **`@daily` 这类 descriptor 不支持**（非法 → `20054`）；5 段表达式同样非法。
 */
export interface AutomationTrigger {
  /** 触发类型：cron / once */
  type: AutomationTriggerType | string
  /** 🔴 cron 表达式（**6 段，秒起**）—— `type=cron` 时必填。字段名是 `expr` 不是 `cron` */
  expr?: string | null
  /** 一次性触发时间（RFC3339，例 `2026-12-06T09:00:00Z`）—— `type=once` 时必填 */
  at?: string | null
  /** IANA 时区名（例 `Asia/Shanghai`）；**空 = UTC** */
  timezone?: string | null
}

/** 运行限制 —— 一次运行最多跑多久 */
export interface AutomationLimits {
  /**
   * 单次运行最长时长（分钟）；`null` = 不限。
   * ⚠️ 不含排队和等审批的时间，只算「模型真的在跑」的那一段。
   */
  maxDurationMinutes?: number | null
}

/* ==================================================================
 * 自动化任务
 * ================================================================== */

/** 自动化任务 —— 列表项与详情同一个 VO */
export interface Automation {
  /** 自动化 ID（字符串 UUID） */
  id: string
  /** 名称 */
  name: string | null
  /** 描述 */
  description: string | null
  /** 是否启用（暂停后为 `false`） */
  enabled: boolean
  /** 模型 ID；`null` = 用默认模型 */
  modelId: string | null
  /** 运行时给模型的指令 */
  instruction: string | null
  /** 触发条件 */
  trigger: AutomationTrigger | null
  /** 会话模式（`new` = 每次新会话） */
  sessionMode: string | null
  /** 持久会话 ID */
  persistentSessionId: string | null
  /** 是否带上一次的结果 */
  carryLastResult: boolean | null
  /** 错过触发时的补偿策略（`skip` = 不补跑） */
  misfirePolicy: string | null
  /** 上一次还没跑完时的重叠策略（`skip` = 跳过） */
  overlapPolicy: string | null
  /** 访问级别（`readonly` 等） */
  accessLevel: string | null
  /** 等人工放行的超时分钟数 */
  approvalTimeoutMinutes: number | null
  /** 运行限制 */
  limits: AutomationLimits | null
  /** 成功后是否发站内通知 */
  notifyOnSuccess: boolean | null
  /** 下一次触发时间（ISO-8601） */
  nextRunAt: string | null
  /** 最近一次运行时间 */
  lastRunAt: string | null
  /** 最近一次成功时间 */
  lastSuccessAt: string | null
  /** ⚠️ 最近一次运行状态；**没有运行过时是空字符串 `""`（不是 `null`）** */
  lastRunStatus: string | null
  /** 当前正在跑的那次运行的状态；没有在跑时为 `null` */
  activeRunStatus: string | null
  /** 连续失败次数 */
  consecutiveFailures: number | null
  /** 暂停原因（例「已手动暂停」）；未暂停时为 `null` */
  pausedReason: string | null
  /** 创建时间 */
  createTime: string | null
  /** 更新时间 */
  updateTime: string | null
}

/* ==================================================================
 * 运行记录 / 授权
 * ================================================================== */

/** 一次运行记录 */
export interface AutomationRun {
  /** 运行 ID */
  id: string
  /** 所属自动化 ID */
  automationId: string
  /** 计划触发时间 */
  scheduledAt: string | null
  /** 触发方式（`manual` = 手动立即运行 / `cron` = 计划触发） */
  triggerKind: string | null
  /** 运行状态（`queued` / `running` / `succeeded` / `failed` / `cancelled` …） */
  status: string | null
  /** 本次运行用的会话 ID */
  sessionId: string | null
  /** 用户消息 ID */
  userMessageId: string | null
  /** 助手消息 ID */
  assistantMessageId: string | null
  /** 等人工放行的 prompt ID */
  pendingPromptId: string | null
  /** 是否已请求取消（运行中的只打取消标记，等它自己收尾） */
  cancelRequested: boolean | null
  /** 模型回答 */
  answer: string | null
  /** 错误信息 */
  error: string | null
  /** 开始时间 */
  startedAt: string | null
  /** 结束时间 */
  finishedAt: string | null
  /** 创建时间 */
  createTime: string | null
}

/** 一条自动化授权 */
export interface AutomationGrant {
  /** 授权 ID */
  id: string
  /** 授权键 */
  grantKey: string | null
  /** 展示名 */
  label: string | null
  /** 风险等级 */
  risk: string | null
  /** 放行的 prompt ID */
  promptId: string | null
  /** 创建时间 */
  createTime: string | null
  /** 最近使用时间 */
  lastUsedAt: string | null
  /** 失效信息 */
  lapse: string | null
}

/** `POST /v1/automations/validate-trigger` 出参 —— 未来 3 次触发时间（UTC） */
export interface ValidateTriggerResult {
  /** 未来几次触发时间（ISO-8601 字符串） */
  nextRuns: string[]
}

/* ==================================================================
 * 站内通知
 * ================================================================== */

/** 通知种类 */
export type NotificationKind =
  | 'automation_success'
  | 'automation_failed'
  | 'automation_approval'
  | 'automation_paused'
  | (string & {})

/** 一条站内通知 */
export interface Notification {
  /** 通知 ID */
  id: number
  /** 种类（`automation_success` / `automation_failed` / `automation_approval` / `automation_paused`） */
  kind: NotificationKind | null
  /** 标题 */
  title: string | null
  /** 正文 */
  content: string | null
  /** 附加数据（`automationId` / `runId` 之类） */
  payload: Record<string, unknown> | null
  /** 是否已读 */
  read: boolean | null
  /** 创建时间 */
  createTime: string | null
}

/** 一条「待处理」通知 —— 还没人管的活（目前只有「等人工放行」） */
export interface PendingNotification {
  /** 通知 ID */
  id: number
  /** 标题 */
  title: string | null
  /** 种类 */
  kind: NotificationKind | null
  /** 跳转链接（例 `/platform/automations/<automationId>`） */
  link: string | null
  /** 创建时间 */
  createTime: string | null
}

/**
 * `GET /v1/notifications/list` 出参。
 *
 * 🔴 **`data` 是一个对象，不是裸数组** —— 拆信封时这一条要单独处理。
 * 🔴 **`pending` 是数组不是条数**（标记已读不会把待处理项清掉）。
 */
export interface NotificationList {
  /** 本页通知（新的在前） */
  items: Notification[]
  /** 待处理列表（未读的「待审批」通知） */
  pending: PendingNotification[]
  /** 未读总数 */
  unread: number
  /** 已读总数 */
  readCount: number
  /** 下一页游标（= 本页最后一行的 id）；没有下一页时为 `null` */
  nextCursor: string | null
}

/* ==================================================================
 * 请求
 * ================================================================== */

/** 页码分页入参（后端 `BasePageQuery`：current 从 1 开始，size 上限 100） */
export interface AutomationPageQuery {
  /** 当前页号，**从 1 开始** */
  current?: number
  /** 每页条数（默认 10，上限 100） */
  size?: number
}

/** `POST /v1/automations/list` 入参 */
export interface AutomationListPayload extends AutomationPageQuery {
  /** 启用状态过滤；**不传 = 全部**（两个 tab 靠它） */
  enabled?: boolean
  /** 关键字 */
  keyword?: string
}

/** 只带自动化 ID 的入参（detail / delete / pause / resume / run / grant/list 共用） */
export interface AutomationIdPayload {
  /** 自动化 ID */
  id: string
}

/** 新建 / 编辑的公共字段（编辑是**局部更新**：没传的字段保持原值） */
export interface AutomationSaveFields {
  /** 名称 */
  name?: string
  /** 描述 */
  description?: string
  /** 模型 ID */
  modelId?: string
  /** 运行时给模型的指令 */
  instruction?: string
  /** 触发条件 */
  trigger?: AutomationTrigger
  /** 会话模式 */
  sessionMode?: string
  /** 是否带上一次的结果 */
  carryLastResult?: boolean
  /** 错过触发时的补偿策略 */
  misfirePolicy?: string
  /** 重叠策略 */
  overlapPolicy?: string
  /** 访问级别 */
  accessLevel?: string
  /** 等人工放行的超时分钟数 */
  approvalTimeoutMinutes?: number
  /** 运行限制 */
  limits?: AutomationLimits
  /** 成功后是否发站内通知 */
  notifyOnSuccess?: boolean
}

/** `POST /v1/automations/create` 入参 */
export type AutomationCreatePayload = AutomationSaveFields

/** `POST /v1/automations/update` 入参 */
export interface AutomationUpdatePayload extends AutomationSaveFields {
  /** 自动化 ID */
  id: string
}

/** `POST /v1/automations/runs/list` 入参 */
export interface AutomationRunsListPayload extends AutomationPageQuery {
  /** 自动化 ID */
  id: string
}

/** `POST /v1/automations/run/cancel` 入参 */
export interface AutomationRunCancelPayload {
  /** 运行记录 ID */
  runId: string
}

/** `POST /v1/automations/grant/create` 入参 */
export interface AutomationGrantCreatePayload {
  /** 自动化 ID */
  id: string
  /** 放行的 prompt ID */
  promptId: string
}

/** `POST /v1/automations/grant/delete` 入参 */
export interface AutomationGrantDeletePayload {
  /** 授权 ID */
  grantId: string
}

/** `POST /v1/automations/validate-trigger` 入参 */
export interface AutomationValidateTriggerPayload {
  /** 待校验的触发条件 */
  trigger: AutomationTrigger
}

/** `GET /v1/notifications/list` 的 query 参数（**这一条是 GET**） */
export interface NotificationListQuery {
  /** 一页多少条（默认 20，最多 100） */
  limit?: number
  /** 游标（上一页的 `nextCursor`；不传 = 从最新一条开始） */
  cursor?: string | null
}
