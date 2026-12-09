/**
 * 对话流的状态封装（页面级胶水）
 * ---------------------------------------------------------------
 * T3 的 `useStream()` 只管「一条流」的累加；对话页要管的是**整个会话**：
 * 轮次编号、历史合并（往数组**前面**拼老消息）、回滚、重新生成、重试。
 *
 * 这个 composable 就是那层胶水。
 *
 * ⚠️ **两个必须写对的点**：
 *
 * 1. **历史往上翻页要把老消息拼到数组前面**，并且**用消息 id 当 key**。
 *    用 index 当 key 的话，每翻一页整列表都会重建 —— 白屏。
 *    （WeKnora 源码里明确注释过这个坑。）
 *
 * 2. **重新生成必须先 `DELETE /chat/{uuid}/last-turn` 回滚**，再重发同一个提问。
 *    不回滚的话模型是在旧答案上改写，而不是换一个答案。
 */

import { fetchEventSource } from '@microsoft/fetch-event-source'
import { getCurrentInstance, onUnmounted, ref, type Ref } from 'vue'
import { getMessageList, rollbackLastTurn } from '@/api/chat'
import { openChatStream, type ChatStreamHandlers, type StreamHandle } from '@/api/chat/streame'
import { ACCEPT_LANGUAGE, apiUrl, generateRequestId } from '@/utils/request'
import { getAuthToken, isTokenExemptPath } from '@/utils/auth'
import type {
  FindChatHistoryMessageItem,
  SseKnowledgeItem,
  SseSourceItem,
} from '@/types/api'

/* ==================================================================
 * 类型
 * ================================================================== */

export type ChatRole = 'user' | 'assistant'
export type ChatMessageStatus = 'completed' | 'streaming' | 'error'

/** 输入区上传的图片（本地预览用 dataURL） */
export interface UploadedImage {
  /** 本地唯一 id */
  id: string
  name: string
  /** dataURL，直接塞进 <img src> */
  url: string
  /** 原始 File —— 看图说话走 multipart 时要用 */
  file: File
}

/** @提及的资源（知识库 / 文件 / 工具……）—— 消息气泡顶部的标签 */
export interface MentionItem {
  id: string
  name: string
  type: 'kb' | 'file' | 'tag' | 'mcp' | 'skill' | 'tool'
  /** 知识库子类型：faq 是问答库，其余是文档库 */
  kb_type?: 'faq' | 'kb'
}

export interface ChatMessage {
  /** 唯一 key：历史用后端 id，新消息用本地 id —— **绝不能用数组下标** */
  id: string
  role: ChatRole
  content: string
  /** 深度思考链（`thinking` 事件累加） */
  reasoning: string
  /** 联网搜索来源（`source` 事件） */
  sources: SseSourceItem[]
  /** 知识库命中块（`knowledge` 事件） */
  knowledge: SseKnowledgeItem[]
  status: ChatMessageStatus
  error: string | null
  /** 后端「正在重试」提示 */
  retryHint: string | null
  /** "yyyy-MM-dd HH:mm:ss" */
  createTime: string
  /** 第几轮（从 1 开始）—— 点赞点踩要用 */
  turnIndex: number
  model: string | null
  /** 用户消息带的图片 */
  images: UploadedImage[]
  /** 用户消息 @提及的资源（知识库 / 文件……） */
  mentionedItems: MentionItem[]
}

export interface SendPayload {
  message: string
  modelName?: string
  networkSearch?: boolean
  temperature?: number
  /** 逗号分隔的工具短名；'none' = 全关，'all' = 全开 */
  tools?: string
  images?: UploadedImage[]
  /** @提及的资源 */
  mentionedItems?: MentionItem[]
  /**
   * 智能体 ID（catalog `t_ai_agent.id`）。
   *
   * ⚠️ **`undefined` = 不传这个字段** —— 后端按「没传」处理，
   *    行为与没有智能体这个概念时逐字段一致。`JSON.stringify` 会把
   *    值为 `undefined` 的键整个丢掉，所以请求体跟改造前一模一样。
   *
   * 合并规则：**请求显式传了的优先，智能体只填请求没传的那几项**
   *    （系统提示词 / 模型 / 温度 / 工具 / 联网搜索）。
   */
  agentId?: number
}

