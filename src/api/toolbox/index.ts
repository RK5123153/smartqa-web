/**
 * 工具箱 / 模型管理 API
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-service/docs/API-UNIFICATION.md` §3.1。
 * 响应形状与 `src/types/toolbox.ts` 一一对应。
 *
 * ⚠️ **本模块只覆盖 fe-toolbox 的范围**：
 *   `/v1/browsers/**`、`/v1/mcp-services/**`、`/v1/skills/**`、`/v1/tools/**`
 *   + `/v1/models/{create,update,delete,credential/*}`。
 *   `/v1/engines/**` 归 fe-engine，**这里一个函数都没有**。
 *
 * ⚠️ **`GET /v1/models`（模型清单）不在这里** —— 它由 `src/api/catalog` 的
 *    `getModelList()` / `getModelListByScope()` 提供，本模块不改它。
 *    模型厂商可配置化新增的 `GET /v1/models/providers`、`POST /v1/models/test`、
 *    `GET|POST /v1/models/defaults` 属于本模块（catalog 里没有它们的读接口）。
 *
 * ⚠️ **凭据红线**：所有 credential 端点的出参只有 `{ configured, masked }`，
 *    **明文永不回下发**。写入走独立的 `credential/update` 子资源。
 *
 * ⚠️ 统一信封：`{ success, message, errorCode, data }` —— 一律用
 *    `unwrapEnvelope` 拆；本模块的端点**没有分页**，不需要 `unwrapEnvelopeWithMeta`。
 *    失败时后端返 HTTP 400 + Spring 错误体，`request.ts` 已转成中文 `ApiError`。
 */

import { get, post, unwrapEnvelope } from '@/utils/request'
import type {
  BrowserStatus,
  CredentialStatusMap,
  McpCredentialDeletePayload,
  McpCredentialUpdatePayload,
  McpService,
  McpServiceSavePayload,
  McpServiceTestPayload,
  McpTestResult,
  McpTool,
  ModelCodePayload,
  ModelCredentialUpdatePayload,
  ModelDefaultPayload,
  ModelDefaults,
  ModelMutationResult,
  ModelSavePayload,
  ModelTestPayload,
  ModelTestResult,
  ProviderInfo,
  SkillCatalogIdPayload,
  SkillCatalogItem,
  SkillFile,
  SkillFileContent,
  SkillInstallPayload,
  SkillInstallResult,
  SkillList,
  SkillListPayload,
  SkillRegisterPayload,
  SkillRegisterResult,
  ToolCatalog,
  ToolSelectionValue,
} from '@/types/toolbox'

/* ==================================================================
 * 路径常量
 * ================================================================== */

export const TOOLBOX_API = {
  /* ---- 浏览器 ---- */
  /** 浏览器连接状态 */
  browserStatus: '/v1/browsers/status',

  /* ---- MCP 服务 ---- */
  /** MCP 服务列表 */
  mcpList: '/v1/mcp-services/list',
  /** MCP 服务详情 */
  mcpDetail: '/v1/mcp-services/detail',
  /** 新建 MCP 服务 */
  mcpCreate: '/v1/mcp-services/create',
  /** 修改 MCP 服务 */
  mcpUpdate: '/v1/mcp-services/update',
  /** 删除 MCP 服务 */
  mcpDelete: '/v1/mcp-services/delete',
  /** MCP 服务连通性测试 */
  mcpTest: '/v1/mcp-services/test',
  /** MCP 服务工具清单 */
  mcpToolList: '/v1/mcp-services/tool/list',
  /** 配置 MCP 服务凭据 */
  mcpCredentialUpdate: '/v1/mcp-services/credential/update',
  /** 删除 MCP 服务凭据 */
  mcpCredentialDelete: '/v1/mcp-services/credential/delete',

  /* ---- 技能 ---- */
  /** 技能清单（已装） */
  skillList: '/v1/skills/list',
  /** 技能目录清单（已注册） */
  skillCatalogList: '/v1/skills/catalog/list',
  /** 注册技能包 */
  skillCatalogRegister: '/v1/skills/catalog/register',
  /** 安装技能 */
  skillCatalogInstall: '/v1/skills/catalog/install',
  /** 删除技能 */
  skillCatalogDelete: '/v1/skills/catalog/delete',
  /** 技能包文件清单 */
  skillFileList: '/v1/skills/file/list',
  /** 技能包文件内容 */
  skillFileContent: '/v1/skills/file/content',

  /* ---- 工具目录 ---- */
  /** 工具目录 */
  toolsCatalog: '/v1/tools/catalog',
  /** 查询工具选择 */
  toolsSelection: '/v1/tools/selection',

  /* ---- 模型管理（写） ---- */
  /** 新建模型 */
  modelCreate: '/v1/models/create',
  /** 修改模型 */
  modelUpdate: '/v1/models/update',
  /** 删除模型 */
  modelDelete: '/v1/models/delete',
  /** 配置模型凭据 */
  modelCredentialUpdate: '/v1/models/credential/update',
  /** 查询模型凭据状态 */
  modelCredentialStatus: '/v1/models/credential/status',
  /** 厂商目录（后端内置） */
  modelProviders: '/v1/models/providers',
  /** 测试连接（不落库，真实打一次最小请求） */
  modelTest: '/v1/models/test',
  /** 按用途的默认模型（GET 读 / POST 写） */
  modelDefaults: '/v1/models/defaults',
} as const

