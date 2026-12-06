/**
 * 文件处理状态 —— 运行时可用的状态码与文案
 * ---------------------------------------------------------------
 * ⚠️ **为什么不直接用 `FileListStatus`**：它声明在 `src/types/api.d.ts` 里，
 *    而 `.d.ts` **只有类型、没有运行时值** —— 写成 `import { FileListStatus } from '@/types/api'`
 *    会在 vite 构建时直接报 `Could not load .../src/types/api`（ENOENT）。
 *
 *    所以这里给一份**运行时可用的镜像常量**，值与后端 / `api.d.ts` 严格一致：
 *      0 上传中 / 1 待处理 / 2 向量化中 / 3 已完成 / 4 失败
 *
 *    ⚠️ 后端改了状态码，这里的数字也要跟着改 —— 改的时候记得同步 `types/api.d.ts`。
 */

/** 文件处理状态码 */
export const FILE_STATUS = {
  /** 上传中 */
  Uploading: 0,
  /** 待处理（已入库，等 worker 切分） */
  Pending: 1,
  /** 向量化中 */
  Vectorizing: 2,
  /** 已完成 */
  Completed: 3,
  /** 失败 */
  Failed: 4,
} as const

export type FileStatusCode = (typeof FILE_STATUS)[keyof typeof FILE_STATUS]

/** 状态码 → 中文文案 */
const STATUS_TEXT: Record<number, string> = {
  0: '上传中',
  1: '待处理',
  2: '向量化中',
  3: '已完成',
  4: '处理失败',
}

/** 状态码 → 中文文案（未知码兜底） */
export function fileStatusText(status?: number | null): string {
  if (status === null || status === undefined) return '未知状态'
  return STATUS_TEXT[status] ?? '未知状态'
}

/**
 * 是不是「还在处理中」（上传中 / 待处理 / 向量化中）。
 *
 * ⚠️ 这三个状态都需要**继续轮询** —— 它们是后台任务还没做完。
 */
export function isFileProcessing(status?: number | null): boolean {
  return status === FILE_STATUS.Uploading || status === FILE_STATUS.Pending || status === FILE_STATUS.Vectorizing
}
