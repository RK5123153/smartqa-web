/**
 * 工具箱 / 模型管理 类型
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-service/docs/API-UNIFICATION.md` §「工具箱与引擎配置」
 * （63 条里的 `/v1/{browsers,mcp-services,skills,tools}/**` + `/v1/models/**` 写接口部分）。
 *
 * ⚠️ **本文件只覆盖 fe-toolbox 负责的范围**：
 *   - `/v1/mcp-services/**`、`/v1/skills/**`、
 *     `/v1/tools/**`、`/v1/browsers/status`
 *   - `/v1/models/create|update|delete|credential/*`（**写**接口）
 *
 *   `/v1/engines/**`（Ollama / 向量库 / 解析引擎 / 存储后端 / 沙箱 / 联网搜索）
 *   归 fe-engine，**这里一个字段都没有**。
 *
 * ⚠️ **凭据红线**：MCP / 模型的凭据出参只有 `{ configured, masked }`，
 *    **明文永不回下发**（`apiKey` / `token` / `clientSecret` 出参恒为 null）。
 *    写入走独立的 `credential/update` 子资源。
 *
 * ⚠️ 字段全部按 **curl 实测** 的响应形状写，不是照文档猜的。
 */

import type { ModelInfo } from '@/types/api'

/* ==================================================================
 * 凭据
 * ================================================================== */

/**
 * 一个凭据字段的对外形状 —— **只有「配没配」和掩码，没有明文**。
 *
 * 实测样例：`{"configured":true,"masked":"****"}` / `{"configured":false,"masked":null}`
 */
export interface CredentialField {
  /** 是否已配置 */
  configured: boolean
  /** 掩码（形如 `****`）—— 用来认出「配的是哪一把」，不是密钥本身 */
  masked: string | null
}

/** 凭据状态表：字段名 → 状态。字段名形如 `apiKey` / `token` / `header.X-Api-Key` / `env.TOKEN` */
export type CredentialStatusMap = Record<string, CredentialField>

/* ==================================================================
 * MCP 服务
 * ================================================================== */

/** MCP 认证方式 */
export type McpAuthType = '' | 'api_key' | 'bearer' | 'oauth' | string

/**
 * MCP 服务的认证配置 —— 既是入参也是出参。
 *
 * ⚠️ **出参形态里 `apiKey` / `token` / `clientSecret` 永远是 null**：
 * 服务层写库前把这三个字段挪进凭据表（密文），返回前再剥一次。
 * 前端只能「配一次、之后只看到已配置」。
 */
export interface McpAuthConfig {
  /** 认证方式：'' / api_key / bearer / oauth */
  authType?: McpAuthType | null
  /** 🔒 密钥（**只在写入时接收，永不回显**） */
  apiKey?: string | null
  /** 密钥放哪个请求头（api_key 认证时用，比如 X-Api-Key） */
  apiKeyHeader?: string | null
  /** 🔒 Bearer Token（**只在写入时接收，永不回显**） */
  token?: string | null
  /** 🔒 OAuth 客户端密钥（**只在写入时接收，永不回显**） */
  clientSecret?: string | null
  /** OAuth 客户端 ID */
  clientId?: string | null
  /** 自定义请求头 */
  customHeaders?: Record<string, string> | null
  /** OAuth scope */
  scopes?: string[] | null
  /** OAuth 授权服务器元数据地址 */
  authServerMetadataUrl?: string | null
}

/** MCP 服务的高级配置 —— 超时 / 重试 */
export interface McpAdvancedConfig {
  /** 单次请求超时（毫秒）—— ⚠️ 服务层会夹到 [1000, 30000] 之间 */
  timeout?: number | null
  /** 重试次数 */
  retryCount?: number | null
  /** 重试间隔（毫秒） */
  retryDelay?: number | null
}

/** stdio 传输的启动配置 —— MCP Server 是个本地进程 */
export interface McpStdioConfig {
  /** 启动命令：uvx / npx */
  command?: string | null
  /** 命令参数 */
  args?: string[] | null
}

