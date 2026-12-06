/**
 * 全局设置 store —— 当前模型 / 联网搜索 / 选中知识库 / 工具勾选
 * ---------------------------------------------------------------
 * 参照 WeKnora `src/stores/settings.ts` 改写（去掉 agent / 多租户那套）。
 *
 * 持久化：localStorage key `smartqa.settings`（单 key 存整份）。
 */

import { defineStore } from 'pinia'
import { ref, watch } from 'vue'

export const SETTINGS_STORAGE_KEY = 'smartqa.settings'

export interface SettingsState {
  /** 当前模型 code（对应 `/v13/models` 的 `code`） */
  currentModelCode: string
  /** 联网搜索开关 */
  webSearchEnabled: boolean
  /** 选中知识库 id（null = 全部/未选） */
  selectedKbId: string | null
  /** 勾选的工具名（'all' / 'none' 也算一种取值） */
  selectedTools: string[]
  /** 联网搜索 provider 开关 */
  webSearchProviderEnabled: boolean
  /** 联网搜索 provider 标识（后端暂未提供清单，先存本地） */
  webSearchProvider: string
  /** 采样温度 */
  temperature: number
  /** 检索 topK */
  topK: number
}

const defaultSettings: SettingsState = {
  currentModelCode: '',
  webSearchEnabled: false,
  selectedKbId: null,
  selectedTools: [],
  webSearchProviderEnabled: false,
  webSearchProvider: '',
  temperature: 0.7,
  topK: 5,
}

function safeGet(): string | null {
  try {
    return localStorage.getItem(SETTINGS_STORAGE_KEY)
  } catch {
    return null
  }
}

function safeSet(value: string): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, value)
  } catch (err) {
    console.warn('[SmartQA] failed to persist settings:', err)
  }
}

function loadSettings(): SettingsState {
  const raw = safeGet()
  if (!raw) return { ...defaultSettings }
  try {
    const parsed = JSON.parse(raw) as Partial<SettingsState>
    return { ...defaultSettings, ...parsed }
  } catch {
    return { ...defaultSettings }
  }
}

export const useSettingsStore = defineStore('settings', () => {
  const settings = ref<SettingsState>(loadSettings())

  // 持久化（防抖到下一帧，避免连续改动写爆 localStorage）
  let persistTimer: number | null = null
  watch(
    settings,
    (value) => {
      if (persistTimer !== null) window.clearTimeout(persistTimer)
      persistTimer = window.setTimeout(() => {
        persistTimer = null
        safeSet(JSON.stringify(value))
      }, 120)
    },
    { deep: true },
  )

  /* ---------------- getters ---------------- */

  const currentModelCode = () => settings.value.currentModelCode
  const isWebSearchEnabled = () => settings.value.webSearchEnabled === true
  const selectedKbId = () => settings.value.selectedKbId
  const selectedTools = () => [...settings.value.selectedTools]
  const isWebSearchProviderEnabled = () => settings.value.webSearchProviderEnabled === true

  /* ---------------- actions ---------------- */

  function setCurrentModel(code: string): void {
    settings.value.currentModelCode = code || ''
  }

  function toggleWebSearch(enabled: boolean): void {
    settings.value.webSearchEnabled = enabled
  }

  function selectKnowledgeBase(kbId: string | null): void {
    settings.value.selectedKbId = kbId
  }

  function setTools(tools: string[]): void {
    settings.value.selectedTools = [...tools]
  }

  function toggleTool(name: string): void {
    const list = settings.value.selectedTools
    const index = list.indexOf(name)
    if (index >= 0) {
      list.splice(index, 1)
    } else {
      list.push(name)
    }
  }

  function clearTools(): void {
    settings.value.selectedTools = []
  }

  function setWebSearchProviderEnabled(enabled: boolean): void {
    settings.value.webSearchProviderEnabled = enabled
  }

  function setWebSearchProvider(provider: string): void {
    settings.value.webSearchProvider = provider
  }

  function setTemperature(value: number): void {
    settings.value.temperature = value
  }

  function setTopK(value: number): void {
    settings.value.topK = value
  }

  /** 恢复默认设置 */
  function resetSettings(): void {
    settings.value = { ...defaultSettings }
  }

  /** 新会话开始：清掉「一次性」的引用（知识库选择保留，由调用方决定） */
  function resetForNewChat(): void {
    settings.value.currentModelCode = settings.value.currentModelCode
    settings.value.webSearchEnabled = false
  }

  return {
    settings,
    // getters
    currentModelCode,
    isWebSearchEnabled,
    selectedKbId,
    selectedTools,
    isWebSearchProviderEnabled,
    // actions
    setCurrentModel,
    toggleWebSearch,
    selectKnowledgeBase,
    setTools,
    toggleTool,
    clearTools,
    setWebSearchProviderEnabled,
    setWebSearchProvider,
    setTemperature,
    setTopK,
    resetSettings,
    resetForNewChat,
  }
})
