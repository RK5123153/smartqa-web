/**
 * 自动化 / 站内通知 API
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-service/docs/API-UNIFICATION.md` §3.2（模块 smartqa-chat）
 *          + `smartqa-chat/.../automation/controller/{Automation,Notification}Controller.java`
 *
 * ⚠️ **鉴权口径**：本模块**没有操作者鉴权字段**，身份**只来自 JWT**（请求层自动带 token），
 *    自动化任务 / 通知按**归属过滤** —— 以前谁调都能看全部，现在只看得到自己的。
 *
 * 🔴 **三处必须记住的口径**（写代码前已 curl 实测）：
 *   1. cron 一律 **6 段（秒起）**：`秒 分 时 日 月 周`，例 `0 0 9 * * MON-FRI`。
 *      **`@daily` 这类 descriptor 不支持**，5 段表达式也不支持 —— 非法一律 `20054`。
 *   2. `trigger.timezone` 是 **IANA 名**（如 `Asia/Shanghai`），空 = UTC。
 *   3. `GET /v1/notifications/list` 的 `data` 是**对象** `{items, pending, unread, readCount, nextCursor}`，
 *      **不是裸数组** —— 且 `pending` 是**数组**（不是条数）。
 */

import { get, post, unwrapEnvelope, unwrapEnvelopeWithMeta, type EnvelopeMeta } from '@/utils/request'
import type {
  Automation,
  AutomationCreatePayload,
  AutomationGrant,
  AutomationGrantCreatePayload,
  AutomationGrantDeletePayload,
  AutomationIdPayload,
  AutomationListPayload,
  AutomationOptions,
  AutomationRun,
  AutomationRunCancelPayload,
  AutomationRunsListPayload,
  AutomationUpdatePayload,
  AutomationValidateTriggerPayload,
  NotificationList,
  NotificationListQuery,
  ValidateTriggerResult,
} from '@/types/automation'

/* ==================================================================
 * 路径常量（全模块集中在这里，组件里不许再出现裸路径）
 * ================================================================== */

export const AUTOMATION_API = {
  /** 枚举取值域（⚠️ **这一条是 GET**，不是 POST） */
  options: '/v1/automations/options',
  /** 自动化任务列表（页码分页） */
  list: '/v1/automations/list',
  /** 自动化任务详情 */
  detail: '/v1/automations/detail',
  /** 新建自动化任务（cron 非法 → `20054`） */
  create: '/v1/automations/create',
  /** 编辑自动化任务（**局部更新**：没传的字段保持原值） */
  update: '/v1/automations/update',
  /** 删除自动化任务（有运行中的任务 → `20057`） */
  remove: '/v1/automations/delete',
  /** 暂停（暂停后不再按计划触发） */
  pause: '/v1/automations/pause',
  /** 恢复（重新从现在排期，**暂停期间错过的运行不补跑**） */
  resume: '/v1/automations/resume',
  /** 立即运行（手动触发一次；上一次还没跑完 → `20056`） */
  run: '/v1/automations/run',
  /** 校验触发条件（返回未来 3 次触发时间；非法 → `20054`） */
  validateTrigger: '/v1/automations/validate-trigger',
  /** 运行历史（页码分页） */
  runsList: '/v1/automations/runs/list',
  /** 取消一次运行 */
  runCancel: '/v1/automations/run/cancel',
  /** 授权列表 */
  grantList: '/v1/automations/grant/list',
  /** 新增授权（会同时把等审批的运行推上队列） */
  grantCreate: '/v1/automations/grant/create',
  /** 撤销授权（软删；记录不存在 → `20059`） */
  grantDelete: '/v1/automations/grant/delete',
} as const

export const NOTIFICATION_API = {
  /** 站内通知列表（⚠️ **这一条是 GET**，带 `limit` / `cursor` query 参数） */
  list: '/v1/notifications/list',
  /** 通知全部已读（返影响行数） */
  read: '/v1/notifications/read',
} as const

/* ==================================================================
 * 枚举取值域
 * ================================================================== */

/**
 * 枚举取值域 —— `GET /v1/automations/options`。
 *
 * ⚠️ **这一条是 GET**（其他自动化端点都是 POST），走统一信封，`unwrapEnvelope` 拆。
 *
 * 后端 `AutomationOptions.asMap()` 把四个枚举字段的合法取值 + 中文 label 一起下发
 * （`sessionModes` / `misfirePolicies` / `overlapPolicies` / `accessLevels`），
 * 前端**直接拿去渲染下拉，不要自己维护一份中文文案**。
 *
 * ⚠️ 服务端只在 `create` / `update` 时做枚举校验，**已落库的行照常读** ——
 *    所以取值域变了不影响存量数据。
 */
