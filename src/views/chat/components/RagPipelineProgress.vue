<template>
  <!--
    ⚠️ 自守卫：既没有片段、也不在检索中 → 整个面板不渲染。
    否则非 RAG 轮（普通聊天）会渲染出「已检索到 0 个知识库片段」这种自相矛盾的内容。
  -->
  <div v-if="retrieving || knowledge.length > 0" class="rag-pipeline-progress">
    <!-- 检索中：等待行 -->
    <div v-if="retrieving" class="tree-children">
      <div class="tree-child tree-child-last streaming-loading-node">
        <div class="tree-branch" />
        <div class="tree-child-content">
          <div class="tool-event">
            <div class="action-card action-pending">
              <div class="action-header no-results">
                <div class="action-title">
                  <t-icon class="action-title-icon" name="lightbulb" />
                  <span class="action-name is-running">正在检索知识库…</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 检索完成：命中片段 -->
    <div v-else class="tree-children">
      <div class="tree-child tree-child-last">
        <div class="tree-branch" />
        <div class="tree-child-content">
          <div class="tool-event">
            <div
              class="action-card has-reference-trigger"
              role="button"
              tabindex="0"
              @click="emit('open-references')"
              @keydown.enter="emit('open-references')"
              @keydown.space.prevent="emit('open-references')"
            >
              <div class="action-header">
                <div class="action-title">
                  <t-icon class="action-title-icon" name="folder" />
                  <span class="action-name">已检索到 {{ knowledge.length }} 个知识库片段</span>
                </div>
              </div>
              <div class="search-results-summary-fixed">
                <div class="results-summary-text">
                  <span v-for="(item, index) in knowledge.slice(0, 4)" :key="index" class="result-chip">
                    {{ item.heading || item.file }}
                  </span>
                  <span v-if="knowledge.length > 4" class="result-chip is-more">
                    +{{ knowledge.length - 4 }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { SseKnowledgeItem } from '@/types/api'

defineProps<{
  /** 知识库命中块（`knowledge` SSE 事件） */
  knowledge: SseKnowledgeItem[]
  /** 是否还在检索 */
  retrieving: boolean
}>()

const emit = defineEmits<{
  (event: 'open-references'): void
}>()
</script>

<style lang="less" scoped>
.rag-pipeline-progress {
  width: 100%;
  margin-bottom: 8px;
}

.tree-children {
  display: flex;
  flex-direction: column;
}

.tree-child {
  position: relative;
  display: flex;
  padding-left: 14px;
}

.tree-branch {
  position: absolute;
  left: 4px;
  top: 0;
  bottom: 0;
  width: 1px;
  background: var(--td-component-stroke);
}

.tree-child-content {
  flex: 1;
  min-width: 0;
}

.tool-event {
  padding: 2px 0;
}

.action-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px 10px;
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-secondarycontainer);
  border: 0.5px solid transparent;
  cursor: default;
  transition: background var(--app-motion-fast) ease, border-color var(--app-motion-fast) ease;

  &.has-reference-trigger {
    cursor: pointer;

    &:hover {
      background: var(--td-bg-color-secondarycontainer-hover);
      border-color: var(--td-component-stroke);
    }
  }

  &.action-pending {
    background: transparent;
  }
}

.action-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.action-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.action-title-icon {
  font-size: 14px;
  width: 14px;
  height: 14px;
  color: var(--td-brand-color);
  flex-shrink: 0;
}

.action-name {
  font-size: var(--app-text-sm);
  color: var(--td-text-color-secondary);

  &.is-running {
    color: var(--td-brand-color);
  }
}

.search-results-summary-fixed {
  padding-left: 20px;
}

.results-summary-text {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.result-chip {
  display: inline-flex;
  align-items: center;
  max-width: 220px;
  padding: 1px 6px;
  border-radius: var(--app-radius-sm);
  background: var(--td-bg-color-container);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-xs);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;

  &.is-more {
    color: var(--td-text-color-placeholder);
  }
}

.streaming-loading-node .action-title-icon {
  animation: pulse-dot 1.8s ease-in-out infinite;
}

@keyframes pulse-dot {
  0%, 100% {
    opacity: 0.55;
  }
  50% {
    opacity: 1;
  }
}
</style>
