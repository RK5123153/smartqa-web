<template>
  <div class="resource-toolbar" :class="{ 'resource-toolbar-compact': hideScopes }">
    <div v-if="!hideScopes" class="scope-filters">
      <div class="category-tabs" role="group" aria-label="知识库范围">
        <button v-for="item in scopes" :key="item.value" type="button"
          :aria-pressed="modelValue === item.value" @click="$emit('update:modelValue', item.value)">
          {{ item.label }}
          <span v-if="item.count !== undefined" class="scope-count">{{ item.count }}</span>
        </button>
      </div>
    </div>
    <t-input :model-value="query" class="search-input" placeholder="搜索知识库"
      aria-label="搜索知识库" clearable @update:model-value="(value: unknown) => $emit('update:query', String(value ?? ''))">
      <template #prefix-icon><t-icon name="search" size="16px" /></template>
    </t-input>
  </div>
</template>

<script setup lang="ts">
/**
 * 列表页工具条 —— 范围切换（全部 / 我的 / 收藏）+ 搜索框
 * ---------------------------------------------------------------
 * 照抄 WeKnora `src/components/ResourceListToolbar.vue`：
 *   - 左边是分段切换（`scope-filters`），右边是搜索框
 *   - 搜索框 `margin-left: auto` 靠右
 *
 * ⚠️ **和 WeKnora 的差异**：WeKnora 右边还有一个「空间下拉框」（组织筛选），
 *    本项目后端没有「空间 / 组织」概念（知识库只有启用 / 停用），所以去掉了。
 *    搜索框的 v-model 走 `update:query` 事件，不用 v-model（父组件决定何时过滤）。
 */
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    /** 当前范围 */
    modelValue: string
    /** 搜索关键字 */
    query: string
    /** 隐藏范围切换（只留搜索框） */
    hideScopes?: boolean
    countAll?: number
    countMine?: number
    countFavorites?: number
    countRecents?: number
  }>(),
  { hideScopes: false },
)

defineEmits<{
  'update:modelValue': [value: string]
  'update:query': [value: string]
}>()

/** 范围切换项 */
const scopes = computed(() => [
  { value: 'all', label: '全部', count: props.countAll },
  { value: 'favorites', label: '收藏', count: props.countFavorites },
  { value: 'recents', label: '最近', count: props.countRecents },
])
</script>

<style scoped lang="less">
.resource-toolbar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--app-space-3);
  padding-bottom: var(--app-space-3);
  border-bottom: 1px solid var(--td-component-stroke);
}
.scope-filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--app-space-3);
  min-width: 0;
}
// 分段切换：与右侧 32px 的搜索框同高
.category-tabs {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border-radius: var(--app-radius-sm);
  background: var(--td-bg-color-secondarycontainer);

  button {
    display: inline-flex;
    align-items: center;
    height: 26px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--app-radius-xs);
    background: transparent;
    color: var(--td-text-color-secondary);
    font-family: var(--app-font-family);
    font-size: var(--app-text-md);
    cursor: pointer;
    transition: background-color var(--app-motion-fast) ease, color var(--app-motion-fast) ease;

    &[aria-pressed='true'] {
      background: var(--td-bg-color-container);
      color: var(--td-text-color-primary);
      font-weight: 500;
    }

    &:focus-visible { outline: 2px solid var(--td-brand-color); outline-offset: 1px; }
  }
}
.scope-count {
  margin-left: 5px;
  font-size: var(--app-text-xs);
  font-variant-numeric: tabular-nums;
}
.search-input {
  width: 260px;
  max-width: 100%;
  margin-left: auto;

  :deep(.t-input) { border-radius: var(--app-radius-sm); }
}
.resource-toolbar-compact {
  max-width: 100%;
  padding-bottom: 0;
  border-bottom: 0;
}
@media (max-width: 720px) {
  .search-input { width: 100%; }
}
</style>
