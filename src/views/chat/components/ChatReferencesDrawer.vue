<template>
  <transition name="references-panel">
    <aside v-if="visible" class="chat-references-panel" :style="panelStyle">
      <div class="chat-references-panel__header">
        <span class="chat-references-panel__heading">
          <t-icon name="file" class="chat-references-panel__icon" />
          <span class="chat-references-panel__title">引用来源</span>
        </span>
        <span class="chat-references-panel__count">{{ totalCount }} 条</span>
        <button
          type="button"
          class="chat-references-panel__close"
          aria-label="关闭引用来源"
          @click="emit('update:visible', false)"
        >
          <t-icon name="close" />
        </button>
      </div>

      <div class="chat-references-panel__body">
        <!-- 网络搜索来源 -->
        <section v-if="sources.length > 0" class="chat-references-panel__section">
          <h3 class="chat-references-panel__section-title">网络来源</h3>
          <a
            v-for="(item, index) in sources"
            :key="`web-${index}`"
            :href="item.url"
            target="_blank"
            rel="noopener noreferrer"
            class="reference-item reference-item--web"
          >
            <div class="reference-item__body">
              <div class="reference-item__title-row">
                <span class="reference-item__title">{{ item.title || item.url }}</span>
              </div>
              <div class="reference-item__domain">{{ domainOf(item.url) }}</div>
            </div>
          </a>
        </section>

        <!-- 知识库引用（按文档分组） -->
        <section v-if="groups.length > 0" class="chat-references-panel__section">
          <h3 class="chat-references-panel__section-title">知识库文档</h3>
          <div v-for="group in groups" :key="group.key" class="reference-item reference-item--document">
            <div class="reference-item__body is-expandable">
              <div class="reference-item__document">
                <div class="reference-item__document-main">
                  <t-icon name="file" class="reference-item__icon" />
                  <span class="reference-item__title">{{ group.title }}</span>
                </div>
                <span class="reference-item__source-mark">{{ group.chunks.length }} 个片段</span>
              </div>
              <ul class="reference-item__chunks">
                <li v-for="(chunk, index) in group.chunks" :key="`chunk-${index}`" class="reference-item__chunk">
                  <span class="reference-item__chunk-index">#{{ index + 1 }}</span>
                  <span class="reference-item__snippet">{{ chunk.heading || chunk.file }}</span>
                  <span v-if="chunk.distance !== null && chunk.distance !== undefined" class="reference-item__distance">
                    {{ chunk.distance.toFixed(3) }}
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        <div v-if="totalCount === 0" class="chat-references-panel__empty">
          本轮回答没有引用任何来源。
        </div>
      </div>
    </aside>
  </transition>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { SseKnowledgeItem, SseSourceItem } from '@/types/api'

const props = defineProps<{
  visible: boolean
  sources?: SseSourceItem[]
  knowledge?: SseKnowledgeItem[]
  /** 面板宽度（px） */
  width?: number
}>()

const emit = defineEmits<{
  (event: 'update:visible', value: boolean): void
}>()

const sources = computed<SseSourceItem[]>(() => props.sources ?? [])
const knowledge = computed<SseKnowledgeItem[]>(() => props.knowledge ?? [])

const totalCount = computed(() => sources.value.length + knowledge.value.length)

const panelStyle = computed(() => ({
  width: `${props.width ?? 420}px`,
}))

interface KnowledgeGroup {
  key: string
  title: string
  chunks: SseKnowledgeItem[]
}

const groups = computed<KnowledgeGroup[]>(() => {
  const map = new Map<string, KnowledgeGroup>()
  for (const item of knowledge.value) {
    const key = item.file || '未知文档'
    if (!map.has(key)) map.set(key, { key, title: key, chunks: [] })
    map.get(key)!.chunks.push(item)
  }
  return Array.from(map.values())
})

function domainOf(url: string): string {
  if (!url) return ''
  try {
    return new URL(url).hostname
  } catch {
    return url
  }
}
</script>

<style scoped lang="less">
.chat-references-panel {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 20;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  background: var(--td-bg-color-container);
  border-left: 1px solid var(--td-component-stroke);
  box-shadow: -4px 0 16px rgba(0, 0, 0, 0.04);
}

.chat-references-panel__header {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 var(--app-chat-header-height);
  padding: 0 12px;
  border-bottom: 1px solid var(--td-component-stroke);
}

.chat-references-panel__heading {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.chat-references-panel__icon {
  font-size: 16px;
  width: 16px;
  height: 16px;
  color: var(--td-brand-color);
}

.chat-references-panel__title {
  font-size: var(--app-text-base);
  font-weight: 600;
  color: var(--td-text-color-primary);
  white-space: nowrap;
}

.chat-references-panel__count {
  flex: 1;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-sm);
}

.chat-references-panel__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--td-text-color-placeholder);
  cursor: pointer;

  &:hover {
    color: var(--td-text-color-primary);
    background: var(--td-bg-color-container-hover);
  }
}

.chat-references-panel__body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px;
}

.chat-references-panel__section {
  margin-bottom: 16px;

  &--documents {
    margin-top: 12px;
  }
}

.chat-references-panel__section-title {
  margin: 0 0 8px;
  font-size: var(--app-text-sm);
  font-weight: 600;
  color: var(--td-text-color-secondary);
}

.chat-references-panel__empty {
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-sm);
  text-align: center;
  padding: 24px 8px;
}

.reference-item {
  display: block;
  margin-bottom: 8px;
  padding: 8px 10px;
  border-radius: var(--app-radius-md);
  border: 1px solid var(--td-component-stroke);
  background: var(--td-bg-color-container);
  color: var(--td-text-color-primary);
  text-decoration: none;

  &:hover {
    background: var(--td-bg-color-container-hover);
  }
}

.reference-item--web {
  cursor: pointer;
}

.reference-item__body {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.reference-item__document {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.reference-item__document-main {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.reference-item__icon {
  font-size: 14px;
  width: 14px;
  height: 14px;
  color: var(--td-brand-color);
  flex-shrink: 0;
}

.reference-item__title-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.reference-item__title {
  font-size: var(--app-text-sm);
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.reference-item__domain {
  font-size: var(--app-text-xs);
  color: var(--td-text-color-placeholder);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.reference-item__source-mark {
  flex-shrink: 0;
  font-size: var(--app-text-xs);
  color: var(--td-text-color-placeholder);
}

.reference-item__chunks {
  list-style: none;
  margin: 6px 0 0;
  padding: 0 0 0 4px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.reference-item__chunk {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: var(--app-text-xs);
  color: var(--td-text-color-secondary);
}

.reference-item__chunk-index {
  color: var(--td-text-color-placeholder);
  flex-shrink: 0;
}

.reference-item__snippet {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.reference-item__distance {
  flex-shrink: 0;
  color: var(--td-text-color-placeholder);
  font-variant-numeric: tabular-nums;
}
</style>

<style lang="less">
.references-panel-enter-active,
.references-panel-leave-active {
  transition: transform var(--app-motion-base) ease, opacity var(--app-motion-base) ease;
}

.references-panel-enter-from,
.references-panel-leave-to {
  transform: translateX(16px);
  opacity: 0;
}
</style>
