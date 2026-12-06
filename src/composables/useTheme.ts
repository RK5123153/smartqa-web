import { computed, ref } from 'vue'

export type ThemeMode = 'light' | 'dark' | 'system'
export type EffectiveTheme = 'light' | 'dark'

/** localStorage 键（与 index.html 首屏脚本保持一致） */
export const THEME_STORAGE_KEY = 'smartqa.theme'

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

function loadTheme(): ThemeMode {
  const v = safeGet(THEME_STORAGE_KEY)
  if (v === 'light' || v === 'dark' || v === 'system') return v
  return 'light'
}

function getSystemTheme(): EffectiveTheme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

// 跨组件共享的响应式状态
const themeMode = ref<ThemeMode>(loadTheme())

const effectiveTheme = computed<EffectiveTheme>(() =>
  themeMode.value === 'system' ? getSystemTheme() : themeMode.value,
)

let lastEffective: EffectiveTheme | null = null

/**
 * 同步根元素底色。
 *
 * index.html 在首屏前用内联样式写了底色（避免样式加载后背景跳变），
 * 内联样式优先级高于 theme.css，所以主题切换时必须同步改写，
 * 否则深色模式下 body 仍是浅色。
 */
function syncNativeChrome(effective: EffectiveTheme) {
  const bg = effective === 'dark' ? '#181818' : '#eeeeee'
  document.documentElement.style.background = bg
  document.documentElement.style.minHeight = '100%'
  // 同步 UA 配色提示（滚动条、表单控件），避免系统深色时出现亮色控件
  document.documentElement.style.colorScheme = effective === 'dark' ? 'dark' : 'light'
  if (document.body) {
    document.body.style.background = bg
    document.body.style.minHeight = '100%'
  }
  const appEl = document.getElementById('app')
  if (appEl) {
    appEl.style.background = bg
    appEl.style.minHeight = '100%'
  }
}

function applyTheme(mode: ThemeMode) {
  const effective = mode === 'system' ? getSystemTheme() : mode
  if (lastEffective === effective) return
  lastEffective = effective
  document.documentElement.setAttribute('theme-mode', effective)
  syncNativeChrome(effective)
}

export function useTheme() {
  function setTheme(mode: ThemeMode): boolean {
    if (mode !== 'light' && mode !== 'dark' && mode !== 'system') return false
    themeMode.value = mode
    safeSet(THEME_STORAGE_KEY, mode)
    applyTheme(mode)
    return true
  }

  return { themeMode, effectiveTheme, setTheme }
}

/** 在 main.ts 中调用一次：初始化主题 + 监听系统主题变化。 */
export function initTheme() {
  themeMode.value = loadTheme()
  applyTheme(themeMode.value)

  const mql = window.matchMedia('(prefers-color-scheme: dark)')
  mql.addEventListener('change', () => {
    if (themeMode.value === 'system') {
      applyTheme('system')
    }
  })
}

/** 重新从存储读取（退出登录 / 切换用户后调用）。 */
export function reloadThemeFromStorage() {
  themeMode.value = loadTheme()
  applyTheme(themeMode.value)
}
