/**
 * 引擎类设置分区的 API —— `/v1/engines/**`
 * ---------------------------------------------------------------
 * 六个分区：Ollama / 向量库引擎 / 解析引擎 / 存储后端 / 沙箱 / 联网搜索。
 *
 * 约定：
 *   - 一律走 `src/utils/request.ts` 的 `get` / `post` + `unwrapEnvelope`；
 *   - 路径常量集中在下面，改路径只改这一处；
 *   - **不做任何成功/失败判断** —— `test` / `check` 的结果原样返回给调用方展示。
 *
 * ⚠️ 所有探测类接口后端都带超时（默认 4 秒），对方挂了是常态。
 */

import { get, post, unwrapEnvelope } from '@/utils/request'
import type {
  DownloadTask,
  EngineConfigMap,
  EngineIdReq,
  EngineSaveReq,
  EngineTestReq,
  EngineTestResult,
  OllamaDownloadReq,
  OllamaModel,
  OllamaModelCheckReq,
  OllamaStatus,
  ParserEngineConfig,
  ParserEngineListResult,
  ParserReconnectReq,
  ParserReconnectResult,
  SandboxCheckReq,
  SandboxCheckResult,
  SandboxConfigListResult,
  SandboxConfigRecord,
  SandboxConfigSaveReq,
  SandboxInventory,
  SandboxTemplateQueryResult,
  StorageBackend,
  StorageBackendListResult,
  StorageBackendSaveReq,
  VectorStoreEntity,
  VectorStoreTypeInfo,
  WebSearchProvider,
  WebSearchProviderPatchReq,
  WebSearchProviderSaveReq,
  WebSearchProviderTypeInfo,
} from '@/types/engine'

/* ==================================================================
 * 路径常量（唯一真相，改路径只改这里）
 * ================================================================== */

/* ---------------- Ollama ---------------- */
export const OLLAMA_STATUS = '/v1/engines/ollama/status'
export const OLLAMA_MODEL_LIST = '/v1/engines/ollama/model/list'
export const OLLAMA_MODEL_CHECK = '/v1/engines/ollama/model/check'
export const OLLAMA_MODEL_DOWNLOAD = '/v1/engines/ollama/model/download'
export const OLLAMA_DOWNLOAD_PROGRESS = '/v1/engines/ollama/download/progress'
export const OLLAMA_DOWNLOAD_TASK_LIST = '/v1/engines/ollama/download/task/list'

/* ---------------- 向量库引擎 ---------------- */
export const VECTOR_STORE_TYPES = '/v1/engines/vector-store/types'
export const VECTOR_STORE_LIST = '/v1/engines/vector-store/list'
export const VECTOR_STORE_CREATE = '/v1/engines/vector-store/create'
export const VECTOR_STORE_UPDATE = '/v1/engines/vector-store/update'
export const VECTOR_STORE_DELETE = '/v1/engines/vector-store/delete'
export const VECTOR_STORE_TEST = '/v1/engines/vector-store/test'

/* ---------------- 解析引擎 ---------------- */
export const PARSER_LIST = '/v1/engines/parser/list'
export const PARSER_CONFIG = '/v1/engines/parser/config'
export const PARSER_CONFIG_UPDATE = '/v1/engines/parser/config/update'
export const PARSER_CHECK = '/v1/engines/parser/check'
export const PARSER_RECONNECT = '/v1/engines/parser/reconnect'

/* ---------------- 存储后端 ---------------- */
export const STORAGE_TYPES = '/v1/engines/storage/types'
export const STORAGE_LIST = '/v1/engines/storage/list'
export const STORAGE_CREATE = '/v1/engines/storage/create'
export const STORAGE_UPDATE = '/v1/engines/storage/update'
export const STORAGE_DELETE = '/v1/engines/storage/delete'
export const STORAGE_SET_DEFAULT = '/v1/engines/storage/set-default'
export const STORAGE_TEST = '/v1/engines/storage/test'

/* ---------------- 沙箱 ---------------- */
export const SANDBOX_CONFIG_LIST = '/v1/engines/sandbox/config/list'
export const SANDBOX_CONFIG_CREATE = '/v1/engines/sandbox/config/create'
export const SANDBOX_CONFIG_UPDATE = '/v1/engines/sandbox/config/update'
export const SANDBOX_CONFIG_DELETE = '/v1/engines/sandbox/config/delete'
export const SANDBOX_CONFIG_INVENTORY = '/v1/engines/sandbox/config/inventory'
export const SANDBOX_CHECK = '/v1/engines/sandbox/check'
export const SANDBOX_TEMPLATE_QUERY = '/v1/engines/sandbox/template/query'

