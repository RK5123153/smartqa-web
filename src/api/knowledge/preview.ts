/**
 * 文档预览 API（2 条）
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-service/docs/BACKFILL-API.md` §文档与PDF预览
 *   `GET /customer-service/file/{id}/pdf`      PDF 预览字节流
 *   `GET /customer-service/file/{id}/preview`  文件预览信息
 *
 * ⚠️ **PDF 的 `content` 是 `null`，不是报错** —— 正文要另走 `/pdf` 字节流，
 *    前端拿 Blob 转 object URL 渲染。
 *
 * 错误码：`20046` 暂不支持预览这种文件格式（实测：非 PDF 文件打 `/pdf` 就是它）/
 *          `20048` 文件不存在 / `20049` PDF 渲染失败
 */

import { get, getBlob, unwrapEnvelope } from '@/utils/request'
import type { FilePreviewVO } from '@/types/knowledgeExt'

/* ==================================================================
 * 路径常量
 * ================================================================== */

export const PREVIEW_API = {
  /** PDF 预览字节流（`application/pdf`） */
  pdf: (id: number | string) => `/customer-service/file/${id}/pdf`,
  /** 文件预览信息（`{ id, originalFileName, fileType, content }`） */
  preview: (id: number | string) => `/customer-service/file/${id}/preview`,
} as const

/* ==================================================================
 * 接口
 * ================================================================== */

/**
 * 文件预览信息。
 *
 * ⚠️ `fileType` 是**预览类型**（`markdown` / `pdf` / `text`），不是扩展名。
 * ⚠️ `fileType = pdf` 时 `content` 为 `null` —— 要正文请走 `getFilePdfBlob`。
 */
export async function getFilePreview(id: number | string): Promise<FilePreviewVO> {
  const res = await get<unknown>(PREVIEW_API.preview(id))
  return unwrapEnvelope<FilePreviewVO>(res)
}

/**
 * PDF 预览字节流。
 *
 * 用 `getBlob` 拿二进制（响应拦截器会把 Blob 形态的 JSON 错误体还原成中文 message，
 * 所以非 PDF 文件打这个端点会抛 `20046`「暂不支持预览这种文件格式」）。
 *
 * 调用方负责 `URL.createObjectURL` / `URL.revokeObjectURL` 的生命周期。
 */
export async function getFilePdfBlob(id: number | string): Promise<Blob> {
  return getBlob(PREVIEW_API.pdf(id))
}
