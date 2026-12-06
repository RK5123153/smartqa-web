/**
 * 文件格式化小工具 —— 文件大小 / 文件类型图标 / 时间
 * ---------------------------------------------------------------
 * 照抄 WeKnora `src/utils/files.ts` 的相关部分（去掉 i18n 依赖）。
 */

/** 文件大小 → 人话（"13.9 KB"）。空值返回空串。 */
export function formatFileSize(bytes?: number | string | null): string {
  if (bytes === null || bytes === undefined || bytes === '') return ''
  const n = typeof bytes === 'string' ? parseInt(bytes, 10) : bytes
  if (Number.isNaN(n) || n <= 0) return ''
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`
  return `${(n / (1024 * 1024 * 1024)).toFixed(1)} GB`
}

/**
 * 文件名 / 扩展名 → TDesign 图标名。
 *
 * ⚠️ TDesign 没有稳定的 `file-text` 字形（会渲染成空白），纯文类统一用 `file`。
 */
export function getFileIcon(input: string | { fileName?: string; fileType?: string | null }): string {
  let ext: string | undefined
  if (typeof input === 'string') {
    ext = input.split('.').pop()?.toLowerCase()
  } else {
    ext = (input.fileType || input.fileName?.split('.').pop() || '').toLowerCase()
  }
  if (!ext) return 'file'
  if (ext === 'pdf') return 'file-pdf'
  if (['doc', 'docx', 'wps'].includes(ext)) return 'file-word'
  if (['xls', 'xlsx', 'et', 'csv'].includes(ext)) return 'file-excel'
  if (['ppt', 'pptx', 'dps'].includes(ext)) return 'file-powerpoint'
  if (['txt', 'md', 'markdown', 'json', 'log', 'yaml', 'yml', 'xml'].includes(ext)) return 'file'
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'].includes(ext)) return 'image'
  if (['mp3', 'wav', 'm4a', 'flac', 'ogg', 'aac'].includes(ext)) return 'sound'
  if (['mp4', 'mov', 'webm', 'mkv', 'avi'].includes(ext)) return 'video'
  return 'file'
}

/** 扩展名（小写，不含点） */
export function getFileExtension(fileName?: string | null): string {
  if (!fileName) return ''
  return fileName.split('.').pop()?.toLowerCase() ?? ''
}

/**
 * 后端时间字符串（"yyyy-MM-dd HH:mm:ss"）→ "YY-MM-DD HH:mm"。
 *
 * ⚠️ 后端给的是**本地时区**的时间串（没有时区后缀），`new Date('2026-01-01 10:00:00')`
 *    在部分浏览器会被当成 UTC 解析 —— 这里手工切字符串，避开时区坑。
 */
export function formatDateTime(raw?: string | null): string {
  if (!raw) return '--'
  const text = String(raw).trim()
  const match = text.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/,
  )
  if (!match) return text
  const [, year, month, day, hour = '00', minute = '00'] = match
  return `${year.slice(2)}-${month}-${day} ${hour}:${minute}`
}

/** 后端时间字符串 → 「刚刚 / N 分钟前 / N 小时前 / 昨天 / yyyy-MM-dd」 */
export function formatRelativeTime(raw?: string | null): string {
  if (!raw) return '--'
  const text = String(raw).trim()
  const match = text.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/,
  )
  if (!match) return text
  const [, year, month, day, hour = '00', minute = '00'] = match
  const target = new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
  )
  if (Number.isNaN(target.getTime())) return text
  const diff = Date.now() - target.getTime()
  if (diff < 0) return formatDateTime(text)
  const minutes = Math.floor(diff / 60_000)
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${minutes} 分钟前`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} 小时前`
  const days = Math.floor(hours / 24)
  if (days === 1) return '昨天'
  if (days < 7) return `${days} 天前`
  return formatDateTime(text)
}
