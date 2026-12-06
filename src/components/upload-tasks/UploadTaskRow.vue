<template>
  <div
    class="upload-task-row"
    :class="[`is-${phase}`, { 'is-openable': action === 'open' }]"
    @click="handleRowClick"
  >
    <span class="row-file-icon" aria-hidden="true">
      <t-icon :name="getFileIcon(item.fileName)" />
    </span>
    <span class="row-main">
      <span class="row-name" :title="item.fileName">
        <span class="row-name-text">{{ item.fileName }}</span>
      </span>
      <span class="row-meta" :title="reason || undefined">{{ meta }}</span>
    </span>
    <span class="row-end">
      <span class="row-status" :class="{ 'has-action': !!action }" aria-hidden="true">
        <ProgressRing v-if="phase === 'uploading'" :value="item.progress" :size="20" :stroke="2.5" />
        <t-icon v-else-if="phase === 'queued'" name="time" />
        <t-icon v-else-if="phase === 'preparing'" name="loading" class="row-spin" />
        <t-icon v-else-if="phase === 'done'" name="check-circle-filled" />
        <t-icon v-else-if="phase === 'failed'" name="error-circle-filled" />
        <t-icon v-else-if="phase === 'duplicated'" name="info-circle-filled" />
        <t-icon v-else name="minus-circle" />
      </span>
      <button
        v-if="action"
        type="button"
        class="row-action"
        :aria-label="actionMeta[action].label"
        :title="actionMeta[action].label"
        @click.stop="runAction"
      >
        <t-icon :name="actionMeta[action].icon" />
      </button>
    </span>
  </div>
</template>

<script setup lang="ts">
/**
 * 上传任务行
 * ---------------------------------------------------------------
 * 照抄 WeKnora `src/components/upload-tasks/UploadTaskRow.vue` 的结构
 * （图标 + 名称 + 阶段说明 + 右侧状态/操作），数据源换成
 * smartqa 的 `UploadTaskItem`（`stores/uploadTasks.ts`）。
 */
import { computed } from 'vue'
import { formatFileSize, getFileIcon } from '@/utils/fileFormat'
import type { UploadTaskItem } from '@/stores/uploadTasks'
import ProgressRing from './ProgressRing.vue'

const props = defineProps<{ item: UploadTaskItem }>()

const emit = defineEmits<{
  cancel: [id: string]
  retry: [id: string]
  open: [item: UploadTaskItem]
}>()

/**
 * 面板里显示的「阶段」。
 *
 * ⚠️ smartqa 的 `stage` 有 8 个取值，这里归并成 6 个视觉阶段：
 *    hashing / checking / merging → preparing（准备中）
 *    done 且 duplicated → duplicated（秒传）
 */
type Phase = 'queued' | 'preparing' | 'uploading' | 'done' | 'duplicated' | 'failed' | 'canceled'

const phase = computed<Phase>(() => {
  const item = props.item
  switch (item.stage) {
    case 'hashing':
    case 'checking':
    case 'merging':
      return 'preparing'
    case 'uploading':
      return 'uploading'
    case 'done':
      return item.duplicated ? 'duplicated' : 'done'
    case 'failed':
      return 'failed'
    case 'canceled':
      return 'canceled'
    case 'queued':
    default:
      return item.status === 'pending' ? 'queued' : 'queued'
  }
})

const bytes = (value: number) => formatFileSize(value) || '0 B'

type RowAction = 'cancel' | 'retry' | 'open'

const action = computed<RowAction | null>(() => {
  const { item } = props
  switch (phase.value) {
    case 'queued':
    case 'uploading':
    case 'preparing':
      return 'cancel'
    case 'failed':
    case 'canceled':
      return 'retry'
    case 'done':
    case 'duplicated':
      return item.mdStorageId ? 'open' : null
    default:
      return null
  }
})

