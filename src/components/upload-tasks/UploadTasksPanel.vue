<template>
  <Transition name="upload-tasks-panel">
    <section
      v-if="visible && items.length > 0"
      class="upload-tasks-panel"
      role="region"
      aria-label="上传进度"
      @mouseenter="hovering = true"
      @mouseleave="hovering = false"
    >
      <header class="panel-header">
        <span class="panel-badge" :class="`is-${badge.tone}`" aria-hidden="true">
          <ProgressRing v-if="badge.ring !== null" class="panel-badge-ring" :value="badge.ring" :size="36" :stroke="2.5" />
          <t-icon v-else :name="badge.icon" />
        </span>
        <div class="panel-heading">
          <div class="panel-title" aria-live="polite">{{ headline }}</div>
          <div class="panel-subtitle" :title="subline">{{ subline }}</div>
        </div>
        <div class="panel-header-actions">
          <t-button
            variant="text"
            shape="square"
            size="small"
            :aria-label="collapsed ? '展开' : '收起'"
            :aria-expanded="!collapsed"
            @click="collapsed = !collapsed"
          >
            <template #icon><t-icon :name="collapsed ? 'chevron-up' : 'chevron-down'" /></template>
          </t-button>
          <t-popconfirm
            v-if="isUploading"
            theme="warning"
            attach="body"
            placement="top-right"
            content="还有文件正在上传，确定要关闭面板吗？上传会继续在后台进行。"
            :confirm-btn="{ content: '隐藏面板', theme: 'danger' }"
            :cancel-btn="{ content: '继续上传' }"
            @confirm="dismiss"
          >
            <t-button variant="text" shape="square" size="small" aria-label="关闭">
              <template #icon><t-icon name="close" /></template>
            </t-button>
          </t-popconfirm>
          <t-button
            v-else
            variant="text"
            shape="square"
            size="small"
            aria-label="关闭"
            @click="dismiss"
          >
            <template #icon><t-icon name="close" /></template>
          </t-button>
        </div>
      </header>

      <div class="panel-progress">
        <div
          class="panel-bar"
          role="progressbar"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="overallPercent"
        >
          <span class="bar-segment is-ready" :style="{ width: percent(summary.bar.ready) }" />
          <span class="bar-segment is-active" :style="{ width: percent(summary.bar.active) }" />
          <span class="bar-segment is-failed" :style="{ width: percent(summary.bar.failed) }" />
          <span class="bar-segment is-duplicate" :style="{ width: percent(summary.bar.duplicate) }" />
        </div>
        <ul v-if="!collapsed && legend.length > 0" class="panel-legend">
          <li v-for="entry in legend" :key="entry.key" :class="`is-${entry.key}`">
            <i aria-hidden="true" />{{ entry.label }}<b>{{ entry.count }}</b>
          </li>
        </ul>
      </div>

      <div v-if="!collapsed" class="panel-body">
        <p v-if="hint" class="panel-hint" :class="`is-${summary.stage}`">
          <t-icon :name="hint.icon" />
          <span>{{ hint.text }}</span>
        </p>

        <div v-if="issueCount > 0 && items.length > 1" class="panel-filter" role="tablist">
          <button
            type="button"
            role="tab"
            :aria-selected="filter === 'all'"
            :class="{ 'is-active': filter === 'all' }"
            @click="filter = 'all'"
          >
            全部<span>{{ items.length }}</span>
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="filter === 'issues'"
            :class="{ 'is-active': filter === 'issues' }"
            @click="filter = 'issues'"
          >
            有问题<span class="is-issue">{{ issueCount }}</span>
          </button>
        </div>

        <div class="panel-list">
          <UploadTaskRow
            v-for="item in visibleItems"
            :key="item.id"
            :item="item"
            @cancel="store.cancel"
            @retry="store.retry"
            @open="openItem"
          />
        </div>

        <footer v-if="isUploading || summary.retryable > 0" class="panel-footer">
          <t-button v-if="isUploading" variant="text" size="small" @click="cancelAll">
            全部取消
          </t-button>
          <t-button
            v-if="summary.retryable > 0"
            class="panel-footer-retry"
            theme="primary"
            variant="text"
            size="small"
            @click="retryFailed"
          >
            <template #icon><t-icon name="refresh" /></template>
            重试失败项（{{ summary.retryable }}）
          </t-button>
        </footer>
      </div>
    </section>
  </Transition>
</template>

<script setup lang="ts">
/**
 * 全局上传进度面板
 * ---------------------------------------------------------------
 * 照抄 WeKnora `src/components/upload-tasks/UploadTasksPanel.vue` 的结构
 * （头部徽标 + 总体进度条 + 图例 + 分组列表 + 底部操作）。
 *
 * ⚠️ **和 WeKnora 的差异**：
 *   1. 数据源是 smartqa 的 `useUploadTasksStore()`（不是 WeKnora 的 uploadTasksState）；
 *   2. **自己管可见性**：WeKnora 由父组件传 `visible`，这里直接看 store 里有没有任务 ——
 *      这样面板放在任何一个页面都能用，不需要父组件接一根线。
 *   3. 「打开文档」事件通过 `open` 抛出（由页面决定跳哪儿）。
 */
