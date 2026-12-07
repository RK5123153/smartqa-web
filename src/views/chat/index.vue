<template>
  <div
    class="chat"
    :class="{ 'has-references-panel': referencesVisible }"
    :style="{ '--references-panel-width': `${REFERENCES_PANEL_WIDTH}px` }"
  >
    <!-- 顶栏（40px） -->
    <div class="chat-topbar">
      <ChatHeader
        :session="currentSession"
        @renamed="handleRenamed"
        @deleted="handleDeleted"
      />
      <!--
        智能体选择：**不选 = 不用智能体**（请求体里根本不带 agentId，
        行为与没有智能体这个概念时完全一致）。
      -->
      <AgentSelector v-model="selectedAgentId" class="chat-topbar__agent" />
    </div>

    <div class="chat_thread" :style="{ '--chat-composer-height': `${composerHeight}px` }">
      <!-- 消息流 -->
      <div ref="scrollContainer" class="chat_scroll_box" @scroll="handleScroll">
        <div class="chat_scroll_content">
          <div class="msg_list">
            <!-- 历史加载骨架屏 -->
            <div v-if="loading && messages.length === 0" class="msg-skeleton-list">
              <div class="msg-skeleton msg-skeleton-user">
                <t-skeleton
                  animation="gradient"
                  :row-col="[{ width: '45%', height: '36px', type: 'rect' }]"
                />
              </div>
              <div class="msg-skeleton msg-skeleton-bot">
                <t-skeleton
                  animation="gradient"
                  :row-col="[
                    { width: '80%', height: '16px' },
                    { width: '100%', height: '16px' },
                    { width: '60%', height: '16px' },
                  ]"
                />
              </div>
              <div class="msg-skeleton msg-skeleton-user">
                <t-skeleton
                  animation="gradient"
                  :row-col="[{ width: '35%', height: '36px', type: 'rect' }]"
                />
              </div>
              <div class="msg-skeleton msg-skeleton-bot">
                <t-skeleton
                  animation="gradient"
                  :row-col="[
                    { width: '70%', height: '16px' },
                    { width: '90%', height: '16px' },
                  ]"
                />
              </div>
            </div>

            <!-- 推荐问题（空会话时） -->
            <SuggestedQuestions
              v-if="messages.length === 0 && !loading"
              :questions="suggestedQuestions"
              :loading="suggestedLoading"
              :initial-load="suggestedInitialLoad"
              @select="handleSuggestedSelect"
              @refresh="refreshSuggestedQuestions"
            />

            <!-- 消息列表 -->
            <!--
              ⚠️ key 必须用消息 id —— 往上翻页会把老消息拼到**数组前面**，
              用 index 当 key 会让所有已渲染消息的 key 漂移 → 整个列表销毁重建 → 白屏。
            -->
            <div
              v-for="(message, index) in messages"
              :key="message.id"
              class="msg-item-wrapper"
              :data-message-id="message.id"
            >
              <MessageTimestamp v-if="shouldShowTimestamp(index)" :value="message.createTime" />
              <div class="message-row">
                <UserMsg
                  v-if="message.role === 'user'"
                  :content="message.content"
                  :mentioned-items="message.mentionedItems"
                  :images="message.images"
                  :create-time="message.createTime"
                />
                <BotMsg
                  v-else
                  :message="message"
                  :question="questionOf(index)"
                  :can-regenerate="isLastAssistant(message)"
                  :is-streaming="message.status === 'streaming'"
                  :rating="feedbackOf(message)"
                  :regenerating="regeneratingId === message.id"
                  :show-follow-ups="message.status === 'completed' && isLastAssistant(message)"
                  @regenerate="handleRegenerate"
                  @feedback="handleFeedback"
                  @open-references="handleOpenReferences"
                  @follow-up="handleFollowUp"
                />
              </div>
            </div>

            <!-- 全局等待指示器 -->
            <div v-if="isStreaming && !hasLiveAssistant" class="chat-global-wait" role="status">
              <span class="chat-global-wait__spinner" aria-hidden="true"></span>
            </div>
          </div>
        </div>
      </div>

      <!-- 输入区（绝对定位在底部） -->
      <div ref="composerElement" class="chat_composer">
        <div class="input-container">
          <!-- 回到底部 -->
          <transition name="scroll-btn-fade">
            <div v-show="userHasScrolledUp" class="scroll-to-bottom-btn" @click="onClickScrollToBottom">
              <t-icon name="chevron-down" size="18px" />
            </div>
          </transition>

          <InputField
            ref="inputFieldRef"
            :is-replying="isStreaming"
            @send-msg="handleSend"
            @stop-generation="stopGeneration"
          />
        </div>
      </div>
    </div>

    <!-- 引用来源右抽屉 -->
    <ChatReferencesDrawer
      v-model:visible="referencesVisible"
      :sources="referenceSources"
      :knowledge="referenceKnowledge"
      :width="REFERENCES_PANEL_WIDTH"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { MessagePlugin } from 'tdesign-vue-next'