const actionMeta: Record<RowAction, { icon: string; label: string }> = {
  cancel: { icon: 'close', label: '取消上传' },
  retry: { icon: 'refresh', label: '重试' },
  open: { icon: 'chevron-right', label: '查看文档' },
}

/** 失败原因 */
const reason = computed(() => (phase.value === 'failed' ? props.item.error || '' : ''))

const meta = computed(() => {
  const { item } = props
  switch (phase.value) {
    case 'queued':
      return `等待中 · ${bytes(item.fileSize)}`
    case 'preparing':
      if (item.stage === 'hashing') return `计算文件校验值 · ${bytes(item.fileSize)}`
      if (item.stage === 'checking') return '检查文件是否已存在…'
      return '正在合并分片…'
    case 'uploading':
      return item.totalChunks > 0
        ? `上传中 ${item.uploadedChunks}/${item.totalChunks} 片 · ${Math.round(item.progress * 100)}%`
        : `上传中 · ${Math.round(item.progress * 100)}%`
    case 'done':
      return `已完成 · ${bytes(item.fileSize)}`
    case 'duplicated':
      return '秒传完成（内容已存在，未上传任何字节）'
    case 'failed':
      return reason.value ? `上传失败 · ${reason.value}` : '上传失败'
    case 'canceled':
      return '已取消（后端保留了已传分片，下次可续传）'
    default:
      return ''
  }
})

const runAction = () => {
  if (action.value === 'cancel') emit('cancel', props.item.id)
  else if (action.value === 'retry') emit('retry', props.item.id)
  else if (action.value === 'open') emit('open', props.item)
}

const handleRowClick = () => {
  if (action.value === 'open') emit('open', props.item)
}
</script>

<style scoped lang="less">
.upload-task-row {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  padding: var(--app-space-2);
  border-radius: var(--app-radius-md);
  transition: background-color var(--app-motion-fast) ease;

  &:hover,
  &:focus-within {
    background: var(--td-bg-color-container-hover);
  }

  &.is-openable {
    cursor: pointer;
  }
}

.row-file-icon {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: var(--app-radius-sm);
  background: var(--td-bg-color-secondarycontainer);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-2xl);
}

.row-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.row-name-text,
.row-meta {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row-name {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-md);
  line-height: 20px;
}

.row-name-text {
  flex: 0 1 auto;
  min-width: 0;
}

.row-meta {
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-sm);
  font-variant-numeric: tabular-nums;
  line-height: 18px;

  .is-failed & {
    color: var(--td-error-color);
  }

  .is-duplicated & {
    color: var(--td-warning-color);
  }
}

.row-end {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 28px;
  height: 28px;

  > * {
    grid-area: 1 / 1;
  }
}

.row-status {
  display: grid;
  place-items: center;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xl);

  .is-uploading &,
  .is-preparing &,
  .is-done & {
    color: var(--td-brand-color);
  }

  .is-failed & {
    color: var(--td-error-color);
  }

  .is-duplicated & {
    color: var(--td-warning-color);
  }
}

.row-spin {
  animation: wk-spin 0.8s linear infinite;
}

.row-action {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-xl);
  cursor: pointer;
  opacity: 0;
  transition: opacity var(--app-motion-fast) ease, background-color var(--app-motion-fast) ease;

  &:hover {
    background: var(--td-bg-color-container-active);
    color: var(--td-text-color-primary);
  }

  &:focus-visible {
    outline: 2px solid var(--td-brand-color);
    outline-offset: -2px;
    opacity: 1;
  }
}

// 状态图标与操作按钮共用一个位置：hover（或聚焦）时把指示器换成可执行的动作。
.upload-task-row:hover,
.upload-task-row:focus-within {
  .row-status.has-action {
    opacity: 0;
  }

  .row-action {
    opacity: 1;
  }
}

// 没有 hover 手段时直接显示操作按钮。
@media (hover: none) {
  .row-status.has-action {
    opacity: 0;
  }

  .row-action {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .row-spin {
    animation: none;
  }
}
</style>
