/**
 * axios 基座 —— 统一信封拆解 + 中文错误 + 可重试判定 + Bearer 鉴权
 * ---------------------------------------------------------------
 * 参照 WeKnora `src/utils/request.ts` 改写，补上 smartqa 特有的「三种响应形态」处理：
 *
 *   1. 统一信封  `{ success, message, errorCode, data }`
 *   2. 分页信封  信封 + **顶层**分页字段（页码分页 total/size/current/pages；
 *      游标分页 size/hasMore/nextCursor）—— ⚠️ 分页字段在顶层，不在 data 里
 *   3. 裸响应  裸数组 / 裸对象（/v1/chat/tools、/v1/prompts/roles、/v1/audios/voices …）
 *
 * 响应拦截器**返回完整响应体**（不直接丢整个 response），由两个辅助函数拆解：
 *   - `unwrapEnvelope(res)`           有 success → res.data；无 success → 原样返回
 *   - `unwrapEnvelopeWithMeta(res)`   额外把顶层分页字段拆出来
 *
 * ⚠️ **鉴权**：所有请求自动带 `Authorization: Bearer <token>`（登录接口除外），
 *    身份**只**来自 JWT。鉴权失败的分类与跳转在 `src/utils/auth.ts` 里，
 *    本文件只负责识别 + 触发回调（不直接 import router，避免循环依赖）。
 *
 * 代码里不写死后端地址：一律 `/api` 前缀，开发期由 vite 代理剥掉转发到网关。
 */

import axios, {
  type AxiosError,
  type AxiosInstance,
  type AxiosProgressEvent,
  type AxiosRequestConfig,
  type AxiosResponse,
} from 'axios'
import {
  classifyAuthFailure,
  clearAuthSession,
  emitAuthFailure,
  getAuthToken,
  isTokenExemptPath,
} from '@/utils/auth'

/** 统一 API 前缀（vite 代理会把它剥掉，转发到网关根路径） */
export const API_BASE_URL = '/api'

/** 普通请求超时 */
export const REQUEST_TIMEOUT_MS = 30_000

/** 文件上传超时（分片上传按传输耗时计，不适用 30s 的默认值） */
export const UPLOAD_TIMEOUT_MS = 180_000

/** 语言偏好（后端无 i18n，但保留约定 header） */
export const ACCEPT_LANGUAGE = 'zh-CN'

/* ==================================================================
 * 错误类型
 * ================================================================== */

export interface ApiErrorOptions {
  /** HTTP 状态码；网络错误/超时为 undefined */
  status?: number
  /** 后端业务错误码 */
  errorCode?: string | null
  /** 是否值得重试 */
  retryable?: boolean
  /** 原始响应体 */
  payload?: unknown
  /** 原始错误对象 */
  cause?: unknown
}

/** 统一错误类型：message 永远是可直接展示的中文 */
export class ApiError extends Error {
  readonly status?: number
  readonly errorCode?: string | null
  readonly retryable: boolean
  readonly payload?: unknown
  override readonly cause?: unknown

  constructor(message: string, options: ApiErrorOptions = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = options.status
    this.errorCode = options.errorCode ?? null
    this.retryable = options.retryable ?? false
    this.payload = options.payload
    this.cause = options.cause
  }
}

/**
 * 判定错误是否可重试。
 *
 * 可重试：网络错误 / 超时 / 408 / 429 / ≥500
 * 不可重试：其余 4xx（参数错、404、401 …）
 */
export function isRetryableError(e: unknown): boolean {
  if (e instanceof ApiError) return e.retryable
  if (!e) return false
  const err = e as AxiosError & { status?: number }
  const status = err.status ?? err.response?.status
  if (typeof status === 'number') {
    if (status === 408 || status === 429) return true
    if (status >= 500) return true
    if (status >= 400) return false
  }
  // 没有 response —— 网络错误 / 超时
  const code = err.code
  if (code === 'ECONNABORTED' || code === 'ETIMEDOUT') return true
  if (code === 'ERR_NETWORK') return true
  if (!err.response) return true
  return false
}

/* ==================================================================
 * 工具
 * ================================================================== */

const REQUEST_ID_ALPHABET = '0123456789abcdef'