/* ==================================================================
 * 浏览器
 * ================================================================== */

/** 浏览器连接状态 */
export async function getBrowserStatus(): Promise<BrowserStatus> {
  const res = await get<unknown>(TOOLBOX_API.browserStatus)
  return unwrapEnvelope<BrowserStatus>(res)
}

/* ==================================================================
 * MCP 服务
 * ================================================================== */

/** MCP 服务列表 */
export async function listMcpServices(): Promise<McpService[]> {
  const res = await post<unknown>(TOOLBOX_API.mcpList, {})
  return unwrapEnvelope<McpService[]>(res)
}

/** MCP 服务详情（查不到抛 `20070` 服务不存在） */
export async function getMcpServiceDetail(id: string): Promise<McpService> {
  const res = await post<unknown>(TOOLBOX_API.mcpDetail, { id })
  return unwrapEnvelope<McpService>(res)
}

/** 新建 MCP 服务（重名抛 `20072`） */
export async function createMcpService(payload: McpServiceSavePayload): Promise<McpService> {
  const res = await post<unknown>(TOOLBOX_API.mcpCreate, payload)
  return unwrapEnvelope<McpService>(res)
}

/**
 * 修改 MCP 服务 —— 「传了才改」。
 *
 * ⚠️ **已知后端缺陷（2026-12-06 实测）**：该端点当前恒返 HTTP 500。
 * 原因是 `ToolboxMcpServiceMapper.updateRow` 的 SQL 写了
 * `transport_type = COALESCE(#{transportType}, transportType)` ——
 * PostgreSQL 把未加引号的 `transportType` 折叠成小写 `transporttype`，
 * 该列不存在 → SQL 报错。前端**照契约调用并把错误如实展示**，
 * 不做「假成功」兜底。
 */
export async function updateMcpService(payload: McpServiceSavePayload): Promise<McpService> {
  const res = await post<unknown>(TOOLBOX_API.mcpUpdate, payload)
  return unwrapEnvelope<McpService>(res)
}

/** 删除 MCP 服务（内置服务抛 `20077`） */
export async function deleteMcpService(id: string): Promise<boolean> {
  const res = await post<unknown>(TOOLBOX_API.mcpDelete, { id })
  return unwrapEnvelope<boolean>(res)
}

/**
 * MCP 服务连通性测试。
 *
 * ⚠️ **「连不上」是结论不是错误**：信封 `success` 仍是 true，
 * 连不上时 `data.success === false` + `data.message` 说明原因。
 * 只有「服务不存在 / 没给 id 也没给草稿」才抛业务异常。
 */
export async function testMcpService(payload: McpServiceTestPayload): Promise<McpTestResult> {
  const res = await post<unknown>(TOOLBOX_API.mcpTest, payload)
  return unwrapEnvelope<McpTestResult>(res)
}

/**
 * MCP 服务工具清单 —— **走一次真实的 `tools/list`**（带超时），不是读缓存。
 *
 * ⚠️ 连不上时抛 `20073`（`拉取工具清单失败:xxx`），不是返回空数组。
 */
export async function listMcpTools(id: string): Promise<McpTool[]> {
  const res = await post<unknown>(TOOLBOX_API.mcpToolList, { id })
  return unwrapEnvelope<McpTool[]>(res)
}

/**
 * 配置 MCP 服务凭据。
 *
 * @param body 字段名 → **明文**。字段名形如 `apiKey` / `token` /
 *             `clientSecret` / `header.X-Api-Key` / `env.TOKEN`
 * @returns 每个字段的状态 —— **只有 `configured` 和掩码**
 */
export async function updateMcpCredential(
  payload: McpCredentialUpdatePayload,
): Promise<CredentialStatusMap> {
  const res = await post<unknown>(TOOLBOX_API.mcpCredentialUpdate, payload)
  return unwrapEnvelope<CredentialStatusMap>(res)
}

