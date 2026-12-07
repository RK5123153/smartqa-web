/**
 * SSE 客户端 —— 对话流式协议
 * ---------------------------------------------------------------
 * 参照 WeKnora `src/api/chat/streame.ts` 改写。
 *
 * ⚠️ **三个必须写对的点**（写错就是白屏 / 提问被收两遍）：
 *
 * 1. `openWhenHidden: true` —— 必须开。
 *    不开的话，`fetch-event-source` 会监听 `visibilitychange`，标签页切到后台时
 *    **abort 掉当前请求**，回到前台再 `create()` 一次 —— 对 POST 接口来说
 *    就是「同一个提问被发了两遍」，后端会记两条消息。
 *
 * 2. `onerror` 必须 `throw`。
 *    库的行为是：`onerror` 的返回值被当作「下次重连的间隔（毫秒）」，
 *    返回 `undefined` 就用默认的 1000ms → **无限重连**。
 *    只有 `throw` 才会让外层 Promise 拒绝、结束这一轮。
 *
 * 3. `thinking` / `source` / `knowledge` / `retry` / `error` 都是**自定义事件名**。
 *    `@microsoft/fetch-event-source` 的 `onmessage` 回调参数 `EventSourceMessage`
 *    里带 `event` 字段（库的 `parse.js` 里 `case 'event': message.event = value`），
 *    所以在 `onmessage` 里按 `ev.event` 分发即可，**不需要**原生 `EventSource`
 *    的 `addEventListener`（原生 EventSource 也不支持 POST）。
 *
 * 事件协议（后端 `SseChatSupport` / `CustomerChatService` 唯一真源）：
 * | event     | data                        | 含义                       |
 * |-----------|-----------------------------|----------------------------|
 * | `message` | `{"v":"分片正文"}`            | 正文增量                   |
 * | `thinking`| `{"v":"思考链增量"}`          | 深度思考增量               |
 * | `source`  | **裸 JSON 数组** `[{title,url}]` | 联网搜索来源           |
 * | `knowledge`| **裸 JSON 数组** `[{file,heading,distance}]` | 知识库命中块     |
 * | `retry`   | `{"v":"中文提示"}`            | 厂商中断，后端要重试       |
 * | `error`   | `{"v":"中文原因"}`            | 本轮失败（**失败也走 SSE**）|
 */

import { fetchEventSource } from '@microsoft/fetch-event-source'
import { getCurrentInstance, onUnmounted, ref, type Ref } from 'vue'
import { ACCEPT_LANGUAGE, apiUrl, generateRequestId } from '@/utils/request'
import { getAuthToken, isTokenExemptPath } from '@/utils/auth'
import type {
  SseKnowledgeItem,
  SseSourceItem,
  VideoErrorPayload,
  VideoProgressPayload,
  VideoResultPayload,
} from '@/types/api'

/* ==================================================================
 * 常量
 * ================================================================== */

/** 空闲看门狗：页面可见时的最长静默 */
export const IDLE_TIMEOUT_VISIBLE_MS = 300_000
/** 空闲看门狗：页面隐藏时的最长静默（后台标签页降频但不该更早断） */
export const IDLE_TIMEOUT_HIDDEN_MS = 600_000
/** 空闲看门狗：已经收到过心跳（=收到过任何事件）之后的静默上限 */
export const IDLE_TIMEOUT_AFTER_HEARTBEAT_MS = 60_000

/** SSE 事件名 */
export const STREAM_EVENT = {
  MESSAGE: 'message',
  THINKING: 'thinking',
  SOURCE: 'source',
  KNOWLEDGE: 'knowledge',
  RETRY: 'retry',
  ERROR: 'error',
} as const

/* ==================================================================
 * 类型
 * ================================================================== */

export interface StreamRequestOptions {
  /** 请求路径（相对 `/api`，如 `/v1/chat/completions`） */
  url: string
  /** 请求方法，默认 POST */
  method?: 'GET' | 'POST'
  /** POST 请求体（会被 JSON.stringify） */
  body?: Record<string, unknown>
  /** GET 时的 query 参数 */
  query?: Record<string, string | number | boolean | undefined | null>
  /** 额外请求头 */
  headers?: Record<string, string>
}

export interface ChatStreamHandlers {
  /** 正文增量 */
  onContent?: (delta: string) => void
  /** 思考链增量 */
  onReasoning?: (delta: string) => void
  /** 联网搜索来源（裸数组，一次性给出） */
  onSources?: (sources: SseSourceItem[]) => void
  /** 知识库命中块（裸数组，一次性给出） */
  onKnowledge?: (knowledge: SseKnowledgeItem[]) => void
  /** 后端要重试 */
  onRetry?: (message: string) => void
  /** 本轮失败 */
  onError?: (message: string) => void
  /** 连接建立 */
  onOpen?: () => void
  /** 流正常结束 */
  onClose?: () => void
}