/**
 * 生成 `X-Request-Id`。
 *
 * 格式要求：随机 12 位 hex，只含 `[0-9a-f]`（是 `[A-Za-z0-9_-]` 的子集），最长 64。
 */
export function generateRequestId(length = 12): string {
  const len = Math.min(64, Math.max(1, length))
  let out = ''
  for (let i = 0; i < len; i += 1) {
    out += REQUEST_ID_ALPHABET[Math.floor(Math.random() * REQUEST_ID_ALPHABET.length)]
  }
  return out
}

/** 把路径拼成完整 API 地址：`apiUrl('/v1/chats/list')` → `/api/v1/chats/list` */
export function apiUrl(path: string): string {
  if (!path) return API_BASE_URL
  if (/^https?:\/\//i.test(path)) return path
  return path.startsWith('/') ? `${API_BASE_URL}${path}` : `${API_BASE_URL}/${path}`
}

/* ==================================================================
 * axios 实例
 * ================================================================== */

const instance: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: REQUEST_TIMEOUT_MS,
})

instance.interceptors.request.use(
  (config) => {
    // 每个请求一个链路 ID（后端会回写日志）
    config.headers.set('X-Request-Id', generateRequestId(12))
    config.headers.set('Accept-Language', ACCEPT_LANGUAGE)

    // ⚠️ Bearer 鉴权 —— 身份只来自 JWT。
    // 网关会剥掉客户端自报的身份头（X-User-Id / X-Auth-* …），所以这里只认 token。
    const url = config.url ?? ''
    if (!isTokenExemptPath(url)) {
      const token = getAuthToken()
      if (token) config.headers.set('Authorization', `Bearer ${token}`)
    }

    // multipart 不手动写 Content-Type —— 让浏览器自己带 boundary。
    // （axios 见到 FormData 且 Content-Type 不含 boundary 时会自己删掉该头。）
    if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
      config.headers.delete('Content-Type')
    }
    return config
  },
  (error) => Promise.reject(error),
)

/** 从响应体里挖出「能直接展示的中文文案」 */
function extractMessage(status: number, data: unknown): string {
  if (data && typeof data === 'object') {
    const body = data as Record<string, unknown>
    if (typeof body.message === 'string' && body.message.trim()) return body.message.trim()
    if (typeof body.error === 'string' && body.error.trim()) return body.error.trim()
    if (body.error && typeof body.error === 'object') {
      const nested = (body.error as Record<string, unknown>).message
      if (typeof nested === 'string' && nested.trim()) return nested.trim()
    }
  }
  if (typeof data === 'string' && data.trim()) {
    // 纯文本错误体（网关可能把 JSON 错误改成 text/plain）
    const text = data.trim()
    if (!text.startsWith('{') && !text.startsWith('[')) return text
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>
      if (typeof parsed.message === 'string' && parsed.message.trim()) return parsed.message.trim()
      if (typeof parsed.error === 'string' && parsed.error.trim()) return parsed.error.trim()
    } catch {
      /* 不是 JSON，按原文展示 */
    }
  }
  return `请求失败(HTTP ${status})`
}

function extractErrorCode(data: unknown): string | null {
  if (data && typeof data === 'object') {
    const code = (data as Record<string, unknown>).errorCode
    if (typeof code === 'string' && code) return code
  }
  return null
}

/** 按状态码把错误响应包装成 ApiError */
function buildApiError(status: number, data: unknown, cause?: unknown): ApiError {
  const raw = extractMessage(status, data)
  const errorCode = extractErrorCode(data)

  if (status === 401) {
    return new ApiError(raw || '登录状态已失效，请重新登录', {
      status,
      errorCode,
      retryable: false,
      payload: data,
      cause,
    })
  }
  if (status === 403) {
    return new ApiError(raw || '没有权限访问该资源', {
      status,
      errorCode,
      retryable: false,
      payload: data,
      cause,
    })
  }
  if (status === 413) {
    return new ApiError(raw || '文件过大，超出服务器限制', {
      status,
      errorCode,
      retryable: false,
      payload: data,
      cause,
    })
  }
  if (status === 408) {
    return new ApiError(raw || '请求超时，请稍后重试', {
      status,
      errorCode,
      retryable: true,
      payload: data,
      cause,
    })
  }
  if (status === 429) {
    return new ApiError(raw || '请求过于频繁，请稍后重试', {
      status,
      errorCode,
      retryable: true,
      payload: data,
      cause,
    })
  }
  if (status >= 500) {
    return new ApiError(raw || '服务器开小差了，请稍后重试', {
      status,
      errorCode,
      retryable: true,
      payload: data,
      cause,
    })
  }
  // 其余 4xx：参数错误 / 资源不存在等，不重试
  return new ApiError(raw, {
    status,
    errorCode,
    retryable: false,
    payload: data,
    cause,
  })
}