import { computed, ref } from 'vue'
import { useUploadTasksStore, type UploadTaskItem } from '@/stores/uploadTasks'
import ProgressRing from './ProgressRing.vue'
import UploadTaskRow from './UploadTaskRow.vue'

const emit = defineEmits<{ (e: 'open', item: UploadTaskItem): void }>()

const store = useUploadTasksStore()

const collapsed = ref(false)
const hovering = ref(false)
const filter = ref<'all' | 'issues'>('all')

/** 面板可见：store 里有任务 */
const visible = computed(() => store.tasks.length > 0)

const items = computed(() => store.tasks)

/** 进行中的任务（上传中 / 排队中 / 准备中） */
const isUploading = computed(
  () => items.value.some((t) => t.status === 'pending' || t.status === 'running'),
)

/** 有问题的任务（失败 / 取消） */
const issueCount = computed(
  () => items.value.filter((t) => t.status === 'failed' || t.status === 'canceled').length,
)

/** 过滤后要显示的任务 */
const visibleItems = computed(() => {
  if (filter.value === 'issues') {
    return items.value.filter((t) => t.status === 'failed' || t.status === 'canceled')
  }
  return items.value
})

/** 总体统计 */
const summary = computed(() => {
  const list = items.value
  const ready = list.filter((t) => t.status === 'success' && !t.duplicated).length
  const duplicate = list.filter((t) => t.status === 'success' && t.duplicated).length
  const failed = list.filter((t) => t.status === 'failed').length
  const active = list.filter((t) => t.status === 'pending' || t.status === 'running').length
  const total = list.length || 1

  // 进行中任务的进度按比例折算到「进行中」这一段
  const activeProgress = list
    .filter((t) => t.status === 'running')
    .reduce((sum, t) => sum + t.progress, 0)

  return {
    ready,
    duplicate,
    failed,
    active,
    retryable: list.filter((t) => t.status === 'failed' || t.status === 'canceled').length,
    stage: active > 0 ? 'active' : failed > 0 ? 'failed' : 'ready',
    bar: {
      ready: ready / total,
      active: (active / total) * (1 - activeProgress / total),
      failed: failed / total,
      duplicate: duplicate / total,
    },
  }
})

/** 总体百分比（用于进度条的无障碍属性） */
const overallPercent = computed(() => {
  const list = items.value
  if (!list.length) return 0
  const sum = list.reduce((acc, t) => {
    if (t.status === 'success') return acc + 1
    if (t.status === 'failed' || t.status === 'canceled') return acc + 1
    return acc + t.progress
  }, 0)
  return Math.round((sum / list.length) * 100)
})

/** 图例 */
const legend = computed(() => {
  const entries: Array<{ key: string; label: string; count: number }> = []
  if (summary.value.active > 0) entries.push({ key: 'active', label: '进行中', count: summary.value.active })
  if (summary.value.ready > 0) entries.push({ key: 'ready', label: '已完成', count: summary.value.ready })
  if (summary.value.duplicate > 0) entries.push({ key: 'duplicate', label: '秒传', count: summary.value.duplicate })
  if (summary.value.failed > 0) entries.push({ key: 'failed', label: '失败', count: summary.value.failed })
  return entries
})

/** 头部徽标 */
const badge = computed(() => {
  if (summary.value.failed > 0) return { tone: 'failed', icon: 'error-circle-filled', ring: null as number | null }
  if (summary.value.active > 0) {
    const ring = items.value.filter((t) => t.status === 'running').reduce((max, t) => Math.max(max, t.progress), 0)
    return { tone: 'active', icon: 'upload', ring }
  }
  if (summary.value.duplicate > 0 && summary.value.ready === 0) {
    return { tone: 'duplicate', icon: 'info-circle-filled', ring: null as number | null }
  }
  return { tone: 'ready', icon: 'check-circle-filled', ring: null as number | null }
})

/** 头部标题 */
const headline = computed(() => {
  if (summary.value.failed > 0) return `${summary.value.failed} 个文件上传失败`
  if (summary.value.active > 0) return `正在上传 ${summary.value.active} 个文件`
  if (summary.value.duplicate > 0 && summary.value.ready === 0) return '全部秒传完成'
  return '上传完成'
})

/** 头部副标题 */
const subline = computed(() => {
  const total = items.value.length
  if (summary.value.active > 0) return `共 ${total} 个文件 · 已完成 ${summary.value.ready + summary.value.duplicate} 个`
  return `共 ${total} 个文件`
})