/* ---------------- 联网搜索 ---------------- */
export const WEB_SEARCH_TYPES = '/v1/engines/web-search/types'
export const WEB_SEARCH_LIST = '/v1/engines/web-search/list'
export const WEB_SEARCH_CREATE = '/v1/engines/web-search/create'
export const WEB_SEARCH_UPDATE = '/v1/engines/web-search/update'
export const WEB_SEARCH_PATCH = '/v1/engines/web-search/patch'
export const WEB_SEARCH_DELETE = '/v1/engines/web-search/delete'
export const WEB_SEARCH_TEST = '/v1/engines/web-search/test'

/* ==================================================================
 * 内部工具
 * ================================================================== */

/** 后端列表接口偶尔会给 null，统一兜成空数组，调用方不用各自判空 */
function asArray<T>(value: T[] | null | undefined): T[] {
  return Array.isArray(value) ? value : []
}

/**
 * 把「探测地址」拍平成 `EngineTestReqVO.config` 的形状。
 *
 * ⚠️ 后端 `testEngine` **只**从 `config` 顶层找 `endpoint` / `baseUrl` / `url`，
 * 各分区存下来的配置体却是嵌套的（`connectionConfig.url` / `connection.endpoint` /
 * `parameters.baseUrl`），直接传会恒定得到「没填地址，测不了」。
 * 这里只做「把地址搬到顶层」这一件事，不改地址本身、不判断地址合法性。
 *
 * @param url 探测地址；拿不到就传 null，后端会自己回「没填地址，测不了」
 */
export function buildProbeConfig(url: string | null | undefined): EngineConfigMap {
  const trimmed = typeof url === 'string' ? url.trim() : ''
  return trimmed ? { endpoint: trimmed } : {}
}

