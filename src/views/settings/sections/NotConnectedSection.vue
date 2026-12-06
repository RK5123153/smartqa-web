<template>
  <div class="settings-section">
    <div class="section-header">
      <h2>{{ item?.label ?? '功能未接入' }}</h2>
      <p class="section-description">该分区在 WeKnora 中是独立功能模块，当前后端没有对应能力。</p>
    </div>

    <div class="not-connected">
      <div class="not-connected__icon">
        <t-icon name="lock-on" size="26px" />
      </div>
      <div class="not-connected__title">后端未接入</div>
      <p class="not-connected__desc">
        {{ item?.reason ?? '当前后端没有提供该能力的接口，因此暂时无法使用。' }}
      </p>
      <t-tag theme="warning" variant="light" size="small">未接入</t-tag>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 「后端未接入」分区说明页
 * ---------------------------------------------------------------
 * 分区在导航里保留（对齐 WeKnora 菜单结构），但后端没有对应能力，
 * 这里明确说明状态与原因，而不是渲染一个坏掉的空壳。
 */
import type { SettingsNavItem } from '../settingsConfig'

defineProps<{
  item?: SettingsNavItem
}>()
</script>
