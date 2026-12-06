<template>
  <time v-if="label" class="conversation-time" :datetime="datetime">{{ label }}</time>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  /** 后端时间戳："yyyy-MM-dd HH:mm:ss"（也兼容 ISO 串） */
  value?: string | null
}>()

/** 把后端时间串解析成 Date（ Safari 对 "yyyy-MM-dd HH:mm:ss" 不认，要补成 ISO 形态） */
function parseTime(raw?: string | null): Date | null {
  if (!raw) return null
  const text = raw.trim()
  if (!text) return null
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text)
    ? text.replace(' ', 'T')
    : text
  const d = new Date(normalized)
  return Number.isNaN(d.getTime()) ? null : d
}

const model = computed(() => {
  const date = parseTime(props.value)
  if (!date) return null

  const pad = (n: number) => String(n).padStart(2, '0')
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`
  const month = date.getMonth() + 1
  const day = date.getDate()

  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  const diffDays = Math.round((startOfToday - startOfDate) / 86400000)

  if (diffDays === 0) return { kind: 'today' as const, time, datetime: date.toISOString() }
  if (diffDays === 1) return { kind: 'yesterday' as const, time, datetime: date.toISOString() }
  if (date.getFullYear() === now.getFullYear()) {
    return { kind: 'thisYear' as const, month, day, time, datetime: date.toISOString() }
  }
  return {
    kind: 'otherYear' as const,
    year: date.getFullYear(),
    month,
    day,
    time,
    datetime: date.toISOString(),
  }
})

const datetime = computed(() => model.value?.datetime ?? '')

const label = computed(() => {
  const m = model.value
  if (!m) return ''
  if (m.kind === 'today') return `今天 ${m.time}`
  if (m.kind === 'yesterday') return `昨天 ${m.time}`
  if (m.kind === 'thisYear') return `${m.month}月${m.day}日 ${m.time}`
  return `${m.year}年${m.month}月${m.day}日 ${m.time}`
})
</script>

<style scoped>
.conversation-time {
  display: block;
  width: 100%;
  padding: 4px 0 8px;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-sm);
  font-variant-numeric: tabular-nums;
  line-height: 20px;
  text-align: center;
  user-select: none;
}
</style>