/** 把 axios 抛出的原始错误规范化成 ApiError */
function normalizeError(error: unknown): ApiError {
  if (error instanceof ApiError) return error

  const err = error as AxiosError & { code?: string; status?: number }
  const response = err?.response

  if (!response) {
    // 取消
    if (err?.code === 'ERR_CANCELED' || axios.isCancel?.(err)) {
      return new ApiError('请求已取消', { retryable: false, cause: error })
    }
    const timedOut = err?.code === 'ECONNABORTED' || err?.code === 'ETIMEDOUT'
    return new ApiError(
      timedOut ? '请求超时，请稍后重试' : '网络连接失败，请检查网络后重试',
      { retryable: true, cause: error },
    )
  }

  return buildApiError(response.status, response.data, error)
}

/**
 * 处理鉴权类失败 —— 分类后触发回调。
 *
 * ⚠️ **只有「token 缺失 / 失效」才清本地登录态**：
 *   - 403（强制改密 / 越权）token 还有效，清掉会把用户踢出登录页；
 *   - 429（登录锁定）与 503（鉴权服务不可用）同理 —— **503 尤其不能清**，
 *     token 本身没失效，清了等于逼用户重新登录（而服务端此刻连登录都拒绝）。
 */
function handleAuthFailure(status: number, errorCode?: string | null): void {
  const detail = classifyAuthFailure(status, errorCode)
  if (!detail) return
  if (detail.reason === 'unauthenticated') clearAuthSession()
  emitAuthFailure(detail)
}

instance.interceptors.response.use(
  (response: AxiosResponse) => {
    const status = response.status
    const payload = response.data

    if (status >= 200 && status < 300) {
      // HTTP 200 也可能是业务失败（success=false）—— 抛错，message 用后端的中文
      if (payload && typeof payload === 'object' && 'success' in (payload as Record<string, unknown>)) {
        const body = payload as { success?: unknown; message?: unknown; errorCode?: unknown }
        if (body.success === false) {
          const message =
            typeof body.message === 'string' && body.message.trim()
              ? body.message.trim()
              : '请求处理失败'
          const errorCode = typeof body.errorCode === 'string' ? body.errorCode : null
          // ⚠️ 信封形态的鉴权失败（HTTP 200 + success=false）也要走鉴权分类
          handleAuthFailure(status, errorCode)
          throw new ApiError(message, {
            status,
            errorCode,
            retryable: false,
            payload,
          })
        }
      }
      // 返回完整响应体：分页信封的顶层字段必须保留下来
      return payload
    }

    return Promise.reject(buildApiError(status, payload))
  },
  async (error: unknown) => {
    const err = error as AxiosError & { response?: AxiosResponse; code?: string }
    const response = err?.response

    // 文件下载失败时服务端仍返回 JSON，但被 Blob 挡住了 —— 先还原错误信息
    if (response && typeof Blob !== 'undefined' && response.data instanceof Blob) {
      try {
        const text = (await response.data.text()).trim()
        if (text.startsWith('{') || text.startsWith('[')) {
          response.data = JSON.parse(text)
        }
      } catch {
        /* 非法 JSON 继续走默认处理 */
      }
    }

    if (response) {
      handleAuthFailure(response.status, extractErrorCode(response.data))
    }

    return Promise.reject(normalizeError(error))
  },
)

/* ==================================================================
 * 信封拆解
 * ================================================================== */

/**
 * 拆统一信封：有 `success` 字段 → 返回 `res.data`；无 `success` 字段 → 原样返回。
 *
 * 裸数组（/v1/chat/tools 等）走「原样返回」分支。
 */
export function unwrapEnvelope<T>(res: unknown): T {
  if (res && typeof res === 'object' && 'success' in (res as Record<string, unknown>)) {
    return (res as { data: T }).data
  }
  return res as T
}

