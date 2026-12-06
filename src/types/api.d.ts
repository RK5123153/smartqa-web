/**
 * smartqa-service 后端接口类型（全量）
 * ---------------------------------------------------------------
 * 字段名与后端 Java VO **逐字一致**（Jackson 默认 camelCase）。
 * 契约来源：`F:\SystemFiles\Desktop\claudeAIGC\smartqa-service` 各 `*Controller.java` + `model/vo/**`。
 *
 * 三种响应形态，调用方必须区分：
 *   1. 统一信封  `{ success, message, errorCode, data }` —— 新接口（/v13/**、/chat/**、/customer-service/**）
 *   2. 分页信封  信封 + **顶层** 分页字段（页码分页 total/size/current/pages；游标分页 size/hasMore/nextCursor）
 *      ⚠️ 分页字段在顶层，不在 data 里
 *   3. 裸响应  裸数组 / 裸对象（老接口 /v2/ai/tools、/v3/ai/roles、/v11/ai/voices、/v4/ai/chats 等）
 *
 * 错误体是 Spring 默认形状 `{timestamp,status,error,message,path,errorCode?}`，`message` 是中文可直接展示。
 */

import type { ApiErrorBody, ApiResponse, CursorResponse, PageResponse } from './common'

export type { ApiErrorBody, ApiResponse, CursorResponse, PageResponse }

/* ==================================================================
 * 通用
 * ================================================================== */

/** 工具勾选值：'all' 全部启用 / 'none' 全禁用 / 逗号分隔的工具名 */
export type ToolsSelection = string

/** 反馈评分 */
export type FeedbackRating = 'up' | 'down'

/* ==================================================================
 * 会话 / 对话（/chat/**、/v13/chats/**）
 * ================================================================== */

/** POST /chat/new 入参 */
export interface NewChatRequest {
  /** 首条提问；@NotBlank，最长 20000 */
  message: string
}

/** POST /chat/new 出参 data */
export interface NewChatResponse {
  /** 会话唯一标识，前端当作 chatId 用 */
  uuid: string
  /** 会话摘要（标题） */
  summary: string
}

/** POST /chat/list 入参（整个 body 可以省略） */
export interface FindChatListRequest {
  /** 每页条数 1..100，默认 10 */
  size?: number
  /** 游标：把上次响应的 nextCursor 原样传回 */
  cursor?: string
}

/** POST /chat/list 列表项 */
export interface FindChatListItem {
  id: number
  uuid: string
  summary: string
  model: string
  webSearch: boolean | null
  messageCount: number
  /** "yyyy-MM-dd HH:mm:ss"（+08:00 本地时区，无时区后缀） */
  createTime: string
  /** "yyyy-MM-dd HH:mm:ss" */
  updateTime: string
}

/** POST /chat/list 出参：游标分页信封 */
export type FindChatListResponse = CursorResponse<FindChatListItem[]>

/** POST /chat/message/list 入参 */
export interface FindChatHistoryMessageRequest {
  /** @NotBlank */
  chatId: string
  /** 每页条数 1..100，默认 10 */
  size?: number
  cursor?: string
}

/** POST /chat/message/list 列表项 */
export interface FindChatHistoryMessageItem {
  id: number
  chatId: string
  content: string
  /** user | assistant | system */
  role: string
  model: string | null
  webSearch: boolean | null
  /** 完整思考链（仅 assistant 有） */
  reasoning: string | null
  /** completed | interrupted | error */
  status: string
  tokenCount: number
  createTime: string
}

/** POST /chat/message/list 出参：游标分页信封 + 顶层 totalTurns */
export interface FindChatHistoryMessageResponse
  extends CursorResponse<FindChatHistoryMessageItem[]> {
  /** 该会话一共多少轮（用户消息条数），用于「第 k 轮」定位 */
  totalTurns: number
}

/** POST /chat/delete 入参 */
export interface DeleteChatRequest {
  /** = chatId */
  uuid: string
}

/** POST /chat/delete 出参 data */
export interface DeleteChatResponse {
  uuid: string
  deleted: boolean
}

/** POST /chat/summary/rename 入参 */
export interface RenameChatRequest {
  /** 会话列表接口返回的会话 ID */
  id: number
  summary: string
}

/** POST /chat/summary/rename 出参 data（summary 是实际入库值，可能被截断） */
export interface RenameChatResponse {
  id: number
  summary: string
}

