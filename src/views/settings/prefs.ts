/**
 * 设置中心的本地偏好读写
 * ---------------------------------------------------------------
 * ⚠️ 后端**没有**系统设置持久化接口，所以凡是「界面偏好」类的设置项
 * 全部落在 localStorage，键名前缀 `smartqa.settings.`。
 *
 * 注意：`smartqa.settings`（不带后缀）是 apistate 的全局对话设置 store 占用的，
 * 这里只用 `smartqa.settings.` 前缀的子键，两者互不覆盖。
 */

export const SETTINGS_PREFS_PREFIX = 'smartqa.settings.'

/** 本项目内用到的偏好键 */
export const SETTINGS_PREFS = {
  /** 界面语言（当前只有 zh-CN） */
  language: `${SETTINGS_PREFS_PREFIX}language`,
  /** 朗读示例文本 */
  speechText: `${SETTINGS_PREFS_PREFIX}speechText`,
  /** 上次选择的音色 id */
  voiceId: `${SETTINGS_PREFS_PREFIX}voiceId`,
} as const

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function safeSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch (err) {
    // 隐私模式 / 配额满：只告警，不影响界面
    console.warn(`[SmartQA] failed to persist preference "${key}":`, err)
  }
}

/** 读取偏好；解析失败或不存在时返回 fallback */
export function readPref<T>(key: string, fallback: T): T {
  const raw = safeGet(key)
  if (raw === null) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

/** 写入偏好 */
export function writePref(key: string, value: unknown): void {
  try {
    safeSet(key, JSON.stringify(value))
  } catch {
    /* 循环引用等极端情况忽略 */
  }
}
