/**
 * 上传相关常量 —— 扩展名白名单 / 大小上限
 * ---------------------------------------------------------------
 * ⚠️ **为什么单独一个文件**：`<script setup>` 里不能写 `export`，
 *    而「扩展名白名单」和「大小上限」是**上传弹窗和详情页都要用**的同一份约束
 *    （两边各写一份，迟早会漂移 —— 一边放行 .exe、另一边拦掉）。
 */

/** 支持的扩展名白名单（带点，小写） */
export const UPLOAD_ACCEPT_EXTENSIONS = ['.md', '.markdown', '.pdf', '.doc', '.docx', '.txt'] as const

/** 单文件大小上限（MB） */
export const UPLOAD_MAX_FILE_SIZE_MB = 10

/** 单文件大小上限（字节） */
export const UPLOAD_MAX_FILE_SIZE = UPLOAD_MAX_FILE_SIZE_MB * 1024 * 1024

/** 去掉点的扩展名列表（给 `<input accept>` / 展示用） */
export const UPLOAD_EXTENSIONS = UPLOAD_ACCEPT_EXTENSIONS.map((ext) => ext.slice(1))

/**
 * 校验一个文件能不能上传。
 *
 * @param name   文件名
 * @param size   文件大小（字节）
 * @returns 中文错误原因；通过校验返回空串
 */
export function validateUploadFile(name: string, size: number): string {
  const lower = name.toLowerCase()
  const dot = lower.lastIndexOf('.')
  const ext = dot >= 0 ? lower.slice(dot) : ''
  if (!UPLOAD_ACCEPT_EXTENSIONS.includes(ext as (typeof UPLOAD_ACCEPT_EXTENSIONS)[number])) {
    return `不支持的格式「${ext || '未知'}」，仅支持 ${UPLOAD_ACCEPT_EXTENSIONS.join('、')}`
  }
  if (size > UPLOAD_MAX_FILE_SIZE) {
    return `文件超过 ${UPLOAD_MAX_FILE_SIZE_MB} MB 上限`
  }
  if (size === 0) {
    return '文件是空的'
  }
  return ''
}