/** DELETE /chat/{uuid}/last-turn 出参 data */
export interface RollbackTurnResponse {
  uuid: string
  /** 记忆窗口退掉的消息数 */
  memoryMessages: number
  /** 归档退掉的消息数（可能与 memoryMessages 不相等） */
  archivedMessages: number
}

/** GET /v13/chats/{uuid} 出参 data —— 全量归档，无分页 */
export type ChatArchiveResponse = ApiResponse<FindChatHistoryMessageItem[]>

/** GET /v13/chats/{uuid} 软删出参 data */
export interface SoftDeleteChatResponse {
  uuid: string
  deleted: boolean
}

/* ==================================================================
 * SSE 事件协议
 * ------------------------------------------------------------------
 * 事件名是自定义的（message/thinking/source/knowledge/retry/error），
 * `fetch-event-source` 的 onmessage 回调参数含 `event` 字段，可拿到事件名。
 * ⚠️ 数据载荷有两种形态：
 *   - message/thinking/retry/error → 信封 `{ "v": "..." }`
 *   - source/knowledge            → **裸 JSON 数组**
 * ================================================================== */

export type ChatStreamEventName =
  | 'message'
  | 'thinking'
  | 'source'
  | 'knowledge'
  | 'retry'
  | 'error'

/** message / thinking / retry / error 事件的载荷 */
export interface SseTextPayload {
  v: string
}

/** source 事件载荷：裸 JSON 数组 */
export interface SseSourceItem {
  title: string
  url: string
}

/** knowledge 事件载荷：裸 JSON 数组 */
export interface SseKnowledgeItem {
  file: string
  heading: string
  /** 余弦距离，越小越近；纯关键词命中时为 null */
  distance: number | null
}

/* ==================================================================
 * 知识库 / 文档（/customer-service/**）
 * ================================================================== */

/** GET /customer-service/knowledge-base/list 出参 data */
export interface KnowledgeBaseVO {
  id: number
  code: string
  name: string
  description: string | null
  defaultKb: boolean
}

/** POST /customer-service/knowledge-base/list-all 出参 data（含停用 + 统计） */
export interface KnowledgeBaseDetailVO {
  id: number
  code: string
  name: string
  description: string | null
  defaultKb: boolean
  embeddingModel: string | null
  enabled: boolean
  fileCount: number
  chunkCount: number
  vectorCount: number
  createTime: string | null
  updateTime: string | null
}

export type KnowledgeBaseListResponse = ApiResponse<KnowledgeBaseVO[]>
export type KnowledgeBaseListAllResponse = ApiResponse<KnowledgeBaseDetailVO[]>
export type KnowledgeBaseDetailResponse = ApiResponse<KnowledgeBaseDetailVO>

/** POST /customer-service/knowledge-base/create 入参 */
export interface KnowledgeBaseCreateRequest {
  name: string
  code?: string
  description?: string
  embeddingModel?: string
  enabled?: boolean
}

/** POST /customer-service/knowledge-base/create 出参 data —— 同详情结构 */
export type KnowledgeBaseCreateResponse = ApiResponse<KnowledgeBaseDetailVO>

/** POST /customer-service/knowledge-base/update 入参 */
export interface KnowledgeBaseUpdateRequest {
  id: number
  name?: string
  description?: string
  embeddingModel?: string
  enabled?: boolean
}

/** POST /customer-service/knowledge-base/update 出参 data */
export type KnowledgeBaseUpdateResponse = ApiResponse<boolean>

/** POST /customer-service/knowledge-base/delete 入参 */
export interface KnowledgeBaseDeleteRequest {
  id: number
}

/** POST /customer-service/knowledge-base/delete 出参 data */
export type KnowledgeBaseDeleteResponse = ApiResponse<boolean>

/** POST /customer-service/knowledge-base/detail 入参 */
export interface KnowledgeBaseDetailRequest {
  id: number
}

/** 文档行类型：file = 已入库文件；upload = 未合并完的上传会话 */
export type MdFileRecordType = 'file' | 'upload'

/** 文件处理状态码（列表统一状态码） */
export enum FileListStatus {
  /** 上传中 */
  Uploading = 0,
  /** 待处理 */
  Pending = 1,
  /** 向量化中 */
  Vectorizing = 2,
  /** 已完成 */
  Completed = 3,
  /** 失败 */
  Failed = 4,
}

