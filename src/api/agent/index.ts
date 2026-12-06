/**
 * 智能体 API —— `/v13/agent/**`（13 个端点）
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-service/docs/BACKFILL-API.md` 的「智能体（13 条）」，
 *          实现见 `smartqa-catalog/.../agent/controller/AgentController.java`。
 *
 * ⚠️ **鉴权口径**：本轮后端**没有鉴权层**，「当前操作者是谁」靠**请求头 `X-User-Id`**（数字，
 *    缺省 `0`）。智能体的「我创建的 / 我收藏的 / 对我停用的」都按它分。
 *    接上鉴权后由网关注入真实用户 ID —— 这里只需要改 `agentUserHeaders()` 一处。
 *
 * ⚠️ **响应信封**：统一 `{success,message,errorCode,data}`；
 *    列表是 `PageResponse` —— **`data` 是数组，`total/size/current/pages` 在信封顶层**，
 *    所以列表用 `unwrapEnvelopeWithMeta`，其余用 `unwrapEnvelope`。
 *
 * ⚠️ **失败不走信封**：HTTP 400 + Spring 默认错误体 `{timestamp,status,error,message,path,errorCode}`，
 *    `request.ts` 的拦截器已经把 `message`（中文）包成 `ApiError`，页面直接展示即可。
 */

import { get, post, unwrapEnvelope, unwrapEnvelopeWithMeta, type EnvelopeMeta } from '@/utils/request'
import type {
  AgentCreateReq,
  AgentDetailVO,
  AgentFavoriteToggleReq,
  AgentIdReq,
  AgentListReq,
  AgentToggleReq,
  AgentToolCatalog,
  AgentUpdateReq,
  AgentVO,
  PlaceholderCatalog,
  SuggestedQuestion,
  SuggestedQuestionReq,
  TypePreset,
} from '@/types/agent'

/* ==================================================================
 * 路径常量
 * ================================================================== */

export const AGENT_API = {
  /** 智能体列表（页码分页） */
  list: '/v13/agent/list',
  /** 智能体详情 */
  detail: '/v13/agent/detail',
  /** 新建智能体 */
  create: '/v13/agent/create',
  /** 编辑智能体 */
  update: '/v13/agent/update',
  /** 删除智能体（软删；内置智能体报 20032） */
  remove: '/v13/agent/delete',
  /** 复制智能体（副本名加「副本」后缀） */
  copy: '/v13/agent/copy',
  /** 启用 / 停用（改的是 `disabledByMe`） */
  toggle: '/v13/agent/toggle',
  /** 我收藏的智能体 ID 列表 */
  favoriteList: '/v13/agent/favorite/list',
  /** 收藏 / 取消收藏 */
  favoriteToggle: '/v13/agent/favorite/toggle',
  /** 占位符目录 */
  placeholders: '/v13/agent/placeholders',
  /** 类型预设 */
  typePresets: '/v13/agent/type-presets',
  /** 工具目录 */
  tools: '/v13/agent/tools',
  /** 推荐问题 */
  suggestedQuestions: '/v13/agent/suggested-questions',
} as const

/* ==================================================================
 * 当前操作者（本轮无鉴权层 → 请求头 X-User-Id，缺省 0）
 * ================================================================== */

/** 默认操作者 ID —— 后端 `AgentCurrentUser.DEFAULT_USER_ID` */
export const DEFAULT_AGENT_USER_ID = 0

let currentUserId: number = DEFAULT_AGENT_USER_ID

/**
 * 设置当前操作者 ID。
 *
 * 现在没有登录态，页面不会调用它（恒为 `0`）；接上鉴权后由登录态调用一次即可，
 * 所有请求会自动带上正确的 `X-User-Id`。
 */
export function setAgentUserId(id: number): void {
  currentUserId = Number.isFinite(id) ? Math.trunc(id) : DEFAULT_AGENT_USER_ID
}

/** 当前操作者 ID */
export function getAgentUserId(): number {
  return currentUserId
}

/** 每个请求都要带的身份头 */
function agentUserHeaders(): { headers: Record<string, string> } {
  return { headers: { 'X-User-Id': String(currentUserId) } }
}

/* ==================================================================
 * 智能体 CRUD
 * ================================================================== */

/**
 * 智能体列表（页码分页）。
 *
 * ⚠️ 分页字段在**信封顶层**：`total` / `size` / `current` / `pages`。
 * ⚠️ `scope=recents`（最近使用）目前恒为空 —— 后端没有任何代码写 `last_used_at`。
 */
export async function getAgentList(params: AgentListReq = {}): Promise<EnvelopeMeta<AgentVO[]>> {
  const res = await post<unknown>(AGENT_API.list, params, agentUserHeaders())
  return unwrapEnvelopeWithMeta<AgentVO[]>(res)
}

