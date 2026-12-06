<template>
  <div v-if="items.length" class="doc-list">
    <div class="doc-list-head">
      <span class="col-name">文档</span>
      <span class="col-status">状态</span>
      <span class="col-size">大小</span>
      <span class="col-count">切片 / 向量</span>
      <span class="col-remark">备注</span>
      <span class="col-time">创建时间</span>
      <span class="col-actions">操作</span>
    </div>

    <div
      v-for="(item, index) in items"
      :key="rowKey(item)"
      class="doc-list-row"
      @click="emit('preview', item)"
    >
      <div class="col-name">
        <span class="file-icon" aria-hidden="true">
          <t-icon :name="getFileIcon(item.originalFileName)" size="16px" />
        </span>
        <span class="file-name" :title="item.originalFileName">{{ item.originalFileName }}</span>
        <t-tag v-if="item.recordType === 'upload'" size="small" theme="warning" variant="light">
          未合并
        </t-tag>
      </div>

      <div class="col-status">
        <span class="status-chip" :class="statusClass(item)">
          <t-icon v-if="isProcessing(item)" name="loading" size="12px" class="status-spin" />
          {{ item.statusDesc || statusFallback(item) }}
        </span>
      </div>

      <div class="col-size">{{ item.fileSizeText || '--' }}</div>

      <div class="col-count">
        <span>{{ item.chunkCount ?? 0 }}</span>
        <span class="count-divider">/</span>
        <span>{{ item.vectorCount ?? 0 }}</span>
      </div>

      <div class="col-remark" :title="item.remark || ''">
        <span :class="{ 'is-empty': !item.remark }">{{ item.remark || '--' }}</span>
      </div>

      <div class="col-time">{{ formatDateTime(item.createTime) }}</div>

      <div class="col-actions" @click.stop>
        <t-tooltip content="预览" placement="top">
          <button type="button" class="row-action" aria-label="预览" @click="emit('preview', item)">
            <t-icon name="browse" size="16px" />
          </button>
        </t-tooltip>
        <t-popup
          :visible="activeMenuIndex === index"
          trigger="click"
          destroy-on-close
          placement="bottom-right"
          overlay-class-name="card-more"
          @visible-change="(visible: boolean) => onMenuVisibleChange(visible, index)"
        >
          <button
            type="button"
            aria-label="更多操作"
            class="row-action"
            :class="{ 'is-active': activeMenuIndex === index }"
            @click.stop
          >
            <t-icon name="ellipsis" size="16px" />
          </button>
          <template #content>
            <div class="card-menu">
              <button type="button" class="card-menu-item" @click.stop="emit('remark', item)">
                <t-icon class="icon" name="edit" />
                <span>改备注</span>
              </button>
              <button
                type="button"
                class="card-menu-item"
                :disabled="item.recordType === 'upload'"
                @click.stop="emit('revectorize', item)"
              >
                <t-icon class="icon" name="refresh" />
                <span>重新切分</span>
              </button>
              <button type="button" class="card-menu-item danger" @click.stop="emit('delete', item)">
                <t-icon class="icon" name="delete" />
                <span>删除</span>
              </button>
            </div>
          </template>
        </t-popup>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 知识库文档列表（表格视图）
 * ---------------------------------------------------------------
 * 与 `DocumentCardView.vue` 配对的列表视图：同一份数据、同一套操作，
 * 只是排版成一行一文档的表格。
 */
import { ref } from 'vue'
import { formatDateTime, getFileIcon } from '@/utils/fileFormat'
import { FILE_STATUS, fileStatusText, isFileProcessing } from '@/utils/fileStatus'
import type { MdFileVO } from '@/types/api'

const emit = defineEmits<{
  (e: 'preview', item: MdFileVO): void
  (e: 'remark', item: MdFileVO): void
  (e: 'revectorize', item: MdFileVO): void
  (e: 'delete', item: MdFileVO): void
}>()

defineProps<{ items: MdFileVO[] }>()

const activeMenuIndex = ref(-1)

function onMenuVisibleChange(visible: boolean, index: number): void {
  activeMenuIndex.value = visible ? index : -1
}

function rowKey(item: MdFileVO): string {
  return item.recordType === 'upload' ? `upload-${item.uploadId ?? item.id}` : `file-${item.id}`
}

function isProcessing(item: MdFileVO): boolean {
  return isFileProcessing(item.status)
}

function statusFallback(item: MdFileVO): string {
  return fileStatusText(item.status)
}

function statusClass(item: MdFileVO): string {
  if (isProcessing(item)) return 'is-processing'
  if (item.status === FILE_STATUS.Failed) return 'is-failed'
  if (item.status === FILE_STATUS.Completed) return 'is-completed'
  return ''
}
</script>

<style scoped lang="less">
.doc-list {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-container);
  overflow: hidden;
}

.doc-list-head,
.doc-list-row {
  display: grid;
  grid-template-columns: minmax(200px, 2fr) 120px 90px 110px minmax(120px, 1fr) 140px 80px;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
}

.doc-list-head {
  border-bottom: 1px solid var(--td-component-stroke);
  background: var(--td-bg-color-secondarycontainer);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
  font-weight: 500;
}

.doc-list-row {
  border-bottom: 1px solid color-mix(in srgb, var(--td-component-stroke) 60%, transparent);
  cursor: pointer;
  transition: background-color var(--app-motion-fast) ease;

  &:last-child { border-bottom: 0; }
  &:hover { background: var(--td-bg-color-container-hover); }
}

.col-name {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.file-icon {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  border-radius: var(--app-radius-xs);
  background: var(--td-bg-color-secondarycontainer);
  color: var(--td-text-color-secondary);
}

.file-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-md);
}

.col-status {
  min-width: 0;
}

.status-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  padding: 1px 7px;
  border-radius: var(--app-radius-xs);
  background: var(--td-bg-color-secondarycontainer);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-xs);
  line-height: 18px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;

  &.is-processing { color: var(--td-brand-color); }
  &.is-failed { color: var(--td-error-color); }
  &.is-completed { color: var(--td-success-color); }
}

.status-spin {
  animation: wk-spin 0.9s linear infinite;
}

.col-size,
.col-count,
.col-time {
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.count-divider {
  margin: 0 3px;
  color: var(--td-text-color-placeholder);
}

.col-remark {
  min-width: 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);

  span {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;

    &.is-empty { color: var(--td-text-color-placeholder); }
  }
}

.col-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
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
  cursor: pointer;

  &:hover, &.is-active { background: var(--td-bg-color-secondarycontainer); color: var(--td-text-color-primary); }
  &:focus-visible { outline: 2px solid var(--td-brand-color); outline-offset: 1px; }
}

@keyframes wk-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

@media (max-width: 1100px) {
  .doc-list-head,
  .doc-list-row {
    grid-template-columns: minmax(160px, 2fr) 110px 90px 100px 80px;
  }
  .col-remark { display: none; }
}
</style>
