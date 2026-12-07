/**
 * 引擎类设置分区的类型 —— `/v1/engines/**`
 * ---------------------------------------------------------------
 * 字段以 `smartqa-service/docs/API-UNIFICATION.md` 的「工具箱与引擎配置 → VO 字典」为准，
 * 并已用 curl 对着运行中的网关（`http://127.0.0.1:8080/api`）逐个实测过响应形状。
 *
 * ⚠️ **凭据红线 —— 出参永远拿不到明文**：
 *   - `WebSearchProviderVO.credentials` 里只有 `{ configured, masked }`；
 *   - 向量库 / 存储的密钥字段在出参里是**掩码串**（形如 `sk-****123` / `****`），
 *     后端在落库前就把「看起来像密钥」的键名挪进了凭据表。
 *   所以前端只能展示「已配置 / 未配置」或掩码，**不要假装能回显明文**。
 *
 * ⚠️ 本文件是新增的，**不要**去改 `src/types/api.d.ts`（那是 chat/knowledge/catalog/media 的地盘）。
 */

/** 配置体里的自由 JSON 对象（后端是 `Map<String, Object>`） */
export type EngineConfigMap = Record<string, unknown>

/* ==================================================================
 * 通用：字段元数据 / 增删改查 / 连通性测试
 * ================================================================== */

/**
 * 类型元数据里的单个字段描述 —— `FieldSchemaVO`
 *
 * 后端用它告诉前端「这个引擎类型要填哪些字段」，前端据此渲染表单。
 */
export interface EngineFieldSchema {
  name: string
  /** `string` / `number` / `boolean` */
  type: string
  required: boolean | null
  /** 敏感字段：出参只会给掩码，写入时留空即「不改动」 */
  sensitive: boolean | null
  description: string | null
  defaultValue: unknown
  min: number | null
  max: number | null
  enumValues: string[] | null
  immutable: boolean | null
}

/** `POST /v1/engines/<分区>/delete` 的请求 —— `EngineIdReqVO` */
export interface EngineIdReq {
  id: string
}

/** 新建 / 修改引擎实体的请求 —— `EngineSaveReqVO` */
export interface EngineSaveReq {
  /** 修改时必填；新建时留空，后端按 `分区:名称slug` 生成 */
  id?: string
  code?: string
  category?: string
  /** ⚠️ 后端 `update` 要求名称非空，空会抛 `ENGINE_CONFIG_INVALID` */
  name: string
  description?: string | null
  config?: EngineConfigMap
  indexConfig?: EngineConfigMap
  status?: string
  isDefault?: boolean
}

/**
 * 连通性测试的请求 —— `EngineTestReqVO`
 *
 * ⚠️ 后端**只**从 `config` 的**顶层**找 `endpoint` / `baseUrl` / `url` 三个键来探测，
 * 找不到就直接返回「没填地址，测不了」。各分区存下来的配置体是嵌套的
 * （向量库 `config.connectionConfig.url`、存储 `config.connection.endpoint`、
 * 联网搜索 `config.parameters.baseUrl`），所以前端要自己把地址**拍平**到顶层再发。
 */
export interface EngineTestReq {
  id?: string
  category?: string
  config?: EngineConfigMap
  engineType?: string
}

/** 连通性测试结果 —— `EngineTestResultVO`（**原样展示，前端不判断成功失败**） */
export interface EngineTestResult {
  ok: boolean
  /** 后端给的中文原文，如「连上了」/「对方返回 HTTP 404」/「没填地址，测不了」 */
  message: string | null
  statusCode: number | null
  elapsedMs: number | null
  bucketCreated: boolean | null
}

/** 凭据状态 —— `CredentialFieldVO` */
export interface CredentialField {
  configured: boolean
  /** 掩码（如 `bra****123`）；未配置时为 null */
  masked: string | null
}

/* ==================================================================
 * Ollama
 * ================================================================== */

/** `GET /v1/engines/ollama/status` —— `OllamaStatusVO` */
export interface OllamaStatus {
  /** 能不能连上；连不上也是 HTTP 200 正常返回 */
  available: boolean
  version: string | null
  /** 连不上的原因（后端原文，如 `IllegalStateException`） */
  error: string | null
  baseUrl: string | null
}

/** `POST /v1/engines/ollama/model/list` 的单项 —— `OllamaModelVO` */
export interface OllamaModel {
  name: string
  /** 字节数 */
  size: number | null
  digest: string | null
  /** ISO-8601 */
  modifiedAt: string | null
}

