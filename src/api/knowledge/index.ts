/**
 * 知识库 / 文档 API
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-knowledge/src/main/java/com/smartqa/knowledge/controller/AiCustomerServiceController.java`
 *          `smartqa-chat/src/main/java/com/smartqa/chat/controller/CustomerChatController.java`（检索 / 客服问答）
 *
 * ⚠️ **三个 domain，别混**（映射见 `API-UNIFICATION.md` §3.4）：
 *   - `/v1/knowledge-bases/**`  知识库 CRUD（knowledge 服务）
 *   - `/v1/files/**`           文件 / 分片 / 预览（knowledge 服务）
 *   - `/v1/customer-services/**` 检索与客服问答（**chat 服务**，不是 knowledge）
 *
 * ⚠️ **旧栈路径（禁止使用）**：`/customer-service/md/list`、`/customer-service/md/remark`、
 *    `/customer-service/md/delete` —— 这三个后端已删，一律走 `/v1/files/*`。
 *    ⚠️ 但 `/customer-service/md/upload`（单文件上传）与 `/customer-service/md/search`（检索）
 *    **仍然有效**，只是路径名是老时代定的 —— 本前端**没有调用** `md/upload`
 *    （上传统一走分片三步：`check` → `upload-chunk` → `merge-chunk`）。
 *
 * ⚠️ **知识库 CRUD 接口由 backend teammate 提供**（create / update / delete / detail、
 *    `GET /v1/files/{id}/content`、`GET /v1/files/{id}/status`）。路径已写死成常量；
 *    若返回 404，说明后端还没就绪 —— **不要改前端去迁就**，等后端补齐。
 */

import {
  get,
  post,
  postUpload,
  unwrapEnvelope,
  unwrapEnvelopeWithMeta,
  type EnvelopeMeta,
} from '@/utils/request'
import type {
  CheckFileRequest,
  CheckFileResponse,
  ChunkUploadResponse,
  CustomerChatRequest,
  FileContentResponse,
  FileStatusResponse,
  KnowledgeBaseCreateRequest,
  KnowledgeBaseCreateResponse,
  KnowledgeBaseDeleteRequest,
  KnowledgeBaseDeleteResponse,
  KnowledgeBaseDetailRequest,
  KnowledgeBaseDetailResponse,
  KnowledgeBaseDetailVO,
  KnowledgeBaseListAllResponse,
  KnowledgeBaseListResponse,
  KnowledgeBaseUpdateRequest,
  KnowledgeBaseUpdateResponse,
  KnowledgeBaseVO,
  MdDeleteRequest,
  MdDeleteResponse,
  MdFileListRequest,
  MdFileListResponse,
  MdFileVO,
  MdRemarkRequest,
  MdRemarkResponse,
  MdReVectorizeRequest,
  MdReVectorizeResponse,
  MdSearchResponse,
  MergeFileRequest,
  MergeFileResponse,
  RagHitVO,
  UploadDeleteRequest,
  UploadDeleteResponse,
} from '@/types/api'

/* ==================================================================
 * 路径常量（backend teammate 提供；若 404 则后端未就绪）
 * ================================================================== */

export const KB_API = {
  /** 知识库清单（仅启用中的） */
  list: '/v1/knowledge-bases/list',
  /** 知识库管理列表（全部 + 统计） */
  listAll: '/v1/knowledge-bases/list-all',
  /** 新建知识库 */
  create: '/v1/knowledge-bases/create',
  /** 更新知识库 */
  update: '/v1/knowledge-bases/update',
  /** 删除知识库 */
  remove: '/v1/knowledge-bases/delete',
  /** 知识库详情 */
  detail: '/v1/knowledge-bases/detail',
  /** 文件列表（页码分页） */
  fileList: '/v1/files/list',
  /** 秒传 / 断点续传前置查询 */
  fileCheck: '/v1/files/check',
  /** 分片上传 */
  fileUploadChunk: '/v1/files/upload-chunk',
  /** 分片合并 */
  fileMergeChunk: '/v1/files/merge-chunk',
  /** 改备注 */
  fileRemark: '/v1/files/remark',
  /** 删除文件 */
  fileDelete: '/v1/files/delete',
  /** 删除上传会话 */
  fileDeleteUpload: '/v1/files/delete-upload',
  /** 重新切分 + 向量化 */
  fileRevectorize: '/v1/files/re-vectorize',
  /** 文档内容预览 */
  fileContent: (id: number | string) => `/v1/files/${id}/content`,
  /** 单文件处理状态 */
  fileStatus: (id: number | string) => `/v1/files/${id}/status`,
  /** 检索（不调模型） */
  mdSearch: '/v1/customer-services/md/search',
  /** 客服问答 SSE */
  chat: '/v1/customer-services/chat',
} as const