/** 删除 MCP 服务的一个凭据字段 */
export async function deleteMcpCredential(
  payload: McpCredentialDeletePayload,
): Promise<boolean> {
  const res = await post<unknown>(TOOLBOX_API.mcpCredentialDelete, payload)
  return unwrapEnvelope<boolean>(res)
}

/* ==================================================================
 * 技能
 * ================================================================== */

/**
 * 技能清单（已装）。
 *
 * ⚠️ `skillsAvailable=false` 时前端要**提示「技能能力未就绪」**，
 * 而不是把空列表当成「技能被清空了」。
 */
export async function listSkills(payload: SkillListPayload = {}): Promise<SkillList> {
  const res = await post<unknown>(TOOLBOX_API.skillList, payload)
  return unwrapEnvelope<SkillList>(res)
}

/** 技能目录清单（已注册的技能包） */
export async function listSkillCatalog(): Promise<SkillCatalogItem[]> {
  const res = await post<unknown>(TOOLBOX_API.skillCatalogList, {})
  return unwrapEnvelope<SkillCatalogItem[]>(res)
}

/**
 * 注册技能包 —— 后端按 URL 拉 zip 下来。
 *
 * ⚠️ `source` 必须是**带 scheme 的 URL**（实测传 `__nope__` 报
 * `URI with undefined scheme`）；包体必须是 zip，否则 `20073`。
 */
export async function registerSkill(payload: SkillRegisterPayload): Promise<SkillRegisterResult> {
  const res = await post<unknown>(TOOLBOX_API.skillCatalogRegister, payload)
  return unwrapEnvelope<SkillRegisterResult>(res)
}

/**
 * 安装技能 —— 把技能装到一批沙箱配置上（落安装记录）。
 *
 * ⚠️ 出参是 `{ installs: {沙箱ID: 技能ID}, errors: {沙箱ID: 原因} }`，
 * **部分失败不算 HTTP 错误** —— 要自己看 `errors`。
 */
export async function installSkill(payload: SkillInstallPayload): Promise<SkillInstallResult> {
  const res = await post<unknown>(TOOLBOX_API.skillCatalogInstall, payload)
  return unwrapEnvelope<SkillInstallResult>(res)
}

/** 删除技能（连带删掉它的安装记录和包体） */
export async function deleteSkill(catalogId: string): Promise<boolean> {
  const res = await post<unknown>(TOOLBOX_API.skillCatalogDelete, { catalogId })
  return unwrapEnvelope<boolean>(res)
}

/** 技能包文件清单 */
export async function listSkillFiles(catalogId: string): Promise<SkillFile[]> {
  const res = await post<unknown>(TOOLBOX_API.skillFileList, { catalogId })
  return unwrapEnvelope<SkillFile[]>(res)
}

/**
 * 技能包文件内容。
 *
 * ⚠️ 二进制文件给 base64（`binary=true` / `encoding=base64`）；
 *    文本文件给 UTF-8（`encoding=utf-8`）。
 * ⚠️ 路径不存在抛 `20070`（`文件不存在:xxx`）。
 */
export async function getSkillFileContent(
  catalogId: string,
  path: string,
): Promise<SkillFileContent> {
  const res = await get<unknown>(TOOLBOX_API.skillFileContent, {
    params: { catalogId, path },
  })
  return unwrapEnvelope<SkillFileContent>(res)
}

/* ==================================================================
 * 工具目录
 * ================================================================== */

/** 工具目录（含 `defaultTools` / `switchManagedTools`） */
export async function getToolCatalog(): Promise<ToolCatalog> {
  const res = await get<unknown>(TOOLBOX_API.toolsCatalog)
  return unwrapEnvelope<ToolCatalog>(res)
}

/**
 * 查询工具选择。
 *
 * ⚠️ **没存过时返回 `null`**（实测 `data: null`），不是空串 ——
 *    前端要把它当成「还没保存过，走默认值」。
 */
export async function getToolSelection(): Promise<ToolSelectionValue | null> {
  const res = await get<unknown>(TOOLBOX_API.toolsSelection)
  return unwrapEnvelope<ToolSelectionValue | null>(res)
}

/**
 * 保存工具选择。
 *
 * ⚠️ **不能传空串** —— 后端 `@NotBlank`，空串报 `10001`
 *    （`tools 工具选择不能为空`）。要「全关」就传 `none`。
 *
 * @param tools `all` / `none` / 逗号分隔的工具名
 * @returns 后端存下来的值
 */
export async function saveToolSelection(tools: string): Promise<ToolSelectionValue> {
  const res = await post<unknown>(TOOLBOX_API.toolsSelection, { tools })
  return unwrapEnvelope<ToolSelectionValue>(res)
}