/** MCP 服务的工具目录快照 —— 「这个服务能提供哪些工具」的摘要 */
export interface McpCatalog {
  /** 工具个数 */
  toolCount: number
  /** 快照是否过期（上次同步失败 / 太久没同步） */
  stale: boolean
  /** 最近一次同步时间（ISO-8601）；没同步过是 null */
  syncedAt: string | null
}

/** MCP 服务提供的一个工具 */
export interface McpTool {
  name: string
  description: string | null
  /** 入参 JSON Schema */
  inputSchema: Record<string, unknown> | null
  /** 调用前是否需要人工确认 */
  requireApproval: boolean | null
  /** 是否启用 */
  enabled: boolean | null
}

/** MCP 服务暴露的一个资源 */
export interface McpResource {
  uri: string
  name: string | null
  description: string | null
  mimeType: string | null
}

/** MCP 服务列表项 / 详情（`list` 与 `detail` 出参同形） */
export interface McpService {
  /** 主键（字符串形态的数字） */
  id: string
  tenantId: number | null
  name: string
  description: string | null
  usageInstructions: string | null
  enabled: boolean | null
  /** 传输方式：http / sse / stdio */
  transportType: string | null
  url: string | null
  /** ⚠️ 秘密形态的键只给掩码 */
  headers: Record<string, string> | null
  authConfig: McpAuthConfig | null
  advancedConfig: McpAdvancedConfig | null
  stdioConfig: McpStdioConfig | null
  /** ⚠️ 秘密形态的键只给掩码 */
  envVars: Record<string, string> | null
  /** 内置服务不允许删除 */
  isBuiltin: boolean | null
  /** 凭据状态（**无明文**） */
  credentials: CredentialStatusMap | null
  createTime: string | null
  updateTime: string | null
  catalog: McpCatalog | null
}

/** 新建 / 修改 MCP 服务的入参（`update` 必须带 `id`） */
export interface McpServiceSavePayload {
  /** 修改时必填；新建时留空 */
  id?: string
  name: string
  description?: string | null
  usageInstructions?: string | null
  enabled?: boolean | null
  transportType?: string | null
  url?: string | null
  headers?: Record<string, string> | null
  authConfig?: McpAuthConfig | null
  advancedConfig?: McpAdvancedConfig | null
  stdioConfig?: McpStdioConfig | null
  envVars?: Record<string, string> | null
}

/** 连通性测试入参 —— 给 `id` 测已存的，给 `parameters` 测草稿 */
export interface McpServiceTestPayload {
  id?: string
  parameters?: McpServiceSavePayload
}

/**
 * 连通性测试结果。
 *
 * ⚠️ **「连不上」是结论不是错误**：信封 `success` 仍是 true，
 * 要看 `data.success`（实测 `{"success":false,"message":"IllegalStateException"}`）。
 */
export interface McpTestResult {
  success: boolean
  message: string | null
  description: string | null
  /** 需要 OAuth 授权 */
  oauthRequired: boolean | null
  tools: McpTool[] | null
  resources: McpResource[] | null
}

/** 配置 MCP 服务凭据的入参 —— `body` 是「字段名 → 明文」 */
export interface McpCredentialUpdatePayload {
  id: string
  body: Record<string, string>
}

/** 删除 MCP 服务某个凭据字段的入参 */
export interface McpCredentialDeletePayload {
  id: string
  /** 字段名，形如 `apiKey` / `token` / `header.X-Api-Key` */
  field: string
}

/* ==================================================================
 * 技能
 * ================================================================== */

/** 一个技能的简要信息（名字 + 说明） */
export interface SkillInfo {
  name: string
  description: string | null
}

/**
 * 技能清单 —— `POST /v1/skills/list` 的出参。
 *
 * ⚠️ `skillsAvailable=false` 时要**提示「技能能力未就绪」**：
 * 说明沙箱那边还没配好技能能力，硬给一个空列表只会让用户以为「技能被清空了」。
 */
export interface SkillList {
  skills: SkillInfo[]
  /** 技能能力现在可用吗 */
  skillsAvailable: boolean
}

