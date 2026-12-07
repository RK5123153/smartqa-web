/**
 * 设置类 API —— 预留占位
 * ---------------------------------------------------------------
 * ⚠️ **本模块目前没有任何调用方**（全仓无人 import）。
 *    真正的实现分散在：
 *      - 模型读写 → `src/api/toolbox`（`POST /v1/models/create|update|delete|credential/*`）
 *      - 系统设置 → `src/api/systemSettings`（`/v1/settings/**`）
 *    本文件里几个「抛错」的函数是早期「后端还没这批接口」时留的占位，
 *    现在后端**已经补齐**（`ToolboxModelController` / `SettingsController`），
 *    但**出入参形状跟占位版不一致**，所以这里仍然抛错 ——
 *    要用请直接用上面那两个模块的函数。
 *
 * ⚠️ 本文件里的路径常量已按 `API-UNIFICATION.md` §3 切到 `/v1/**`。
 */

import { get, post, unwrapEnvelope } from '@/utils/request'
import type { ModelInfo } from '@/types/api'

/* ==================================================================
 * 模型管理（后端未提供 —— 暂时走只读清单 + 本地 mock）
 * ================================================================== */

/** 模型清单（复用目录接口，后端补齐管理接口后这里换成 `/v1/models` 全量） */
export async function listManagedModels(): Promise<ModelInfo[]> {
  const res = await get<unknown>('/v1/models')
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
    const res = await get<unknown>('/v1/settings')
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
    const res = await get<unknown>('/v1/models')
    return Array.isArray(unwrapEnvelope<unknown>(res))
  } catch {
    return false
  }
}

/** 触发一次 POST 探活（用建会话的最小入参） */
export async function pingPost(): Promise<boolean> {
  try {
    await post('/v1/chats/new', { message: 'ping' })
    return true
  } catch {
    return false
  }
}
