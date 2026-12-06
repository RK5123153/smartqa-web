<template>
  <div v-if="hasReferences" class="refer">
    <div class="refer_header" @click="referBoxSwitch">
      <div class="refer_title">
        <t-icon name="file" class="refer-title-icon" />
        <span>{{ headerText }}</span>
        <div class="refer_show_icon">
          <t-icon :name="showReferBox ? 'chevron-down' : 'chevron-right'" />
        </div>
      </div>
    </div>

    <div class="refer_box" v-show="showReferBox">
      <!-- 联网搜索引用（不分组） -->
      <div v-for="(item, index) in webSearchRefs" :key="'web-' + index">
        <a :href="item.url" target="_blank" rel="noopener noreferrer" class="doc doc-web" @click.stop>
          {{ webSearchRefs.length < 2 ? item.title : `${index + 1}. ${item.title}` }}
        </a>
      </div>

      <!-- 知识库引用（按文档分组，可展开到 chunk 级） -->
      <div v-for="group in groupedKnowledgeRefs" :key="group.key" class="doc-group">
        <div class="doc-group-header" @click="toggleGroup(group.key)">
          <div class="doc-group-left">
            <t-icon name="file" size="14px" class="doc-group-icon" />
            <span class="doc-group-title" :title="group.title">{{ group.title }}</span>
            <span class="doc-group-count">{{ group.chunks.length }} 个片段</span>
          </div>
          <div class="doc-group-actions">
            <t-icon
              :name="expandedGroups[group.key] ? 'chevron-down' : 'chevron-right'"
              class="doc-group-arrow"
            />
          </div>
        </div>
        <div class="doc-group-chunks" v-show="expandedGroups[group.key]">
          <div v-for="(chunk, cIdx) in group.chunks" :key="'chunk-' + cIdx" class="doc-chunk-item">
            <t-popup
              overlay-class-name="refer-to-layer"
              placement="bottom-left"
              :width="400"
              :show-arrow="false"
              trigger="click"
              @visible-change="(visible: boolean) => onChunkPopup(visible, group, chunk)"
            >
              <template #content>
                <div class="chunk-popup">
                  <div class="chunk-popup__title">{{ chunk.heading || chunk.file }}</div>
                  <div class="chunk-popup__meta">
                    <span v-if="chunk.distance !== null && chunk.distance !== undefined">
                      相似度距离 {{ chunk.distance.toFixed(4) }}
                    </span>
                    <span v-else>关键词命中</span>
                  </div>
                  <div class="chunk-popup__body">
                    <t-loading v-if="chunkLoading" size="small" />
                    <template v-else>
                      {{ chunkContent(group.title, chunk) || '（未找到该片段的原文，可展开文档查看）' }}
                    </template>
                  </div>
                </div>
              </template>
              <span class="doc-chunk-text">
                <span class="doc-chunk-index">片段 {{ cIdx + 1 }}</span>
                {{ chunk.heading || chunk.file }}
              </span>
            </t-popup>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { searchKnowledge } from '@/api/knowledge'
import type { SseKnowledgeItem, SseSourceItem } from '@/types/api'

const props = defineProps<{
  /** 联网搜索来源 */
  sources?: SseSourceItem[]
  /** 知识库命中块 */
  knowledge?: SseKnowledgeItem[]
  /** 本轮用户提问 —— 用来回查 chunk 原文 */
  query?: string
}>()

const emit = defineEmits<{
  (event: 'open-references'): void
}>()

const showReferBox = ref(false)
const expandedGroups = reactive<Record<string, boolean>>({})
const chunkLoading = ref(false)
/** 文件名 → 该文件命中的原文片段 */
const chunkTexts = reactive<Record<string, string>>({})

const webSearchRefs = computed<SseSourceItem[]>(() => props.sources ?? [])
const knowledgeRefs = computed<SseKnowledgeItem[]>(() => props.knowledge ?? [])

const hasReferences = computed(
  () => webSearchRefs.value.length > 0 || knowledgeRefs.value.length > 0,
)

interface KnowledgeGroup {
  key: string
  title: string
  chunks: SseKnowledgeItem[]
}

/** 按文件分组 */
const groupedKnowledgeRefs = computed<KnowledgeGroup[]>(() => {
  const map = new Map<string, KnowledgeGroup>()
  for (const item of knowledgeRefs.value) {
    const key = item.file || '未知文档'
    if (!map.has(key)) {
      map.set(key, { key, title: key, chunks: [] })
    }
    map.get(key)!.chunks.push(item)
  }
  return Array.from(map.values())
})

const headerText = computed(() => {
  const docCount = groupedKnowledgeRefs.value.length
  const webCount = webSearchRefs.value.length
  if (docCount > 0 && webCount > 0) {
    return `引用了 ${docCount} 个文档、${webCount} 条网络来源`
  }
  if (docCount > 0) {
    return `引用了 ${docCount} 个文档`
  }
  if (webCount > 0) {
    return `引用了 ${webCount} 条网络来源`
  }
  return '引用来源'
})

const referBoxSwitch = (): void => {
  emit('open-references')
  showReferBox.value = !showReferBox.value
}

const toggleGroup = (key: string): void => {
  expandedGroups[key] = !expandedGroups[key]
}

