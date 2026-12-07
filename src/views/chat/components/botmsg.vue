<template>
  <div class="bot_msg">
    <!-- 引用来源 / 检索进度 / 深度思考 -->
    <div class="bot_msg_stack">
      <div v-if="mentionedItems.length > 0" class="mentioned_items">
        <span
          v-for="item in mentionedItems"
          :key="item.id"
          class="mentioned_tag"
          :class="[mentionTagClass(item)]"
        >
          <span class="tag_icon">
            <t-icon v-if="item.type === 'kb'" :name="item.kb_type === 'faq' ? 'chat-bubble-help' : 'folder'" />
            <t-icon v-else :name="mentionTagIcon(item)" />
          </span>
          <span class="tag_name">{{ item.name }}</span>
        </span>
      </div>

      <!-- 检索进度（后端 knowledge 事件） -->
      <RagPipelineProgress
        v-if="showRetrieval"
        :knowledge="message.knowledge"
        :retrieving="isStreaming && message.knowledge.length === 0"
        @open-references="emit('open-references', message)"
      />

      <!-- 引用面板 -->
      <docInfo
        v-if="message.sources.length > 0 || message.knowledge.length > 0"
        :sources="message.sources"
        :knowledge="message.knowledge"
        :query="question"
        @open-references="emit('open-references', message)"
      />

      <!-- 深度思考 -->
      <deepThink
        v-if="message.reasoning"
        :reasoning="message.reasoning"
        :thinking="isStreaming"
      />
    </div>

    <!-- 正文：流式 Markdown -->
    <div ref="parentMd" v-if="hasActualContent">
      <div class="content-wrapper">
        <div class="ai-markdown-template markdown-content" v-stable-html="renderedHTML"></div>
      </div>

      <!-- 操作条 -->
      <div v-if="answerFullyRendered" class="answer-toolbar">
        <t-tooltip content="复制回答">
          <t-button size="small" variant="outline" shape="round" @click.stop="handleCopyAnswer">
            <ChatActionIcon name="copy" />
          </t-button>
        </t-tooltip>

        <t-tooltip v-if="canRegenerate" content="重新生成">
          <t-button size="small" variant="outline" shape="round" :loading="regenerating" @click.stop="handleRegenerate">
            <ChatActionIcon name="refresh" />
          </t-button>
        </t-tooltip>

        <t-tooltip content="赞">
          <t-button
            size="small"
            variant="outline"
            shape="round"
            :class="{ 'is-active': rating === 'up' }"
            @click.stop="handleFeedback('up')"
          >
            <ChatActionIcon name="thumb-up" />
          </t-button>
        </t-tooltip>

        <t-tooltip content="踩">
          <t-button
            size="small"
            variant="outline"
            shape="round"
            :class="{ 'is-disliked': rating === 'down' }"
            @click.stop="handleFeedback('down')"
          >
            <ChatActionIcon name="thumb-down" />
          </t-button>
        </t-tooltip>

        <t-tooltip :content="speaking ? '停止朗读' : '朗读'">
          <t-button size="small" variant="outline" shape="round" @click.stop="handleSpeak">
            <ChatActionIcon :name="speaking ? 'stop' : 'volume'" />
          </t-button>
        </t-tooltip>
      </div>
    </div>

    <!-- 本轮失败 -->
    <div v-if="message.status === 'error' && message.error" class="bot_msg_error" role="status">
      <t-icon name="error-circle" />
      <span>{{ message.error }}</span>
    </div>

    <!-- 后端重试提示 -->
    <div v-if="message.retryHint" class="bot_msg_retry" role="status">
      <t-icon name="loading" class="is-spinning" />
      <span>{{ message.retryHint }}</span>
    </div>

    <!-- 追问建议 -->
    <FollowUpSuggestions
      v-if="showFollowUps"
      :answer="message.content"
      :question="question"
      @select="handleFollowUp"
    />

    <!--
      Markdown 里的图片全屏预览。
      ⚠️ 必须 v-if：t-image-viewer 在 images 为空时仍会渲染一个 trigger，
      表现为每条助手消息底下挂一个「图片无法显示」的幽灵元素。
    -->
    <t-image-viewer
      v-if="previewImages.length > 0"
      v-model:visible="previewVisible"
      :images="previewImages"
      :index="previewIndex"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import type { Tokens } from 'marked'