export interface UseChatStreamOptions {
  /** 当前会话 id */
  chatId: Ref<string>
  /** 首屏历史条数 */
  pageSize?: number
  /** 出错回调（页面用它弹 toast） */
  onError?: (message: string) => void
}

export interface UseChatStreamResult {
  messages: Ref<ChatMessage[]>
  /** 首屏历史加载中（显示骨架屏） */
  loading: Ref<boolean>
  /** 往上翻页加载中 */
  loadingMore: Ref<boolean>
  /** 还有更早的历史吗 */
  hasMore: Ref<boolean>
  /** 正在流式 */
  isStreaming: Ref<boolean>
  /** 当前这一轮的错误 */
  error: Ref<string | null>
  /** 消息总数（历史 + 本地） */
  totalTurns: Ref<number>
  loadHistory: () => Promise<void>
  loadMoreHistory: () => Promise<void>
  send: (payload: SendPayload) => Promise<void>
  regenerate: (assistantMessageId: string) => Promise<void>
  abort: () => void
  reset: () => void
}

/* ==================================================================
 * 工具
 * ================================================================== */

/** 本地 id 计数器 —— 保证同一次会话里不重复 */
let localIdSeq = 0
function nextLocalId(prefix: string): string {
  localIdSeq += 1
  return `${prefix}-${Date.now().toString(36)}-${localIdSeq}`
}

/** 把后端时间戳规整成 "yyyy-MM-dd HH:mm:ss" */
function normalizeTime(raw?: string | null): string {
  if (!raw) return ''
  return raw.replace('T', ' ').replace(/\.\d+Z?$/, '').replace(/Z$/, '')
}