/** 技能清单入参 —— 可按沙箱配置过滤 */
export interface SkillListPayload {
  /** 沙箱配置 ID（不给 = 全部） */
  sandboxConfigId?: string
}

/** 技能安装记录 —— 一个技能装到某个沙箱配置上的状态 */
export interface SkillInstall {
  skillId: string
  /** 装到哪个沙箱配置上 */
  sandboxConfigId: string
  sandboxConfigName: string | null
  sandboxType: string | null
  /** 安装状态：pending / installed / failed */
  status: string | null
  enabled: boolean | null
  /** 装失败的原因 */
  error: string | null
  version: string | null
  bundleSha256: string | null
  /** 沙箱侧实际在跑的版本 */
  served: Record<string, string> | null
  updateTime: string | null
}

/** 技能目录项 —— `POST /v1/skills/catalog/list` 的出参 */
export interface SkillCatalogItem {
  /** 技能 ID（字符串形态的数字） */
  id: string
  name: string
  version: string | null
  description: string | null
  /** 包体摘要 */
  bundleSha256: string | null
  createTime: string | null
  updateTime: string | null
  /** 这个技能装到了哪些沙箱配置上 */
  installations: SkillInstall[]
}

/** 注册技能包的入参 —— `source` 必须是**带 scheme 的 URL**（后端走 HTTP 拉 zip） */
export interface SkillRegisterPayload {
  source: string
}

/** 注册技能包的结果 */
export interface SkillRegisterResult {
  id: string
  name: string
  version: string | null
  description: string | null
}

/** 安装技能的入参 */
export interface SkillInstallPayload {
  catalogId: string
  /** 装到哪些沙箱配置上 */
  sandboxConfigIds?: string[]
  /** 沙箱配置 ID → 名称（省一次查表；没给就只记 ID） */
  sandboxConfigNames?: Record<string, string>
}

/**
 * 安装技能的出参 —— `Map<String, Object>`。
 *
 * 实测样例：`{"installs":{"probe-sandbox":"3"},"errors":{}}`
 */
export interface SkillInstallResult {
  /** 沙箱配置 ID → 技能 ID */
  installs: Record<string, string>
  /** 沙箱配置 ID → 失败原因 */
  errors: Record<string, string>
}

/** 只要一个技能目录 ID 的请求体 */
export interface SkillCatalogIdPayload {
  catalogId: string
}

/** 技能包里的一个文件 */
export interface SkillFile {
  /** 包内相对路径 */
  path: string
  /** 字节数 */
  size: number
}

/**
 * 技能包里的一个文件的内容。
 *
 * 文本文件给 `content`（UTF-8）；二进制文件给 base64 编码的 `content` 且 `binary=true`。
 */
export interface SkillFileContent {
  path: string
  size: number
  /** 编码：utf-8 / base64 */
  encoding: string | null
  content: string | null
  mediaType: string | null
  /** 是否被截断（超过单文件上限） */
  truncated: boolean | null
  /** 是否二进制 */
  binary: boolean | null
}

/* ==================================================================
 * 工具目录
 * ================================================================== */

/** 一个工具的「前置条件」—— 取值形如 `connector:amap` / `engine:websearch` */
export interface ToolRequirement {
  /** 满足其中任意一个即可用 */
  anyOf: string[] | null
  /** 这些必须全部满足 */
  allOf: string[] | null
}

/** 工具目录里的一个工具 */
export interface AvailableTool {
  /** 工具短名（发请求 `?tools=` 用它） */
  name: string
  /** 中文标签 */
  label: string
  description: string | null
  /** 分组：base / rag / wiki_read / wiki_edit / wiki_issue / data */
  group: string | null
  /** ⚠️ `danger=true` = 破坏性工具（会改 / 删东西） */
  danger: boolean | null
  requirement: ToolRequirement | null
  /** 默认是否开启 */
  defaultEnabled: boolean | null
  /** 现在能不能用 */
  available: boolean | null
  /** 不能用的原因（可用时是 null） */
  unavailableReason: string | null
  /** 所属连接器（MCP 服务名）；内置工具是 null */
  connector: string | null
}

