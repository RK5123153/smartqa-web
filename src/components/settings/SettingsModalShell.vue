<template>
  <t-dialog
    :visible="visible"
    :footer="false"
    :header="false"
    :close-btn="false"
    :width="dialogWidth"
    top="5vh"
    attach="body"
    destroy-on-close
    :close-on-esc="true"
    class="settings-modal-shell-dialog"
    @close="emit('close')"
  >
    <div class="settings-modal" role="dialog" aria-modal="true" :aria-label="title">
      <div v-if="loading" class="editor-initializing" role="status" aria-label="加载中">
        <t-loading size="medium" text="加载中" />
      </div>

      <button class="close-btn" type="button" aria-label="关闭" @click="emit('close')">
        <t-icon name="close" size="20px" />
      </button>

      <div class="settings-container">
        <aside class="settings-sidebar">
          <div class="sidebar-header">
            <h2 class="sidebar-title">{{ title }}</h2>
            <slot name="sidebar-header-extra" />
          </div>
          <nav class="settings-nav">
            <slot name="nav">
              <template v-for="group in navGroups" :key="group.key">
                <div class="nav-group-title">{{ group.label }}</div>
                <div
                  v-for="item in group.items"
                  :key="item.key"
                  :class="['nav-item', { active: modelValue === item.key }]"
                  @click="emit('update:modelValue', item.key)"
                >
                  <slot name="nav-icon" :item="item" :active="modelValue === item.key">
                    <t-icon :name="item.icon" class="nav-icon" />
                  </slot>
                  <span class="nav-label">{{ item.label }}</span>
                  <span v-if="showBadge(item)" :class="['nav-badge', item.badgeClass]">{{ item.badge }}</span>
                </div>
              </template>
            </slot>
          </nav>
        </aside>

        <div class="settings-content">
          <div class="settings-body">
            <slot />
          </div>
          <div v-if="$slots.footer || $slots['footer-note']" class="settings-footer">
            <slot name="footer-note" />
            <div class="settings-footer-actions">
              <slot name="footer" />
            </div>
          </div>
        </div>
      </div>
    </div>
  </t-dialog>
</template>

<script setup lang="ts">
/**
 * 全屏「设置类」弹窗壳：遮罩 + 1080×780 面板 + 左侧分组导航 + 右侧内容 + 可选底栏。
 *
 * 内部结构与 WeKnora 的 SettingsModalShell.vue 保持一致；外层用 TDesign 的
 * `t-dialog` 承载（:header="false" :footer="false" :close-btn="false"），好处是
 * Esc 关闭、焦点陷阱、遮罩点击由组件库统一处理。
 *
 * 关闭行为（Esc / 遮罩 / 未保存守卫）由消费方决定，本组件只发出 `close`。
 * 样式为非 scoped、以 `.settings-modal-shell-dialog` 为根前缀，这样通过 nav 插槽
 * 自定义导航的消费方也能复用 .nav-item / .nav-icon 等基础样式。
 */

export interface SettingsModalNavItem {
  key: string
  label: string
  icon?: string
  badge?: number | string | null
  /** 额外的徽标 class，例如 'nav-badge-count' */
  badgeClass?: string
  /** 徽标为 0 时是否仍显示 */
  showZeroBadge?: boolean
  [extra: string]: unknown
}

export interface SettingsModalNavGroup {
  key: string
  label: string
  items: SettingsModalNavItem[]
}

withDefaults(
  defineProps<{
    visible: boolean
    title: string
    /** 当前分区 key（v-model） */
    modelValue?: string
    navGroups?: SettingsModalNavGroup[]
    loading?: boolean
    /** 面板宽度，默认 1080px */
    dialogWidth?: string
  }>(),
  {
    modelValue: '',
    navGroups: () => [],
    loading: false,
    dialogWidth: '1080px',
  },
)

const emit = defineEmits<{
  (e: 'update:modelValue', key: string): void
  (e: 'close'): void
}>()

function showBadge(item: SettingsModalNavItem): boolean {
  if (item.badge == null || item.badge === '') return false
  if (typeof item.badge === 'number' && item.badge <= 0) return !!item.showZeroBadge
  return true
}
</script>