export interface StreamHandle {
  /** 中断当前流 */
  abort: () => void
  /** 流结束（正常结束或出错）后 resolve；出错时 reject */
  done: Promise<void>
}

/* ==================================================================
 * 解析辅助
 * ================================================================== */

/** 解析 `{ "v": "..." }` 信封；容错：不是合法 JSON 时原样当文本 */
export function parseTextPayload(data: string): string {
  if (!data) return ''
  try {
    const parsed = JSON.parse(data) as { v?: unknown }
    if (parsed && typeof parsed === 'object' && typeof parsed.v === 'string') {
      return parsed.v
    }
  } catch {
    /* 不是 JSON —— 按裸文本处理 */
  }
  return data
}

/** 解析裸 JSON 数组（source / knowledge） */
export function parseArrayPayload<T>(data: string): T[] {
  if (!data) return []
  try {
    const parsed = JSON.parse(data) as unknown
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return []
  }
}

function buildQuery(query?: StreamRequestOptions['query']): string {
  if (!query) return ''
  const pairs = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
  return pairs.length ? `?${pairs.join('&')}` : ''
}

/** 组装请求 URL（统一 `/api` 前缀，开发期 vite 代理剥掉） */
export function buildStreamUrl(options: StreamRequestOptions): string {
  return `${apiUrl(options.url)}${buildQuery(options.query)}`
}

/**
 * 组装 SSE 请求头 —— 额外带 `Authorization: Bearer <token>`。
 *
 * ⚠️ **token 只能走请求头，不能放 query** —— URL 会进网关访问日志 / Referer / 浏览器历史。
 *    `fetchEventSource` 支持自定义 headers，所以走头没问题。
 *
 * ⚠️ SSE 不经过 axios 拦截器，所以鉴权头要在这里自己拼。
 */
function buildStreamHeaders(
  options: StreamRequestOptions,
  requestId: string,
  extra?: Record<string, string>,
): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'text/event-stream',
    'Accept-Language': ACCEPT_LANGUAGE,
    'X-Request-Id': requestId,
    ...(extra || {}),
    ...(options.headers || {}),
  }
  if (!isTokenExemptPath(options.url)) {
    const token = getAuthToken()
    if (token) headers.Authorization = `Bearer ${token}`
  }
  return headers
}

/* ==================================================================
 * 空闲看门狗
 * ================================================================== */

interface IdleWatchdog {
  arm: () => void
  dispose: () => void
  /** 收到心跳（任何事件）后调用 —— 之后静默上限收紧到 60s */
  markHeartbeat: () => void
}

/**
 * 空闲看门狗。
 *
 * - 页面可见：静默 300s 判定为断线
 * - 页面隐藏：静默 600s 判定为断线（后台标签页节流，不该更早断）
 * - 见过心跳（=收到过任何事件）后：静默 60s 判定为断线
 *
 * 超时 → reject 外层 promise + abort 当前连接。
 */
function createIdleWatchdog(onTimeout: () => void): IdleWatchdog {
  let timer: number | null = null
  let sawHeartbeat = false

  const limit = () => {
    if (sawHeartbeat) return IDLE_TIMEOUT_AFTER_HEARTBEAT_MS
    return typeof document !== 'undefined' && document.hidden
      ? IDLE_TIMEOUT_HIDDEN_MS
      : IDLE_TIMEOUT_VISIBLE_MS
  }

  const arm = () => {
    if (timer !== null) window.clearTimeout(timer)
    timer = window.setTimeout(() => {
      timer = null
      onTimeout()
    }, limit())
  }

  return {
    arm,
    markHeartbeat: () => {
      sawHeartbeat = true
    },
    dispose: () => {
      if (timer !== null) {
        window.clearTimeout(timer)
        timer = null
      }
    },
  }
}

/* ==================================================================
 * 对话流
 * ================================================================== */

/**
 * 打开一条对话 SSE 流。
 *
 * @returns `{ abort, done }`；`done` 在流结束时 resolve，出错时 reject。
 */
