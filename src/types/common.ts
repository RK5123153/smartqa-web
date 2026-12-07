/**
 * 后端统一响应契约
 * ---------------------------------------------------------------
 * 新接口统一信封：{ success, message, errorCode, data }
 * 老接口返回裸数组 / 裸对象（GET /v1/chat/tools、GET /v1/prompts/roles、
 * GET /v1/audios/voices、GET /v1/prompt-templates/templates），用 `Bare*` 类型标注。
 */

/** 统一响应信封 */
export interface ApiResponse<T = unknown> {
  success: boolean
  message: string | null
  errorCode: string | null
  data: T
}

/** 页码分页信封：分页字段在顶层，不在 data 里 */
export interface PageResponse<T> extends ApiResponse<T> {
  total: number
  size: number
  current: number
  pages: number
}

/** 游标分页信封：分页字段在顶层，不在 data 里 */
export interface CursorResponse<T> extends ApiResponse<T> {
  size: number
  hasMore: boolean
  nextCursor: string | null
}

/** 老接口裸数组 */
export type BareArray<T> = T[]

/** 老接口裸对象 */
export type BareObject<T> = T

/** 裸响应：既可能是数组也可能是对象 */
export type Bare<T> = T[] | T

/** Spring 默认错误体：message 为中文，可直接展示 */
export interface ApiErrorBody {
  timestamp?: string
  status?: number
  error?: string
  message?: string
  path?: string
  errorCode?: string | null
}

/** 通用下拉选项 */
export interface OptionItem<T = string> {
  label: string
  value: T
  disabled?: boolean
}

/** 文件状态（知识库文档） */
export type FileStatus = 'pending' | 'processing' | 'success' | 'failed' | string

/** 知识库条目 */
export interface KnowledgeBase {
  id: string
  code: string
  name: string
  description?: string | null
  defaultKb?: boolean
}

/** 会话摘要（侧边栏历史会话） */
export interface ChatSummary {
  id: string
  uuid: string
  summary: string
  model?: string | null
  webSearch?: boolean
  messageCount?: number
  createTime?: string | number | null
  updateTime?: string | number | null
}

/** 会话消息 */
export interface ChatMessage {
  id: string
  chatId: string
  content: string
  role: 'user' | 'assistant' | 'system' | string
  model?: string | null
  webSearch?: boolean
  reasoning?: string | null
  status?: string | null
  tokenCount?: number | null
  createTime?: string | number | null
}