import ChatHeader, { type ChatHeaderSession } from '@/components/ChatHeader.vue'
import InputField, { type InputSendPayload } from '@/components/Input-field.vue'
import AgentSelector from '@/components/chat/AgentSelector.vue'
import MessageTimestamp from '@/components/chat/MessageTimestamp.vue'
import { SuggestedQuestions, type SuggestedQuestion } from '@/components/suggested-questions'
import { getChatList, submitFeedback } from '@/api/chat'
import { useChatStream, type ChatMessage } from '@/composables/useChatStream'
import { useMenuStore } from '@/stores/menu'
import UserMsg from './components/usermsg.vue'
import BotMsg from './components/botmsg.vue'
import ChatReferencesDrawer from './components/ChatReferencesDrawer.vue'

/** 引用面板宽度（px） */
const REFERENCES_PANEL_WIDTH = 420

/** 往上翻页的触发阈值（离顶部多少像素内开始加载） */
const LOAD_MORE_THRESHOLD = 48

/** 相邻两条消息的展示时间戳的最小间隔 */
const TIMESTAMP_GAP_MS = 5 * 60 * 1000

/** 新建对话页写死的推荐问题（贴合「智能客服 / RAG」场景） */
const DEFAULT_SUGGESTED_QUESTIONS: SuggestedQuestion[] = [
  { question: '这个知识库里都收录了哪些内容？' },
  { question: '帮我总结一下退款政策的关键条款' },
  { question: '客户最常问的十个问题是什么？' },
  { question: '如何配置一个带联网搜索的问答助手？' },
  { question: '知识库检索是怎么做向量匹配的？' },
  { question: '给我一份新员工入职指南' },
  { question: '如何排查「回答为空」这个故障？' },
  { question: '支持哪些模型，各自适合什么场景？' },
]

const route = useRoute()
const router = useRouter()
const menuStore = useMenuStore()

const chatId = ref(String(route.params.chatId ?? ''))

const scrollContainer = ref<HTMLElement | null>(null)
const composerElement = ref<HTMLElement | null>(null)
const composerHeight = ref(0)
const inputFieldRef = ref<InstanceType<typeof InputField> | null>(null)

const userHasScrolledUp = ref(false)
const lastScrollTop = ref(0)
const referencesVisible = ref(false)
const referenceSources = ref<ChatMessage['sources']>([])
const referenceKnowledge = ref<ChatMessage['knowledge']>([])
const regeneratingId = ref<string | null>(null)
/** 每条消息的评分（up / down） */
const feedbackMap = ref<Record<string, 'up' | 'down'>>({})
/**
 * 当前选中的智能体；`null` = 不用智能体。
 *
 * ⚠️ **`null` 时请求体里根本不带 `agentId`** —— 行为与没有智能体这个概念时完全一致。
 */
const selectedAgentId = ref<number | null>(null)

const {
  messages,
  loading,
  loadingMore,
  hasMore,
  isStreaming,
  loadHistory,
  loadMoreHistory,
  send,
  regenerate,
  abort,
} = useChatStream({ chatId })

/* ---------------- 会话信息（顶栏） ---------------- */

const currentSession = ref<ChatHeaderSession | null>(null)