/** 工具目录 —— `GET /v1/tools/catalog` 的出参 */
export interface ToolCatalog {
  tools: AvailableTool[]
  defaultTools: string[]
  /** 由开关托管（用户可勾选）的工具名 */
  switchManagedTools: string[]
}

/**
 * 保存工具选择的入参 / 出参。
 *
 * ⚠️ **不能传空串**（后端 `@NotBlank` → 400 / `10001`）。
 * 值是 `all` / `none` / 逗号分隔的工具名。
 */
export type ToolSelectionValue = string

/* ==================================================================
 * 浏览器
 * ================================================================== */

/**
 * 浏览器连接状态 —— `GET /v1/browsers/status` 的出参。
 *
 * 实测样例：`{"enabled":false,"connected":false,"extensionAvailable":false}`
 */
export interface BrowserStatus {
  /** 浏览器能力是否开启 */
  enabled: boolean
  /** 是否已连上 */
  connected: boolean
  /** 浏览器扩展是否可用 */
  extensionAvailable: boolean
  /** 其它后端可能补的字段 */
  [key: string]: unknown
}

/* ==================================================================
 * 模型管理（写接口）
 * ================================================================== */

/**
 * 后端 `Capability` 枚举（方案 §2.2）。
 *
 * ⚠️ 数据字段一律用 `string[]` 而不是 `ModelCapability[]` ——
 * 后端将来加新能力时，前端类型不会说谎，界面按未知值原样展示。
 */
export type ModelCapability =
  | 'CHAT'
  | 'VISION'
  | 'WEB_SEARCH'
  | 'IMAGE'
  | 'VIDEO'
  | 'TTS'
  | 'EMBEDDING'
  | 'RERANK'

/**
 * 新建 / 修改模型的入参（`update` 必须带 `code`）。
 *
 * ⚠️ `apiKey` **只在写入时接收**；出参里永远没有它。
 * ⚠️ 下面「B2-3 新增」的那批字段是**只增**的 —— 不传时后端保持原值，
 *    旧调用方（只传 `code/name/provider/...`）行为不变。
 */
export interface ModelSavePayload {
  code: string
  name: string
  provider: string
  /** 🔒 只在写入时接收 */
  apiKey?: string | null
  baseUrl?: string | null
  description?: string | null
  webSearch?: boolean | null
  enabled?: boolean | null
  /* ---------- B2-3 新增入参（方案 §3.3），只增 ---------- */
  /** 厂商认的真模型 ID（缺省 = `code`） */
  modelName?: string | null
  /** `openai` | `anthropic` | `ollama` */
  protocol?: string | null
  /** 采样温度 */
  temperature?: number | null
  /** 最大输出 token */
  maxTokens?: number | null
  /** 单次请求超时（秒） */
  timeoutSeconds?: number | null
  /** 思考预算 token（⚠️ 后端要求 < `maxTokens`） */
  thinkingBudgetTokens?: number | null
  /** 能力列表，取值见 `ModelCapability` */
  capabilities?: string[] | null
}

/** 只要一个模型 code 的请求体 */
export interface ModelCodePayload {
  code: string
}

/** 配置模型凭据的入参 —— `body` 是「字段名 → 明文」 */
export interface ModelCredentialUpdatePayload {
  code: string
  body: Record<string, string>
}

/**
 * 新建 / 修改模型的出参 —— 与 `GET /v1/models` 的 `ModelInfo` 同形，
 * **不含 `apiKey` / `baseUrl`**（实测：`{code,name,provider,description,webSearch}`）。
 *
 * ⚠️ B4-1 给 `ModelInfo` 加的那批字段在写接口出参里**不保证出现**
 *    （方案 §3.3 只规定「入参增字段」+「响应永不出现 apiKey」），所以它们都是可选的。
 */
export type ModelMutationResult = ModelInfo