/** 智能体详情（列表项 + 配置体）；不存在报 20029 */
export async function getAgentDetail(params: AgentIdReq): Promise<AgentDetailVO> {
  const res = await post<unknown>(AGENT_API.detail, params, agentUserHeaders())
  return unwrapEnvelope<AgentDetailVO>(res)
}

/**
 * 新建智能体。
 *
 * 错误码：`20030` 名称为空、`20031` 重名、`20035` 配置不合法、`20036` 绑的模型不存在。
 */
export async function createAgent(params: AgentCreateReq): Promise<AgentDetailVO> {
  const res = await post<unknown>(AGENT_API.create, params, agentUserHeaders())
  return unwrapEnvelope<AgentDetailVO>(res)
}

/**
 * 编辑智能体（**全指针语义**：没带的字段保留原值）。
 *
 * 错误码：`20029` 不存在、`20031` 重名、`20033` 内置智能体不可改、`20035` 配置不合法。
 */
export async function updateAgent(params: AgentUpdateReq): Promise<AgentDetailVO> {
  const res = await post<unknown>(AGENT_API.update, params, agentUserHeaders())
  return unwrapEnvelope<AgentDetailVO>(res)
}

/** 删除智能体（软删）；内置智能体报 20032 */
export async function deleteAgent(params: AgentIdReq): Promise<boolean> {
  const res = await post<unknown>(AGENT_API.remove, params, agentUserHeaders())
  return unwrapEnvelope<boolean>(res)
}

/** 复制智能体 —— 副本名 = 「原名 副本」（重名自动加序号），内置标记清掉 */
export async function copyAgent(params: AgentIdReq): Promise<AgentDetailVO> {
  const res = await post<unknown>(AGENT_API.copy, params, agentUserHeaders())
  return unwrapEnvelope<AgentDetailVO>(res)
}

/**
 * 启用 / 停用 —— 改的是 **`disabledByMe`（对本人停用）**，不是全局 `enabled`。
 *
 * @param params `disabled=true` → 对本人停用；`false` → 重新启用
 */
export async function toggleAgent(params: AgentToggleReq): Promise<AgentVO> {
  const res = await post<unknown>(AGENT_API.toggle, params, agentUserHeaders())
  return unwrapEnvelope<AgentVO>(res)
}

/* ==================================================================
 * 收藏
 * ================================================================== */

/** 我收藏的智能体 ID 列表 —— 列表页用它给卡片标星 */
export async function getFavoriteAgentIds(): Promise<number[]> {
  const res = await post<unknown>(AGENT_API.favoriteList, {}, agentUserHeaders())
  const data = unwrapEnvelope<number[]>(res)
  return Array.isArray(data) ? data : []
}

/** 收藏 / 取消收藏；返回**收藏后的状态**（true = 已收藏）。失败报 20039 */
export async function toggleAgentFavorite(params: AgentFavoriteToggleReq): Promise<boolean> {
  const res = await post<unknown>(AGENT_API.favoriteToggle, params, agentUserHeaders())
  return unwrapEnvelope<boolean>(res)
}

/* ==================================================================
 * 编辑器目录（GET）
 * ================================================================== */

/** 占位符目录 —— 按提示词字段类型分组的占位符清单 */
export async function getAgentPlaceholders(): Promise<PlaceholderCatalog> {
  const res = await get<unknown>(AGENT_API.placeholders, agentUserHeaders())
  return unwrapEnvelope<PlaceholderCatalog>(res)
}

/** 类型预设 —— 选类型后自动填系统提示词模板 / 工具白名单 / 知识库范围 */
export async function getAgentTypePresets(): Promise<TypePreset[]> {
  const res = await get<unknown>(AGENT_API.typePresets, agentUserHeaders())
  const data = unwrapEnvelope<TypePreset[]>(res)
  return Array.isArray(data) ? data : []
}

/** 工具目录 —— 可勾选工具 + 默认工具 + 开关管理的工具 */
export async function getAgentToolCatalog(): Promise<AgentToolCatalog> {
  const res = await get<unknown>(AGENT_API.tools, agentUserHeaders())
  return unwrapEnvelope<AgentToolCatalog>(res)
}

/* ==================================================================
 * 推荐问题
 * ================================================================== */

/**
 * 推荐问题 —— 返回智能体自己配的开场问题（`config.starterQuestions`）。
 *
 * ⚠️ 与 WeKnora 的差别：WeKnora 是「读知识库里的 FAQ 再让模型生成」，本后端够不着知识库服务，
 *    所以是「智能体自己配一组开场问题」。没配就返回空数组。
 */
export async function getSuggestedQuestions(
  params: SuggestedQuestionReq,
): Promise<SuggestedQuestion[]> {
  const res = await post<unknown>(AGENT_API.suggestedQuestions, params, agentUserHeaders())
  const data = unwrapEnvelope<SuggestedQuestion[]>(res)
  return Array.isArray(data) ? data : []
}