import ChatActionIcon from '@/components/ChatActionIcon.vue'
import FollowUpSuggestions from '@/components/chat/FollowUpSuggestions.vue'
import { textToSpeech } from '@/api/media'
import { copyToClipboard } from '@/utils/clipboard'
import { createChatMarkdownRenderer, renderChatMarkdown } from '@/utils/chatMarkdownRenderer'
import { highlightCode, normalizeLanguage } from '@/utils/highlight'
import type { ChatMessage, MentionItem } from '@/composables/useChatStream'
import deepThink from './deepThink.vue'
import docInfo from './docInfo.vue'
import RagPipelineProgress from './RagPipelineProgress.vue'

const props = defineProps<{
  message: ChatMessage
  /** 本轮用户提问（追问建议 / 检索回查都要用） */
  question?: string
  /** 是否是最后一条助手消息（只有最后一条能「重新生成」—— 回滚只能退最后一轮） */
  canRegenerate?: boolean
  /** 是否正在流式 */
  isStreaming?: boolean
  /** 当前评分 */
  rating?: 'up' | 'down' | null
  /** 重新生成中 */
  regenerating?: boolean
  /** 是否显示追问建议 */
  showFollowUps?: boolean
}>()

const emit = defineEmits<{
  (event: 'regenerate', message: ChatMessage): void
  (event: 'feedback', payload: { message: ChatMessage; rating: 'up' | 'down' }): void
  (event: 'open-references', message: ChatMessage): void
  (event: 'follow-up', question: string): void
}>()

const parentMd = ref<HTMLElement | null>(null)
const speaking = ref(false)
const previewVisible = ref(false)
const previewIndex = ref(0)
const previewImages = ref<string[]>([])

const mentionedItems = computed<MentionItem[]>(() => props.message.mentionedItems ?? [])

const mentionTagClass = (item: MentionItem): string => {
  if (item.type === 'kb') return item.kb_type === 'faq' ? 'faq-tag' : 'kb-tag'
  return `${item.type || 'file'}-tag`
}

const mentionTagIcon = (item: MentionItem): string => {
  if (item.type === 'tag') return 'tag'
  if (item.type === 'mcp' || item.type === 'tool') return 'tools'
  if (item.type === 'skill') return 'robot'
  return 'file'
}

const hasActualContent = computed(() => props.message.content.trim().length > 0)

/** 回答彻底渲染完才出操作条 —— 否则按钮会跟着还在动的正文抖 */
const answerFullyRendered = computed(
  () => props.message.status !== 'streaming' && hasActualContent.value,
)

/**
 * 是否展示「知识库检索」面板。
 *
 * ⚠️ **只看 knowledge.length，不看 streaming**：
 * 流式期间无法预知这一轮是不是 RAG 轮（`/v1/customer-services/chat` 才发 knowledge 事件，
 * `/v1/chat/completions` 不发），若把 streaming 也算进来，普通聊天轮结束后会渲染出
 * 「已检索到 0 个知识库片段」这种自相矛盾的面板。
 * 只认「确实检索到了片段」这一事实。
 */
const showRetrieval = computed(() => props.message.knowledge.length > 0)

/* ---------------- Markdown 渲染 ---------------- */

const markdownRenderer = createChatMarkdownRenderer({
  codeRenderer: ({ text, lang }: Tokens.Code) => {
    const language = normalizeLanguage(lang)
    const highlighted = highlightCode(text, language)
    const label = language ?? 'text'
    return [
      '<div class="chat-code-block">',
      '<div class="chat-code-block__header">',
      `<span class="chat-code-block__lang">${escapeHtml(label)}</span>`,
      '<button type="button" class="chat-code-block__copy" aria-label="复制代码">复制</button>',
      '</div>',
      `<pre class="chat-code-block__pre"><code class="hljs">${highlighted}</code></pre>`,
      '</div>',
    ].join('')
  },
})

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const renderedHTML = computed(() => {
  const text = props.message.content
  if (!text) return ''
  return renderChatMarkdown(text, {
    renderer: markdownRenderer,
    streaming: props.message.status === 'streaming',
  })
})

/* ---------------- 交互 ---------------- */

const handleCopyAnswer = async (): Promise<void> => {
  const content = props.message.content.trim()
  if (!content) {
    MessagePlugin.warning('回答内容为空')
    return
  }
  const ok = await copyToClipboard(content)
  if (ok) {
    MessagePlugin.success('已复制')
  } else {
    MessagePlugin.error('复制失败')
  }
}

const handleRegenerate = (): void => {
  emit('regenerate', props.message)
}

