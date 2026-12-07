/**
 * 会话 / 对话 API
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-memory/src/main/java/com/smartqa/memory/controller/{NewChat,ChatList,ChatMessage,ChatDelete,ChatSummary,ChatTurn}Controller.java`
 *          `smartqa-chat/src/main/java/com/smartqa/chat/controller/ChatClientController.java`（反馈）
 *
 * ⚠️ **`/v1/chats/**` 与 `/v1/chat/**` 只差一个字母，极易写错**：
 *   - `/v1/chats/**` → **memory 服务**（会话管理：`new` / `list` / `delete` /
 *     `message/list` / `summary/rename` / `{uuid}` / `{uuid}/last-turn`）
 *   - `/v1/chat/**`  → **chat 服务**（`tools` / `feedback` / `completions`）
 *
 * ⚠️ **鉴权口径**：会话按归属过滤，身份**只来自 JWT**（请求层自动带 token）。
 *
 * 全部走网关，路径相对 `/api`（开发期 vite 代理剥掉前缀）。
 */

import {
  del,
  get,
  post,
  unwrapEnvelope,
  unwrapEnvelopeWithMeta,
  type EnvelopeMeta,
} from '@/utils/request'
import type {
  DeleteChatRequest,
  DeleteChatResponse,
  FeedbackRequest,
  FeedbackResponse,
  FindChatHistoryMessageItem,
  FindChatHistoryMessageRequest,
  FindChatHistoryMessageResponse,
  FindChatListItem,
  FindChatListRequest,
  FindChatListResponse,
  NewChatRequest,
  NewChatResponse,
  RenameChatRequest,
  RenameChatResponse,
  RollbackTurnResponse,
} from '@/types/api'

/* ==================================================================
 * 会话 CRUD
 * ================================================================== */

/** 新建会话 —— 返回的 `uuid` 就是 chatId */
export async function newChat(params: NewChatRequest): Promise<NewChatResponse> {
  const res = await post<unknown>('/v1/chats/new', params)
  return unwrapEnvelope<NewChatResponse>(res)
}

/**
 * 历史会话列表（游标分页，按更新时间倒序）。
 *
 * 分页字段在**信封顶层**：`size` / `hasMore` / `nextCursor`。
 */
export async function getChatList(
  params: FindChatListRequest = {},
): Promise<EnvelopeMeta<FindChatListItem[]>> {
  const res = await post<FindChatListResponse>('/v1/chats/list', params)
  return unwrapEnvelopeWithMeta<FindChatListItem[]>(res)
}

/**
 * 会话历史消息（游标分页；`data` 按时间正序）。
 *
 * 顶层额外有 `totalTurns` —— 会话一共多少轮，用于「第 k 轮」定位。
 */
export async function getMessageList(
  params: FindChatHistoryMessageRequest,
): Promise<EnvelopeMeta<FindChatHistoryMessageItem[]> & { totalTurns?: number }> {
  const res = await post<FindChatHistoryMessageResponse>('/v1/chats/message/list', params)
  const meta = unwrapEnvelopeWithMeta<FindChatHistoryMessageItem[]>(res)
  const totalTurns = (res as FindChatHistoryMessageResponse | undefined)?.totalTurns
  return { ...meta, totalTurns }
}

/** 全量归档（无分页） */
export async function getChatArchive(chatId: string): Promise<FindChatHistoryMessageItem[]> {
  const res = await get<unknown>(`/v1/chats/${encodeURIComponent(chatId)}`)
  return unwrapEnvelope<FindChatHistoryMessageItem[]>(res)
}

/** 彻底删除会话（会话行 + 消息 + 记忆窗口） */
export async function deleteChat(params: DeleteChatRequest): Promise<DeleteChatResponse> {
  const res = await post<unknown>('/v1/chats/delete', params)
  return unwrapEnvelope<DeleteChatResponse>(res)
}

/** 软删除会话（消息仍留在库里） */
export async function softDeleteChat(
  chatId: string,
): Promise<{ uuid: string; deleted: boolean }> {
  const res = await del<unknown>(`/v1/chats/${encodeURIComponent(chatId)}`)
  return unwrapEnvelope<{ uuid: string; deleted: boolean }>(res)
}

/** 重命名会话摘要（侧边栏标题） */
export async function renameChat(params: RenameChatRequest): Promise<RenameChatResponse> {
  const res = await post<unknown>('/v1/chats/summary/rename', params)
  return unwrapEnvelope<RenameChatResponse>(res)
}

/**
 * 回滚最后一轮 —— 「重新生成」的前置动作。
 *
 * 拿到 2xx 之后再重发同一个提问：不回滚的话模型会在旧答案上改写，而不是换一个答案。
 */
export async function rollbackLastTurn(chatId: string): Promise<RollbackTurnResponse> {
  const res = await del<unknown>(`/v1/chats/${encodeURIComponent(chatId)}/last-turn`)
  return unwrapEnvelope<RollbackTurnResponse>(res)
}

/* ==================================================================
 * 反馈
 * ================================================================== */

/**
 * 点赞 / 点踩。
 *
 * ⚠️ 老接口：**裸对象**，无信封；永远 HTTP 200（失败也返回 `{ok:false, message}`）。
 */
export async function submitFeedback(params: FeedbackRequest): Promise<FeedbackResponse> {
  const res = await post<FeedbackResponse>('/v1/chat/feedback', params)
  return unwrapEnvelope<FeedbackResponse>(res)
}