/* ==================================================================
 * 知识库
 * ================================================================== */

/** 知识库清单（仅启用中的）—— 前端下拉框的选项从这儿来 */
export async function getKnowledgeBaseList(): Promise<KnowledgeBaseVO[]> {
  const res = await get<KnowledgeBaseListResponse>(KB_API.list)
  return unwrapEnvelope<KnowledgeBaseVO[]>(res)
}

/** 知识库管理列表（全部，含停用 + 文件/切片/向量统计） */
export async function getKnowledgeBaseListAll(): Promise<KnowledgeBaseDetailVO[]> {
  const res = await post<KnowledgeBaseListAllResponse>(KB_API.listAll, {})
  return unwrapEnvelope<KnowledgeBaseDetailVO[]>(res)
}

/** 新建知识库（backend teammate 提供） */
export async function createKnowledgeBase(
  params: KnowledgeBaseCreateRequest,
): Promise<KnowledgeBaseCreateResponse> {
  const res = await post<unknown>(KB_API.create, params)
  return unwrapEnvelope<KnowledgeBaseCreateResponse>(res)
}

/** 更新知识库（backend teammate 提供） */
export async function updateKnowledgeBase(
  params: KnowledgeBaseUpdateRequest,
): Promise<KnowledgeBaseUpdateResponse> {
  const res = await post<unknown>(KB_API.update, params)
  return unwrapEnvelope<KnowledgeBaseUpdateResponse>(res)
}

/** 删除知识库（backend teammate 提供） */
export async function deleteKnowledgeBase(
  params: KnowledgeBaseDeleteRequest,
): Promise<KnowledgeBaseDeleteResponse> {
  const res = await post<unknown>(KB_API.remove, params)
  return unwrapEnvelope<KnowledgeBaseDeleteResponse>(res)
}

/** 知识库详情（backend teammate 提供） */
export async function getKnowledgeBaseDetail(
  params: KnowledgeBaseDetailRequest,
): Promise<KnowledgeBaseDetailResponse> {
  const res = await post<unknown>(KB_API.detail, params)
  return unwrapEnvelope<KnowledgeBaseDetailResponse>(res)
}

/* ==================================================================
 * 文件管理
 * ================================================================== */

/**
 * 文件列表（页码分页）。
 *
 * ⚠️ 分页字段在**信封顶层**：`total` / `size` / `current` / `pages`。
 * ⚠️ 列表里有两种行（`recordType`）：`file` = 已入库文件，`upload` = 未合并完的上传会话。
 */
export async function getFileList(
  params: MdFileListRequest = {},
): Promise<EnvelopeMeta<MdFileVO[]>> {
  const res = await post<MdFileListResponse>(KB_API.fileList, params)
  return unwrapEnvelopeWithMeta<MdFileVO[]>(res)
}

/** 单文件处理状态（轮询「向量化好了没」用） */
export async function getFileStatus(id: number | string): Promise<FileStatusResponse> {
  const res = await get<unknown>(KB_API.fileStatus(id))
  return unwrapEnvelope<FileStatusResponse>(res)
}

/** 文档内容预览（pdf 的 content 为 null） */
export async function getFileContent(id: number | string): Promise<FileContentResponse> {
  const res = await get<unknown>(KB_API.fileContent(id))
  return unwrapEnvelope<FileContentResponse>(res)
}

