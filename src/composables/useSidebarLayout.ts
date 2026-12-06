import { computed, ref } from 'vue'
import {
  clampSidebarWidth,
  SIDEBAR_COLLAPSED_WIDTH,
  SIDEBAR_COLLAPSE_THRESHOLD,
  SIDEBAR_DEFAULT_WIDTH,
} from '@/utils/sidebarWidth'

/** localStorage 键（与 WeKnora 的 sidebar_width / sidebar_collapsed 对应，统一加 smartqa. 前缀） */
export const SIDEBAR_WIDTH_KEY = 'smartqa.sidebar_width'
export const SIDEBAR_COLLAPSED_KEY = 'smartqa.sidebar_collapsed'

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
    console.warn(`[SmartQA] failed to persist "${key}":`, err)
  }
}

function loadWidth(): number {
  const raw = safeGet(SIDEBAR_WIDTH_KEY)
  if (!raw) return SIDEBAR_DEFAULT_WIDTH
  const parsed = Number(raw)
  return clampSidebarWidth(parsed)
}

function loadCollapsed(): boolean {
  return safeGet(SIDEBAR_COLLAPSED_KEY) === 'true'
}

// 模块级共享状态：侧栏与主布局都要读写同一份
const sidebarCollapsed = ref(loadCollapsed())
const sidebarWidth = ref(loadWidth())
const sidebarResizing = ref(false)

/** 全局设置模态（由主布局承载，菜单与各页面共享开关状态） */
const settingsVisible = ref(false)
const settingsSection = ref<string | null>(null)

const sidebarDisplayWidth = computed(() =>
  sidebarCollapsed.value ? SIDEBAR_COLLAPSED_WIDTH : sidebarWidth.value,
)

export function useSidebarLayout() {
  function toggleSidebar() {
    sidebarCollapsed.value = !sidebarCollapsed.value
    safeSet(SIDEBAR_COLLAPSED_KEY, String(sidebarCollapsed.value))
  }

  function collapseSidebar() {
    if (sidebarCollapsed.value) return
    sidebarCollapsed.value = true
    safeSet(SIDEBAR_COLLAPSED_KEY, 'true')
  }

  function expandSidebar() {
    if (!sidebarCollapsed.value) return
    sidebarCollapsed.value = false
    safeSet(SIDEBAR_COLLAPSED_KEY, 'false')
  }

  /** 拖拽调宽；拖到阈值以下自动折叠 */
  function resizeSidebar(width: number) {
    if (!Number.isFinite(width)) return
    if (width < SIDEBAR_COLLAPSE_THRESHOLD) {
      collapseSidebar()
      return
    }
    sidebarWidth.value = clampSidebarWidth(width)
    safeSet(SIDEBAR_WIDTH_KEY, String(sidebarWidth.value))
    expandSidebar()
  }

  function openSettings(section?: string) {
    settingsSection.value = section ?? null
    settingsVisible.value = true
  }

  function closeSettings() {
    settingsVisible.value = false
    settingsSection.value = null
  }

  return {
    // 状态
    sidebarCollapsed,
    sidebarWidth,
    sidebarResizing,
    sidebarDisplayWidth,
    settingsVisible,
    settingsSection,
    // 动作
    toggleSidebar,
    collapseSidebar,
    expandSidebar,
    resizeSidebar,
    openSettings,
    closeSettings,
  }
}
