<template>
  <main class="placeholder-resource-page">
    <!-- 页头标题行 -->
    <header class="placeholder-header">
      <div class="placeholder-title-row">
        <h2>
          <t-icon :name="icon" size="24px" />
          <span>{{ title }}</span>
        </h2>
        <div class="placeholder-header-actions">
          <slot name="actions" />
        </div>
      </div>
      <p class="placeholder-subtitle">{{ subtitle }}</p>
    </header>

    <!-- 工具条 -->
    <div class="placeholder-toolbar">
      <slot name="toolbar" />
    </div>

    <!-- 内容区（空状态） -->
    <div class="placeholder-main">
      <EmptyState :title="emptyTitle" :description="emptyDescription" :icon="emptyIcon">
        <t-tag theme="warning" variant="light" size="small">未接入</t-tag>
      </EmptyState>
    </div>
  </main>
</template>

<script setup lang="ts">
/**
 * 「尚未接入后端」页面的统一骨架
 * ---------------------------------------------------------------
 * 复刻 WeKnora 对应列表页的版式：页头标题行 + 工具条 + 内容区。
 * 工具条里的控件一律 **disabled** —— 后端没有对应能力，
 * 摆一个能点但没反应的按钮比不摆更糟。
 *
 * 空状态文案统一由 `emptyTitle` / `emptyDescription` 提供，
 * 保证 5 个占位页的措辞一致。
 */
import EmptyState from './EmptyState.vue'

withDefaults(
  defineProps<{
    /** 页面标题 */
    title: string
    /** 标题图标（TDesign 图标名） */
    icon: string
    /** 副标题 */
    subtitle?: string
    /** 空状态标题 —— 5 个占位页统一用同一句 */
    emptyTitle?: string
    /** 空状态描述 */
    emptyDescription?: string
    /** 空状态图标 */
    emptyIcon?: string
  }>(),
  {
    subtitle: '',
    emptyTitle: '该能力尚未接入后端',
    emptyDescription: 'smartqa-service 目前没有提供该模块的接口，页面仅保留 WeKnora 的版式结构。',
    emptyIcon: 'tools',
  },
)
</script>

<style lang="less" scoped>
.placeholder-resource-page {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: var(--app-space-5) var(--app-space-8) 0;
  background: var(--td-bg-color-page);
  color: var(--td-text-color-primary);
}

.placeholder-header {
  flex-shrink: 0;
  margin-bottom: var(--app-space-3);
}

.placeholder-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-4);

  h2 {
    display: flex;
    align-items: center;
    gap: var(--app-space-2);
    margin: 0;
    font-family: var(--app-font-family);
    font-size: var(--app-text-4xl);
    font-weight: 600;
    line-height: 32px;
  }
}

.placeholder-header-actions {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
}

.placeholder-subtitle {
  margin: var(--app-space-1) 0 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-base);
  line-height: 20px;
}

.placeholder-toolbar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  min-height: 44px;
  padding-bottom: var(--app-space-2);
  border-bottom: 1px solid var(--td-component-stroke);
}

.placeholder-main {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
}

@media (max-width: 720px) {
  .placeholder-resource-page {
    padding: var(--app-space-4) var(--app-space-4) 0;
  }
}
</style>

<!--
  插槽内容（工具条 / 页头操作）由调用方渲染，拿不到本组件的 scoped 样式，
  所以这里用一份非 scoped 的全局样式承载「页头按钮 / 筛选标签 / 搜索框」三类通用外观。
-->
<style lang="less">
.placeholder-action-btn {
  width: auto;
  min-height: 32px;
  padding: 0 var(--app-space-3);
  gap: var(--app-space-2);
  font-size: var(--app-text-md);
  color: var(--td-text-color-primary);
  background: var(--td-bg-color-container);
  box-shadow: none;

  &:hover:not(:disabled) {
    background: var(--td-bg-color-container-hover);
  }
}

.placeholder-search {
  flex-shrink: 0;
  width: 260px;

  .t-input {
    border-radius: var(--app-radius-sm);
  }
}

.placeholder-filter-tabs {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  overflow-x: auto;
  scrollbar-width: none;
}

.placeholder-filter-tab {
  position: relative;
  flex-shrink: 0;
  height: 32px;
  padding: 0 var(--app-space-3);
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--td-text-color-secondary);
  font: inherit;
  font-size: var(--app-text-base);
  cursor: not-allowed;
  opacity: 0.75;
}
</style>
