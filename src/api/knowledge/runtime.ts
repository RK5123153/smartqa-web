/**
 * 任务队列 API（4 条）
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-service/docs/BACKFILL-API.md` §任务队列
 *   `GET  /customer-service/runtime/queue/list`        任务队列总览
 *   `POST /customer-service/runtime/task/list`         列队列里的任务
 *   `POST /customer-service/runtime/task/action`       任务动作
 *   `POST /customer-service/runtime/task/purge-archived` 清理归档队列
 *
 * ⚠️ 队列的真实宿主是 knowledge 的 RocketMQ worker，跨服务取不到指标 ——
 *    取不到时后端返回 `available: false` + 空列表，**前端不许硬编数字**。
 * ⚠️ `modelLimiterAvailable` 恒为 false、`models` 恒为空（本项目没有模型并发限流器）。
 *
 * 错误码：`20087` 队列不存在 / `20088` 任务不存在 / `20089` 任务动作失败(500) /
 *          `10001` 参数非法（state / action 不在白名单）
 */

import { get, post, unwrapEnvelope } from '@/utils/request'
import type {
  RuntimePurgeRequest,
  RuntimePurgeResultVO,
  RuntimeQueuesVO,
  RuntimeTaskActionRequest,
  RuntimeTaskListRequest,
  RuntimeTaskListVO,
} from '@/types/knowledgeExt'

/* ==================================================================
 * 路径常量
 * ================================================================== */

export const RUNTIME_API = {
  /** 任务队列总览（GET，无参） */
  queueList: '/customer-service/runtime/queue/list',
  /** 列队列里的任务（游标分页） */
  taskList: '/customer-service/runtime/task/list',
  /** 任务动作（cancel / run_now / delete） */
  taskAction: '/customer-service/runtime/task/action',
  /** 清理归档队列 */
  purgeArchived: '/customer-service/runtime/task/purge-archived',
} as const

/* ==================================================================
 * 接口
 * ================================================================== */

/** 任务队列总览（队列统计 + 线程池 + 并发数） */
export async function getRuntimeQueues(): Promise<RuntimeQueuesVO> {
  const res = await get<unknown>(RUNTIME_API.queueList)
  return unwrapEnvelope<RuntimeQueuesVO>(res)
}

/**
 * 列某个队列里的任务（**游标分页**）。
 *
 * ⚠️ `state` 只能是 `pending` / `active` / `completed` / `retry`（实测白名单）。
 * ⚠️ 分页靠 `cursor` / `hasMore` / `nextCursor` —— **在 `data` 里**，不在信封顶层。
 */
export async function getRuntimeTaskList(params: RuntimeTaskListRequest): Promise<RuntimeTaskListVO> {
  const res = await post<unknown>(RUNTIME_API.taskList, params)
  return unwrapEnvelope<RuntimeTaskListVO>(res)
}

/**
 * 对一条任务做动作。
 *
 * ⚠️ `action` 只能是 `cancel` / `run_now` / `delete`；
 *    一条任务当前能做什么以后端返回的 `allowedActions` 为准（空数组 = 没得操作）。
 */
export async function runRuntimeTaskAction(params: RuntimeTaskActionRequest): Promise<boolean> {
  const res = await post<unknown>(RUNTIME_API.taskAction, params)
  return unwrapEnvelope<boolean>(res)
}

/** 清理某个队列的归档任务（返回删掉多少条） */
export async function purgeArchivedTasks(params: RuntimePurgeRequest): Promise<RuntimePurgeResultVO> {
  const res = await post<unknown>(RUNTIME_API.purgeArchived, params)
  return unwrapEnvelope<RuntimePurgeResultVO>(res)
}