/* ==================================================================
 * 模型厂商目录 / 测试连接 / 默认模型（方案 §3.1 / §3.5 / §3.6）
 * ================================================================== */

/** 厂商目录里一个可选的模型 —— 用于「模型名」联想 */
export interface ProviderModelOption {
  /** 厂商认的真模型 ID */
  modelName: string
  /** 展示名（缺省 = `modelName`） */
  label?: string | null
}

/**
 * 厂商目录项 —— `GET /v1/models/providers` 出参 `data`。
 *
 * ⚠️ 厂商目录由**后端内置**（`model-providers.json`），前端不存厂商表。
 * ⚠️ 除 `id` / `name` 外全部按可选处理：方案 §3.1 标了「可选」的字段
 *    （`icon`）和后端可能省略的字段，界面都要能降级展示。
 */
export interface ProviderInfo {
  /** 厂商 id —— 写入 `t_ai_model.provider` */
  id: string
  name: string
  description?: string | null
  /** 内联图标，形如 `data:image/svg+xml;base64,…`；没有就不显示 */
  icon?: string | null
  /** `openai` | `anthropic` | `ollama` */
  protocol?: string | null
  /** 选中该厂商后预填到 base_url 的默认值（可改） */
  defaultBaseUrl?: string | null
  /** 这个厂商要不要 API Key（ollama 通常不要） */
  requiresCredential?: boolean | null
  /** 凭据输入框的标签，形如 `API Key` */
  credentialLabel?: string | null
  /** 该厂商的常用模型清单（**只用于联想，允许自由输入**） */
  models?: ProviderModelOption[] | null
  /** 这个厂商支持的能力，取值见 `ModelCapability` */
  capabilities?: string[] | null
  /** 展示顺序（小的在前） */
  order?: number | null
}

/**
 * 测试连接时的草稿 —— 给了 `draft.apiKey` 就用草稿里的密钥。
 *
 * ⚠️ **前端永不回填已保存的密钥** —— 已保存的模型只传 `code`，由服务端从凭据表回填。
 * ⚠️ 草稿字段**只在有值时才带**：留空表示「不修改」，服务端会回落到库里的值
 *    （与保存语义一致 —— 别把空串当成「清空」发过去）。
 */
export interface ModelTestDraft {
  protocol?: string | null
  modelName?: string | null
  baseUrl?: string | null
  /** 🔒 只在请求里出现；响应永不回显 */
  apiKey?: string | null
}

/**
 * `POST /v1/models/test` 入参。
 *
 * - 只给 `code` → 服务端按它查库、回填连接参数与密钥（模型不存在 → 400）
 * - 给 `draft` → 草稿优先于库里的值；`draft.apiKey` 优先于凭据表
 * - 两者可以混着给（`code` 回填 + `draft` 覆盖）
 */
export interface ModelTestPayload {
  code?: string | null
  draft?: ModelTestDraft | null
}

/**
 * `POST /v1/models/test` 出参 `data`。
 *
 * ⚠️ **「连不上」是结论不是错误**：信封 `success` 仍是 true，
 *    要看 `data.success` + `data.message`（与 `/v1/mcp-services/test` 一致）。
 *    只有「请求本身有问题」（模型不存在 / 协议不合法）才抛 400。
 * ⚠️ 测试**不落库**，真实打一次最小请求。
 */
export interface ModelTestResult {
  success: boolean
  /** 结论 / 失败原因（给人看的中文）—— **原样展示，不要翻译或改写** */
  message?: string | null
  /** 这次探测耗时（毫秒） */
  latencyMs?: number | null
  /** 厂商响应里回的 `model`（连不上时为 null） */
  modelEcho?: string | null
}

/** `GET /v1/models/defaults` 出参 `data` —— 没配的用途是 `null`（= 回落 yml） */
export interface ModelDefaults {
  chat?: string | null
  vision?: string | null
}

/** `POST /v1/models/defaults` 入参 —— `code = null` 表示清除，回落 yml 默认 */
export interface ModelDefaultPayload {
  /** 一期只有 `chat` / `vision` */
  purpose: string
  code?: string | null
}
