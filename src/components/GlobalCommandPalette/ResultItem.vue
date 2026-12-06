<template>
  <div
    class="cmdk-result-item"
    :class="{ 'is-selected': selected }"
    role="option"
    :aria-selected="selected"
    @click="emit('primary')"
    @mouseenter="emit('hover')"
  >
    <span class="cmdk-result-item__icon">
      <t-icon :name="iconName" size="16px" />
    </span>
    <span class="cmdk-result-item__body">
      <span class="cmdk-result-item__title">
        <slot name="title">{{ title }}</slot>
      </span>
      <span v-if="subtitle || $slots.subtitle" class="cmdk-result-item__subtitle">
        <slot name="subtitle">{{ subtitle }}</slot>
      </span>
    </span>
    <span v-if="shortcut" class="cmdk-result-item__shortcut">{{ shortcut }}</span>
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    title: string
    subtitle?: string
    iconName?: string
    shortcut?: string
    selected?: boolean
  }>(),
  { subtitle: '', iconName: 'chat', shortcut: '', selected: false },
)

const emit = defineEmits<{
  (e: 'primary'): void
  (e: 'hover'): void
}>()
</script>

<style lang="less" scoped>
.cmdk-result-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: var(--app-radius-sm);
  cursor: pointer;
  min-width: 0;

  &.is-selected {
    background: var(--td-bg-color-secondarycontainer);
  }
}

.cmdk-result-item__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  flex-shrink: 0;
  border-radius: var(--app-radius-xs);
  background: var(--td-bg-color-component);
  color: var(--td-text-color-secondary);
}

.cmdk-result-item__body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.cmdk-result-item__title {
  font-size: var(--app-text-base);
  color: var(--td-text-color-primary);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.cmdk-result-item__subtitle {
  font-size: var(--app-text-xs);
  color: var(--td-text-color-secondary);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.cmdk-result-item__shortcut {
  flex-shrink: 0;
  font-size: var(--app-text-xs);
  color: var(--td-text-color-placeholder);
}
</style>
