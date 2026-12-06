/**
 * 剪贴板 —— 复制助手回答 / 用户提问 / 会话 Markdown。
 *
 * `navigator.clipboard` 在非 HTTPS（http://localhost 之外的 http://ip）下不可用，
 * 所以带一个 `document.execCommand('copy')` 的兜底。
 */

export async function copyToClipboard(text: string): Promise<boolean> {
  const value = text ?? ''
  if (!value) return false

  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch {
    /* 落到兜底 */
  }

  try {
    const textarea = document.createElement('textarea')
    textarea.value = value
    textarea.setAttribute('readonly', 'readonly')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    textarea.style.pointerEvents = 'none'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}
