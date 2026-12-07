/**
 * 登录态管理 —— token 存取 + 鉴权失败回调
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-service/docs/AUTH-WIRING-GUIDE.md` §2 / §5
 *          `smartqa-auth/.../controller/AuthController.java`（`/v1/auth/**`）
 *
 * ⚠️ **身份只来自 JWT**（`Authorization: Bearer <token>`）。
 *    网关会剥掉客户端自报的身份头（`X-User-Id` / `X-Auth-*` / `X-Operator-Id` …），
 *    请求体里的 `operatorUserId` 服务端也**只保留字段、不再当身份依据** ——
 *    所以前端「我是谁」完全由这里的 token 决定。
 *
 * 本模块只管三件事：
 *   1. token / 用户信息的**存取**（localStorage，刷新页面不丢登录态）；
 *   2. **鉴权错误码 → 语义分类**（请求层拿到 401/403/429/503 时用）；
 *   3. **失败回调**（路由层注册，用来跳登录页 / 跳强制改密页）。
 *
 * ⚠️ **不要在这里 import router** —— `router → views → api → request → auth` 会绕成环。
 *    请求层只发「失败事件」，由 `src/router` 侧注册处理函数。
 */

/* ==================================================================
 * 存储键
 * ================================================================== */

export const AUTH_TOKEN_STORAGE_KEY = 'smartqa.auth.token'
export const AUTH_SESSION_STORAGE_KEY = 'smartqa.auth.session'

/* ==================================================================
 * 错误码（后端 `ResponseCodeEnum` 20090-20099 段）
 * ================================================================== */

/** 鉴权段错误码 —— 语义见 `AUTH-WIRING-GUIDE.md` §2.2 */
export const AUTH_ERROR_CODE = {
  /** 没带 token */
  REQUIRED: '20090',
  /** token 解析失败 / 签名不对 / 过期 / 已吊销 */
  TOKEN_INVALID: '20091',
  /** 用户名或密码错（不区分用户不存在，防用户名枚举） */
  LOGIN_FAILED: '20092',
  /** 账号被停用 / 锁定 */
  ACCOUNT_DISABLED: '20093',
  /** 初始密码未改，除改密类端点外一律拒绝 */
  PASSWORD_MUST_CHANGE: '20094',
  /** 改密时原密码不对 */
  OLD_PASSWORD_WRONG: '20095',
  /** 新密码不满足规则 */
  PASSWORD_INVALID: '20096',
  /** 身份层越权（token 有效，但资源 owner ≠ 当前用户） */
  PERMISSION_DENIED: '20097',
  /** 登录失败次数过多，账号锁定中 */
  TOO_MANY_ATTEMPTS: '20098',
  /** 鉴权依赖不可用（enforced 模式 fail-closed） */
  SERVICE_UNAVAILABLE: '20099',
  /** 组织域权限不够（非该组织成员 / 角色不够） */
  ORG_PERMISSION_DENIED: '20069',
} as const

/* ==================================================================
 * 免 token 路径
 * ================================================================== */

/**
 * **不带 token** 的路径。
 *
 * ⚠️ 只有**登录**真正不需要 token（后端 `smartqa.auth.permit-paths` 里也只有它
 *    加上 `/actuator/**` / `/internal/**` / `/error`）。
 *    ⚠️ **改密和登出必须带 token** —— 后端 `AuthService.changePassword()` 调
 *    `AuthContext.requireUserId()`、`logout()` 调 `AuthContext.current()`，
 *    没 token 就是 401。
 *    免登录清单的**唯一真相**在后端公共配置 `smartqa.auth.permit-paths`，
 *    前端不另开洞 —— 要加路径找 be-auth 改公共配置。
 */
export const AUTH_TOKEN_EXEMPT_PATHS: readonly string[] = ['/v1/auth/login']

/** 判断某个请求路径是否免 token */
export function isTokenExemptPath(url: string | undefined): boolean {
  if (!url) return false
  const path = url.split('?')[0]
  return AUTH_TOKEN_EXEMPT_PATHS.some((p) => path === p || path.endsWith(p))
}

/* ==================================================================
 * 会话数据
 * ================================================================== */

/** 当前登录用户（后端 `UserVO`，**绝不含 passwordHash**） */
export interface AuthUser {
  id: string
  username: string
  displayName?: string | null
  email?: string | null
  avatar?: string | null
  /** active / disabled / locked */
  status?: string | null
  /** 初始密码还没改 → 前端要强制跳改密页 */
  mustChangePassword?: boolean
}

/** 登录会话（后端 `LoginRspVO`） */
export interface AuthSession {
  /** JWT —— 放进 `Authorization: Bearer <token>` */
  token: string
  /** 固定 "Bearer" */
  tokenType: string
  /** token 过期时间（后端给的是 ISO 字符串） */
  expiresAt?: string | null
  /** 初始密码还没改 */
  mustChangePassword: boolean
  /** 当前用户 */
  user?: AuthUser | null
}

/* ==================================================================
 * 存取
 * ================================================================== */

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function safeSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch (err) {
    console.warn('[SmartQA] 登录态持久化失败:', err)
  }
}

function safeRemove(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    /* 忽略 */
  }
}

/** 读当前会话；解析失败或已损坏返回 null */
export function getAuthSession(): AuthSession | null {
  const raw = safeGet(AUTH_SESSION_STORAGE_KEY)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as AuthSession
    if (!parsed || typeof parsed.token !== 'string' || !parsed.token) return null
    return parsed
  } catch {
    return null
  }
}