/** `POST /v1/engines/ollama/model/check` 的请求 —— `OllamaModelCheckReqVO` */
export interface OllamaModelCheckReq {
  models: string[]
}

/** `POST /v1/engines/ollama/model/download` 的请求 —— `OllamaDownloadReqVO` */
export interface OllamaDownloadReq {
  modelName: string
}

/**
 * 下载任务 —— `DownloadTaskVO`
 *
 * `status` 取值：`pending` / `running` / `success` / `failed`。
 * ⚠️ `error` 可能为 null（连接类异常本身没有 message），所以失败不能只看 `error`。
 */
export interface DownloadTask {
  taskId: string
  modelName: string | null
  status: string
  /** 0-100 */
  progress: number | null
  error: string | null
}

/* ==================================================================
 * 向量库引擎
 * ================================================================== */

/** `GET /v1/engines/vector-store/types` 的单项 —— `VectorStoreTypeInfoVO` */
export interface VectorStoreTypeInfo {
  type: string
  displayName: string
  connectionFields: EngineFieldSchema[]
  indexFields: EngineFieldSchema[]
}

/** `POST /v1/engines/vector-store/list` 的单项 —— `VectorStoreEntityVO` */
export interface VectorStoreEntity {
  id: string
  name: string
  /** 说明（后端 `VectorStoreEntityVO` 已补出参）—— 老数据可能是 null */
  description?: string | null
  /** 对应类型元数据里的 `type` */
  engineType: string | null
  /** ⚠️ 敏感字段在这里是**掩码串**，不是明文 */
  connectionConfig: EngineConfigMap
  indexConfig: EngineConfigMap
  source: string | null
  readonly: boolean | null
  tenantId: number | null
  createdAt: string | null
  updatedAt: string | null
}

/* ==================================================================
 * 解析引擎
 * ================================================================== */

/** 解析引擎清单里的单项 —— `ParserEngineInfoVO` */
export interface ParserEngineInfo {
  name: string
  description: string | null
  fileTypes: string[]
  available: boolean
  /** 不可用原因（后端原文） */
  unavailableReason: string | null
}

/**
 * `GET /v1/engines/parser/list` 与 `POST /v1/engines/parser/check` 的响应
 *
 * ⚠️ 两者形状完全一样：`check` 是「用草稿参数重算一遍可用性」。
 */
export interface ParserEngineListResult {
  engines: ParserEngineInfo[]
  docreaderAddr: string | null
  docreaderTransport: string | null
  /** docreader 能不能连上（带超时） */
  connected: boolean
}

/**
 * `ParserEngineConfig` 里 **13 个普通字符串字段**的键（**不含** 3 个密钥）。
 *
 * ⚠️ 表单只编辑这 13 个 —— 用 `keyof ParserEngineConfig` 会把布尔开关和密钥也捞进来，
 *    表单的 `Record<..., string>` 就对不上了。表单层请用这个联合类型。
 */
export type ParserEngineConfigStringKey =
  | 'docreaderAddr'
  | 'docreaderTransport'
  | 'mineruEndpoint'
  | 'mineruTier'
  | 'mineruModel'
  | 'mineruEffort'
  | 'mineruVlmServerUrl'
  | 'mineruParseMethod'
  | 'mineruLanguage'
  | 'mineruCloudModel'
  | 'mineruCloudLanguage'
  | 'paddleocrVlEndpoint'
  | 'paddleocrVlCloudModel'

/** `ParserEngineConfig` 里 **10 个布尔开关**的键（三态：`boolean | null`） */
export type ParserEngineConfigBoolKey =
  | 'mineruEnableFormula'
  | 'mineruEnableTable'
  | 'mineruEnableOcr'
  | 'mineruCloudEnableFormula'
  | 'mineruCloudEnableTable'
  | 'mineruCloudEnableOcr'
  | 'paddleocrVlUseSealRecognition'
  | 'paddleocrVlUseChartRecognition'
  | 'paddleocrVlCloudUseSealRecognition'
  | 'paddleocrVlCloudUseChartRecognition'

/** `ParserEngineConfig` 里 **3 个密钥字段**的键（读回来是掩码） */
export type ParserEngineConfigSecretKey =
  | 'mineruApiKey'
  | 'mineruServerApiKey'
  | 'paddleocrVlCloudToken'