/** 从一组候选里挑出第一个非空的地址类字段（顺序即优先级） */
export function pickProbeUrl(
  source: EngineConfigMap | null | undefined,
  keys: string[] = ['endpoint', 'baseUrl', 'url'],
): string | null {
  if (!source) return null
  for (const key of keys) {
    const value = source[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return null
}

/* ==================================================================
 * Ollama
 * ================================================================== */

/** Ollama 服务状态（连不上也是 HTTP 200，`available=false` + 原因） */
export async function getOllamaStatus(): Promise<OllamaStatus> {
  const res = await get<unknown>(OLLAMA_STATUS)
  return unwrapEnvelope<OllamaStatus>(res)
}

/** 本地已装的模型 */
export async function listOllamaModels(): Promise<OllamaModel[]> {
  const res = await post<unknown>(OLLAMA_MODEL_LIST, {})
  return asArray(unwrapEnvelope<OllamaModel[] | null>(res))
}

/** 批量检查模型在不在本地 → `{ 模型名: 在不在 }`（原样返回） */
export async function checkOllamaModels(models: string[]): Promise<Record<string, boolean>> {
  const payload: OllamaModelCheckReq = { models }
  const res = await post<unknown>(OLLAMA_MODEL_CHECK, payload)
  return unwrapEnvelope<Record<string, boolean>>(res) ?? {}
}

/**
 * 触发一次模型下载（**异步**）。
 *
 * 返回的任务只是「已受理」，真实进度要轮询 `getOllamaDownloadProgress` /
 * `listOllamaDownloadTasks`。
 */
export async function downloadOllamaModel(modelName: string): Promise<DownloadTask> {
  const payload: OllamaDownloadReq = { modelName }
  const res = await post<unknown>(OLLAMA_MODEL_DOWNLOAD, payload)
  return unwrapEnvelope<DownloadTask>(res)
}

/**
 * 查一次下载进度。
 *
 * ⚠️ 任务不存在时后端返回 `data: null`（**不是** 404），所以返回类型带 null。
 */
export async function getOllamaDownloadProgress(taskId: string): Promise<DownloadTask | null> {
  const res = await get<unknown>(OLLAMA_DOWNLOAD_PROGRESS, { params: { taskId } })
  return unwrapEnvelope<DownloadTask | null>(res) ?? null
}

/** 所有下载任务（内存态，后端重启即清空） */
export async function listOllamaDownloadTasks(): Promise<DownloadTask[]> {
  const res = await post<unknown>(OLLAMA_DOWNLOAD_TASK_LIST, {})
  return asArray(unwrapEnvelope<DownloadTask[] | null>(res))
}

/* ==================================================================
 * 向量库引擎
 * ================================================================== */

/** 向量库引擎类型元数据（前端据此渲染表单） */
export async function listVectorStoreTypes(): Promise<VectorStoreTypeInfo[]> {
  const res = await get<unknown>(VECTOR_STORE_TYPES)
  return asArray(unwrapEnvelope<VectorStoreTypeInfo[] | null>(res))
}

/** 已配置的向量库实体 */
export async function listVectorStores(): Promise<VectorStoreEntity[]> {
  const res = await post<unknown>(VECTOR_STORE_LIST, {})
  return asArray(unwrapEnvelope<VectorStoreEntity[] | null>(res))
}

/**
 * 新建向量库实体。
 *
 * ⚠️ `config` 必须是 `{ engineType, connectionConfig }` 这个形状 —— 后端出参就是按这两个键取的。
 */
export async function createVectorStore(payload: EngineSaveReq): Promise<VectorStoreEntity> {
  const res = await post<unknown>(VECTOR_STORE_CREATE, payload)
  return unwrapEnvelope<VectorStoreEntity>(res)
}

/** 按 ID 修改向量库实体（`config` 整体替换；敏感字段留空即不改动） */
export async function updateVectorStore(payload: EngineSaveReq): Promise<VectorStoreEntity> {
  const res = await post<unknown>(VECTOR_STORE_UPDATE, payload)
  return unwrapEnvelope<VectorStoreEntity>(res)
}

/** 删除向量库实体 → true = 删掉了 */
export async function deleteVectorStore(id: string): Promise<boolean> {
  const payload: EngineIdReq = { id }
  const res = await post<unknown>(VECTOR_STORE_DELETE, payload)
  return unwrapEnvelope<boolean>(res)
}

/** 向量库连通性测试（结果原样返回，前端不判断） */
export async function testVectorStore(payload: EngineTestReq): Promise<EngineTestResult> {
  const res = await post<unknown>(VECTOR_STORE_TEST, payload)
  return unwrapEnvelope<EngineTestResult>(res)
}

/* ==================================================================
 * 解析引擎
 * ================================================================== */

/** 解析引擎清单 + docreader 连接状态 */
export async function listParserEngines(): Promise<ParserEngineListResult> {
  const res = await get<unknown>(PARSER_LIST)
  return unwrapEnvelope<ParserEngineListResult>(res)
}

/**
 * 解析引擎连接配置。
 *
 * ⚠️ 密钥**下发的是掩码**（`sk-a****yz`），**不是明文**。
 *    出参是 26 个字段：13 字符串 + 10 布尔开关（`boolean | null`，null = 从没配过）+ 3 个密钥掩码。
 */
export async function getParserConfig(): Promise<ParserEngineConfig> {
  const res = await get<unknown>(PARSER_CONFIG)
  return unwrapEnvelope<ParserEngineConfig>(res)
}

/**
 * 保存解析引擎连接配置（单例：改和建走同一个入口）。
 *
 * ⚠️ **26 个字段全搬运**：13 字符串 + 10 布尔 + 3 密钥。
 *
 * ⚠️ **入参类型保持 `ParserEngineConfig`（不是 Partial）** ——
 *    前端靠「空串 / null = 不下发该字段」表达「不修改」，
 *    后端 `putIfPresent` 会跳过 null 与空白。
 *    布尔字段用 `putIfPresent(Map, String, Boolean)`，**只跳过 null** ——
 *    所以**显式 `false` 会落库**（别把 false 当成「没配」）。
 */
export async function updateParserConfig(payload: ParserEngineConfig): Promise<ParserEngineConfig> {
  const res = await post<unknown>(PARSER_CONFIG_UPDATE, payload)
  return unwrapEnvelope<ParserEngineConfig>(res)
}

/** 用**草稿参数**重算解析引擎可用性（不落库） */
export async function checkParserEngines(
  payload: ParserEngineConfig,
): Promise<ParserEngineListResult> {
  const res = await post<unknown>(PARSER_CHECK, payload)
  return unwrapEnvelope<ParserEngineListResult>(res)
}

/** 重连 docreader（地址必填，空会抛 `10001`） */
export async function reconnectParser(addr: string): Promise<ParserReconnectResult> {
  const payload: ParserReconnectReq = { addr }
  const res = await post<unknown>(PARSER_RECONNECT, payload)
  return unwrapEnvelope<ParserReconnectResult>(res) ?? {}
}

/* ==================================================================
 * 存储后端
 * ================================================================== */

/** 支持的存储后端类型（裸字符串数组，如 `minio` / `s3` / `local`） */
export async function listStorageTypes(): Promise<string[]> {
  const res = await get<unknown>(STORAGE_TYPES)
  return asArray(unwrapEnvelope<string[] | null>(res))
}

/** 存储后端清单 + 默认后端 ID */
export async function listStorageBackends(): Promise<StorageBackendListResult> {
  const res = await post<unknown>(STORAGE_LIST, {})
  const data = unwrapEnvelope<StorageBackendListResult | null>(res)
  return {
    storageBackends: asArray(data?.storageBackends),
    defaultStorageBackendId: data?.defaultStorageBackendId,
  }
}

/**
 * 新建存储后端。
 *
 * ⚠️ `config.secretAccessKey` 走独立的凭据表，出参只回掩码。
 */
export async function createStorageBackend(
  payload: StorageBackendSaveReq,
): Promise<StorageBackend> {
  const res = await post<unknown>(STORAGE_CREATE, payload)
  return unwrapEnvelope<StorageBackend>(res)
}

/**
 * 修改存储后端。
 *
 * ⚠️ **后端只搬运 7 个连接字段**：`mode` / `endpoint` / `region` / `accessKeyId` /
 * `bucketName` / `pathPrefix` / `appId`。`useSsl` / `forcePathStyle` / `useTempBucket` /
 * `tempBucketName` / `tempRegion` 与 `secretAccessKey` **不会**落库，
 * 而且 `config` 是整体替换 —— 保存后这些字段会被清成 null（密钥本身在凭据表里，不受影响）。
 */
export async function updateStorageBackend(
  payload: StorageBackendSaveReq,
): Promise<StorageBackend> {
  const res = await post<unknown>(STORAGE_UPDATE, payload)
  return unwrapEnvelope<StorageBackend>(res)
}

/** 删除存储后端 → true = 删掉了（只读项不能删） */
export async function deleteStorageBackend(id: string): Promise<boolean> {
  const payload: EngineIdReq = { id }
  const res = await post<unknown>(STORAGE_DELETE, payload)
  return unwrapEnvelope<boolean>(res)
}

/** 设默认存储后端 → true = 设上了 */
export async function setDefaultStorageBackend(id: string): Promise<boolean> {
  const payload: EngineIdReq = { id }
  const res = await post<unknown>(STORAGE_SET_DEFAULT, payload)
  return unwrapEnvelope<boolean>(res)
}

/** 存储后端连通性测试（结果原样返回） */
export async function testStorageBackend(payload: EngineTestReq): Promise<EngineTestResult> {
  const res = await post<unknown>(STORAGE_TEST, payload)
  return unwrapEnvelope<EngineTestResult>(res)
}

/* ==================================================================
 * 沙箱
 * ================================================================== */

/** 沙箱配置清单 */
export async function listSandboxConfigs(): Promise<SandboxConfigRecord[]> {
  const res = await post<unknown>(SANDBOX_CONFIG_LIST, {})
  const data = unwrapEnvelope<SandboxConfigListResult | null>(res)
  return asArray(data?.sandboxConfigs)
}

/** 新建沙箱配置 */
export async function createSandboxConfig(
  payload: SandboxConfigSaveReq,
): Promise<SandboxConfigRecord> {
  const res = await post<unknown>(SANDBOX_CONFIG_CREATE, payload)
  return unwrapEnvelope<SandboxConfigRecord>(res)
}

/**
 * 修改沙箱配置。
 *
 * ⚠️ 后端**只**写 `name` / `description` / `config` —— `sandboxType` 不单独落库，
 * 要保留就得自己塞进 `config.sandboxType`（出参会用 `name` 兜底）。
 */
export async function updateSandboxConfig(
  payload: SandboxConfigSaveReq,
): Promise<SandboxConfigRecord> {
  const res = await post<unknown>(SANDBOX_CONFIG_UPDATE, payload)
  return unwrapEnvelope<SandboxConfigRecord>(res)
}

/** 删除沙箱配置 → true = 删掉了 */
export async function deleteSandboxConfig(id: string): Promise<boolean> {
  const payload: EngineIdReq = { id }
  const res = await post<unknown>(SANDBOX_CONFIG_DELETE, payload)
  return unwrapEnvelope<boolean>(res)
}

/**
 * 沙箱库存。
 *
 * ⚠️ 当前没有沙箱运行时，后端恒返回 `unverifiable: true` —— **如实说查不到**，
 * 前端不要把 `sandboxCount: 0` 当成「沙箱都被清了」。
 */
export async function getSandboxInventory(id?: string): Promise<SandboxInventory> {
  const res = await get<unknown>(SANDBOX_CONFIG_INVENTORY, id ? { params: { id } } : undefined)
  return unwrapEnvelope<SandboxInventory>(res)
}

/** 沙箱探活（结果原样返回；当前恒 `ok=false`） */
export async function checkSandbox(payload: SandboxCheckReq): Promise<SandboxCheckResult> {
  const res = await post<unknown>(SANDBOX_CHECK, payload)
  return unwrapEnvelope<SandboxCheckResult>(res)
}

/** 沙箱模板查询（结果原样返回；当前恒空清单 + `provisioned=false`） */
export async function querySandboxTemplates(
  payload: SandboxCheckReq,
): Promise<SandboxTemplateQueryResult> {
  const res = await post<unknown>(SANDBOX_TEMPLATE_QUERY, payload)
  return unwrapEnvelope<SandboxTemplateQueryResult>(res)
}

/* ==================================================================
 * 联网搜索
 * ================================================================== */

/** 支持的供应商类型元数据（前端据此决定要填哪些参数） */
export async function listWebSearchTypes(): Promise<WebSearchProviderTypeInfo[]> {
  const res = await get<unknown>(WEB_SEARCH_TYPES)
  return asArray(unwrapEnvelope<WebSearchProviderTypeInfo[] | null>(res))
}

/** 已配置的供应商 */
export async function listWebSearchProviders(): Promise<WebSearchProvider[]> {
  const res = await post<unknown>(WEB_SEARCH_LIST, {})
  return asArray(unwrapEnvelope<WebSearchProvider[] | null>(res))
}

/**
 * 新建供应商。
 *
 * ⚠️ API Key 走 `parameters.apiKey`，后端落库前挪进凭据表，出参只回掩码。
 */
export async function createWebSearchProvider(
  payload: WebSearchProviderSaveReq,
): Promise<WebSearchProvider> {
  const res = await post<unknown>(WEB_SEARCH_CREATE, payload)
  return unwrapEnvelope<WebSearchProvider>(res)
}

/** 修改供应商（改全部；`parameters.apiKey` 留空即不改动已有密钥） */
export async function updateWebSearchProvider(
  payload: WebSearchProviderSaveReq,
): Promise<WebSearchProvider> {
  const res = await post<unknown>(WEB_SEARCH_UPDATE, payload)
  return unwrapEnvelope<WebSearchProvider>(res)
}

/** 只改展示属性（名字 / 说明 / 是否默认），**不碰** `parameters` */
export async function patchWebSearchProvider(
  payload: WebSearchProviderPatchReq,
): Promise<WebSearchProvider> {
  const res = await post<unknown>(WEB_SEARCH_PATCH, payload)
  return unwrapEnvelope<WebSearchProvider>(res)
}

/** 删除供应商 → true = 删掉了 */
export async function deleteWebSearchProvider(id: string): Promise<boolean> {
  const payload: EngineIdReq = { id }
  const res = await post<unknown>(WEB_SEARCH_DELETE, payload)
  return unwrapEnvelope<boolean>(res)
}

/** 联网搜索连通性测试（结果原样返回） */
export async function testWebSearchProvider(payload: EngineTestReq): Promise<EngineTestResult> {
  const res = await post<unknown>(WEB_SEARCH_TEST, payload)
  return unwrapEnvelope<EngineTestResult>(res)
}