const handleFeedback = (rating: 'up' | 'down'): void => {
  emit('feedback', { message: props.message, rating })
}

const handleFollowUp = (question: string): void => {
  emit('follow-up', question)
}

/* ---------------- 朗读 ---------------- */

let audioEl: HTMLAudioElement | null = null
let audioUrl: string | null = null

function stopSpeaking(): void {
  if (audioEl) {
    audioEl.pause()
    audioEl = null
  }
  if (audioUrl) {
    URL.revokeObjectURL(audioUrl)
    audioUrl = null
  }
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    window.speechSynthesis.cancel()
  }
  speaking.value = false
}

/** 后端 TTS 没开（501）时退回浏览器自带的 speechSynthesis */
function speakWithBrowser(text: string): void {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : null
  if (!synth) {
    MessagePlugin.error('当前浏览器不支持语音朗读')
    return
  }
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'zh-CN'
  utterance.onend = () => {
    speaking.value = false
  }
  utterance.onerror = () => {
    speaking.value = false
  }
  synth.speak(utterance)
  speaking.value = true
}

const handleSpeak = async (): Promise<void> => {
  if (speaking.value) {
    stopSpeaking()
    return
  }
  const text = props.message.content.trim()
  if (!text) {
    MessagePlugin.warning('回答内容为空')
    return
  }
  try {
    const blob = await textToSpeech({ text })
    const url = URL.createObjectURL(blob)
    audioUrl = url
    const audio = new Audio(url)
    audioEl = audio
    audio.onended = () => {
      speaking.value = false
      stopSpeaking()
    }
    audio.onerror = () => {
      speaking.value = false
      stopSpeaking()
    }
    await audio.play()
    speaking.value = true
  } catch (err) {
    const status = (err as { status?: number })?.status
    // 501 = 后端 TTS 未启用 → 退回浏览器
    if (status === 501 || status === 404 || status === 503) {
      speakWithBrowser(text)
      return
    }
    MessagePlugin.error(err instanceof Error ? err.message : '朗读失败')
  }
}

onBeforeUnmount(() => {
  stopSpeaking()
})

/* ---------------- Markdown 内的点击代理 ---------------- */

function handleMarkdownClick(e: MouseEvent): void {
  const target = e.target as HTMLElement | null
  if (!target) return

  // 代码块的「复制」按钮
  const copyBtn = target.closest?.('.chat-code-block__copy') as HTMLElement | null
  if (copyBtn) {
    e.preventDefault()
    e.stopPropagation()
    const block = copyBtn.closest('.chat-code-block')
    const code = block?.querySelector('code')?.textContent ?? ''
    void copyToClipboard(code).then((ok) => {
      if (ok) MessagePlugin.success('代码已复制')
      else MessagePlugin.error('复制失败')
    })
    return
  }

  // 图片 → 全屏预览
  if (target.tagName === 'IMG') {
    const src = target.getAttribute('src')
    if (src) {
      e.preventDefault()
      e.stopPropagation()
      previewImages.value = [src]
      previewIndex.value = 0
      previewVisible.value = true
    }
  }
}

onMounted(() => {
  nextTick(() => {
    parentMd.value?.addEventListener('click', handleMarkdownClick, true)
  })
})

onBeforeUnmount(() => {
  parentMd.value?.removeEventListener('click', handleMarkdownClick, true)
})
</script>

<style lang="less" scoped>
@import '../../../components/css/chat-markdown.less';
@import '../../../components/css/chat-message-shared.less';
@import '../../../components/css/chat-citations.less';

.bot_msg {
  border-radius: var(--app-radius-xs);
  color: var(--td-text-color-primary);
  font-size: var(--app-text-xl);
  margin-right: auto;
  width: 100%;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
}

.bot_msg_stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.content-wrapper {
  padding: 2px 0;
}

.markdown-content {
  // Chat Markdown visual styles are centralized in chat-markdown.less.
  // Do not add element-level Markdown rules here; update the shared mixin.
  .chat-markdown-typography();
  .chat-citation-pills();
}

.mentioned_items {
  .chat-mentioned-items();
}

.mentioned_tag {
  .chat-mentioned-tag();
}

.bot_msg_error {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
  padding: 8px 10px;
  border-radius: var(--app-radius-md);
  background: var(--td-error-color-light);
  color: var(--td-error-color);
  font-size: var(--app-text-sm);
}

.bot_msg_retry {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-sm);
}

.is-spinning {
  animation: wk-spin 0.8s linear infinite;
}
</style>