/* ==================================================================
 * 模型管理（写接口）
 * ================================================================== */

/**
 * 新建模型。
 *
 * B4-1 之后：新建的模型**会**出现在 `GET /v1/models` 里 ——
 * 读接口的可用性判定已改成 `managed && credentialConfigured || ymlReady`，
 * 不再是「只给 yml 里配了 key 的模型」。所以**不再需要**「写进去了但列表看不到」的提示。
 */
export async function createModel(payload: ModelSavePayload): Promise<ModelMutationResult> {
  const res = await post<unknown>(TOOLBOX_API.modelCreate, payload)
  return unwrapEnvelope<ModelMutationResult>(res)
}

/** 修改模型（`code` 必填；查不到抛 `20070`） */
export async function updateModel(payload: ModelSavePayload): Promise<ModelMutationResult> {
  const res = await post<unknown>(TOOLBOX_API.modelUpdate, payload)
  return unwrapEnvelope<ModelMutationResult>(res)
}

/** 删除模型（内置模型抛 `20077`） */
export async function deleteModel(code: string): Promise<boolean> {
  const res = await post<unknown>(TOOLBOX_API.modelDelete, { code })
  return unwrapEnvelope<boolean>(res)
}

/**
 * 配置模型凭据。
 *
 * @param body 字段名 → **明文**（实测字段名：`apiKey` / `appSecret`）
 * @returns 每个字段的状态 —— **只有 `configured` 和掩码**
 */
export async function updateModelCredential(
  payload: ModelCredentialUpdatePayload,
): Promise<CredentialStatusMap> {
  const res = await post<unknown>(TOOLBOX_API.modelCredentialUpdate, payload)
  return unwrapEnvelope<CredentialStatusMap>(res)
}

/**
 * 查询模型凭据状态。
 *
 * ⚠️ **模型不存在也返回 200**（实测传 `__nope__` 返回
 * `{"apiKey":{"configured":false,"masked":null},"appSecret":{...}}`），
 * 不抛 `20070`。
 */
export async function getModelCredentialStatus(code: string): Promise<CredentialStatusMap> {
  const res = await post<unknown>(TOOLBOX_API.modelCredentialStatus, { code })
  return unwrapEnvelope<CredentialStatusMap>(res)
}

/* ==================================================================
 * 模型厂商目录 / 测试连接 / 默认模型
 * ================================================================== */

/**
 * 厂商目录 —— **后端内置**（`model-providers.json`），前端不存厂商表。
 *
 * 一期内置：`minimax`(anthropic) / `deepseek`(openai) / `bailian`(openai) /
 * `openai`(openai) / `ollama`(ollama) / `custom`(openai 通用兼容)。
 */
export async function listModelProviders(): Promise<ProviderInfo[]> {
  const res = await get<unknown>(TOOLBOX_API.modelProviders)
  return unwrapEnvelope<ProviderInfo[]>(res)
}

/**
 * 测试连接 —— 真实打一次最小请求，**不落库**。
 *
 * ⚠️ 已保存的模型**只传 `code`**（服务端从凭据表回填密钥）；
 *    弹窗里填了「还没保存的新 key」时才带 `draft.apiKey`。前端**永不回填已保存的明文密钥**。
 * ⚠️ **「连不上」是结论不是错误**：信封 `success` 仍是 true，
 *    要看 `data.success` + `data.message`（与 `/v1/mcp-services/test` 一致）。
 *    只有「请求本身有问题」（模型不存在 / 协议不合法）才抛 400 —— 那条按错误提示原样展示。
 */
export async function testModel(payload: ModelTestPayload): Promise<ModelTestResult> {
  const res = await post<unknown>(TOOLBOX_API.modelTest, payload)
  return unwrapEnvelope<ModelTestResult>(res)
}

/** 按用途的默认模型 —— 没配的用途是 `null`（= 回落 yml 默认） */
export async function getModelDefaults(): Promise<ModelDefaults> {
  const res = await get<unknown>(TOOLBOX_API.modelDefaults)
  return unwrapEnvelope<ModelDefaults>(res)
}

/**
 * 设置 / 清除某个用途的默认模型（`code = null` = 清除，回落 yml）。
 *
 * 出参与 GET 完全同形状（`{ chat, vision }`）；保存后建议仍重新
 * `getModelDefaults()` 刷一次界面，不依赖这个返回值。
 */
export async function saveModelDefault(payload: ModelDefaultPayload): Promise<ModelDefaults | null> {
  const res = await post<unknown>(TOOLBOX_API.modelDefaults, payload)
  return unwrapEnvelope<ModelDefaults | null>(res)
}

export type { SkillCatalogIdPayload }
