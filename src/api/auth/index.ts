/**
 * 鉴权 API —— `/v1/auth/**`
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-auth/.../controller/AuthController.java`
 *          `smartqa-service/docs/AUTH-WIRING-GUIDE.md` §5
 *
 * ⚠️ **这四个端点是后端唯一按新规范落地的**（`/v1/auth` 直接就是新路径，
 *    没有旧路径、也不需要网关别名）。
 *
 * ⚠️ **响应形态**：四个端点**都走统一信封** `{success, message, errorCode, data}` ——
 *    `data` 分别是 `LoginRspVO` / `UserVO` / `Boolean` / `Boolean`。
 *
 * ⚠️ **登录 / 改密 / 登出这三个路径本身不带 token**（见 `AUTH_TOKEN_EXEMPT_PATHS`）。
 */

import { post, get, unwrapEnvelope } from '@/utils/request'
import {
  clearAuthSession,
  setAuthSession,
  type AuthSession,
  type AuthUser,
} from '@/utils/auth'

/* ==================================================================
 * 路径常量
 * ================================================================== */

export const AUTH_API = {
  /** 登录（用户名 + 密码换 JWT） */
  login: '/v1/auth/login',
  /** 当前用户（按 token 返回） */
  me: '/v1/auth/me',
  /** 登出（吊销当前 token） */
  logout: '/v1/auth/logout',
  /** 修改密码（改完该用户全部旧 token 作废，要重新登录） */
  password: '/v1/auth/password',
} as const

/* ==================================================================
 * 入参 / 出参
 * ================================================================== */

/** 登录入参 */
export interface LoginRequest {
  /** 登录名（大小写不敏感） */
  username: string
  /** 明文密码 */
  password: string
}

/** 改密入参 */
export interface ChangePasswordRequest {
  /** 原密码 */
  oldPassword: string
  /** 新密码（至少 8 位，且不能和原密码一样） */
  newPassword: string
}

/** 登录出参（后端 `LoginRspVO`） */
export interface LoginResponse {
  /** JWT —— 放进 `Authorization: Bearer <token>` */
  token: string
  /** 固定 "Bearer" */
  tokenType: string
  /** token 过期时间（ISO 字符串） */
  expiresAt?: string | null
  /** 初始密码还没改 → 前端必须先跳改密页 */
  mustChangePassword: boolean
  /** 当前用户 */
  user?: AuthUser | null
}

/* ==================================================================
 * 接口
 * ================================================================== */

/**
 * 登录 —— `POST /v1/auth/login`。
 *
 * ⚠️ **成功即写入本地登录态**（token 落 localStorage），后续请求由请求层自动带
 *    `Authorization: Bearer <token>`。
 *
 * ⚠️ **失败语义**：
 *   - `401` + `20092` 用户名或密码不正确；
 *   - `429` + `20098` 登录失败次数过多，**锁定 15 分钟**（锁定期间密码对不对都是 429）；
 *   - `403` + `20093` 账号被停用；
 *   - `503` + `20099` 鉴权服务不可用。
 *
 * @returns 登录会话；`mustChangePassword=true` 时调用方要**先跳改密页**
 */
export async function login(params: LoginRequest): Promise<AuthSession> {
  const res = await post<unknown>(AUTH_API.login, {
    username: params.username,
    password: params.password,
  })
  const data = unwrapEnvelope<LoginResponse>(res)
  const session: AuthSession = {
    token: data?.token ?? '',
    tokenType: data?.tokenType || 'Bearer',
    expiresAt: data?.expiresAt ?? null,
    mustChangePassword: data?.mustChangePassword === true,
    user: data?.user ?? null,
  }
  // ⚠️ 后端没给 token 就不写登录态（免得后续每个请求都带一个空 Authorization）
  if (session.token) setAuthSession(session)
  return session
}

/**
 * 当前用户 —— `GET /v1/auth/me`。
 *
 * ⚠️ 身份只来自 token，不认任何自报身份。
 */
export async function getCurrentUser(): Promise<AuthUser | null> {
  const res = await get<unknown>(AUTH_API.me)
  const user = unwrapEnvelope<AuthUser | null>(res)
  return user ?? null
}

/**
 * 登出 —— `POST /v1/auth/logout`（服务端吊销 token）。
 *
 * ⚠️ **服务端吊销失败也要清本地 token** —— 否则本地还留着一个必然失效的 token，
 *    用户会一直收到 401。返回值只表示「服务端有没有记下这次吊销」。
 *
 * ⚠️ 这个请求**不带 token 也能发**（免 token 路径），但带上更准确 ——
 *    服务端要靠它知道吊销哪一枚。
 */
export async function logout(): Promise<boolean> {
  try {
    const res = await post<unknown>(AUTH_API.logout, {})
    return unwrapEnvelope<boolean>(res) === true
  } finally {
    clearAuthSession()
  }
}

/**
 * 修改密码 —— `POST /v1/auth/password`。
 *
 * ⚠️ **改完必须重新登录** —— 后端会吊销该用户的**全部**旧 token，
 *    当前这枚也一起作废。所以这个函数**不**写登录态，由调用方跳回登录页。
 *
 * 错误码：`400` + `20095` 原密码不对 / `400` + `20096` 新密码不合规。
 */
export async function changePassword(params: ChangePasswordRequest): Promise<boolean> {
  const res = await post<unknown>(AUTH_API.password, {
    oldPassword: params.oldPassword,
    newPassword: params.newPassword,
  })
  const ok = unwrapEnvelope<boolean>(res) === true
  if (ok) clearAuthSession()
  return ok
}