/** 分页信封的顶层元信息 */
export interface EnvelopeMeta<T> {
  data: T
  /** 页码分页：总条数 */
  total?: number
  /** 每页条数（页码分页 & 游标分页都有） */
  size?: number
  /** 页码分页：当前页号 */
  current?: number
  /** 页码分页：总页数 */
  pages?: number
  /** 游标分页：还有更多吗 */
  hasMore?: boolean
  /** 游标分页：下一页游标 */
  nextCursor?: string | null
}

/**
 * 拆统一信封 + **顶层**分页字段。
 *
 * ⚠️ 分页字段在信封顶层，不在 `data` 里 —— 后端 PageResponse / CursorResponse 的形状。
 */
export function unwrapEnvelopeWithMeta<T>(res: unknown): EnvelopeMeta<T> {
  if (res && typeof res === 'object' && 'success' in (res as Record<string, unknown>)) {
    const payload = res as Record<string, unknown>
    const meta: EnvelopeMeta<T> = { data: payload.data as T }
    if (typeof payload.total === 'number') meta.total = payload.total
    if (typeof payload.size === 'number') meta.size = payload.size
    if (typeof payload.current === 'number') meta.current = payload.current
    if (typeof payload.pages === 'number') meta.pages = payload.pages
    if (typeof payload.hasMore === 'boolean') meta.hasMore = payload.hasMore
    if (typeof payload.nextCursor === 'string' || payload.nextCursor === null) {
      meta.nextCursor = payload.nextCursor as string | null
    }
    return meta
  }
  return { data: res as T }
}

/* ==================================================================
 * 请求方法
 * ================================================================== */

export function get<T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T> {
  return instance.get(url, config) as unknown as Promise<T>
}

export function post<T = unknown>(
  url: string,
  data?: unknown,
  config?: AxiosRequestConfig,
): Promise<T> {
  return instance.post(url, data, config) as unknown as Promise<T>
}

export function put<T = unknown>(
  url: string,
  data?: unknown,
  config?: AxiosRequestConfig,
): Promise<T> {
  return instance.put(url, data, config) as unknown as Promise<T>
}

/** DELETE。body 走 `config.data`（axios 的 delete 也支持请求体） */
export function del<T = unknown>(
  url: string,
  data?: unknown,
  config?: AxiosRequestConfig,
): Promise<T> {
  return instance.delete(url, { ...(config || {}), data }) as unknown as Promise<T>
}

/** 把普通对象转成 FormData（File/Blob 走文件字段） */
export function toFormData(payload: FormData | Record<string, unknown>): FormData {
  if (typeof FormData !== 'undefined' && payload instanceof FormData) return payload
  const fd = new FormData()
  Object.entries(payload as Record<string, unknown>).forEach(([key, value]) => {
    if (value === undefined || value === null) return
    if (typeof Blob !== 'undefined' && value instanceof Blob) {
      fd.append(key, value)
      return
    }
    fd.append(key, String(value))
  })
  return fd
}

/**
 * multipart 上传。
 *
 * ⚠️ **不手写 Content-Type** —— 让浏览器带 boundary。
 * Content-Type 由 axios 在见到 FormData 时自动摘掉，由浏览器/XHR 补上带 boundary 的值。
 */
export function postUpload<T = unknown>(
  url: string,
  data: FormData | Record<string, unknown>,
  onUploadProgress?: (event: AxiosProgressEvent) => void,
  config: AxiosRequestConfig = {},
): Promise<T> {
  const form = toFormData(data)
  const headers = { ...(config.headers as Record<string, string> | undefined) }
  // 双保险：调用方若手动塞了 multipart/form-data（没有 boundary），摘掉它
  delete headers['Content-Type']
  delete headers['content-type']
  return instance.post(url, form, {
    timeout: UPLOAD_TIMEOUT_MS,
    ...config,
    headers,
    onUploadProgress: onUploadProgress ?? config.onUploadProgress,
  }) as unknown as Promise<T>
}

/** 二进制下载（图片 / 音频 / 视频 / 文件） */
export async function getBlob(url: string, config?: AxiosRequestConfig): Promise<Blob> {
  const res = await instance.get(url, { ...(config || {}), responseType: 'blob' })
  return res as unknown as Blob
}

export { instance as http }
export default instance
