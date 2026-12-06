/**
 * 产物库 API
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-service/docs/BACKFILL-API.md` §产物库（5 条，模块 smartqa-chat）
 *          + `smartqa-chat/.../artifact/controller/ArtifactController.java`
 *
 * ⚠️ 本模块**不涉及操作者鉴权字段**（chat 模块）。
 *
 * 🔴 **下载走独立端点**：`list` 只返元数据、不返 URL，`sourcePath` 是存储相对路径
 *    （不是可访问 URL）。字节一律走 `GET /v13/artifact/download`，服务端会重新校验归属。
 */

import { get, getBlob, post, unwrapEnvelope, unwrapEnvelopeWithMeta, type EnvelopeMeta } from '@/utils/request'
import type {
  Artifact,
  ArtifactContent,
  ArtifactDeleteResult,
  ArtifactListPayload,
  ArtifactLocator,
} from '@/types/artifact'

/* ==================================================================
 * 路径常量（全模块集中在这里，组件里不许再出现裸路径）
 * ================================================================== */

export const ARTIFACT_API = {
  /** 产物列表（页码分页） */
  list: '/v13/artifact/list',
  /** 删除产物（墓碑软删，删的是这份源文件的全部版本） */
  remove: '/v13/artifact/delete',
  /** 下载产物字节（**返二进制，不走信封**） */
  download: '/v13/artifact/download',
  /** 产物内容预览（PDF 的 `content` 为 `null`） */
  content: '/v13/artifact/content',
  /** 分类扩展名白名单（返扩展名，不返类别名） */
  categories: '/v13/artifact/categories',
} as const

/* ==================================================================
 * 分类 tab → 扩展名白名单
 * ================================================================== */

/** 分类 key —— `all` 不传 `fileTypes`，其余按扩展名白名单过滤 */
export type ArtifactCategoryKey =
  | 'all'
  | 'document'
  | 'spreadsheet'
  | 'presentation'
  | 'image'
  | 'web'
  | 'data'

/** 一个分类 tab */
export interface ArtifactCategory {
  /** tab key */
  key: ArtifactCategoryKey
  /** tab 文案 */
  label: string
  /** TDesign 图标名 */
  icon: string
  /**
   * 扩展名白名单 —— 直接作为 `fileTypes` 传给后端（后端按扩展名过滤）。
   * `all` 为空数组，表示**不传** `fileTypes`。
   */
  fileTypes: string[]
}

/**
 * 分类 tab → 扩展名白名单（**后端按扩展名过滤，前端照抄，不要自己发挥**）。
 *
 * ⚠️ 扩展名一律小写、不带点。
 */
export const ARTIFACT_CATEGORIES: ArtifactCategory[] = [
  { key: 'all', label: '全部', icon: 'app', fileTypes: [] },
  {
    key: 'document',
    label: '文档',
    icon: 'file-word',
    fileTypes: ['pdf', 'doc', 'docx', 'md', 'txt', 'rtf', 'odt'],
  },
  {
    key: 'spreadsheet',
    label: '表格',
    icon: 'file-excel',
    fileTypes: ['xlsx', 'xls', 'csv', 'tsv', 'ods'],
  },
  {
    key: 'presentation',
    label: '演示',
    icon: 'file-ppt',
    fileTypes: ['pptx', 'ppt', 'key', 'odp'],
  },
  {
    key: 'image',
    label: '图片',
    icon: 'image',
    fileTypes: [
      'png',
      'jpg',
      'jpeg',
      'gif',
      'svg',
      'webp',
      'bmp',
      'avif',
      'tif',
      'tiff',
      'heic',
      'heif',
      'apng',
    ],
  },
  { key: 'web', label: '网页', icon: 'internet', fileTypes: ['html', 'htm'] },
  { key: 'data', label: '数据', icon: 'file-code', fileTypes: ['json', 'xml', 'yaml', 'yml', 'zip'] },
]

