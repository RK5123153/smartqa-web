/**
 * UI 状态 store —— 侧栏 / 全局模态 / 知识库编辑 / 主题
 * ---------------------------------------------------------------
 * 参照 WeKnora `src/stores/ui.ts` 改写。
 *
 * ⚠️ **侧栏宽度 / 折叠不重复造**：`useSidebarLayout()` 里已经是模块级共享状态
 *    （T2 的主布局和侧边栏都在用它），本 store 直接转发读写，
 *    这样「拖拽侧栏」和「折叠按钮」改的是同一份数据，不会出现两套。
 */

import { defineStore } from 'pinia'
import { ref } from 'vue'
import { useSidebarLayout } from '@/composables/useSidebarLayout'
import { useTheme, type ThemeMode } from '@/composables/useTheme'

export type KbEditorMode = 'create' | 'edit'
export type KbEditorType = 'document' | 'faq'

export const useUIStore = defineStore('ui', () => {
  const layout = useSidebarLayout()
  const theme = useTheme()

  /* ---------------- 全局设置模态 ---------------- */
  // 复用 useSidebarLayout 的 settingsVisible —— 主布局用它承载模态壳

  /* ---------------- 知识库编辑模态 ---------------- */
  const showKBEditorModal = ref(false)
  const kbEditorMode = ref<KbEditorMode>('create')
  const kbEditorType = ref<KbEditorType>('document')
  const currentKBId = ref<string | null>(null)
  const kbEditorInitialSection = ref<string | null>(null)
  /** 文件上传时随请求带上的标签 id */
  const selectedTagIds = ref<string[]>([])

  /* ---------------- 通用确认弹窗 ---------------- */
  const confirmDialogVisible = ref(false)
  const confirmDialogOptions = ref<{
    title: string
    content: string
    confirmButtonText?: string
    cancelButtonText?: string
    onConfirm?: () => void | Promise<void>
  } | null>(null)

  /* ---------------- 主题 ---------------- */
  // useTheme 里的 themeMode / effectiveTheme 是模块级共享 ref —— 直接转发，
  // 设置页改主题时这里同步变化，不需要再 watch 一遍。
  const themeMode = theme.themeMode
  const effectiveTheme = theme.effectiveTheme

  /* ---------------- 动作 ---------------- */

  function openSettings(section?: string, subSection?: string): void {
    layout.openSettings(section)
    void subSection
  }

  function closeSettings(): void {
    layout.closeSettings()
  }

  function toggleSettings(): void {
    if (layout.settingsVisible.value) layout.closeSettings()
    else layout.openSettings()
  }

  function openCreateKB(type: KbEditorType = 'document', initialSection?: string): void {
    currentKBId.value = null
    kbEditorMode.value = 'create'
    kbEditorType.value = type
    kbEditorInitialSection.value = initialSection ?? null
    showKBEditorModal.value = true
  }

  function openEditKB(kbId: string, initialSection?: string): void {
    currentKBId.value = kbId
    kbEditorMode.value = 'edit'
    kbEditorType.value = 'document'
    kbEditorInitialSection.value = initialSection ?? null
    showKBEditorModal.value = true
  }

  /** openEditKB 的别名（语义更清楚） */
  function openKBSettings(kbId: string, initialSection?: string): void {
    openEditKB(kbId, initialSection)
  }

  function closeKBEditor(): void {
    showKBEditorModal.value = false
    currentKBId.value = null
    kbEditorInitialSection.value = null
  }

  function toggleSelectedTagId(tagId: string): void {
    const index = selectedTagIds.value.indexOf(tagId)
    if (index >= 0) selectedTagIds.value.splice(index, 1)
    else selectedTagIds.value.push(tagId)
  }

  function clearSelectedTagIds(): void {
    selectedTagIds.value = []
  }

  function setThemeMode(mode: ThemeMode): boolean {
    const ok = theme.setTheme(mode)
    if (ok) themeMode.value = mode
    return ok
  }

  function openConfirm(options: {
    title: string
    content: string
    confirmButtonText?: string
    cancelButtonText?: string
    onConfirm?: () => void | Promise<void>
  }): void {
    confirmDialogOptions.value = options
    confirmDialogVisible.value = true
  }

  function closeConfirm(): void {
    confirmDialogVisible.value = false
    confirmDialogOptions.value = null
  }

  return {
    /* 侧栏（转发自 useSidebarLayout，单一数据源） */
    sidebarCollapsed: layout.sidebarCollapsed,
    sidebarWidth: layout.sidebarWidth,
    sidebarResizing: layout.sidebarResizing,
    sidebarDisplayWidth: layout.sidebarDisplayWidth,
    toggleSidebar: layout.toggleSidebar,
    collapseSidebar: layout.collapseSidebar,
    expandSidebar: layout.expandSidebar,
    resizeSidebar: layout.resizeSidebar,

    /* 全局设置模态 */
    showSettingsModal: layout.settingsVisible,
    settingsSection: layout.settingsSection,
    openSettings,
    closeSettings,
    toggleSettings,

    /* 知识库编辑模态 */
    showKBEditorModal,
    kbEditorMode,
    kbEditorType,
    currentKBId,
    kbEditorInitialSection,
    selectedTagIds,
    openCreateKB,
    openEditKB,
    openKBSettings,
    closeKBEditor,
    toggleSelectedTagId,
    clearSelectedTagIds,

    /* 确认弹窗 */
    confirmDialogVisible,
    confirmDialogOptions,
    openConfirm,
    closeConfirm,

    /* 主题 */
    themeMode,
    effectiveTheme,
    setThemeMode,
  }
})
