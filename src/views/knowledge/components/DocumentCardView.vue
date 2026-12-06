<template>
  <div v-if="items.length" class="doc-card-list doc-card-list-animated">
    <div
      v-for="(item, index) in items"
      :key="rowKey(item)"
      class="knowledge-card"
      @click="emit('preview', item)"
    >
      <div class="card-content">
        <div class="card-content-nav">
          <div class="card-file-icon" :title="fileTypeLabel(item)">
            <t-icon :name="getFileIcon(item.originalFileName)" size="18px" />
          </div>
          <button type="button" class="card-content-title" :title="item.originalFileName" @click.stop="emit('preview', item)">
            {{ item.originalFileName }}
          </button>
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
              :aria-label="`${item.originalFileName} · 更多操作`"
              :aria-expanded="activeMenuIndex === index"
              class="more-wrap"
              :class="{ 'active-more': activeMenuIndex === index }"
              @click.stop
            >
              <t-icon name="ellipsis" size="16px" />
            </button>
            <template #content>
              <div class="card-menu">
                <button type="button" class="card-menu-item" @click.stop="emit('preview', item)">
                  <t-icon class="icon" name="browse" />
                  <span>预览</span>
                </button>
                <button
                  type="button"
                  class="card-menu-item"
                  :disabled="item.recordType === 'upload'"
                  @click.stop="emit('remark', item)"
                >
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

        <div class="card-preview">
          <!-- 处理中 -->
          <div v-if="isProcessing(item)" class="card-analyze">
            <t-icon name="loading" class="card-analyze-loading" />
            <span class="card-analyze-txt">{{ item.statusDesc || '处理中' }}</span>
          </div>
          <!-- 失败 -->
          <div v-else-if="item.status === 4" class="card-analyze failure">
            <t-icon name="close-circle" class="card-analyze-loading failure" />
            <span class="card-analyze-txt failure">{{ item.errorMsg || item.statusDesc || '处理失败' }}</span>
          </div>
          <!-- 未合并的上传会话 -->
          <div v-else-if="item.recordType === 'upload'" class="card-analyze">
            <t-icon name="upload" class="card-analyze-loading" />
            <span class="card-analyze-txt">
              未完成上传 · 已传 {{ item.uploadedChunks ?? 0 }}/{{ item.totalChunks ?? 0 }} 片
            </span>
          </div>
          <!-- 备注 / 摘要 -->
          <div v-else class="card-content-txt" :class="{ 'is-empty': !item.remark }">
            {{ item.remark || '暂无备注' }}
          </div>
        </div>
      </div>

      <div class="card-bottom">
        <div class="bottom-left">
          <div class="feature-badges">
            <span class="feature-badge is-count" :class="statusClass(item)">
              {{ item.statusDesc || statusFallback(item) }}
            </span>
            <span v-if="item.fileSizeText" class="feature-badge is-count">
              {{ item.fileSizeText }}
            </span>
          </div>
        </div>
        <div class="bottom-right">
          <span class="doc-stat">切片 {{ item.chunkCount ?? 0 }}</span>
          <span class="doc-stat">向量 {{ item.vectorCount ?? 0 }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 知识库文档卡片网格
 * ---------------------------------------------------------------
 * 照抄 WeKnora `src/views/knowledge/components/DocumentCardView.vue` 的卡片骨架
 * （`.knowledge-card` → `.card-content`（导航行 + 内容区）→ `.card-bottom`）。
 *
 * ⚠️ **和 WeKnora 的差异**：WeKnora 的卡片支持批量选择 / 拖拽移动 / 打标签 /
 *   悬停预览；本项目后端没有这些能力，菜单只有「预览 / 改备注 / 重新切分 / 删除」。
 */
import { ref } from 'vue'
import { getFileIcon } from '@/utils/fileFormat'
import { FILE_STATUS, fileStatusText, isFileProcessing } from '@/utils/fileStatus'
import type { MdFileVO } from '@/types/api'

const emit = defineEmits<{
  (e: 'preview', item: MdFileVO): void
  (e: 'remark', item: MdFileVO): void
  (e: 'revectorize', item: MdFileVO): void
  (e: 'delete', item: MdFileVO): void
}>()

const props = defineProps<{ items: MdFileVO[] }>()

/** 当前展开菜单的卡片下标 */
const activeMenuIndex = ref(-1)

function onMenuVisibleChange(visible: boolean, index: number): void {
  activeMenuIndex.value = visible ? index : -1
}

/** 行的 key：上传会话用 uploadId（id 可能与文件 id 撞号） */
function rowKey(item: MdFileVO): string {
  return item.recordType === 'upload' ? `upload-${item.uploadId ?? item.id}` : `file-${item.id}`
}

/** 文件类型标签 */
function fileTypeLabel(item: MdFileVO): string {
  const name = item.originalFileName ?? ''
  const ext = name.includes('.') ? name.split('.').pop()?.toUpperCase() : ''
  return [ext, item.fileSizeText].filter(Boolean).join(' · ')
}

/** 处理中（上传中 / 待处理 / 向量化中） */
function isProcessing(item: MdFileVO): boolean {
  return isFileProcessing(item.status)
}

/** 状态兜底文案 */
function statusFallback(item: MdFileVO): string {
  return fileStatusText(item.status)
}

/** 状态对应的样式类 */
function statusClass(item: MdFileVO): string {
  if (isProcessing(item)) return 'is-processing'
  if (item.status === FILE_STATUS.Failed) return 'is-failed'
  if (item.status === FILE_STATUS.Completed) return 'is-completed'
  return ''
}
</script>

<style scoped lang="less">
.doc-card-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
  gap: 10px;
  align-items: stretch;
}

