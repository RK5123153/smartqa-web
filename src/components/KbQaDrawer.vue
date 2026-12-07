<template>
  <t-drawer
    :visible="visible"
    header="知识库问答"
    :footer="false"
    :width="560"
    :close-btn="true"
    placement="right"
    attach="body"
    destroy-on-close
    class="kb-qa-drawer"
    @close="emit('close')"
  >
    <div class="kb-qa">
      <div class="kb-qa-head">
        <t-icon name="book" size="16px" />
        <span class="kb-qa-kb-name">{{ kbName || '当前知识库' }}</span>
        <t-tag size="small" theme="primary" variant="light">RAG 检索增强</t-tag>
      </div>

      <div ref="scrollRef" class="kb-qa-body">
        <div v-if="!messages.length" class="kb-qa-empty">
          <EmptyState
            icon="chat-bubble"
            title="向这个知识库提问"
            description="提问会先在该知识库里检索相关片段，再交给大模型组织答案。"
          />
        </div>

        <div v-for="(msg, index) in messages" :key="index" class="kb-qa-message" :class="`is-${msg.role}`">
          <div class="kb-qa-role">
            <t-icon :name="msg.role === 'user' ? 'user' : 'robot'" size="14px" />
            <span>{{ msg.role === 'user' ? '我' : '助手' }}</span>
          </div>
          <div v-if="msg.role === 'user'" class="kb-qa-user-text">{{ msg.content }}</div>
          <!-- eslint-disable-next-line vue/no-v-html -->
          <div v-else class="kb-qa-answer markdown-body" v-html="msg.html" />
          <div v-if="msg.sources?.length" class="kb-qa-sources">
            <div class="kb-qa-sources-title">引用来源</div>
            <div v-for="(src, i) in msg.sources" :key="i" class="kb-qa-source">
              <t-icon name="file" size="12px" />
              <span class="kb-qa-source-file">{{ src.file }}</span>
              <span v-if="src.heading" class="kb-qa-source-heading">{{ src.heading }}</span>
            </div>
          </div>
        </div>

        <div v-if="streaming && !messages.length" class="kb-qa-message is-assistant">
          <div class="kb-qa-role"><t-icon name="robot" size="14px" /><span>助手</span></div>
          <t-loading size="small" text="正在检索知识库…" />
        </div>
      </div>

      <div class="kb-qa-input">
        <t-textarea
          v-model="question"
          placeholder="输入你的问题，Enter 发送，Shift+Enter 换行"
          :autosize="{ minRows: 2, maxRows: 6 }"
          :disabled="streaming"
          @keydown="handleKeydown"
        />
        <div class="kb-qa-input-actions">
          <span class="kb-qa-input-hint">
            {{ streaming ? '回答中…' : `当前模型：${modelName || '默认模型'}` }}
          </span>
          <t-button theme="primary" :loading="streaming" :disabled="!question.trim()" @click="ask">
            <template #icon><t-icon name="send" /></template>
            提问
          </t-button>
        </div>
      </div>
    </div>
  </t-drawer>
</template>

<script setup lang="ts">
/**
 * 知识库问答抽屉
 * ---------------------------------------------------------------
 * 知识库详情页的「直接对这个库提问」入口。
 *
 * ⚠️ **走的是知识库专用的 RAG 接口**：`POST /v1/customer-services/chat`，
 *    body 传 `{ question, kbId }`。这和对话页的 `/v1/chat/completions` **不是同一个接口**：
 *    前者是「无会话历史的一次性 RAG 问答」（SSE），后者是完整的对话流。
 *
 * SSE 帧格式与对话流一致（`message` / `thinking` / `source` / `knowledge` / `error`），
 * 所以直接复用 `@/api/chat/streame` 的 `openChatStream`。
 */
import { nextTick, ref, watch } from 'vue'
import { openChatStream, type StreamHandle } from '@/api/chat/streame'
import { renderChatMarkdown } from '@/utils/chatMarkdownRenderer'
import EmptyState from '@/components/EmptyState.vue'
import type { SseKnowledgeItem } from '@/types/api'

interface QaMessage {
  role: 'user' | 'assistant'
  content: string
  html: string
  sources?: SseKnowledgeItem[]
}

const props = defineProps<{
  visible: boolean
  /** 知识库 id */
  kbId: number | null
  /** 知识库名（展示用） */
  kbName?: string
  /** 使用的模型名（展示用） */
  modelName?: string
}>()

const emit = defineEmits<{ (e: 'close'): void }>()