/**
 * `GET /v1/engines/parser/config` 的响应 —— `ParserEngineConfigVO`（26 个字段）
 * 后端读写两侧**已补齐**：13 个字符串 + 10 个布尔开关 + 3 个密钥字段，全部搬运。
 *
 * ⚠️ **布尔字段是三态（`boolean | null`）**，不能压成 `boolean` ——
 *    后端靠 `null` 区分「**从没配过**」和「**显式关掉**」，前端也得能表达这个区别。
 *    写侧 `putIfPresent(Map, String, Boolean)` **只跳过 null**，所以**显式 `false` 会落库**。
 *
 * ⚠️ **密钥字段下发的是掩码**（`sk-a****yz`），不是明文。
 *    写侧会把明文摘进凭据表、config 里只留掩码；**回传含 `****` 的值会被跳过**，
 *    所以原样回传掩码是安全的 —— 但更稳妥的做法是**不回传**（传 null 表示不修改）。
 */
export interface ParserEngineConfig {
  /* ---- 13 个字符串 ---- */
  docreaderAddr: string | null
  docreaderTransport: string | null
  mineruEndpoint: string | null
  mineruTier: string | null
  mineruModel: string | null
  mineruEffort: string | null
  mineruVlmServerUrl: string | null
  mineruParseMethod: string | null
  mineruLanguage: string | null
  mineruCloudModel: string | null
  mineruCloudLanguage: string | null
  paddleocrVlEndpoint: string | null
  paddleocrVlCloudModel: string | null

  /* ---- 10 个布尔开关（三态：null = 从没配过） ---- */
  /** 本地 MinerU：公式识别 */
  mineruEnableFormula: boolean | null
  /** 本地 MinerU：表格识别 */
  mineruEnableTable: boolean | null
  /** 本地 MinerU：OCR */
  mineruEnableOcr: boolean | null
  /** 云端 MinerU：公式识别 */
  mineruCloudEnableFormula: boolean | null
  /** 云端 MinerU：表格识别 */
  mineruCloudEnableTable: boolean | null
  /** 云端 MinerU：OCR */
  mineruCloudEnableOcr: boolean | null
  /** PaddleOCR-VL：印章识别 */
  paddleocrVlUseSealRecognition: boolean | null
  /** PaddleOCR-VL：图表识别 */
  paddleocrVlUseChartRecognition: boolean | null
  /** PaddleOCR-VL 云端：印章识别 */
  paddleocrVlCloudUseSealRecognition: boolean | null
  /** PaddleOCR-VL 云端：图表识别 */
  paddleocrVlCloudUseChartRecognition: boolean | null

  /* ---- 3 个密钥（读回来是掩码，不是明文） ---- */
  /** MinerU 云端 API Key */
  mineruApiKey: string | null
  /** MinerU 服务端 API Key */
  mineruServerApiKey: string | null
  /** PaddleOCR-VL 云端 Token */
  paddleocrVlCloudToken: string | null
}

/** `POST /v1/engines/parser/reconnect` 的请求 —— `ParserReconnectReqVO`（地址必填） */
export interface ParserReconnectReq {
  addr: string
}

/** `POST /v1/engines/parser/reconnect` 的响应 —— `{ msg }` */
export interface ParserReconnectResult {
  msg?: string
  [key: string]: unknown
}

/* ==================================================================
 * 存储后端
 * ================================================================== */

/** 存储后端的连接配置 —— `StorageBackendConfigVO` */
export interface StorageBackendConfig {
  mode: string | null
  endpoint: string | null
  region: string | null
  /** ⚠️ 出参是掩码（后端按「看起来像密钥」把它也挪进了凭据表） */
  accessKeyId: string | null
  /** ⚠️ 出参是凭据表里的掩码；未配置时为 null */
  secretAccessKey: string | null
  bucketName: string | null
  pathPrefix: string | null
  appId: string | null
  useSsl: boolean | null
  forcePathStyle: boolean | null
  useTempBucket: boolean | null
  tempBucketName: string | null
  tempRegion: string | null
}

/** `POST /v1/engines/storage/list` 的单项 —— `StorageBackendVO` */
export interface StorageBackend {
  id: string
  tenantId: number | null
  name: string
  /** 说明（后端 `StorageBackendVO` 已补出参）—— 老数据可能是 null */
  description?: string | null
  provider: string | null
  config: StorageBackendConfig
  source: string | null
  status: string | null
  legacyAlias: boolean | null
  createdAt: string | null
  updatedAt: string | null
}

/**
 * `POST /v1/engines/storage/list` 的响应
 *
 * ⚠️ `StorageBackendVO` **没有** `isDefault` 字段 —— 默认后端只能从
 * `defaultStorageBackendId` 认（没设默认时这个键整个不存在）。
 */
export interface StorageBackendListResult {
  storageBackends: StorageBackend[]
  defaultStorageBackendId?: string
}

