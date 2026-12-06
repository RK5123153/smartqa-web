<template>
  <span class="resource-icon" aria-hidden="true">
    <t-icon :name="iconName" :size="`${size}px`" />
  </span>
</template>

<script setup lang="ts">
/**
 * 资源类型图标
 * ---------------------------------------------------------------
 * ⚠️ **为什么不用 WeKnora 的 `assets/img/*.svg`**：那些是位图遮罩资源，
 *    本项目没有对应文件（也不该从原项目搬图），统一改用 TDesign 图标字体
 *    （`public/tdesign-icons/0.4.1/fonts/index.js`，2347 个图标，离线可用）。
 *
 * 用法：`<ResourceIcon type="knowledge" :size="24" />`
 */
import { computed } from 'vue'

export type ResourceIconType =
  | 'knowledge'
  | 'agent'
  | 'artifact'
  | 'organization'
  | 'toolbox'
  | 'automation'
  | 'assistant'

const props = withDefaults(
  defineProps<{
    type: ResourceIconType
    size?: number
  }>(),
  { size: 20 },
)

/** 类型 → TDesign 图标名 */
const ICON_MAP: Record<ResourceIconType, string> = {
  knowledge: 'book',
  agent: 'robot',
  artifact: 'file-paste',
  organization: 'usergroup',
  toolbox: 'tools',
  automation: 'system-application',
  assistant: 'chat-bubble',
}

const iconName = computed(() => ICON_MAP[props.type] ?? 'file')
</script>

<style scoped>
.resource-icon {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  vertical-align: middle;
  color: inherit;
}
</style>