/** 写当前会话（token 单独存一份，方便请求层同步读） */
export function setAuthSession(session: AuthSession): void {
  safeSet(AUTH_TOKEN_STORAGE_KEY, session.token)
  safeSet(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session))
}

/** 清当前会话（登出 / token 失效） */
export function clearAuthSession(): void {
  safeRemove(AUTH_TOKEN_STORAGE_KEY)
  safeRemove(AUTH_SESSION_STORAGE_KEY)
}

/** 当前 token；没登录返回 null */
export function getAuthToken(): string | null {
  const session = getAuthSession()
  return session?.token ?? null
}

/** 当前是否已登录（有 token 就算） */
export function isAuthenticated(): boolean {
  return !!getAuthToken()
}

/** 当前用户的「初始密码还没改」标记 */
export function mustChangePassword(): boolean {
  return getAuthSession()?.mustChangePassword === true
}

/* ==================================================================
 * 失败回调
 * ================================================================== */

/** 鉴权失败的语义分类 */
export type AuthFailureReason =
  /** 401 / 20090·20091 —— token 缺失或失效，要清 token 跳登录 */
  | 'unauthenticated'
  /** 403 / 20094 —— 初始密码未改，要跳强制改密页 */
  | 'password-must-change'
  /** 403 / 20097·20069 —— 越权，只提示，不跳页 */
  | 'permission-denied'
  /** 429 / 20098 —— 登录锁定，只提示，不跳页 */
  | 'too-many-attempts'
  /** 503 / 20099 —— 鉴权服务不可用，**保留 token**，只提示 */
  | 'service-unavailable'

export interface AuthFailureDetail {
  reason: AuthFailureReason
  /** HTTP 状态码 */
  status?: number
  /** 后端业务错误码 */
  errorCode?: string | null
  /** 给用户看的中文提示 */
  message: string
}

type AuthFailureHandler = (detail: AuthFailureDetail) => void

let failureHandler: AuthFailureHandler | null = null

/**
 * 注册鉴权失败处理函数（路由层调一次）。
 *
 * @returns 注销函数
 */
export function onAuthFailure(handler: AuthFailureHandler): () => void {
  failureHandler = handler
  return () => {
    if (failureHandler === handler) failureHandler = null
  }
}

/** 触发鉴权失败处理；没注册处理函数时静默忽略（不抛错） */
export function emitAuthFailure(detail: AuthFailureDetail): void {
  try {
    failureHandler?.(detail)
  } catch (err) {
    console.warn('[SmartQA] 鉴权失败处理函数抛错:', err)
  }
}

/**
 * 按 HTTP 状态码 + 业务错误码分类鉴权失败。
 *
 * ⚠️ **不是所有 401 都是「登录失效」**：登录接口密码错也是 401（`20092`），
 *    那种情况已经在登录页上了，不能再跳登录页。
 *
 * @returns 分类结果；不是鉴权问题返回 null
 */
export function classifyAuthFailure(
  status: number,
  errorCode?: string | null,
): AuthFailureDetail | null {
  // ⚠️ **信封形态的鉴权失败**：HTTP 200 + `success:false` + 鉴权错误码
  //    （后端个别路径把错误包在信封里返回，HTTP 状态仍是 200）。
  if (status >= 200 && status < 300) {
    if (
      errorCode === AUTH_ERROR_CODE.REQUIRED ||
      errorCode === AUTH_ERROR_CODE.TOKEN_INVALID
    ) {
      return {
        reason: 'unauthenticated',
        status,
        errorCode,
        message: '登录状态已失效，请重新登录',
      }
    }
    return null
  }

  switch (status) {
    case 401: {
      if (errorCode === AUTH_ERROR_CODE.REQUIRED) {
        return {
          reason: 'unauthenticated',
          status,
          errorCode,
          message: '请先登录',
        }
      }
      if (errorCode === AUTH_ERROR_CODE.TOKEN_INVALID) {
        return {
          reason: 'unauthenticated',
          status,
          errorCode,
          message: '登录状态已失效，请重新登录',
        }
      }
      // 20092 = 用户名或密码错（登录接口）—— 归登录页自己处理，不跳页
      return null
    }
    case 403: {
      if (errorCode === AUTH_ERROR_CODE.PASSWORD_MUST_CHANGE) {
        return {
          reason: 'password-must-change',
          status,
          errorCode,
          message: '请先修改初始密码',
        }
      }
      if (
        errorCode === AUTH_ERROR_CODE.PERMISSION_DENIED ||
        errorCode === AUTH_ERROR_CODE.ORG_PERMISSION_DENIED
      ) {
        return {
          reason: 'permission-denied',
          status,
          errorCode,
          message: '没有权限操作这个资源',
        }
      }
      return null
    }
    case 429: {
      if (errorCode === AUTH_ERROR_CODE.TOO_MANY_ATTEMPTS) {
        return {
          reason: 'too-many-attempts',
          status,
          errorCode,
          message: '登录失败次数过多，请 15 分钟后重试',
        }
      }
      return null
    }
    case 503: {
      if (errorCode === AUTH_ERROR_CODE.SERVICE_UNAVAILABLE) {
        return {
          reason: 'service-unavailable',
          status,
          errorCode,
          message: '服务暂时不可用，请稍后重试',
        }
      }
      return null
    }
    default:
      return null
  }
}