/** POST /customer-service/file/list 列表项 */
export interface MdFileVO {
  /** 这一行是什么：file = 知识库文件，upload = 还没合并完的上传会话 */
  recordType: MdFileRecordType
  id: number
  originalFileName: string
  /** 落盘后的文件名（上传会话未合并时为 null） */
  newFileName: string | null
  /** 文件大小（字节） */
  fileSize: number | null
  /** 人类可读大小，如 "13.88 KB" */
  fileSizeText: string | null
  /** 内容 SHA-256（上传会话未合并时为 null） */
  fileHash: string | null
  /** 内容 MD5 —— 秒传认的就是它 */
  fileMd5: string | null
  status: FileListStatus
  statusDesc: string | null
  remark: string | null
  chunkCount: number | null
  vectorCount: number | null
  errorMsg: string | null
  embeddingModel: string | null
  kbId: number | null
  /** 上传会话 ID（仅 recordType=upload 有） */
  uploadId: string | null
  /** 已传分片数（仅 recordType=upload 有） */
  uploadedChunks: number | null
  /** 总分片数（仅 recordType=upload 有） */
  totalChunks: number | null
  /** 上传会话过期时间（仅 recordType=upload 有） */
  expireTime: string | null
  createTime: string | null
  updateTime: string | null
}

/** POST /customer-service/file/list 入参 */
export interface MdFileListRequest {
  /** 页码，从 1 开始 */
  current?: number
  /** 每页条数 */
  size?: number
  kbId?: number | null
  /** 处理状态码，见 FileListStatus */
  status?: number | null
  /** 文件名模糊搜索 */
  fileName?: string
  /** "yyyy-MM-dd" */
  startDate?: string
  /** "yyyy-MM-dd" */
  endDate?: string
}

/** POST /customer-service/file/list 出参：页码分页信封（total/size/current/pages 在顶层） */
export type MdFileListResponse = PageResponse<MdFileVO[]>

/** POST /customer-service/file/check 入参 */
export interface CheckFileRequest {
  /** 文件 MD5（32 位十六进制） */
  fileMd5: string
  kbId?: number | null
  fileName?: string
  fileSize?: number
}

/** POST /customer-service/file/check 出参 data */
export interface CheckFileResponse {
  /** 内容是否已入库（可秒传） */
  exists: boolean
  /** 是否还需要上传 */
  needUpload: boolean
  /** 是否还需要合并 */
  needMerge: boolean
  /** 已上传的分片序号（断点续传用） */
  uploadedChunks: number[]
  totalChunks: number
  uploadId: string | null
}

/** POST /customer-service/file/upload-chunk 出参 data */
export interface ChunkUploadResponse {
  uploadId: string
  chunkNumber: number
  uploadedChunks: number
  totalChunks: number
}

/** POST /customer-service/file/merge-chunk 入参 */
export interface MergeFileRequest {
  fileMd5: string
  fileName?: string
  fileSize?: number
  kbId?: number | null
}

/** POST /customer-service/file/merge-chunk 出参 data */
export interface MergeFileResponse {
  mdStorageId: number
  fileName: string
  fileSize: number
  status: FileListStatus
  statusDesc: string | null
  /** 是否命中幂等（重复合并） */
  duplicated: boolean
}

/** POST /customer-service/file/remark 入参 */
export interface MdRemarkRequest {
  id: number
  remark: string
}

/** POST /customer-service/file/remark 出参 data */
export type MdRemarkResponse = ApiResponse<boolean>

/** POST /customer-service/file/delete 入参 */
export interface MdDeleteRequest {
  id: number
}

/** POST /customer-service/file/delete 出参 data */
export type MdDeleteResponse = ApiResponse<boolean>

/** POST /customer-service/file/delete-upload 入参 */
export interface UploadDeleteRequest {
  /** 上传会话 ID（file/upload-chunk 返回的 uploadId） */
  uploadId: string
}

/** POST /customer-service/file/delete-upload 出参 data */
export type UploadDeleteResponse = ApiResponse<boolean>

/** POST /customer-service/file/re-vectorize 入参 */
export interface MdReVectorizeRequest {
  id: number
}

/** POST /customer-service/file/re-vectorize 出参 data */
export type MdReVectorizeResponse = ApiResponse<boolean>

/** GET /customer-service/file/{id}/content 出参 data */
export interface FileContentResponse {
  id: number
  originalFileName: string
  /** markdown | pdf | text */
  fileType: string
  /** pdf 时为 null（二进制不当文本读） */
  content: string | null
}