export async function getAutomationOptions(): Promise<AutomationOptions> {
  const res = await get<unknown>(AUTOMATION_API.options)
  const data = unwrapEnvelope<AutomationOptions | null>(res)
  return {
    sessionModes: data?.sessionModes ?? [],
    misfirePolicies: data?.misfirePolicies ?? [],
    overlapPolicies: data?.overlapPolicies ?? [],
    accessLevels: data?.accessLevels ?? [],
  }
}

/* ==================================================================
 * 自动化任务 CRUD
 * ================================================================== */

/**
 * 自动化任务列表 —— `POST /v1/automations/list`（页码分页）。
 *
 * ⚠️ 分页字段在**信封顶层**：`total` / `size` / `current` / `pages`（不在 `data` 里）。
 * ⚠️ `enabled` 不传 = 全部（两个 tab 靠它区分「启用中 / 已暂停」）。
 */
export async function listAutomations(
  payload: AutomationListPayload = {},
): Promise<EnvelopeMeta<Automation[]>> {
  const res = await post<unknown>(AUTOMATION_API.list, payload)
  const meta = unwrapEnvelopeWithMeta<Automation[]>(res)
  return { ...meta, data: Array.isArray(meta.data) ? meta.data : [] }
}

/** 自动化任务详情 —— `POST /v1/automations/detail`（不存在 → `20050`） */
export async function getAutomationDetail(payload: AutomationIdPayload): Promise<Automation> {
  const res = await post<unknown>(AUTOMATION_API.detail, payload)
  return unwrapEnvelope<Automation>(res)
}

/**
 * 新建自动化任务 —— `POST /v1/automations/create`。
 *
 * 错误码：`20051` 名称为空、`20052`、`20053`、**`20054` 触发条件不合法（cron 必须是 6 段）**。
 */
export async function createAutomation(payload: AutomationCreatePayload): Promise<Automation> {
  const res = await post<unknown>(AUTOMATION_API.create, payload)
  return unwrapEnvelope<Automation>(res)
}

/**
 * 编辑自动化任务 —— `POST /v1/automations/update`。
 *
 * ⚠️ **局部更新**：没传的字段保持原值。
 * 错误码：`20050` 不存在、`20052`、**`20054` cron 非法**。
 */
export async function updateAutomation(payload: AutomationUpdatePayload): Promise<Automation> {
  const res = await post<unknown>(AUTOMATION_API.update, payload)
  return unwrapEnvelope<Automation>(res)
}

/** 删除自动化任务 —— `POST /v1/automations/delete`（有运行中的任务 → `20057`） */
export async function deleteAutomation(payload: AutomationIdPayload): Promise<boolean> {
  const res = await post<unknown>(AUTOMATION_API.remove, payload)
  return unwrapEnvelope<boolean>(res)
}

/* ==================================================================
 * 启停 / 立即运行
 * ================================================================== */

/** 暂停 —— `POST /v1/automations/pause`（暂停后不再按计划触发） */
export async function pauseAutomation(payload: AutomationIdPayload): Promise<Automation> {
  const res = await post<unknown>(AUTOMATION_API.pause, payload)
  return unwrapEnvelope<Automation>(res)
}

/**
 * 恢复 —— `POST /v1/automations/resume`。
 *
 * ⚠️ 重新从现在排期，**暂停期间错过的运行不补跑**。
 */
export async function resumeAutomation(payload: AutomationIdPayload): Promise<Automation> {
  const res = await post<unknown>(AUTOMATION_API.resume, payload)
  return unwrapEnvelope<Automation>(res)
}

/**
 * 立即运行 —— `POST /v1/automations/run`。
 *
 * ⚠️ 返回的是**本次运行记录**（刚入队时 `status=queued`），不是任务本身。
 * ⚠️ 上一次还没跑完 → `20056`。
 */
export async function runAutomationNow(payload: AutomationIdPayload): Promise<AutomationRun> {
  const res = await post<unknown>(AUTOMATION_API.run, payload)
  return unwrapEnvelope<AutomationRun>(res)
}

/* ==================================================================
 * 触发条件校验
 * ================================================================== */