function toHeaderSession(item: {
  id: number
  uuid: string
  summary: string
}): ChatHeaderSession {
  return {
    id: String(item.id ?? ''),
    uuid: item.uuid,
    title: item.summary || '未命名会话',
  }
}

/**
 * 找到当前会话的**数字 id**（重命名接口要的是它，不是 uuid）。
 *
 * ⚠️ `POST /chat/new` 只返回 `{uuid, summary}` —— 没有数字 id，
 *    所以新会话要等它在 `/chat/list` 里出现才拿得到。这里翻页找一下。
 */
async function ensureSessionLoaded(): Promise<void> {
  const id = chatId.value
  if (!id) return

  const inStore = menuStore.sessions.find((s) => s.uuid === id)
  if (inStore && inStore.id) {
    currentSession.value = {
      id: inStore.id,
      uuid: inStore.uuid,
      title: inStore.title,
      isPinned: inStore.isPinned,
    }
    return
  }

  let cursor: string | null = null
  for (let page = 0; page < 20; page += 1) {
    try {
      const meta = await getChatList(cursor ? { size: 50, cursor } : { size: 50 })
      const list = Array.isArray(meta.data) ? meta.data : []
      const found = list.find((item) => item.uuid === id)
      if (found) {
        const session = toHeaderSession(found)
        currentSession.value = session
        menuStore.prependSession({
          id: session.id,
          uuid: session.uuid,
          title: session.title ?? '未命名会话',
          model: found.model ?? null,
          webSearch: found.webSearch ?? null,
          messageCount: found.messageCount,
          createTime: found.createTime ?? null,
          updateTime: found.updateTime ?? null,
        })
        return
      }
      if (!meta.hasMore || !meta.nextCursor) break
      cursor = meta.nextCursor
    } catch {
      break
    }
  }

  // 兜底：至少让顶栏显示 uuid（改名会失败，但不至于空着）
  currentSession.value = { id: '', uuid: id, title: '对话' }
}

function handleRenamed(payload: { id: string; title: string }): void {
  if (currentSession.value) {
    currentSession.value = { ...currentSession.value, title: payload.title }
  }
  const inStore = menuStore.sessions.find((s) => s.id === payload.id)
  if (inStore) inStore.title = payload.title
}

function handleDeleted(uuid: string): void {
  menuStore.deleteSession(uuid)
  void router.push('/platform/creatChat')
}

/* ---------------- 滚动 ---------------- */

const atBottom = (el: HTMLElement): boolean =>
  el.scrollHeight - el.clientHeight - el.scrollTop <= 2

function scrollToBottom(): void {
  const el = scrollContainer.value
  if (!el) return
  el.scrollTop = el.scrollHeight
}

function onClickScrollToBottom(): void {
  userHasScrolledUp.value = false
  void nextTick(() => scrollToBottom())
}

/** 往上滑 → 加载更早的历史（老消息拼到数组前面） */
let scrollTopTimer: number | null = null
let pendingPrependHeight: number | null = null

function handleScroll(): void {
  const el = scrollContainer.value
  if (!el) return

  const top = el.scrollTop
  if (top < lastScrollTop.value - 1) {
    userHasScrolledUp.value = true
  } else if (top > lastScrollTop.value + 1 && atBottom(el)) {
    userHasScrolledUp.value = false
  }
  lastScrollTop.value = top

  // 顶部触发加载更早的历史（500ms 防抖）
  if (scrollTopTimer !== null) window.clearTimeout(scrollTopTimer)
  scrollTopTimer = window.setTimeout(() => {
    scrollTopTimer = null
    void maybeLoadMore()
  }, 500)
}

async function maybeLoadMore(): Promise<void> {
  const el = scrollContainer.value
  if (!el || loadingMore.value || !hasMore.value) return
  if (el.scrollTop > LOAD_MORE_THRESHOLD) return
  // 记下加载前的滚动高度，加载完补偿滚动位置（否则视口会跳）
  pendingPrependHeight = el.scrollHeight
  await loadMoreHistory()
  await nextTick()
  if (pendingPrependHeight !== null && scrollContainer.value) {
    const delta = scrollContainer.value.scrollHeight - pendingPrependHeight
    if (delta > 0) scrollContainer.value.scrollTop += delta
    pendingPrependHeight = null
  }
}