/** 新建 / 修改存储后端的请求 —— `StorageBackendSaveReqVO` */
export interface StorageBackendSaveReq {
  id?: string
  name: string
  provider: string
  description?: string | null
  config?: Partial<StorageBackendConfig>
  status?: string
  isDefault?: boolean
}

/* ==================================================================
 * 沙箱
 * ================================================================== */

/** 沙箱配置记录 —— `SandboxConfigRecordVO` */
export interface SandboxConfigRecord {
  id: string
  name: string
  description: string | null
  sandboxType: string | null
  /** 自由 JSON；出参里后端会兜底补一个 `sandboxType` */
  config: EngineConfigMap
  createdAt: string | null
  updatedAt: string | null
}

/** `POST /v1/engines/sandbox/config/list` 的响应 */
export interface SandboxConfigListResult {
  sandboxConfigs: SandboxConfigRecord[]
}

/** 新建 / 修改沙箱配置的请求 —— `SandboxConfigSaveReqVO` */
export interface SandboxConfigSaveReq {
  id?: string
  name: string
  description?: string | null
  sandboxType?: string | null
  config?: EngineConfigMap
}

/** 沙箱探活 / 模板查询的请求 —— `SandboxCheckReqVO` */
export interface SandboxCheckReq {
  config?: EngineConfigMap
  configId?: string
  deep?: boolean
  ensureStandard?: boolean
  replaceStandard?: boolean
  ensureDesktop?: boolean
  replaceDesktop?: boolean
}

/**
 * `POST /v1/engines/sandbox/check` 的响应（**原样展示**）
 *
 * ⚠️ smartqa 目前没有沙箱运行时，后端恒返回 `ok=false` + 空 `checks`。
 */
export interface SandboxCheckResult {
  ok: boolean
  provider: string | null
  checks: unknown[]
  capabilities: EngineConfigMap
}

/** `POST /v1/engines/sandbox/template/query` 的响应（**原样展示**） */
export interface SandboxTemplateQueryResult {
  templates: unknown[]
  /** 有没有沙箱运行时；当前恒为 false */
  provisioned: boolean
}

/**
 * `GET /v1/engines/sandbox/config/inventory` 的响应（**原样展示**）
 *
 * ⚠️ `unverifiable=true` 表示「查不到」—— 后端如实说查不到，
 * 前端**不要**把 `sandboxCount: 0` 当成「沙箱都被清了」。
 */
export interface SandboxInventory {
  sandboxCount: number
  unverifiable: boolean
  userSandboxCount: number
  [key: string]: unknown
}

/* ==================================================================
 * 联网搜索
 * ================================================================== */

/** `GET /v1/engines/web-search/types` 的单项 —— `WebSearchProviderTypeInfoVO` */
export interface WebSearchProviderTypeInfo {
  id: string
  name: string
  requiresApiKey: boolean
  supportsOptionalApiKey: boolean
  requiresEngineId: boolean
  requiresBaseUrl: boolean
  supportsProxy: boolean
  description: string | null
  docsUrl: string | null
  clients: string[]
}

/** `POST /v1/engines/web-search/list` 的单项 —— `WebSearchProviderVO` */
export interface WebSearchProvider {
  id: string
  tenantId: number | null
  name: string
  provider: string | null
  description: string | null
  /** ⚠️ 里面的 `apiKey` 出参是掩码串 */
  parameters: EngineConfigMap
  isDefault: boolean | null
  /** 凭据状态：只有 `configured` / `masked`，**没有明文** */
  credentials: Record<string, CredentialField>
  createdAt: string | null
  updatedAt: string | null
}

/**
 * 新建 / 修改联网搜索供应商的请求 —— `WebSearchProviderSaveReqVO`
 *
 * ⚠️ API Key 走 `parameters.apiKey`：后端落库前会把它挪进凭据表（出参只回掩码）。
 * 修改时**留空即不改动**已有密钥。
 */
export interface WebSearchProviderSaveReq {
  id?: string
  name: string
  provider: string
  description?: string | null
  parameters?: EngineConfigMap
  isDefault?: boolean
}

/**
 * 只改展示属性的请求 —— `WebSearchProviderPatchReqVO`
 *
 * 与 `update` 的区别：`patch` **只**改名字 / 说明 / 是否默认，不碰 `parameters`。
 * 后端未传的字段走 `COALESCE`，即「不改动」。
 */
export interface WebSearchProviderPatchReq {
  id: string
  name?: string | null
  description?: string | null
  isDefault?: boolean | null
}