/** GET /customer-service/file/{id}/status 出参 data */
export interface FileStatusResponse {
  id: number
  status: FileListStatus
  statusDesc: string | null
  chunkCount: number | null
  vectorCount: number | null
  errorMsg: string | null
}

/* ==================================================================
 * 检索 / 客服问答（/customer-service/chat、/customer-service/md/search）
 * ================================================================== */

/** POST /customer-service/chat 与 /customer-service/md/search 入参 */
export interface CustomerChatRequest {
  /** @NotBlank；也接受别名 message */
  question?: string
  /** 别名字段：等价于 question */
  message?: string
  chatId?: string
  kbId?: number | null
  model?: string
  topK?: number
  temperature?: number
}

/** 检索命中块（com.smartqa.common.api.RagHitVO） */
export interface RagHitVO {
  /** 向量记录 uuid */
  id: string | null
  /** 所属知识库文件 id */
  mdStorageId: number | null
  originalFileName: string
  /** 在原文中的块序号 */
  chunkIndex: number | null
  /** 章节面包屑，如 "常见问题 > 退款政策" */
  heading: string
  /** 块正文 */
  content: string
  /** JSON 文本（元信息） */
  metadata: string
  /** 余弦距离，越小越近；纯关键词命中时为 null */
  distance: number | null
}

/** POST /customer-service/md/search 出参 data */
export type MdSearchResponse = ApiResponse<RagHitVO[]>

/* ==================================================================
 * 模型 / 工具 / 模板 / 角色（/v13/models、/v2/ai/tools、/v7/ai/**、/v3/ai/**）
 * ================================================================== */

/** GET /v13/models 出参 data */
export interface ModelInfo {
  /** 传给后端 ?model= 的值（也接受 provider 名 / 别名 / 完整模型 ID） */
  code: string
  name: string
  provider: string
  description: string | null
  /** 该模型是否支持联网搜索 */
  webSearch: boolean
}

/** GET /v13/models 出参 */
export type ModelListResponse = ApiResponse<ModelInfo[]>

/** GET /v2/ai/tools 出参：**裸数组**，无信封 */
export interface ToolInfo {
  /** 短名，传 ?tools=datetime,amap */
  name: string
  /** 中文标签 */
  label: string
  description: string
  /** 实现类名，如 DateTimeTools / MCP(amap) */
  impl: string
  defaultEnabled: boolean
  available: boolean
  /** 不可用原因（available=false 时有值） */
  unavailableReason: string | null
}

/** GET /v3/ai/roles 出参：**裸数组**，无信封 */
export interface RoleDoc {
  /** system | user | assistant | tool */
  role: string
  /** SYSTEM | USER | ASSISTANT | TOOL */
  messageType: string
  name: string
  purpose: string
}

/** GET /v7/ai/templates 出参：**裸数组**，无信封 */
export interface PromptTemplateInfo {
  name: string
  delimiters: string
  roles: string[]
  /** 模板变量名 */
  variables: string[]
  /** 模板正文分段 */
  content: string[]
}

/** GET /v7/ai/template 出参：**裸对象**，无信封 */
export interface PromptTemplateDetail {
  template: string
  delimiters: string
  roles: string[]
  requiredVariables: string[]
  variables: Record<string, string>
  resolvedVariables: Record<string, string>
  sections: Array<{ role: string; content: string }>
  rendered: string
  prompt: { messages: PromptMessage[] }
}

/** GET /v3/ai/prompt 出参：**裸对象**，无信封 */
export interface PromptInspection {
  provider: string
  model: string
  systemSource: 'default' | 'request' | string
  chatOptions: {
    model: string | null
    temperature: number | null
    maxTokens: number | null
    topP: number | null
  }
  messageCount: number
  messages: PromptMessage[]
}

/** 提示词消息 */
export interface PromptMessage {
  index: number
  role: string
  messageType: string
  content: string
}

/* ==================================================================
 * 反馈（/v2/ai/feedback）
 * ================================================================== */

/** POST /v2/ai/feedback 入参 */
export interface FeedbackRequest {
  chatId: string
  /** 第几轮（从 1 开始） */
  turnIndex: number
  rating: FeedbackRating
}