// 新消息进来 → 贴底（用户正在往上翻历史时不动）
watch(
  () => messages.value.length,
  () => {
    if (userHasScrolledUp.value) return
    void nextTick(() => scrollToBottom())
  },
)

// 流式增量 → 贴底
watch(
  () => messages.value.map((m) => m.content.length).join(','),
  () => {
    if (userHasScrolledUp.value) return
    void nextTick(() => scrollToBottom())
  },
)

/* ---------------- 输入区高度（用 CSS 变量告诉滚动区留多少空间） ---------------- */

let resizeObserver: ResizeObserver | null = null

watch(
  [composerElement, scrollContainer],
  ([element, scroller]) => {
    if (resizeObserver) {
      resizeObserver.disconnect()
      resizeObserver = null
    }
    if (!element || !scroller) return
    const measure = (): void => {
      composerHeight.value = element.offsetHeight
    }
    measure()
    resizeObserver = new ResizeObserver(measure)
    resizeObserver.observe(element)
    resizeObserver.observe(scroller)
  },
  { flush: 'post' },
)

/* ---------------- 消息辅助 ---------------- */

/** 第 index 条消息对应的用户提问（取它前面那条 user 消息） */
function questionOf(index: number): string {
  if (index <= 0) return ''
  const previous = messages.value[index - 1]
  if (previous && previous.role === 'user') return previous.content || ''
  return ''
}

/** 只有最后一条助手消息能「重新生成」—— 回滚接口只能退最后一轮 */
function isLastAssistant(message: ChatMessage): boolean {
  if (message.role !== 'assistant') return false
  for (let i = messages.value.length - 1; i >= 0; i -= 1) {
    const item = messages.value[i]
    if (item.role !== 'assistant') continue
    return item.id === message.id
  }
  return false
}

const hasLiveAssistant = computed(() =>
  messages.value.some((m) => m.role === 'assistant' && m.status === 'streaming'),
)

/** 时间戳的展示规则：跨天或间隔 ≥ 5 分钟才显示；问答对之间不显示 */
function shouldShowTimestamp(index: number): boolean {
  const current = messages.value[index]
  if (!current?.createTime) return false
  if (index === 0) return true
  const previous = messages.value[index - 1]
  if (!previous?.createTime) return true
  // 问答相邻不插时间戳
  if (current.role === 'assistant' && previous.role === 'user') return false
  const currentTime = parseStamp(current.createTime)
  const previousTime = parseStamp(previous.createTime)
  if (!currentTime || !previousTime) return false
  if (currentTime.toDateString() !== previousTime.toDateString()) return true
  return currentTime.getTime() - previousTime.getTime() >= TIMESTAMP_GAP_MS
}

function parseStamp(raw: string): Date | null {
  if (!raw) return null
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)
    ? raw.replace(' ', 'T')
    : raw
  const d = new Date(normalized)
  return Number.isNaN(d.getTime()) ? null : d
}

function feedbackOf(message: ChatMessage): 'up' | 'down' | null {
  return feedbackMap.value[message.id] ?? null
}

/* ---------------- 发送 ---------------- */

async function handleSend(payload: InputSendPayload): Promise<void> {
  await send({
    message: payload.message,
    modelName: payload.modelName,
    networkSearch: payload.networkSearch,
    temperature: payload.temperature,
    tools: payload.tools,
    images: payload.images,
    mentionedItems: payload.mentionedItems,
    // ⚠️ 不选智能体时是 `undefined` → `JSON.stringify` 会把这个键整个丢掉
    agentId: selectedAgentId.value ?? undefined,
  })
  userHasScrolledUp.value = false
  await nextTick()
  scrollToBottom()
}

function stopGeneration(): void {
  abort()
  MessagePlugin.info('已停止生成')
}

