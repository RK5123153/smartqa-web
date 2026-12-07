/**
 * 平台 API 密钥 API
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-service/docs/API-UNIFICATION.md` §3.3（模块 smartqa-memory）。
 *
 * 🔴 **安全口径（整个 impl-org 最敏感的一块）**：
 *   - 列表里的 `apiKey` **永远是掩码**（前 4 + 后 4，如 `sk-6…adfc`），不是明文；
 *   - 服务端**只存 SHA-256 哈希**，明文只在**签发那一次**响应里以 `token` 返回，
 *     之后**任何接口都拿不回来** —— 只能吊销重发；
 *   - 审计日志的 `details` 里只有 `apiKeyId` 和 `keyPrefix`，明文一次都不进日志。
 *
 * 所以 `createApiKey` 的返回值必须**立刻展示并提示用户复制保存**，不能只弹个「创建成功」。
 */

import { post, unwrapEnvelope } from '@/utils/request'
import {
  DEFAULT_OPERATOR_USER_ID,
  type ApiKey,
  type ApiKeyCreatePayload,
  type ApiKeyCreated,
  type ApiKeyIdPayload,
  type ApiKeyListPayload,
  type ApiKeyUpdatePayload,
  type OperatorPayload,
} from '@/types/systemSettings'

/** 路径常量 —— 全模块集中在这里，组件里不许再出现裸路径 */
export const API_KEY_API = {
  /** 密钥列表（只给掩码） */
  list: '/v1/api-keys/list',
  /** 签发密钥（**唯一一次返回明文**） */
  create: '/v1/api-keys/create',
  /** 更新密钥（改不了凭据本身） */
  update: '/v1/api-keys/update',
  /** 吊销密钥 */
  remove: '/v1/api-keys/delete',
} as const

/** 把操作者补齐 —— 签发 `platform` 作用域密钥时后端要求操作者**显式非空**（否则 `20069`） */
function withOperator<T extends OperatorPayload>(payload: T): T & { operatorUserId: string } {
  return { ...payload, operatorUserId: payload.operatorUserId || DEFAULT_OPERATOR_USER_ID }
}

/**
 * 密钥列表 —— `POST /v1/api-keys/list`。
 *
 * ⚠️ 返回的 `apiKey` 字段**全是掩码**；`scopeType` 不给则后端归一化成 `tenant`。
 */
export async function listApiKeys(payload: ApiKeyListPayload = {}): Promise<ApiKey[]> {
  const res = await post<unknown>(API_KEY_API.list, withOperator(payload))
  const list = unwrapEnvelope<ApiKey[]>(res)
  return Array.isArray(list) ? list : []
}

/**
 * 签发密钥 —— `POST /v1/api-keys/create`。
 *
 * 🔴 **返回值里的 `token` 是明文，而且只此一次** —— 调用方必须立刻把它展示给用户
 *    并提示复制保存；页面刷新后就只剩掩码了。
 *
 * @throws ApiError `10001` 名称为空 / 超过 120 字符；`20069` 签发平台级密钥没指定操作者
 */
export async function createApiKey(payload: ApiKeyCreatePayload): Promise<ApiKeyCreated> {
  const res = await post<unknown>(API_KEY_API.create, withOperator(payload))
  return unwrapEnvelope<ApiKeyCreated>(res)
}

/**
 * 更新密钥 —— `POST /v1/api-keys/update`。
 *
 * ⚠️ **改不了凭据本身**（掩码和明文都不变）；`knowledgeBaseIds` / `capabilities`
 *    不给则后端保持原值（`COALESCE`）。密钥不存在 → `20060`。
 */
export async function updateApiKey(payload: ApiKeyUpdatePayload): Promise<ApiKey> {
  const res = await post<unknown>(API_KEY_API.update, withOperator(payload))
  return unwrapEnvelope<ApiKey>(res)
}

/**
 * 吊销密钥 —— `POST /v1/api-keys/delete`。
 *
 * ⚠️ 不可撤销 —— 吊销后只能重新签发一把新的。密钥不存在 → `20060`。
 */
export async function revokeApiKey(payload: ApiKeyIdPayload): Promise<boolean> {
  const res = await post<unknown>(API_KEY_API.remove, withOperator(payload))
  return unwrapEnvelope<boolean>(res)
}