export function openChatStream(
  options: StreamRequestOptions,
  handlers: ChatStreamHandlers = {},
): StreamHandle {
  const method = options.method ?? 'POST'
  const url = buildStreamUrl(options)

  const controller = new AbortController()
  const requestId = generateRequestId(12)

  let idleReject: (reason: Error) => void = () => {}
  const idlePromise = new Promise<never>((_resolve, reject) => {
    idleReject = reject
  })

  const watchdog = createIdleWatchdog(() => {
    idleReject(new Error('连接长时间没有数据，已断开'))
    controller.abort()
  })

  const headers: Record<string, string> = buildStreamHeaders(options, requestId)
  if (method === 'POST') {
    headers['Content-Type'] = 'application/json'
  }

  const done = (async () => {
    watchdog.arm()
    try {
      await Promise.race([
        idlePromise,
        fetchEventSource(url, {
          method,
          headers,
          body: method === 'POST' ? JSON.stringify(options.body ?? {}) : null,
          signal: controller.signal,
          // ⚠️ 必须开：否则标签页切后台会 abort 并重发 POST → 提问被收两遍
          openWhenHidden: true,

          onopen: async (res) => {
            if (!res.ok) {
              throw new Error(`连接失败(HTTP ${res.status})`)
            }
            const contentType = res.headers.get('content-type') || ''
            if (!contentType.includes('text/event-stream')) {
              throw new Error(`响应不是事件流(${contentType || '未知类型'})`)
            }
            handlers.onOpen?.()
          },

          onmessage: (ev) => {
            // ⚠️ 任何事件都算「心跳」—— 之后空闲上限收紧到 60s
            watchdog.markHeartbeat()
            watchdog.arm()

            const eventName = ev.event || STREAM_EVENT.MESSAGE
            const data = ev.data ?? ''

            switch (eventName) {
              case STREAM_EVENT.MESSAGE: {
                const delta = parseTextPayload(data)
                if (delta) handlers.onContent?.(delta)
                break
              }
              case STREAM_EVENT.THINKING: {
                const delta = parseTextPayload(data)
                if (delta) handlers.onReasoning?.(delta)
                break
              }
              case STREAM_EVENT.SOURCE: {
                const list = parseArrayPayload<SseSourceItem>(data)
                if (list.length) handlers.onSources?.(list)
                break
              }
              case STREAM_EVENT.KNOWLEDGE: {
                const list = parseArrayPayload<SseKnowledgeItem>(data)
                if (list.length) handlers.onKnowledge?.(list)
                break
              }
              case STREAM_EVENT.RETRY: {
                handlers.onRetry?.(parseTextPayload(data))
                break
              }
              case STREAM_EVENT.ERROR: {
                // ⚠️ 失败也走 SSE，不是 HTTP 错误
                const message = parseTextPayload(data) || '本轮对话失败'
                handlers.onError?.(message)
                // 中断连接：这条流已经没有后续了
                controller.abort()
                break
              }
              default:
                // 未知事件：忽略（后端加事件时前端不认就收不到，但不该炸）
                break
            }
          },

          onerror: (err) => {
            // ⚠️ 必须 throw：返回 undefined 会被当成「1000ms 后重连」→ 无限重连
            throw err instanceof Error ? err : new Error(String(err))
          },

          onclose: () => {
            handlers.onClose?.()
          },
        }),
      ])
    } finally {
      watchdog.dispose()
      controller.abort()
    }
  })()

  return {
    abort: () => controller.abort(),
    done,
  }
}

/* ==================================================================
 * 视频 SSE（/v1/videos/text2video/stream）—— 协议不同
 * ------------------------------------------------------------------
 * 事件名 progress / result / error，data 是**裸 JSON 对象**（不是 {v:...}）。
 * ================================================================== */

export interface VideoStreamHandlers {
  onProgress?: (payload: VideoProgressPayload) => void
  onResult?: (payload: VideoResultPayload) => void
  onError?: (payload: VideoErrorPayload) => void
  onClose?: () => void
}