/**
 * 校验触发条件 —— `POST /v1/automations/validate-trigger`。
 *
 * 返回**未来 3 次触发时间（UTC）**；表达式非法抛 `20054`。
 * 🔴 cron 必须是 **6 段（秒起）**，`@daily` 这类 descriptor 不支持。
 */
export async function validateAutomationTrigger(
  payload: AutomationValidateTriggerPayload,
): Promise<ValidateTriggerResult> {
  const res = await post<unknown>(AUTOMATION_API.validateTrigger, payload)
  return unwrapEnvelope<ValidateTriggerResult>(res)
}

/* ==================================================================
 * 运行历史
 * ================================================================== */

/**
 * 运行历史 —— `POST /v1/automations/runs/list`（页码分页，按时间倒序）。
 *
 * ⚠️ 分页字段在信封顶层。
 */
export async function listAutomationRuns(
  payload: AutomationRunsListPayload,
): Promise<EnvelopeMeta<AutomationRun[]>> {
  const res = await post<unknown>(AUTOMATION_API.runsList, payload)
  const meta = unwrapEnvelopeWithMeta<AutomationRun[]>(res)
  return { ...meta, data: Array.isArray(meta.data) ? meta.data : [] }
}

/**
 * 取消一次运行 —— `POST /v1/automations/run/cancel`。
 *
 * ⚠️ 排队中 / 等审批的**直接置为 cancelled**；运行中的**只打取消标记**（`cancelRequested=true`），
 *    等它自己收尾 —— 所以返回的 `status` 可能还是 `running` / `succeeded`。
 */
export async function cancelAutomationRun(
  payload: AutomationRunCancelPayload,
): Promise<AutomationRun> {
  const res = await post<unknown>(AUTOMATION_API.runCancel, payload)
  return unwrapEnvelope<AutomationRun>(res)
}

/* ==================================================================
 * 授权
 * ================================================================== */

/** 授权列表 —— `POST /v1/automations/grant/list` */
export async function listAutomationGrants(payload: AutomationIdPayload): Promise<AutomationGrant[]> {
  const res = await post<unknown>(AUTOMATION_API.grantList, payload)
  const list = unwrapEnvelope<AutomationGrant[]>(res)
  return Array.isArray(list) ? list : []
}

/**
 * 新增授权 —— `POST /v1/automations/grant/create`。
 *
 * ⚠️ 放行某个 prompt 的同时，**会把等审批的运行推上队列**。
 */
export async function createAutomationGrant(
  payload: AutomationGrantCreatePayload,
): Promise<AutomationGrant> {
  const res = await post<unknown>(AUTOMATION_API.grantCreate, payload)
  return unwrapEnvelope<AutomationGrant>(res)
}

/** 撤销授权 —— `POST /v1/automations/grant/delete`（软删；记录不存在 → `20059`） */
export async function deleteAutomationGrant(
  payload: AutomationGrantDeletePayload,
): Promise<boolean> {
  const res = await post<unknown>(AUTOMATION_API.grantDelete, payload)
  return unwrapEnvelope<boolean>(res)
}

/* ==================================================================
 * 站内通知
 * ================================================================== */

/**
 * 通知列表 —— `GET /v1/notifications/list`（⚠️ **GET + query 参数**，不是 POST）。
 *
 * 🔴 **`data` 是一个对象，不是裸数组** —— 出参是 `NotificationList`
 *    `{items, pending, unread, readCount, nextCursor}`。
 * 🔴 **`pending` 是数组**（`PendingNotification[]`），不是条数；标记已读不会清掉它。
 */
export async function listNotifications(query: NotificationListQuery = {}): Promise<NotificationList> {
  const params: Record<string, string | number> = {}
  if (typeof query.limit === 'number') params.limit = query.limit
  if (query.cursor) params.cursor = query.cursor
  const res = await get<unknown>(NOTIFICATION_API.list, { params })
  const data = unwrapEnvelope<NotificationList>(res)
  return {
    items: Array.isArray(data?.items) ? data.items : [],
    pending: Array.isArray(data?.pending) ? data.pending : [],
    unread: typeof data?.unread === 'number' ? data.unread : 0,
    readCount: typeof data?.readCount === 'number' ? data.readCount : 0,
    nextCursor: data?.nextCursor ?? null,
  }
}

/** 通知全部已读 —— `POST /v1/notifications/read`（返影响行数） */
export async function markAllNotificationsRead(): Promise<number> {
  const res = await post<unknown>(NOTIFICATION_API.read, {})
  return unwrapEnvelope<number>(res)
}