/** 提示条 */
const hint = computed(() => {
  if (summary.value.failed > 0) {
    return { icon: 'info-circle', text: '失败的文件可以重试；重试会走断点续传，只补传缺失的分片。' }
  }
  if (summary.value.active > 0) {
    return { icon: 'info-circle', text: '上传在后台进行，切换页面不会中断。' }
  }
  if (summary.value.duplicate > 0) {
    return { icon: 'info-circle', text: '秒传：内容已存在于知识库，没有上传任何字节。' }
  }
  return null
})

function percent(value: number): string {
  return `${Math.max(0, Math.min(100, value * 100))}%`
}

/** 隐藏面板（不取消任务） */
function dismiss(): void {
  collapsed.value = true
  filter.value = 'all'
}

/** 取消全部进行中的任务 */
function cancelAll(): void {
  items.value
    .filter((t) => t.status === 'pending' || t.status === 'running')
    .forEach((t) => store.cancel(t.id))
}

/** 重试全部失败 / 取消的任务 */
function retryFailed(): void {
  items.value
    .filter((t) => t.status === 'failed' || t.status === 'canceled')
    .forEach((t) => store.retry(t.id))
}

/** 打开已完成的文档 */
function openItem(item: UploadTaskItem): void {
  emit('open', item)
}
</script>

<style scoped lang="less">
.upload-tasks-panel {
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: var(--z-drawer, 2500);
  width: 340px;
  max-width: calc(100vw - 32px);
  max-height: 60vh;
  display: flex;
  flex-direction: column;
  background: var(--td-bg-color-container);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-lg);
  box-shadow: var(--td-shadow-3);
  overflow: hidden;
}

.panel-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 10px 10px 12px;
  border-bottom: 1px solid var(--td-component-stroke);
}

.panel-badge {
  position: relative;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: 50%;
  background: var(--td-bg-color-secondarycontainer);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-xl);

  &.is-active { color: var(--td-brand-color); }
  &.is-ready { color: var(--td-success-color); }
  &.is-failed { color: var(--td-error-color); }
  &.is-duplicate { color: var(--td-warning-color); }
}

.panel-badge-ring {
  position: absolute;
  inset: 0;
}

.panel-heading {
  flex: 1;
  min-width: 0;
}

.panel-title {
  color: var(--td-text-color-primary);
  font-size: var(--app-text-base);
  font-weight: 600;
  line-height: 20px;
}

.panel-subtitle {
  margin-top: 2px;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 16px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.panel-header-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.panel-progress {
  padding: 10px 12px 8px;
}

.panel-bar {
  display: flex;
  height: 4px;
  border-radius: 2px;
  overflow: hidden;
  background: var(--td-bg-color-secondarycontainer);
}

.bar-segment {
  height: 100%;
  transition: width var(--app-motion-base) ease;

  &.is-ready { background: var(--td-success-color); }
  &.is-active { background: var(--td-brand-color); }
  &.is-failed { background: var(--td-error-color); }
  &.is-duplicate { background: var(--td-warning-color); }
}

.panel-legend {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-xs);

  li { display: inline-flex; align-items: center; gap: 4px; }
  i { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
  b { font-weight: 600; font-variant-numeric: tabular-nums; }

  .is-active { color: var(--td-brand-color); }
  .is-ready { color: var(--td-success-color); }
  .is-failed { color: var(--td-error-color); }
  .is-duplicate { color: var(--td-warning-color); }
}

.panel-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 8px 8px;
}

.panel-hint {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin: 0 4px 8px;
  padding: 6px 8px;
  border-radius: var(--app-radius-sm);
  background: var(--td-bg-color-secondarycontainer);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-xs);
  line-height: 16px;

  &.is-failed { color: var(--td-error-color); }
}

.panel-filter {
  display: flex;
  gap: 2px;
  margin: 0 4px 8px;
  padding: 2px;
  border-radius: var(--app-radius-sm);
  background: var(--td-bg-color-secondarycontainer);

  button {
    flex: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    height: 26px;
    border: 0;
    border-radius: var(--app-radius-xs);
    background: transparent;
    color: var(--td-text-color-secondary);
    font-family: var(--app-font-family);
    font-size: var(--app-text-sm);
    cursor: pointer;

    &.is-active {
      background: var(--td-bg-color-container);
      color: var(--td-text-color-primary);
      font-weight: 500;
    }

    span { font-variant-numeric: tabular-nums; }
    .is-issue { color: var(--td-error-color); }
  }
}

.panel-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.panel-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 8px;
  padding: 8px 4px 0;
  border-top: 1px solid var(--td-component-stroke);
}

.upload-tasks-panel-enter-active,
.upload-tasks-panel-leave-active {
  transition: opacity var(--app-motion-base) ease, transform var(--app-motion-base) ease;
}

.upload-tasks-panel-enter-from,
.upload-tasks-panel-leave-to {
  opacity: 0;
  transform: translateY(8px);
}
</style>
