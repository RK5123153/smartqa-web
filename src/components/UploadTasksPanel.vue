<template>
  <div v-if="visible" class="upload-tasks-panel" role="status" aria-label="上传进度">
    <div class="upload-tasks-panel__header">
      <span class="upload-tasks-panel__title">上传队列</span>
      <button type="button" class="upload-tasks-panel__close" aria-label="收起" @click="emit('close')">
        <t-icon name="close" size="14px" />
      </button>
    </div>
    <div class="upload-tasks-panel__body">
      <div v-for="task in tasks" :key="task.id" class="upload-task">
        <div class="upload-task__name" :title="task.name">{{ task.name }}</div>
        <t-progress
          :percentage="Math.round(task.progress)"
          :status="task.status === 'failed' ? 'error' : task.status === 'done' ? 'success' : 'active'"
          :label="false"
          size="small"
        />
        <div class="upload-task__meta">
          <span>{{ statusText(task) }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 全局上传进度面板壳。
 *
 * 数据源接口（由上层注入，等 T3 的 upload store 落地后接线）：
 *   tasks: Array<{ id, name, progress(0-100), status: 'pending'|'uploading'|'done'|'failed', message? }>
 *   visible: 是否有任务需要展示
 * 事件：close（用户手动收起）
 */
export interface UploadTask {
  id: string
  name: string
  progress: number
  status: 'pending' | 'uploading' | 'done' | 'failed'
  message?: string
}

withDefaults(
  defineProps<{
    tasks: UploadTask[]
    visible?: boolean
  }>(),
  { visible: true },
)

const emit = defineEmits<{ (e: 'close'): void }>()

function statusText(task: UploadTask): string {
  if (task.message) return task.message
  switch (task.status) {
    case 'pending':
      return '等待中'
    case 'uploading':
      return `上传中 ${Math.round(task.progress)}%`
    case 'done':
      return '已完成'
    case 'failed':
      return '上传失败'
    default:
      return ''
  }
}
</script>

<style lang="less" scoped>
.upload-tasks-panel {
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: var(--z-drawer, 2500);
  width: 320px;
  max-height: 60vh;
  display: flex;
  flex-direction: column;
  background: var(--td-bg-color-container);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-lg);
  box-shadow: var(--td-shadow-3);
  overflow: hidden;
}

.upload-tasks-panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-bottom: 1px solid var(--td-component-stroke);
}

.upload-tasks-panel__title {
  font-size: var(--app-text-base);
  font-weight: 600;
  color: var(--td-text-color-primary);
}

.upload-tasks-panel__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: none;
  border-radius: var(--app-radius-xs);
  background: transparent;
  color: var(--td-text-color-secondary);
  cursor: pointer;

  &:hover {
    background: var(--td-bg-color-container-hover);
    color: var(--td-text-color-primary);
  }
}

.upload-tasks-panel__body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 12px 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.upload-task__name {
  font-size: var(--app-text-md);
  color: var(--td-text-color-primary);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  margin-bottom: 4px;
}

.upload-task__meta {
  margin-top: 4px;
  font-size: var(--app-text-xs);
  color: var(--td-text-color-secondary);
}
</style>
