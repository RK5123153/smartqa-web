<template>
  <div class="placeholder-page">
    <EmptyState :title="title" :description="description" :icon="icon">
      <t-tag theme="warning" variant="light" size="small">未接入</t-tag>
    </EmptyState>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import EmptyState from './EmptyState.vue'

/**
 * 尚未接入功能的统一占位页（Agent / 产物库 / 自动化 / 工具箱 / 组织）。
 * 标题与描述来自路由 meta；对应页面由 qa 成员实现后，路由会自动切换到真实组件
 * （见 src/router/index.ts 的 lazyWithFallback）。
 */
const route = useRoute()

const title = computed(() => (route.meta.placeholderTitle as string) || '功能开发中')
const description = computed(
  () => (route.meta.placeholderDesc as string) || '该模块正在建设中，敬请期待。',
)
const icon = computed(() => (route.meta.placeholderIcon as string) || 'tools')
</script>

<style lang="less" scoped>
.placeholder-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: var(--td-bg-color-page);
}
</style>