/** POST /v2/ai/feedback 出参：**裸对象**，无信封；永远 HTTP 200 */
export interface FeedbackResponse {
  ok: boolean
  message?: string
}

/* ==================================================================
 * 媒体（TTS / 看图说话 / 文生图 / 文生视频 / 音色）
 * ================================================================== */

/** POST /v2/ai/speech 入参 */
export interface SpeechRequest {
  text: string
  /** 音色 ID，见 VoiceInfo.id */
  voice?: string
  speed?: number
}

/** GET /v11/ai/voices 出参：**裸数组**，无信封 */
export interface VoiceInfo {
  id: string
  name: string
  desc: string
}

/** GET|POST /v10/ai/text2img 入参 */
export interface Text2ImgRequest {
  prompt: string
  provider?: string
  model?: string
  /** 如 "1024x1024" */
  size?: string
  n?: number
  /** 默认 true；false 时图片 24 小时后过期 */
  persist?: boolean
}

/** 文生图结果项 */
export interface Text2ImgItem {
  /** 厂商原始地址 */
  providerUrl: string
  /** 落盘后前端可访问的地址（/api/v10/ai/image/<name>） */
  url: string
  saved: boolean
}

/** GET|POST /v10/ai/text2img 出参：**裸对象**，无信封 */
export interface Text2ImgResponse {
  provider: string
  model: string
  prompt: string
  revisedPrompt: string | null
  images: Text2ImgItem[]
  created: number | null
  /** 仅 persist=false 时存在 */
  tip?: string
}

/** GET|POST /v11/ai/text2audio 入参 */
export interface Text2AudioRequest {
  prompt: string
  voice?: string
  /** 0.5 ~ 2.0 */
  speed?: number
  vol?: number
  pitch?: number
  emotion?: 'happy' | 'sad' | 'angry' | 'fearful' | 'disgusted' | 'surprised' | 'neutral' | string
}

/** GET|POST /v11/ai/text2audio 出参：**裸对象**，无信封 */
export interface Text2AudioResponse {
  voice: string
  model: string
  url: string
  bytes: number
  durationMs: number
  wordCount: number
}

/** GET|POST /v12/ai/text2video 入参 */
export interface Text2VideoRequest {
  prompt: string
  image?: string
  provider?: string
  /** 秒 */
  duration?: number
  /** "720P" | "1080P" */
  resolution?: string
}

/** GET|POST /v12/ai/text2video 出参：**裸对象**，无信封 */
export interface Text2VideoResponse {
  taskId: string
  status: string
  provider: string
  tip: string
}

/** GET /v12/ai/task/{taskId} 出参：**裸对象**，无信封 */
export interface Text2VideoTask {
  taskId: string
  status: string
  width: number
  height: number
  /** 仅成功时有 */
  url?: string
  /** 仅失败时有 */
  error?: string
}

/** GET /v9/ai/generateStream(GET) 入参 —— query */
export interface VisionGenerateQuery {
  message?: string
  /** http(s):// / classpath: / file: / 裸文件名 */
  image?: string
  model?: string
  system?: string
  temperature?: number
  maxTokens?: number
}

/** POST /v9/ai/generateStream(POST) multipart 表单字段 */
export interface VisionGenerateForm {
  file: File
  message?: string
  model?: string
  system?: string
  temperature?: number
  maxTokens?: number
}

/* ==================================================================
 * 视频 SSE（/v12/ai/text2video/stream）—— 格式与其他 SSE 不同
 * ------------------------------------------------------------------
 * 事件名 progress / result / error，data 是**裸 JSON 对象**（不是 {v:...}）。
 * ================================================================== */

export interface VideoProgressPayload {
  taskId: string
  status: string
}

export interface VideoResultPayload {
  taskId: string
  status: string
  url: string
  width: number
  height: number
}

export interface VideoErrorPayload {
  taskId: string
  error: string
}

/* ==================================================================
 * 老接口裸数组（/v4/ai/chats 等）
 * ================================================================== */

/** GET /v4/ai/chats 出参项（**裸数组**） */
export interface InMemoryChatSummary {
  chatId: string
  messageCount: number
  turnCount: number
  /** epoch 毫秒 */
  updatedAt: number
}

/** GET /v2/ai/chats/{chatId} 出参项（**裸数组**） */
export interface MemoryWindowMessage {
  role: string
  messageType: string
  content: string
  /** assistant 的轮次号（1 起）；user 行恒为 0 */
  turn: number
}