async function handleRegenerate(message: ChatMessage): Promise<void> {
  regeneratingId.value = message.id
  try {
    // ⚠️ regenerate 内部会先 DELETE /chat/{uuid}/last-turn 回滚，再重发同一个提问
    await regenerate(message.id)
  } finally {
    regeneratingId.value = null
    userHasScrolledUp.value = false
    await nextTick()
    scrollToBottom()
  }
}

async function handleFeedback(payload: {
  message: ChatMessage
  rating: 'up' | 'down'
}): Promise<void> {
  const { message, rating } = payload
  const previous = feedbackMap.value[message.id]
  feedbackMap.value = { ...feedbackMap.value, [message.id]: rating }
  try {
    await submitFeedback({
      chatId: chatId.value,
      turnIndex: message.turnIndex || 1,
      rating,
    })
    MessagePlugin.success(rating === 'up' ? '已点赞' : '已点踩')
  } catch (err) {
    // 提交失败 → 撤销本地状态
    const restored = { ...feedbackMap.value }
    if (previous) restored[message.id] = previous
    else delete restored[message.id]
    feedbackMap.value = restored
    MessagePlugin.error(err instanceof Error ? err.message : '反馈提交失败')
  }
}

function handleOpenReferences(message: ChatMessage): void {
  referenceSources.value = message.sources
  referenceKnowledge.value = message.knowledge
  referencesVisible.value = true
}

function handleFollowUp(question: string): void {
  void inputFieldRef.value?.triggerSend(question)
}

/* ---------------- 推荐问题 ---------------- */

const suggestedQuestions = ref<SuggestedQuestion[]>([...DEFAULT_SUGGESTED_QUESTIONS])
const suggestedLoading = ref(false)
const suggestedInitialLoad = ref(true)
/** 换一批用的偏移 */
const suggestedOffset = ref(0)

function refreshSuggestedQuestions(): void {
  const pool = DEFAULT_SUGGESTED_QUESTIONS
  if (pool.length <= 4) {
    suggestedQuestions.value = [...pool].sort(() => Math.random() - 0.5)
    return
  }
  suggestedOffset.value = (suggestedOffset.value + 4) % pool.length
  const rotated = [
    ...pool.slice(suggestedOffset.value),
    ...pool.slice(0, suggestedOffset.value),
  ]
  suggestedQuestions.value = rotated.slice(0, 4)
}

function handleSuggestedSelect(item: SuggestedQuestion): void {
  void inputFieldRef.value?.triggerSend(item.question)
}

/* ---------------- 生命周期 ---------------- */

onMounted(async () => {
  await ensureSessionLoaded()
  await loadHistory()
  suggestedInitialLoad.value = false

  // 新建对话页带过来的首条提问 —— 这里发出去
  const firstQuery = menuStore.consumeFirstQuery()
  if (firstQuery) {
    userHasScrolledUp.value = false
    await send({ message: firstQuery, agentId: selectedAgentId.value ?? undefined })
    await nextTick()
    scrollToBottom()
  }
})

onBeforeUnmount(() => {
  if (scrollTopTimer !== null) window.clearTimeout(scrollTopTimer)
  resizeObserver?.disconnect()
  resizeObserver = null
})

// 切换会话（左侧栏点另一个会话）
watch(
  () => route.params.chatId,
  (value) => {
    const nextId = String(value ?? '')
    if (nextId === chatId.value) return
    chatId.value = nextId
    feedbackMap.value = {}
    referencesVisible.value = false
    userHasScrolledUp.value = false
    void (async () => {
      await ensureSessionLoaded()
      await loadHistory()
      await nextTick()
      scrollToBottom()
    })()
  },
)
</script>

<style lang="less" scoped>
.chat {
  padding: 0;
  --chat-content-inset: 20px;
  box-sizing: border-box;
  flex: 1;
  min-height: 0;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  max-width: 100%;
  min-width: 400px;
  width: 100%;

  &.has-references-panel {
    @media (min-width: 960px) {
      padding-right: var(--references-panel-width, 420px);
      box-sizing: border-box;
    }
  }
}