const question = ref('')
const messages = ref<QaMessage[]>([])
const streaming = ref(false)
const scrollRef = ref<HTMLElement | null>(null)

let handle: StreamHandle | null = null

/** 滚动到底部 */
async function scrollToBottom(): Promise<void> {
  await nextTick()
  const el = scrollRef.value
  if (el) el.scrollTop = el.scrollHeight
}

/** 提问 */
function ask(): void {
  const text = question.value.trim()
  if (!text || streaming.value || props.kbId === null) return

  messages.value.push({ role: 'user', content: text, html: '' })
  question.value = ''
  streaming.value = true
  void scrollToBottom()

  let answer = ''
  const sources: SseKnowledgeItem[] = []
  const push = (): void => {
    const last = messages.value[messages.value.length - 1]
    if (!last || last.role !== 'assistant') {
      messages.value.push({ role: 'assistant', content: '', html: '', sources: [] })
    }
    const target = messages.value[messages.value.length - 1]
    target.content = answer
    target.html = renderChatMarkdown(answer, { streaming: true })
    target.sources = sources.length ? [...sources] : undefined
    void scrollToBottom()
  }

  handle = openChatStream(
    {
      url: '/v1/customer-services/chat',
      method: 'POST',
      body: { question: text, kbId: props.kbId },
    },
    {
      onContent: (delta) => {
        answer += delta
        push()
      },
      onKnowledge: (list) => {
        sources.push(...list)
        push()
      },
      onError: (message) => {
        answer += message
        push()
      },
    },
  )

  void handle.done
    .catch((e: unknown) => {
      const message = e instanceof Error ? e.message : '提问失败'
      answer += message
      push()
    })
    .finally(() => {
      streaming.value = false
      handle = null
      void scrollToBottom()
    })
}

/** Enter 发送 / Shift+Enter 换行 */
function handleKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Enter' || event.shiftKey) return
  event.preventDefault()
  ask()
}

/** 关闭时中断流 */
watch(
  () => props.visible,
  (visible) => {
    if (visible) return
    handle?.abort()
    handle = null
    streaming.value = false
    messages.value = []
  },
)
</script>

<style scoped lang="less">
.kb-qa {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.kb-qa-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  padding: 0 0 12px;
  margin-bottom: 12px;
  border-bottom: 1px solid var(--td-component-stroke);
  color: var(--td-text-color-secondary);
}

.kb-qa-kb-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-base);
  font-weight: 600;
}

.kb-qa-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-right: 4px;
}

.kb-qa-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 200px;
}

.kb-qa-message {
  margin-bottom: 20px;

  &.is-user {
    padding: 10px 12px;
    border-radius: var(--app-radius-md);
    background: var(--td-bg-color-secondarycontainer);
  }
}

.kb-qa-role {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-bottom: 6px;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
}

.kb-qa-user-text {
  color: var(--td-text-color-primary);
  font-size: var(--app-text-md);
  line-height: 22px;
  white-space: pre-wrap;
  word-break: break-word;
}

.kb-qa-answer {
  color: var(--td-text-color-primary);
  font-size: var(--app-text-md);
  line-height: 1.7;

  :deep(p) { margin: 0 0 10px; }
  :deep(ul), :deep(ol) { margin: 0 0 10px; padding-left: 22px; }
  :deep(code) {
    padding: 1px 5px;
    border-radius: var(--app-radius-xs);
    background: var(--td-bg-color-secondarycontainer);
    font-family: var(--app-font-family-mono);
    font-size: 0.9em;
  }
  :deep(pre) {
    margin: 0 0 10px;
    padding: 10px 12px;
    border-radius: var(--app-radius-md);
    background: var(--td-bg-color-secondarycontainer);
    overflow-x: auto;
  }
  :deep(pre code) { padding: 0; background: transparent; }
}

.kb-qa-sources {
  margin-top: 10px;
  padding: 8px 10px;
  border-radius: var(--app-radius-sm);
  background: var(--td-bg-color-secondarycontainer);
}

.kb-qa-sources-title {
  margin-bottom: 4px;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
}

.kb-qa-source {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
}

.kb-qa-source-file {
  color: var(--td-text-color-primary);
}

.kb-qa-source-heading {
  color: var(--td-text-color-placeholder);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.kb-qa-input {
  flex-shrink: 0;
  padding-top: 12px;
  margin-top: 12px;
  border-top: 1px solid var(--td-component-stroke);
}

.kb-qa-input-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 10px;
}

.kb-qa-input-hint {
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
}
</style>