.knowledge-card {
  position: relative;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  min-width: 0;
  min-height: 132px;
  padding: 12px;
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-container);
  cursor: pointer;
  transition: border-color var(--app-motion-fast) ease, box-shadow var(--app-motion-fast) ease;

  @media (hover: hover) and (pointer: fine) {
    &:hover {
      border-color: var(--td-component-border);
      box-shadow:
        0 1px 2px color-mix(in srgb, var(--td-text-color-primary) 3%, transparent),
        0 3px 10px color-mix(in srgb, var(--td-text-color-primary) 4%, transparent);
    }
  }
  &:focus-visible {
    outline: 2px solid var(--td-brand-color);
    outline-offset: -2px;
  }

  .card-content {
    flex: 1;
    min-width: 0;
    min-height: 36px;
    margin-bottom: 8px;
    overflow: hidden;
  }

  .card-content-nav {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    margin-bottom: 8px;
  }

  .card-file-icon {
    display: grid;
    place-items: center;
    flex-shrink: 0;
    width: 28px;
    height: 28px;
    border-radius: var(--app-radius-sm);
    background: var(--td-bg-color-secondarycontainer);
    color: var(--td-text-color-secondary);
  }

  .card-content-title {
    flex: 1;
    min-width: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--td-text-color-primary);
    font-family: var(--app-font-family);
    font-size: var(--app-text-base);
    font-weight: 600;
    line-height: 20px;
    text-align: left;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }

  .card-preview {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    min-height: 36px;
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-sm);
    line-height: 18px;
  }

  .card-content-txt {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    word-break: break-word;

    &.is-empty { color: var(--td-text-color-placeholder); }
  }

  .card-analyze {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    width: 100%;

    .failure { color: var(--td-error-color); }
  }

  .card-analyze-loading {
    flex-shrink: 0;
    color: var(--td-brand-color);
    animation: wk-spin 0.9s linear infinite;

    &.failure {
      color: var(--td-error-color);
      animation: none;
    }
  }

  .card-analyze-txt {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;

    &.failure { color: var(--td-error-color); }
  }

  .card-bottom {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
    min-width: 0;
    margin-top: auto;
    padding-top: 6px;
    border-top: 1px solid color-mix(in srgb, var(--td-component-stroke) 60%, transparent);
  }

  .feature-badges {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    min-width: 0;
  }

  .feature-badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 20px;
    padding: 0 6px;
    border-radius: 5px;
    background: var(--td-bg-color-secondarycontainer);
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-xs);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;

    &.is-processing { color: var(--td-brand-color); }
    &.is-failed { color: var(--td-error-color); }
    &.is-completed { color: var(--td-success-color); }
  }

  .bottom-right {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .doc-stat {
    color: var(--td-text-color-placeholder);
    font-size: var(--app-text-xs);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .more-wrap {
    display: grid;
    place-items: center;
    flex-shrink: 0;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 0;
    border-radius: var(--app-radius-sm);
    background: transparent;
    color: var(--td-text-color-secondary);
    cursor: pointer;

    &:hover, &.active-more { background: var(--td-bg-color-secondarycontainer); }
    &:focus-visible { outline: 2px solid var(--td-brand-color); outline-offset: 1px; }
  }
}

@keyframes wk-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
</style>