.chat-topbar {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 0 0 var(--app-chat-header-height);
  width: 100%;
  min-width: 0;
  padding: 0 12px 0 var(--chat-content-inset, 20px);
  box-sizing: border-box;
  border-bottom: 1px solid var(--td-component-stroke);
  background: var(--td-bg-color-container);
}

/* 智能体选择器靠右（标题左边是会话名，右边留给选择器） */
.chat-topbar__agent {
  margin-left: auto;
  flex-shrink: 0;
}

.chat_thread {
  position: relative;
  flex: 1;
  min-height: 0;
  width: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.chat_scroll_box {
  flex: 1;
  min-height: 0;
  width: 100%;
  padding: 8px 0 0;
  box-sizing: border-box;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  scroll-padding-bottom: var(--chat-composer-height, 0px);
  scrollbar-gutter: stable;
  scrollbar-width: thin;
  scrollbar-color: var(--td-component-stroke) transparent;

  &::-webkit-scrollbar {
    width: 6px;
  }

  &::-webkit-scrollbar-thumb {
    border-radius: var(--app-radius-sm);
    background: var(--td-component-stroke);
  }
}

.chat_scroll_content {
  display: flex;
  flex-direction: column;
  min-height: 100%;

  // 用一个「在流里的占位元素」把输入区的高度顶出来 ——
  // 最后一条消息不会被输入区盖住。
  &::after {
    content: '';
    flex: 0 0 var(--chat-composer-height, 0px);
  }
}

.msg_list {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 960px;
  flex: 1;
  margin: 0 auto;
  width: 100%;
  box-sizing: border-box;
  padding: 0 var(--chat-content-inset, 20px);
  max-width: calc(960px + 2 * var(--chat-content-inset, 20px));

  .msg-item-wrapper {
    contain: layout style;
  }

  .message-row {
    display: flex;
    flex-direction: column;
    width: 100%;
  }

  .chat-global-wait {
    display: flex;
    align-items: center;
    min-height: 28px;
    padding-left: 4px;
  }

  .chat-global-wait__spinner {
    width: 12px;
    height: 12px;
    box-sizing: border-box;
    border: 1.5px solid var(--td-component-stroke);
    border-top-color: var(--td-text-color-secondary);
    border-radius: 50%;
    animation: wk-spin 0.8s linear infinite;
  }
}

@keyframes contentFadeIn {
  from {
    opacity: 0;
    transform: translateY(6px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.msg-skeleton-list {
  display: flex;
  flex-direction: column;
  gap: 20px;
  max-width: 960px;
  padding: 16px 0;
  animation: contentFadeIn 0.3s ease-out;
}

.msg-skeleton-user {
  display: flex;
  justify-content: flex-end;
}

.msg-skeleton-bot {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-left: 4px;
}

.chat_composer {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: 12;
  padding: 16px 0 max(8px, env(safe-area-inset-bottom));
  background: var(--td-bg-color-container);
}

.input-container {
  min-height: 0;
  flex-shrink: 0;
  margin: 0 auto;
  width: 100%;
  max-width: 960px;
  box-sizing: border-box;
  position: relative;
  padding: 0 var(--chat-content-inset, 20px);
  max-width: calc(960px + 2 * var(--chat-content-inset, 20px));
}

.scroll-to-bottom-btn {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  bottom: calc(100% + 8px);
  z-index: 10;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: var(--td-bg-color-container);
  border: 1px solid var(--td-component-stroke);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: var(--td-text-color-secondary);
  transition: background-color var(--app-motion-base) ease, color var(--app-motion-base) ease,
    box-shadow var(--app-motion-base) ease;

  &:hover {
    background: var(--td-bg-color-container-hover);
    color: var(--td-text-color-primary);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  }

  &:active {
    transform: translateX(-50%) scale(0.92);
  }
}

.scroll-btn-fade-enter-active,
.scroll-btn-fade-leave-active {
  transition: opacity var(--app-motion-base) ease, transform var(--app-motion-base) ease;
}

.scroll-btn-fade-enter-from,
.scroll-btn-fade-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(8px);
}

@media (prefers-reduced-motion: reduce) {
  .chat-global-wait__spinner {
    animation: none;
  }
}
</style>