export function openVideoStream(
  options: StreamRequestOptions,
  handlers: VideoStreamHandlers = {},
): StreamHandle {
  const method = options.method ?? 'GET'
  const url = buildStreamUrl(options)
  const controller = new AbortController()
  const requestId = generateRequestId(12)

  let idleReject: (reason: Error) => void = () => {}
  const idlePromise = new Promise<never>((_resolve, reject) => {
    idleReject = reject
  })
  const watchdog = createIdleWatchdog(() => {
    idleReject(new Error('视频生成超时，已断开'))
    controller.abort()
  })

  const done = (async () => {
    watchdog.arm()
    try {
      await Promise.race([
        idlePromise,
        fetchEventSource(url, {
          method,
          headers: buildStreamHeaders(options, requestId),
          body: method === 'POST' ? JSON.stringify(options.body ?? {}) : null,
          signal: controller.signal,
          openWhenHidden: true,
          onopen: async (res) => {
            if (!res.ok) throw new Error(`连接失败(HTTP ${res.status})`)
            const contentType = res.headers.get('content-type') || ''
            if (!contentType.includes('text/event-stream')) {
              throw new Error(`响应不是事件流(${contentType || '未知类型'})`)
            }
          },
          onmessage: (ev) => {
            watchdog.markHeartbeat()
            watchdog.arm()
            let payload: unknown = {}
            try {
              payload = ev.data ? JSON.parse(ev.data) : {}
            } catch {
              payload = {}
            }
            if (ev.event === 'progress') {
              handlers.onProgress?.(payload as VideoProgressPayload)
            } else if (ev.event === 'result') {
              handlers.onResult?.(payload as VideoResultPayload)
              controller.abort()
            } else if (ev.event === 'error') {
              handlers.onError?.(payload as VideoErrorPayload)
              controller.abort()
            }
          },
          onerror: (err) => {
            throw err instanceof Error ? err : new Error(String(err))
          },
          onclose: () => {
            handlers.onClose?.()
          },
        }),
      ])
    } finally {
      watchdog.dispose()
      controller.abort()
    }
  })()

  return { abort: () => controller.abort(), done }
}

/* ==================================================================
 * useStream composable
 * ================================================================== */

export interface UseStreamResult {
  /** 正文 */
  content: Ref<string>
  /** 思考链 */
  reasoning: Ref<string>
  /** 联网搜索来源 */
  sources: Ref<SseSourceItem[]>
  /** 知识库命中块 */
  knowledge: Ref<SseKnowledgeItem[]>
  /** 错误信息（中文） */
  error: Ref<string | null>
  /** 后端重试提示 */
  retryHint: Ref<string | null>
  /** 是否正在流式 */
  isStreaming: Ref<boolean>
  /** 发起一次流式请求 */
  send: (options: StreamRequestOptions) => Promise<void>
  /** 中断当前流 */
  abort: () => void
  /** 清空全部状态 */
  reset: () => void
}

/**
 * 流式对话 composable。
 *
 * ```ts
 * const { content, reasoning, error, isStreaming, send, abort } = useStream()
 * await send({ url: '/v1/chat/completions', body: { message: '你好', chatId } })
 * ```
 */
export function useStream(): UseStreamResult {
  const content = ref('')
  const reasoning = ref('')
  const sources = ref<SseSourceItem[]>([])
  const knowledge = ref<SseKnowledgeItem[]>([])
  const error = ref<string | null>(null)
  const retryHint = ref<string | null>(null)
  const isStreaming = ref(false)

  let handle: StreamHandle | null = null
  /** 递增代数：旧流的事件不得污染新流的状态 */
  let generation = 0

  const reset = () => {
    content.value = ''
    reasoning.value = ''
    sources.value = []
    knowledge.value = []
    error.value = null
    retryHint.value = null
  }

  const abort = () => {
    generation += 1
    handle?.abort()
    handle = null
    isStreaming.value = false
  }

  async function send(options: StreamRequestOptions): Promise<void> {
    abort()
    reset()
    const myGeneration = generation

    isStreaming.value = true
    error.value = null

    let settledError: string | null = null

    try {
      handle = openChatStream(options, {
        onContent: (delta) => {
          if (myGeneration !== generation) return
          content.value += delta
        },
        onReasoning: (delta) => {
          if (myGeneration !== generation) return
          reasoning.value += delta
        },
        onSources: (list) => {
          if (myGeneration !== generation) return
          sources.value = list
        },
        onKnowledge: (list) => {
          if (myGeneration !== generation) return
          knowledge.value = list
        },
        onRetry: (message) => {
          if (myGeneration !== generation) return
          retryHint.value = message
        },
        onError: (message) => {
          if (myGeneration !== generation) return
          settledError = message
          error.value = message
        },
      })

      await handle.done
    } catch (e) {
      if (myGeneration !== generation) return
      const message = settledError ?? (e instanceof Error ? e.message : String(e))
      error.value = message
    } finally {
      if (myGeneration === generation) {
        isStreaming.value = false
        handle = null
      }
    }
  }

  // 组件卸载时中断（避免泄漏连接）；非组件上下文（store / 纯 TS）不注册
  if (getCurrentInstance()) {
    onUnmounted(() => {
      handle?.abort()
      handle = null
    })
  }

  return { content, reasoning, sources, knowledge, error, retryHint, isStreaming, send, abort, reset }
}