/** 按 key 取分类；找不到就退回「全部」 */
export function findArtifactCategory(key: string): ArtifactCategory {
  return ARTIFACT_CATEGORIES.find((c) => c.key === key) ?? ARTIFACT_CATEGORIES[0]
}

/* ==================================================================
 * 定位参数
 * ================================================================== */

/**
 * 把定位条件转成 query 串 —— 「按 id」或「按来源三元组」二选一。
 *
 * `download` / `content` 都是 GET，参数走 query。
 */
function toQuery(locator: ArtifactLocator): Record<string, string | number> {
  const query: Record<string, string | number> = {}
  if (locator.id !== undefined && locator.id !== null) query.id = locator.id
  if (locator.sessionId) query.sessionId = locator.sessionId
  if (locator.messageId) query.messageId = locator.messageId
  if (locator.index !== undefined && locator.index !== null) query.index = locator.index
  return query
}

/* ==================================================================
 * 列表 / 分类
 * ================================================================== */

/**
 * 产物列表 —— `POST /v13/artifact/list`（页码分页）。
 *
 * ⚠️ 分页字段在**信封顶层**：`total` / `size` / `current` / `pages`（不在 `data` 里）。
 * ⚠️ 列表**不返 URL**，字节走 `downloadArtifact`。
 */
export async function listArtifacts(payload: ArtifactListPayload = {}): Promise<EnvelopeMeta<Artifact[]>> {
  const res = await post<unknown>(ARTIFACT_API.list, payload)
  const meta = unwrapEnvelopeWithMeta<Artifact[]>(res)
  return { ...meta, data: Array.isArray(meta.data) ? meta.data : [] }
}

/** 分类扩展名白名单 —— `GET /v13/artifact/categories`（返扩展名，不返类别名） */
export async function getArtifactCategories(): Promise<string[]> {
  const res = await get<unknown>(ARTIFACT_API.categories)
  const list = unwrapEnvelope<string[]>(res)
  return Array.isArray(list) ? list : []
}

/* ==================================================================
 * 删除
 * ================================================================== */

/**
 * 删除产物 —— `POST /v13/artifact/delete`。
 *
 * ⚠️ 是**墓碑软删**：行留着（标记 deleted + 记 deleted_time），字节回收留给 GC。
 * ⚠️ 删的是**这份源文件的全部版本**（`deleted` 是实际删掉的行数）。
 * 错误码：`20040` 产物不存在、`20043`、`20044`。
 */
export async function deleteArtifact(locator: ArtifactLocator): Promise<ArtifactDeleteResult> {
  const res = await post<unknown>(ARTIFACT_API.remove, locator)
  return unwrapEnvelope<ArtifactDeleteResult>(res)
}

/* ==================================================================
 * 下载 / 预览
 * ================================================================== */

/**
 * 下载产物字节 —— `GET /v13/artifact/download`（**返二进制，不走信封**）。
 *
 * ⚠️ 前端用 blob 收，再自己起 objectURL；**不要**对它调 `unwrapEnvelope`。
 * 错误码：`20040` 产物不存在、`20041`、`20042`。
 */
export async function downloadArtifact(locator: ArtifactLocator): Promise<Blob> {
  return getBlob(ARTIFACT_API.download, { params: toQuery(locator) })
}

/**
 * 产物内容预览 —— `GET /v13/artifact/content`。
 *
 * ⚠️ **PDF 的 `content` 是 `null`，不是报错** —— 调用方要自己判断，
 *    别把它当成「预览失败」。
 * ⚠️ `docx` / `xlsx` / `pptx` / 图片 → 错误码 `20046`（能下载，不能在线看）。
 * ⚠️ 出参的 `fileType` 是**预览类型**（`markdown` / `pdf` / `text`），
 *    和列表项 `Artifact.fileType`（**扩展名**）同名不同义，不要混用。
 */
export async function getArtifactContent(locator: ArtifactLocator): Promise<ArtifactContent> {
  const res = await get<unknown>(ARTIFACT_API.content, { params: toQuery(locator) })
  return unwrapEnvelope<ArtifactContent>(res)
}