/** 改备注（只改 remark 一列） */
export async function updateFileRemark(params: MdRemarkRequest): Promise<MdRemarkResponse> {
  const res = await post<unknown>(KB_API.fileRemark, params)
  return unwrapEnvelope<MdRemarkResponse>(res)
}

/** 删除知识库文件（物理删除：文件 + 磁盘 + 向量） */
export async function deleteFile(params: MdDeleteRequest): Promise<MdDeleteResponse> {
  const res = await post<unknown>(KB_API.fileDelete, params)
  return unwrapEnvelope<MdDeleteResponse>(res)
}

/** 删除上传会话（未合并完的分片上传） */
export async function deleteUpload(params: UploadDeleteRequest): Promise<UploadDeleteResponse> {
  const res = await post<unknown>(KB_API.fileDeleteUpload, params)
  return unwrapEnvelope<UploadDeleteResponse>(res)
}

/** 重新切分 + 重新向量化（异步执行） */
export async function reVectorize(params: MdReVectorizeRequest): Promise<MdReVectorizeResponse> {
  const res = await post<unknown>(KB_API.fileRevectorize, params)
  return unwrapEnvelope<MdReVectorizeResponse>(res)
}

/* ==================================================================
 * 上传（三步：check → upload-chunk → merge-chunk）
 * ================================================================== */

/**
 * 文件检查 —— 秒传 / 断点续传的前置查询。
 *
 * - `needUpload=false` → 秒传，一个字节都不用传
 * - `needUpload=true` 且 `uploadedChunks` 非空 → 断点续传，只补传缺的那几片
 */
export async function checkFile(
  params: CheckFileRequest,
  signal?: AbortSignal,
): Promise<CheckFileResponse> {
  const res = await post<unknown>(KB_API.fileCheck, params, { signal })
  return unwrapEnvelope<CheckFileResponse>(res)
}

/**
 * 上传一个分片。
 *
 * ⚠️ `chunkNumber` **从 0 开始**（和前端切片下标一致，差一位就会拼出坏文件）。
 */
export async function uploadChunk(params: {
  file: Blob
  fileMd5: string
  chunkNumber: number
  totalChunks: number
  fileSize: number
  chunkSize: number
  fileName: string
  kbId?: number | null
  signal?: AbortSignal
  onProgress?: (loaded: number, total: number) => void
}): Promise<ChunkUploadResponse> {
  const form = new FormData()
  form.append('file', params.file, params.fileName)
  form.append('fileMd5', params.fileMd5)
  form.append('chunkNumber', String(params.chunkNumber))
  form.append('totalChunks', String(params.totalChunks))
  form.append('fileSize', String(params.fileSize))
  form.append('chunkSize', String(params.chunkSize))
  form.append('fileName', params.fileName)
  if (params.kbId !== undefined && params.kbId !== null) {
    form.append('kbId', String(params.kbId))
  }

  const res = await postUpload<unknown>(
    KB_API.fileUploadChunk,
    form,
    params.onProgress
      ? (event) => params.onProgress?.(event.loaded ?? 0, event.total ?? 0)
      : undefined,
    params.signal ? { signal: params.signal } : {},
  )
  return unwrapEnvelope<ChunkUploadResponse>(res)
}

/**
 * 合并分片 —— 把传齐的分片拼成完整文件并登记进知识库。
 *
 * ⚠️ **幂等**：重复合并返回第一次的结果（`duplicated=true`）。
 */
export async function mergeChunk(
  params: MergeFileRequest,
  signal?: AbortSignal,
): Promise<MergeFileResponse> {
  const res = await post<unknown>(KB_API.fileMergeChunk, params, { signal })
  return unwrapEnvelope<MergeFileResponse>(res)
}

/* ==================================================================
 * 检索
 * ================================================================== */

/** 知识库向量检索（只检索，不调大模型） */
export async function searchKnowledge(params: CustomerChatRequest): Promise<RagHitVO[]> {
  const res = await post<MdSearchResponse>(KB_API.mdSearch, params)
  return unwrapEnvelope<RagHitVO[]>(res)
}