/** 现在的时间戳（和后端格式一致） */
function nowStamp(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(
    d.getMinutes(),
  )}:${pad(d.getSeconds())}`
}

/** 后端消息 → 页面消息 */
function fromHistory(item: FindChatHistoryMessageItem): ChatMessage | null {
  const role: ChatRole | null =
    item.role === 'user' ? 'user' : item.role === 'assistant' ? 'assistant' : null
  if (!role) return null
  return {
    id: `m-${item.id}`,
    role,
    content: item.content ?? '',
    reasoning: item.reasoning ?? '',
    sources: [],
    knowledge: [],
    status: item.status === 'error' ? 'error' : 'completed',
    error: item.status === 'error' ? '本轮回答未完成' : null,
    retryHint: null,
    createTime: normalizeTime(item.createTime),
    turnIndex: 0,
    model: item.model ?? null,
    images: [],
    mentionedItems: [],
  }
}

/**
 * 重算轮次编号。
 *
 * 轮次 = 第几个「用户提问」。往上翻页会把老消息拼到前面，
 * 拼完必须整体重算 —— 否则前半段的轮次号会错位（点赞点踩就提交到别的轮次上了）。
 */
function reindexTurns(list: ChatMessage[]): void {
  let turn = 0
  for (const msg of list) {
    if (msg.role === 'user') turn += 1
    msg.turnIndex = turn
  }
}

/* ==================================================================
 * multipart SSE（看图说话）
 * ------------------------------------------------------------------
 * `POST /v1/multimodal-chats/generateStream` 是 multipart：文件字段 `file` + `message` + `model`。
 * ⚠️ 不能手写 Content-Type —— 浏览器要自己带 boundary。
 * ⚠️ 这个通道**不支持 agentId**（后端主对话接口才认智能体）。
 * ⚠️ **鉴权头要自己拼** —— SSE 不过 axios 拦截器，缺了 `Authorization`
 *    后端切 enforced 之后这条通道会直接 401（看图说话整个不可用）。
 * ================================================================== */

/**
 * 组装 multipart SSE 的请求头。
 *
 * ⚠️ **必须带 `Authorization`** —— 这条通道走 `fetchEventSource`，不过 axios 拦截器，
 *    不会自动加 token。缺了它，后端切 enforced 之后看图说话会直接 401。
 * ⚠️ **不要手写 `Content-Type`** —— multipart 的 boundary 得让浏览器自己生成。
 */
function buildMultipartHeaders(path: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'text/event-stream',
    'Accept-Language': ACCEPT_LANGUAGE,
    'X-Request-Id': generateRequestId(12),
  }
  if (!isTokenExemptPath(path)) {
    const token = getAuthToken()
    if (token) headers.Authorization = `Bearer ${token}`
  }
  return headers
}

function openMultipartChatStream(
  path: string,
  form: FormData,
  handlers: ChatStreamHandlers = {},
): StreamHandle {
  const controller = new AbortController()
  const url = apiUrl(path)

  const done = (async () => {
    try {
      await fetchEventSource(url, {
        method: 'POST',
        headers: buildMultipartHeaders(path),
        body: form,
        signal: controller.signal,
        openWhenHidden: true,
        onopen: async (res) => {
          if (!res.ok) throw new Error(`连接失败(HTTP ${res.status})`)
          const contentType = res.headers.get('content-type') || ''
          if (!contentType.includes('text/event-stream')) {
            throw new Error(`响应不是事件流(${contentType || '未知类型'})`)
          }
          handlers.onOpen?.()
        },
        onmessage: (ev) => {
          const eventName = ev.event || 'message'
          const data = ev.data ?? ''
          switch (eventName) {
            case 'message': {
              const delta = safeParseText(data)
              if (delta) handlers.onContent?.(delta)
              break
            }
            case 'thinking': {
              const delta = safeParseText(data)
              if (delta) handlers.onReasoning?.(delta)
              break
            }
            case 'source': {
              const list = safeParseArray<SseSourceItem>(data)
              if (list.length) handlers.onSources?.(list)
              break
            }
            case 'knowledge': {
              const list = safeParseArray<SseKnowledgeItem>(data)
              if (list.length) handlers.onKnowledge?.(list)
              break
            }
            case 'retry': {
              handlers.onRetry?.(safeParseText(data))
              break
            }
            case 'error': {
              handlers.onError?.(safeParseText(data) || '本轮对话失败')
              controller.abort()
              break
            }
            default:
              break
          }
        },
        onerror: (err) => {
          throw err instanceof Error ? err : new Error(String(err))
        },
        onclose: () => {
          handlers.onClose?.()
        },
      })
    } finally {
      controller.abort()
    }
  })()

  return { abort: () => controller.abort(), done }
}

function safeParseText(data: string): string {
  if (!data) return ''
  try {
    const parsed = JSON.parse(data) as { v?: unknown }
    if (parsed && typeof parsed === 'object' && typeof parsed.v === 'string') return parsed.v
  } catch {
    /* 不是 JSON —— 按裸文本处理 */
  }
  return data
}

function safeParseArray<T>(data: string): T[] {
  if (!data) return []
  try {
    const parsed = JSON.parse(data) as unknown
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return []
  }
}

/* ==================================================================
 * composable
 * ================================================================== */

export function useChatStream(options: UseChatStreamOptions): UseChatStreamResult {
  const pageSize = options.pageSize ?? 20

  const messages = ref<ChatMessage[]>([])
  const loading = ref(false)
  const loadingMore = ref(false)
  const hasMore = ref(false)
  const isStreaming = ref(false)
  const error = ref<string | null>(null)
  const totalTurns = ref(0)

  let nextCursor: string | null = null
  let handle: StreamHandle | null = null
  /** 递增代数：旧流的事件不得污染新一轮的状态 */
  let generation = 0
  /**
   * 正在流式输出的那条助手消息的 **id**。
   *
   * ⚠️ **必须存 id，不能存消息对象引用**：
   * 流式更新走的是「整体替换数组元素」（`messages.value = messages.value.map(...)`），
   * 每来一个分片就换一个新对象。存对象引用的话，手里那个引用会永远停在
   * 初始状态（content 空、status 'streaming'），收尾时读到的是过期数据。
   */
  let inFlightId: string | null = null
  /**
   * 上一轮用的智能体 ID。
   *
   * ⚠️ 「重新生成」必须沿用**同一个**智能体 —— 否则回滚后重发就换了个配置。
   */
  let lastAgentId: number | undefined

  /**
   * 收尾「正在流式输出」的那条助手消息。
   *
   * ⚠️ 没有它，用户点「停止」后那条消息会**永远卡在 `status='streaming'`**：
   * 操作条不出现、检索进度一直转圈 —— 看起来像还在生成，实际连接早断了。
   *
   * 有正文 → `completed`（半截正文也算数，用户看得见已生成的内容）；
   * 没正文 → `error`（并给一句中文原因）。
   */
  function finalizeInFlight(): void {
    const id = inFlightId
    if (!id) return
    inFlightId = null
    messages.value = messages.value.map((m) => {
      if (m.id !== id || m.status !== 'streaming') return m
      const hasContent = m.content.trim().length > 0
      return {
        ...m,
        status: hasContent ? 'completed' : 'error',
        error: hasContent ? m.error : (m.error ?? '已停止生成'),
      }
    })
  }

  const reset = (): void => {
    messages.value = []
    loading.value = false
    loadingMore.value = false
    hasMore.value = false
    isStreaming.value = false
    error.value = null
    totalTurns.value = 0
    nextCursor = null
    generation += 1
    handle?.abort()
    handle = null
    inFlightId = null
  }

  const abort = (): void => {
    generation += 1
    // ⚠️ **顺序要紧：先收尾，再断连接**
    // handle.abort() 会同步触发 onClose，而 onClose 会把 inFlight 置 null；
    // 若先断连接，等执行到 finalizeInFlight() 时已经找不到那条消息了，
    // 助手消息就会永远卡在 status='streaming'（正文空、操作条不出现、无错误提示）。
    finalizeInFlight()
    handle?.abort()
    handle = null
    isStreaming.value = false
  }

  /* ---------------- 历史 ---------------- */

  /** 首屏历史（最新一页） */
  async function loadHistory(): Promise<void> {
    const chatId = options.chatId.value
    if (!chatId) return
    loading.value = true
    error.value = null
    try {
      const meta = await getMessageList({ chatId, size: pageSize })
      const list = Array.isArray(meta.data) ? meta.data : []
      const mapped = list
        .map(fromHistory)
        .filter((m): m is ChatMessage => m !== null)
      messages.value = mapped
      reindexTurns(messages.value)
      nextCursor = meta.nextCursor ?? null
      hasMore.value = Boolean(meta.hasMore && nextCursor)
      totalTurns.value = meta.totalTurns ?? mapped.length
    } catch (err) {
      error.value = err instanceof Error ? err.message : '历史消息加载失败'
      messages.value = []
      hasMore.value = false
      nextCursor = null
    } finally {
      loading.value = false
    }
  }

  /**
   * 往上翻页 —— **把老消息拼到数组前面**。
   *
   * ⚠️ 拼完要重算轮次号（reindexTurns），否则前半段的 turnIndex 会错位。
   */
  async function loadMoreHistory(): Promise<void> {
    const chatId = options.chatId.value
    if (!chatId || loadingMore.value || !hasMore.value || !nextCursor) return
    loadingMore.value = true
    try {
      const meta = await getMessageList({ chatId, size: pageSize, cursor: nextCursor })
      const list = Array.isArray(meta.data) ? meta.data : []
      const mapped = list
        .map(fromHistory)
        .filter((m): m is ChatMessage => m !== null)
      // 去重：游标分页可能因为同时间戳而重叠
      const seen = new Set(messages.value.map((m) => m.id))
      const older = mapped.filter((m) => !seen.has(m.id))
      messages.value = [...older, ...messages.value]
      reindexTurns(messages.value)
      nextCursor = meta.nextCursor ?? null
      hasMore.value = Boolean(meta.hasMore && nextCursor)
    } catch (err) {
      options.onError?.(err instanceof Error ? err.message : '历史消息加载失败')
    } finally {
      loadingMore.value = false
    }
  }

  /* ---------------- 发送 ---------------- */

  function pushUserMessage(payload: SendPayload): ChatMessage {
    const msg: ChatMessage = {
      id: nextLocalId('u'),
      role: 'user',
      content: payload.message,
      reasoning: '',
      sources: [],
      knowledge: [],
      status: 'completed',
      error: null,
      retryHint: null,
      createTime: nowStamp(),
      turnIndex: 0,
      model: payload.modelName ?? null,
      images: payload.images ?? [],
      mentionedItems: payload.mentionedItems ?? [],
    }
    messages.value = [...messages.value, msg]
    reindexTurns(messages.value)
    return msg
  }

  function pushAssistantMessage(): ChatMessage {
    const msg: ChatMessage = {
      id: nextLocalId('a'),
      role: 'assistant',
      content: '',
      reasoning: '',
      sources: [],
      knowledge: [],
      status: 'streaming',
      error: null,
      retryHint: null,
      createTime: nowStamp(),
      turnIndex: 0,
      model: null,
      images: [],
      mentionedItems: [],
    }
    messages.value = [...messages.value, msg]
    reindexTurns(messages.value)
    return msg
  }

  /** 把流式增量写进某条助手消息 */
  function createHandlers(target: ChatMessage, myGeneration: number): ChatStreamHandlers {
    const patch = (fn: (msg: ChatMessage) => void) => {
      if (myGeneration !== generation) return
      // 逐条替换整个数组 —— Vue 3 的 ref 是深响应式，直接改对象字段也能触发，
      // 但这里统一走整体替换，避免旧引用残留。
      messages.value = messages.value.map((m) => {
        if (m.id !== target.id) return m
        const next = { ...m }
        fn(next)
        return next
      })
    }
    return {
      onContent: (delta) => patch((m) => {
        m.content += delta
      }),
      onReasoning: (delta) => patch((m) => {
        m.reasoning += delta
      }),
      onSources: (list) => patch((m) => {
        m.sources = list
      }),
      onKnowledge: (list) => patch((m) => {
        m.knowledge = list
      }),
      onRetry: (message) => patch((m) => {
        // 后端重试 = 上一遍作废 → 思考链清掉（后端注释里明确说了这点）
        m.reasoning = ''
        m.content = ''
        m.retryHint = message
      }),
      onError: (message) => patch((m) => {
        m.status = 'error'
        m.error = message
      }),
      onClose: () => {
        patch((m) => {
          if (m.status === 'streaming') {
            m.status = m.content.trim() ? 'completed' : 'error'
            if (!m.content.trim() && !m.error) m.error = '本轮没有返回内容'
          }
        })
        // 流正常结束 → 本轮不再需要收尾
        if (inFlightId === target.id) inFlightId = null
      },
    }
  }

  async function send(payload: SendPayload): Promise<void> {
    const chatId = options.chatId.value
    const text = (payload.message ?? '').trim()
    if (!text && !(payload.images && payload.images.length)) return

    abort()
    error.value = null

    // 记下这一轮用的智能体，「重新生成」要沿用
    lastAgentId = payload.agentId

    pushUserMessage({ ...payload, message: text })
    const assistant = pushAssistantMessage()
    const myGeneration = generation
    // 记下「本轮正在流式输出的那条」的 id —— 中断时要靠它收尾（见 finalizeInFlight）
    inFlightId = assistant.id

    isStreaming.value = true

    // ⚠️ 带图走「看图说话」的 multipart 通道（后端主对话接口不收文件）
    if (payload.images && payload.images.length) {
      const form = new FormData()
      form.append('file', payload.images[0].file, payload.images[0].name)
      form.append('message', text || '描述一下这张图片')
      if (payload.modelName) form.append('model', payload.modelName)
      handle = openMultipartChatStream(
        '/v1/multimodal-chats/generateStream',
        form,
        createHandlers(assistant, myGeneration),
      )
    } else {
      handle = openChatStream(
        {
          url: '/v1/chat/completions',
          method: 'POST',
          body: {
            message: text,
            chatId,
            modelName: payload.modelName,
            networkSearch: payload.networkSearch === true,
            temperature: payload.temperature,
            tools: payload.tools,
            // ⚠️ 不选智能体时这里是 `undefined` → 这个键不会出现在请求体里
            agentId: payload.agentId,
          },
        },
        createHandlers(assistant, myGeneration),
      )
    }

    try {
      await handle.done
    } catch (e) {
      if (myGeneration !== generation) return
      const message = e instanceof Error ? e.message : '本轮对话失败'
      error.value = message
      messages.value = messages.value.map((m) =>
        m.id === assistant.id ? { ...m, status: 'error' as const, error: message } : m,
      )
      options.onError?.(message)
    } finally {
      if (myGeneration === generation) {
        isStreaming.value = false
        handle = null
      }
    }
  }

  /* ---------------- 重新生成 ---------------- */

  /** 找到某条助手消息对应的用户提问 */
  function questionOf(
    assistantMessageId: string,
  ): { text: string; images: UploadedImage[]; mentionedItems: MentionItem[] } | null {
    const idx = messages.value.findIndex((m) => m.id === assistantMessageId)
    if (idx <= 0) return null
    const user = messages.value[idx - 1]
    if (!user || user.role !== 'user') return null
    return { text: user.content, images: user.images, mentionedItems: user.mentionedItems }
  }

  /**
   * 重新生成。
   *
   * ⚠️ **顺序不能错**：先 `DELETE /chat/{uuid}/last-turn` 回滚，
   *    再重发同一个提问。不回滚的话模型是在旧答案上改写。
   */
  async function regenerate(assistantMessageId: string): Promise<void> {
    const chatId = options.chatId.value
    if (!chatId) return
    const target = messages.value.find((m) => m.id === assistantMessageId)
    if (!target || target.role !== 'assistant') return

    const question = questionOf(assistantMessageId)
    if (!question) return

    // 找到这条助手消息在数组里的位置，把「用户消息 + 助手消息」一起摘掉
    const idx = messages.value.findIndex((m) => m.id === assistantMessageId)
    const userMsg = messages.value[idx - 1]
    const model = target.model ?? userMsg?.model ?? undefined

    // 先停掉正在跑的流，避免和回滚抢
    abort()

    try {
      await rollbackLastTurn(chatId)
    } catch (err) {
      options.onError?.(err instanceof Error ? err.message : '回滚本轮失败')
      return
    }

    // 本地也把这一轮摘掉
    messages.value = messages.value.filter((m) => m.id !== assistantMessageId && m.id !== userMsg?.id)
    reindexTurns(messages.value)

    await send({
      message: question.text,
      modelName: model ?? undefined,
      images: question.images,
      mentionedItems: question.mentionedItems,
      // ⚠️ 沿用上一轮的智能体 —— 换了配置就不是「重新生成」了
      agentId: lastAgentId,
    })
  }

  // 组件卸载时中断（避免泄漏连接）；非组件上下文（纯 TS）不注册
  if (getCurrentInstance()) {
    onUnmounted(() => {
      handle?.abort()
      handle = null
    })
  }

  return {
    messages,
    loading,
    loadingMore,
    hasMore,
    isStreaming,
    error,
    totalTurns,
    loadHistory,
    loadMoreHistory,
    send,
    regenerate,
    abort,
    reset,
  }
}
