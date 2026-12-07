/**
 * 审计日志 API
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-service/docs/API-UNIFICATION.md` §3.3（模块 smartqa-memory）。
 *
 * ⚠️ **游标分页，不是页码分页**：
 *   - 请求 `afterId` + `limit`；`afterId` 语义是「取 id **比它更小**的行」（不含等于）；
 *   - 不给 `afterId` = 从头取最新的；
 *   - 数据按 id **倒序**（新的在前）；
 *   - `size` / `hasMore` / `nextCursor` 在**信封顶层**，不在 `data` 里；
 *   - 🔴 **`nextCursor` 为 `"0"` 表示没有更老的行**（是字符串 `"0"`，不是 null、也不是数字 0）。
 *
 * 后端实现是「多取一条判断还有没有」：`limit + 1` 行回来，`> limit` 就算 `hasMore`，
 * 并把本页最后一行的 id 当作 `nextCursor`。
 */

import { post, unwrapEnvelopeWithMeta } from '@/utils/request'
import {
  DEFAULT_OPERATOR_USER_ID,
  type AuditCursorPage,
  type AuditListPayload,
  type AuditLog,
  type OperatorPayload,
} from '@/types/systemSettings'

/** 路径常量 —— 全模块集中在这里，组件里不许再出现裸路径 */
export const AUDIT_API = {
  /** 审计日志列表（游标分页） */
  list: '/v1/audit-logs/list',
} as const

/** 一页条数：后端默认 20、上限 100 */
export const AUDIT_PAGE_SIZE = 20

/** 后端 `limit` 上限（超过会被 `Math.min` 夹到 100） */
export const AUDIT_MAX_LIMIT = 100

/** 把操作者补齐 */
function withOperator<T extends OperatorPayload>(payload: T): T & { operatorUserId: string } {
  return { ...payload, operatorUserId: payload.operatorUserId || DEFAULT_OPERATOR_USER_ID }
}

/**
 * 审计日志列表 —— `POST /v1/audit-logs/list`。
 *
 * @param payload 过滤条件 + 游标（`afterId`）/ 条数（`limit`）
 * @returns 游标页；`hasMore=false` 时 `nextCursor` 一定是 `"0"`
 */
export async function listAuditLogs(payload: AuditListPayload = {}): Promise<AuditCursorPage> {
  const res = await post<unknown>(AUDIT_API.list, withOperator(payload))
  const meta = unwrapEnvelopeWithMeta<AuditLog[]>(res)

  // `unwrapEnvelopeWithMeta` 只认 string / null 的 nextCursor —— 后端给的是 string，
  // 这里再从原始信封兜底读一次，防止后端哪天改成数字 0 时游标静默失效。
  const rawCursor =
    res && typeof res === 'object' ? (res as Record<string, unknown>).nextCursor : undefined

  const hasMore = meta.hasMore === true
  const cursor = hasMore ? String(meta.nextCursor ?? rawCursor ?? '0') : '0'

  return {
    data: Array.isArray(meta.data) ? meta.data : [],
    size: meta.size ?? (Array.isArray(meta.data) ? meta.data.length : 0),
    hasMore,
    nextCursor: cursor,
  }
}