/** 悬浮 popup：懒加载 chunk 原文 */
async function onChunkPopup(
  visible: boolean,
  group: KnowledgeGroup,
  chunk: SseKnowledgeItem,
): Promise<void> {
  if (!visible) return
  if (chunkTexts[group.title]) return
  const query = (props.query ?? '').trim()
  if (!query) return
  chunkLoading.value = true
  try {
    const hits = await searchKnowledge({ question: query })
    for (const hit of hits ?? []) {
      const key = hit.originalFileName || ''
      if (!key) continue
      const existing = chunkTexts[key]
      const content = hit.content ?? ''
      chunkTexts[key] = existing ? `${existing}\n\n${content}` : content
    }
  } catch {
    /* 拿不到原文就展示占位文案，不打扰用户 */
  } finally {
    chunkLoading.value = false
  }
  void chunk
}

function chunkContent(file: string, chunk: SseKnowledgeItem): string {
  const byFile = chunkTexts[file]
  if (byFile) return byFile
  return chunk.heading ? '' : ''
}
</script>

<style lang="less" scoped>
.refer {
  --refer-brand-4: color-mix(in srgb, var(--td-brand-color) 4%, transparent);
  --refer-brand-8: color-mix(in srgb, var(--td-brand-color) 8%, transparent);
  --refer-brand-12: color-mix(in srgb, var(--td-brand-color) 12%, transparent);

  display: flex;
  flex-direction: column;
  font-size: var(--app-text-sm);
  width: 100%;
  border-radius: var(--app-radius-md);
  background-color: var(--td-bg-color-container);
  border: 0.5px solid var(--td-component-stroke);
  box-shadow: 0 2px 4px var(--refer-brand-8);
  box-sizing: border-box;
  overflow: hidden;
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
  margin-bottom: 8px;

  .refer_header {
    display: flex;
    align-items: center;
    padding: 6px 14px;
    color: var(--td-text-color-primary);
    font-weight: 500;

    .refer_title {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-width: 0;

      span {
        white-space: nowrap;
        font-size: var(--app-text-sm);
      }
    }

    .refer_show_icon {
      font-size: var(--app-text-base);
      padding: 0 2px 1px 2px;
      color: var(--td-brand-color);
      flex-shrink: 0;
    }
  }

  .refer_header:hover {
    background-color: var(--refer-brand-4);
    cursor: pointer;
  }

  .refer_box {
    padding: 4px 14px 8px 14px;
    flex-direction: column;
    border-top: 1px solid var(--td-bg-color-secondarycontainer);
  }
}

.refer-title-icon {
  width: 16px;
  height: 16px;
  margin-right: 8px;
  flex-shrink: 0;
  color: var(--td-brand-color);
}

.doc {
  text-decoration: none;
  color: var(--td-brand-color);
  cursor: pointer;
  display: inline-block;
  white-space: nowrap;
  max-width: calc(100% - 24px);
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 20px;
  padding: 2px 0;
  transition: all var(--app-motion-base) ease;
  border-bottom: 1px dashed var(--td-brand-color);

  &:hover {
    background-color: var(--refer-brand-8);
    border-radius: 3px;
    padding-right: 4px;
  }

  &.doc-web {
    white-space: normal;
    word-break: break-all;
  }
}

.doc-group {
  margin-top: 4px;

  .doc-group-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 4px;
    border-radius: var(--app-radius-xs);
    cursor: pointer;
    transition: background-color var(--app-motion-fast) ease;

    &:hover {
      background-color: var(--refer-brand-4);
    }

    .doc-group-left {
      display: flex;
      align-items: center;
      min-width: 0;
      flex: 1;
    }

    .doc-group-arrow {
      color: var(--td-text-color-placeholder);
      flex-shrink: 0;
      margin-left: 4px;
    }

    .doc-group-icon {
      color: var(--td-brand-color);
      flex-shrink: 0;
      margin-right: 6px;
    }

    .doc-group-title {
      color: var(--td-text-color-primary);
      font-weight: 500;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 260px;
    }

    .doc-group-count {
      color: var(--td-text-color-placeholder);
      font-size: var(--app-text-xs);
      margin-left: 6px;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .doc-group-actions {
      flex-shrink: 0;
      margin-left: 8px;
    }
  }

  .doc-group-chunks {
    padding-left: 22px;
  }
}

.doc-chunk-item {
  .doc-chunk-text {
    display: block;
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-sm);
    line-height: 18px;
    padding: 3px 6px;
    border-radius: var(--app-radius-xs);
    cursor: pointer;
    transition: background-color var(--app-motion-fast) ease;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;

    &:hover {
      background-color: var(--refer-brand-4);
      color: var(--td-brand-color);
    }

    .doc-chunk-index {
      color: var(--td-text-color-placeholder);
      font-size: var(--app-text-xs);
      margin-right: 4px;
    }
  }
}
</style>

<style>
.refer-to-layer {
  width: 400px;
  max-width: 500px;

  .t-popup__content {
    max-height: 400px;
    max-width: 500px;
    overflow-y: auto;
    overflow-x: hidden;
    word-wrap: break-word;
    word-break: break-word;
  }
}

.chunk-popup {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: var(--app-text-sm);
  line-height: 1.6;
  color: var(--td-text-color-primary);
}

.chunk-popup__title {
  font-weight: 600;
  font-size: var(--app-text-md);
}

.chunk-popup__meta {
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
}

.chunk-popup__body {
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--td-text-color-secondary);
}
</style>
