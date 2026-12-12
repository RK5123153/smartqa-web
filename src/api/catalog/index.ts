/**
 * 目录类 API —— 模型清单 / 工具清单 / 提示词模板 / 角色说明
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-catalog/src/main/java/com/smartqa/catalog/controller/{ModelCatalog,Prompt,PromptTemplate}Controller.java`
 *          `smartqa-chat/src/main/java/com/smartqa/chat/controller/ChatClientController.java`（工具清单）
 *
 * ⚠️ **响应形态不一致，别搞混**（本轮后端**不改返回形状**）：
 *   - `GET /v1/models`                    → **统一信封** `{success,message,errorCode,data:[…]}`
 *   - `GET /v1/chat/tools`                → **裸数组**（无信封）—— chat 服务
 *   - `GET /v1/prompts/roles`             → **裸数组**（无信封）—— catalog 的 PromptController
 *   - `GET /v1/prompt-templates/templates` → **裸数组**（无信封）—— catalog 的 PromptTemplateController
 *
 * ⚠️ **`/v1/prompts/**` 与 `/v1/prompt-templates/**` 是两个 Controller**
 *    （`PromptController` / `PromptTemplateController`），路径不重叠，别混。
 */

import { get, unwrapEnvelope } from '@/utils/request'
import type {
  ModelInfo,
  ModelListResponse,
  PromptInspection,
  PromptTemplateDetail,
  PromptTemplateInfo,
  RoleDoc,
  ToolInfo,
} from '@/types/api'

export const CATALOG_API = {
  /** 模型清单 */
  models: '/v1/models',
  /** 工具清单（裸数组） */
  tools: '/v1/chat/tools',
  /** 角色说明（裸数组） */
  roles: '/v1/prompts/roles',
  /** 提示词模板清单（裸数组） */
  templates: '/v1/prompt-templates/templates',
  /** 模板详情（裸对象） */
  template: '/v1/prompt-templates/template',
  /** 提示词说明书（裸对象，不调模型） */
  prompt: '/v1/prompts',
} as const

/* ==================================================================
 * 模型
 * ================================================================== */

/**
 * 模型清单。
 *
 * ⚠️ 统一信封 —— 用 `unwrapEnvelope` 取 `data`。
 * `code` 就是传给后端 `?model=` 的值。
 * ⚠️ 不传 `scope` = 默认的 `usable` 口径（只列调得通的）。
 *    管理界面要看到「未配置 Key」的行，用 `getModelListByScope('manage')`。
 */
export async function getModelList(): Promise<ModelInfo[]> {
  const res = await get<ModelListResponse>(CATALOG_API.models)
  return unwrapEnvelope<ModelInfo[]>(res)
}

/**
 * 模型清单作用域 —— B4-1 给 `GET /v1/models` 加的**可选** query 参数。
 *
 * - `usable`（默认）= 现状语义，只列 enabled 且调得通的；聊天选择器与所有旧调用方零变化
 * - `manage` = 所有行（DB 托管 + yml 兜底），**含未配 key 的、含停用的**
 */
export type ModelListScope = 'usable' | 'manage'

/**
 * 模型清单（指定作用域）。
 *
 * ⚠️ 工具箱「模型」tab 必须用 `manage` —— 默认的 `usable` 口径会把
 *    「没配 key 的 DB 托管行」和「停用的行」整个过滤掉，
 *    界面上就永远显示不出「未配置 Key」和「已停用」。
 */
export async function getModelListByScope(scope: ModelListScope): Promise<ModelInfo[]> {
  const res = await get<ModelListResponse>(CATALOG_API.models, { params: { scope } })
  return unwrapEnvelope<ModelInfo[]>(res)
}

/* ==================================================================
 * 工具
 * ================================================================== */

/**
 * 工具清单。
 *
 * ⚠️ **裸数组** —— `unwrapEnvelope` 走「无 success 字段 → 原样返回」分支。
 */
export async function getToolList(): Promise<ToolInfo[]> {
  const res = await get<ToolInfo[]>(CATALOG_API.tools)
  return unwrapEnvelope<ToolInfo[]>(res)
}

/* ==================================================================
 * 角色 / 提示词
 * ================================================================== */

/** 角色说明（system / user / assistant / tool 四条）—— **裸数组** */
export async function getRoleList(): Promise<RoleDoc[]> {
  const res = await get<RoleDoc[]>(CATALOG_API.roles)
  return unwrapEnvelope<RoleDoc[]>(res)
}

/** 提示词模板清单 —— **裸数组** */
export async function getTemplateList(): Promise<PromptTemplateInfo[]> {
  const res = await get<PromptTemplateInfo[]>(CATALOG_API.templates)
  return unwrapEnvelope<PromptTemplateInfo[]>(res)
}

/** 模板详情（渲染后的 prompt，不调模型）—— **裸对象** */
export async function getTemplateDetail(params: {
  template?: string
  system?: string
  [variable: string]: unknown
}): Promise<PromptTemplateDetail> {
  const res = await get<PromptTemplateDetail>(CATALOG_API.template, { params })
  return unwrapEnvelope<PromptTemplateDetail>(res)
}

/**
 * 提示词说明书（不调模型）—— **裸对象**
 *
 * ⚠️ 后端 `PromptController.prompt()` 是 **`GET` + `@RequestParam`**（不是 POST、不是 body），
 *    所以参数走 query。
 */
export async function inspectPrompt(params: {
  message?: string
  system?: string
  model?: string
  temperature?: number
  maxTokens?: number
}): Promise<PromptInspection> {
  const res = await get<PromptInspection>(CATALOG_API.prompt, { params })
  return unwrapEnvelope<PromptInspection>(res)
}