<style lang="less">
/* t-dialog 外壳去掉默认内边距，让面板内容贴满 */
.settings-modal-shell-dialog {
  .t-dialog__body {
    padding: 0;
  }

  .t-dialog {
    border-radius: var(--app-radius-xl);
    overflow: hidden;
    box-shadow: var(--td-shadow-3);
  }
}

.settings-modal {
  position: relative;
  width: 100%;
  height: 780px;
  max-height: calc(100vh - 40px);
  background: var(--td-bg-color-container);
  border-radius: var(--app-radius-xl);
  box-shadow: var(--td-shadow-3);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.editor-initializing {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--td-bg-color-container);
}

.close-btn {
  position: absolute;
  top: 16px;
  right: 16px;
  width: 32px;
  height: 32px;
  border: none;
  background: transparent;
  border-radius: var(--app-radius-sm);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--td-text-color-secondary);
  transition: background var(--app-motion-base) ease, color var(--app-motion-base) ease;
  z-index: 10;

  &:hover {
    background: var(--td-bg-color-container-hover);
    color: var(--td-text-color-primary);
  }
}

.settings-container {
  display: flex;
  height: 100%;
  width: 100%;
  overflow: hidden;
}

.settings-sidebar {
  width: 208px;
  background-color: var(--td-bg-color-settings-modal);
  border-right: 1px solid var(--td-component-stroke);
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.sidebar-header {
  padding: 16px 14px 12px;
  border-bottom: 1px solid var(--td-component-stroke);
  flex-shrink: 0;
}

.sidebar-title {
  margin: 0;
  font-size: var(--app-text-xl);
  font-weight: 600;
  color: var(--td-text-color-primary);
}

.settings-nav {
  flex: 1;
  padding: 8px 8px 12px;
  overflow-y: auto;
  min-height: 0;

  &::-webkit-scrollbar {
    width: 6px;
  }

  &::-webkit-scrollbar-track {
    background: var(--td-bg-color-secondarycontainer);
  }

  &::-webkit-scrollbar-thumb {
    background: var(--td-gray-color-5);
    border-radius: 3px;
  }

  &::-webkit-scrollbar-thumb:hover {
    background: var(--td-gray-color-6);
  }
}

.nav-group-title {
  padding: 8px 14px 2px;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-sm);
  font-weight: 600;
  letter-spacing: 0.02em;
}

.settings-nav > .nav-group-title:first-child {
  padding-top: 2px;
}

.nav-item {
  display: flex;
  align-items: center;
  padding: 6px 12px;
  margin-bottom: 2px;
  border-radius: var(--app-radius-sm);
  cursor: pointer;
  transition: background-color var(--app-motion-base) ease, color var(--app-motion-base) ease;
  font-size: var(--app-text-base);
  color: var(--td-text-color-primary);
  user-select: none;

  &:hover {
    background-color: var(--td-bg-color-container-hover);
    color: var(--td-text-color-primary);
  }

  &.active {
    background-color: var(--td-bg-color-secondarycontainer);
    color: var(--td-brand-color);
    font-weight: 500;
  }
}

.nav-icon {
  margin-right: 9px;
  font-size: var(--app-text-xl);
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: inherit;
}

.nav-label {
  flex: 1;
}

.nav-badge {
  flex-shrink: 0;
  margin-left: 2px;
  padding: 0 6px;
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-secondarycontainer);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-xs);
  line-height: 16px;
  font-weight: 500;
  text-align: center;

  &.nav-badge-count {
    min-width: 20px;
  }
}

.settings-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background-color: var(--td-bg-color-container);
}

.settings-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow-y: auto;

  &::-webkit-scrollbar {
    width: 6px;
  }

  &::-webkit-scrollbar-track {
    background: var(--td-bg-color-container);
  }

  &::-webkit-scrollbar-thumb {
    background: var(--td-gray-color-5);
    border-radius: 3px;
  }

  &::-webkit-scrollbar-thumb:hover {
    background: var(--td-gray-color-6);
  }
}

.settings-footer {
  padding: 12px 40px;
  border-top: 1px solid var(--td-component-stroke);
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 16px;
  flex-shrink: 0;
  background-color: var(--td-bg-color-container);
}

.settings-footer-actions {
  display: flex;
  gap: 12px;
  flex-shrink: 0;
}
</style>
