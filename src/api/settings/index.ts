/**
 * 设置类 API —— 预留
 * ---------------------------------------------------------------
 * ⚠️ **当前后端没有「模型管理 / 系统设置」这套接口**（`/v13/models` 只读，
 *    模型的新增/编辑/删除都还没有 API）。这里的函数先占位，
 *    返回 mock 数据，保证设置页能跑起来；后端补齐后把 mock 换成真实请求即可。
 *
 * 约定的路径（后端补齐后按此实现，现在打过去会 404）：
 *   POST /v13/models/create       {code,name,provider,apiKey,baseUrl,...}
 *   POST /v13/models/update       {code,...}
 *   POST /v13/models/delete       {code}
 *   GET  /v13/settings            → 系统设置
 *   POST /v13/settings/update     → 保存系统设置
 */

import { get, post, unwrapEnvelope } from '@/utils/request'
import type { ModelInfo } from '@/types/api'

/* ==================================================================
 * 模型管理（后端未提供 —— 暂时走只读清单 + 本地 mock）
 * ================================================================== */

/** 模型清单（复用目录接口，后端补齐管理接口后这里换成 `/v13/models` 全量） */
export async function listManagedModels(): Promise<ModelInfo[]> {
  const res = await get<unknown>('/v13/models')
  return unwrapEnvelope<ModelInfo[]>(res)
}

/**
 * 新增模型 —— **后端未提供**。
 *
 * ⚠️ 当前直接抛错（而不是静默返回假数据）—— 设置页要能明确看到「这个功能还没上线」。
 */
export async function createModel(_payload: Partial<ModelInfo>): Promise<ModelInfo> {
  throw new Error('模型管理接口尚未上线')
}

/** 编辑模型 —— **后端未提供** */
export async function updateModel(_payload: Partial<ModelInfo>): Promise<boolean> {
  throw new Error('模型管理接口尚未上线')
}

/** 删除模型 —— **后端未提供** */
export async function deleteModel(_code: string): Promise<boolean> {
  throw new Error('模型管理接口尚未上线')
}

/* ==================================================================
 * 系统设置（后端未提供）
 * ================================================================== */

/** 系统设置 —— **后端未提供**，返回空对象占位 */
export async function getSystemSettings(): Promise<Record<string, unknown>> {
  try {
    const res = await get<unknown>('/v13/settings')
    return unwrapEnvelope<Record<string, unknown>>(res) ?? {}
  } catch {
    return {}
  }
}

/** 保存系统设置 —— **后端未提供** */
export async function saveSystemSettings(_payload: Record<string, unknown>): Promise<boolean> {
  throw new Error('系统设置接口尚未上线')
}

/* ==================================================================
 * 通用健康检查
 * ================================================================== */

/** 网关是否可达（设置页「检查连接」按钮） */
export async function ping(): Promise<boolean> {
  try {
    const res = await get<unknown>('/v13/models')
    return Array.isArray(unwrapEnvelope<unknown>(res))
  } catch {
    return false
  }
}

/** 触发一次 POST 探活（用建会话的最小入参） */
export async function pingPost(): Promise<boolean> {
  try {
    await post('/chat/new', { message: 'ping' })
    return true
  } catch {
    return false
  }
}
