/**
 * 知识库扩展类型 —— 文件夹树 / 任务队列 / 文档预览
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-service/docs/BACKFILL-API.md` 的
 *   「知识库文件夹树」「任务队列」「文档与PDF预览」三节 + 对应 VO 字典。
 *
 * ⚠️ **为什么不写进 `src/types/api.d.ts`**：那份 `.d.ts` 是 A 类（老栈）契约，
 *    本轮 149 个回填接口的字段一律以 BACKFILL-API.md 的 VO 字典为准，
 *    **禁止修改 `api.d.ts`**（其它能力在用）。
 *
 * ⚠️ **文件夹是「路径串模型」，不是文件夹表**（后端 `db/30_knowledge_folder.sql`）：
 *   - 根目录 = **空串 `""`**（**不是 `/`**），`NULL` ≡ 根目录，路径**无前导斜杠**
 *   - 层级 ≤ 16 / 单段 ≤ 128 / 总长 ≤ 1024，超了后端抛 `20085`（**不截断**）
 *   - **没有「新建空文件夹」这个能力** —— 路径必须挂在至少一个文件上
 *   - 文件夹里的文件一旦全部移走，**该文件夹自动从树上消失**（路径串现算，没有空壳）
 */

/* ==================================================================
 * 知识库文件夹（/customer-service/folder/**，5 条）
 * ================================================================== */

/**
 * 文件夹树节点。
 *
 * - `path` 完整路径（无前导斜杠，如 `a/b`）
 * - `name` 末段名
 * - `documentCount` **本级**文件数（不含子文件夹）
 * - `totalCount` **含子树**的文件总数
 */
export interface FolderNodeVO {
  path: string
  name: string
  documentCount: number
  totalCount: number
  children: FolderNodeVO[]
}

/** `GET /customer-service/folder/tree` 出参 data */
export interface FolderTreeVO {
  /** 根目录（`folder_path` 为空/NULL）的文件数 */
  rootDocumentCount: number
  /** 整个知识库的文件总数（根目录 + 所有文件夹） */
  totalDocumentCount: number
  folders: FolderNodeVO[]
}

/**
 * `POST /customer-service/folder/move` 入参。
 *
 * ⚠️ `targetPath` 传 `""` = 移到根目录；`ids` 单批 ≤ 200。
 */
export interface FolderMoveRequest {
  kbId: number
  ids: number[]
  targetPath: string
}

/** `POST /customer-service/folder/move` 出参 data */
export interface FolderMoveResultVO {
  moved: number
}

/**
 * `POST /customer-service/folder/rename` 入参。
 *
 * ⚠️ **实测口径**：
 * - 只带 `path` + `newName` → **原地改末段**（`a/b` + `c` → `a/c`）
 * - 带 `newPath` → `newPath` 是**完整新路径**，**`newName` 被忽略**
 *   （实测 `path=s` `newName=IGNORED` `newPath=t/u` → 返回 `t/u`）
 *   → 所以「换父目录」要自己拼 `newPath = 新父目录 + '/' + 末段名`
 */
export interface FolderRenameRequest {
  kbId: number
  path: string
  /** 新的末段名（`newPath` 缺省时必填） */
  newName?: string
  /** 完整新路径（传了就覆盖 `newName`） */
  newPath?: string
}

/** `POST /customer-service/folder/rename` 出参 data —— 改名后的新路径 */
export interface FolderRenameResultVO {
  path: string
}

/** `POST /customer-service/folder/file/list` 入参 */
export interface FolderFileListRequest {
  kbId: number
  /** `""` = 根目录 */
  path: string
  /** 页码，从 1 开始 */
  current?: number
  /** 每页条数 */
  size?: number
}

/**
 * `POST /customer-service/folder/file/list` 出参行。
 *
 * ⚠️ **和 `MdFileVO`（`POST /file/list`）不是同一个 VO**：
 * 这里没有 `recordType` / `newFileName` / `fileSizeText` / `fileHash` / `kbId` / `uploadId`，
 * 但**多了 `folderPath`**。用的时候要映射，别混用。
 */
export interface FolderFileItemVO {
  id: number
  originalFileName: string
  fileSize: number | null
  /** 处理状态码：0 上传中 / 1 待处理 / 2 向量化中 / 3 已完成 / 4 失败 */
  status: number
  statusDesc: string | null
  chunkCount: number | null
  vectorCount: number | null
  remark: string | null
  errorMsg: string | null
  /** 所在文件夹路径（根目录为 `""`） */
  folderPath: string
  createTime: string | null
  updateTime: string | null
}

/** `POST /customer-service/folder/delete` 入参 */
export interface FolderDeleteRequest {
  kbId: number
  /** 根目录删不了 → `20084` */
  path: string
}

/**
 * `POST /customer-service/folder/delete` 出参 data。
 *
 * ⚠️ **删除文件夹不删文件**：该文件夹（含子树）里的文件**全部挪到根目录**，
 *    `movedToRoot` 就是被挪走的文件数。
 */
export interface FolderDeleteResultVO {
  movedToRoot: number
}

/* ==================================================================
 * 任务队列（/customer-service/runtime/**，4 条）
 * ================================================================== */

/** worker 线程池运行态 */
export interface RuntimeWorkerPoolVO {
  name: string
  concurrency: number
  queueCount: number
  instances: number
  clusterCapacity: number
  active: number
  /** 0~1 的小数（实测 `0.0`） */
  utilization: number
}

/** 单个队列的统计 */
export interface QueueStatVO {
  name: string
  pool: string
  weight: number
  size: number
  pending: number
  active: number
  scheduled: number
  retry: number
  archived: number
  completed: number
  processed: number
  failed: number
  paused: boolean
  latencyMs: number
  memoryUsageBytes: number
}

/**
 * 模型并发限流统计。
 *
 * ⚠️ **本项目没有模型并发限流器** —— 后端 `models` **恒为空数组**、
 *    `modelLimiterAvailable` **恒为 false**（后端源码注释写明）。
 *    类型留着只是为了响应结构完整，**不要造假数据**。
 */
export interface ModelRuntimeStatVO {
  code: string
  name: string
  provider: string
  available: boolean
  inFlight: number
  limit: number
}

/** `GET /customer-service/runtime/queue/list` 出参 data */
export interface RuntimeQueuesVO {
  /** 取不到指标时为 false（后端「不许硬编数字」） */
  available: boolean
  upstreamConcurrency: number
  parseConcurrency: number
  wikiConcurrency: number
  pools: RuntimeWorkerPoolVO[]
  queues: QueueStatVO[]
  modelLimiterAvailable: boolean
  models: ModelRuntimeStatVO[]
  /** 快照时间戳（毫秒） */
  timestamp: number
}

/**
 * `POST /customer-service/runtime/task/list` 入参。
 *
 * ⚠️ `state` **只能是** `pending` / `active` / `completed` / `retry`
 *    （实测传 `failed` → `10001`「状态只能是 pending / active / completed / retry」）。
 */
export interface RuntimeTaskListRequest {
  queue: string
  state?: RuntimeTaskState
  /** 游标；首页不传 */
  cursor?: string
  pageSize?: number
}

/** 任务状态（后端白名单） */
export type RuntimeTaskState = 'pending' | 'active' | 'completed' | 'retry'

/** 任务动作（后端白名单；实测非法值 → `10001`「动作只能是 cancel / run_now / delete」） */
export type RuntimeTaskAction = 'cancel' | 'run_now' | 'delete'

/** 队列里的一条任务 */
export interface RuntimeTaskVO {
  id: string
  queue: string
  type: string
  state: RuntimeTaskState | string
  /** 后端算好的可执行动作（空数组 = 当前状态没得操作） */
  allowedActions: RuntimeTaskAction[] | string[]
  lastError?: string | null
  lastFailedAt?: string | null
  nextProcessAt?: string | null
  startedAt?: string | null
  completedAt?: string | null
  deadline?: string | null
  enqueuedAt?: string | null
  retried: number
  maxRetry: number
  isOrphaned?: boolean
  worker?: string | null
}

/** `POST /customer-service/runtime/task/list` 出参 data */
export interface RuntimeTaskListVO {
  available: boolean
  tasks: RuntimeTaskVO[]
  pageSize: number
  hasMore: boolean
  /** `null` = 没有下一页 */
  nextCursor: string | null
}

/** `POST /customer-service/runtime/task/action` 入参 */
export interface RuntimeTaskActionRequest {
  queue: string
  taskId: string
  action: RuntimeTaskAction
}

/** `POST /customer-service/runtime/task/purge-archived` 入参 */
export interface RuntimePurgeRequest {
  queue: string
}

/** `POST /customer-service/runtime/task/purge-archived` 出参 data */
export interface RuntimePurgeResultVO {
  success: boolean
  deleted: number
}

/* ==================================================================
 * 文档预览（/customer-service/file/{id}/**，2 条）
 * ================================================================== */

/**
 * `GET /customer-service/file/{id}/preview` 出参 data。
 *
 * ⚠️ `fileType` 是**预览类型**（`markdown` / `pdf` / `text`），**不是扩展名** ——
 *    和 `ArtifactVO.fileType`（扩展名）同名不同义，别混用。
 * ⚠️ PDF 的 `content` 是 `null`（**不是报错**），正文要另走 `/pdf` 字节流。
 */
export interface FilePreviewVO {
  id: number
  originalFileName: string
  /** markdown | pdf | text */
  fileType: string
  content: string | null
}

/* ==================================================================
 * 文件夹路径校验（与后端 `20085` 的三条硬限制对齐）
 * ================================================================== */

/** 单段最长字符数 */
export const FOLDER_SEGMENT_MAX = 128
/** 最多层级 */
export const FOLDER_MAX_DEPTH = 16
/** 路径总长上限 */
export const FOLDER_PATH_MAX = 1024

/** 路径校验结果：`ok=false` 时 `reason` 是可直接展示的中文 */
export interface FolderPathCheck {
  ok: boolean
  reason?: string
}

/**
 * 校验一个文件夹路径（**前端预检，后端才是最终裁判**）。
 *
 * 规则与后端一致：不允许前导斜杠 / 空段 / 超过 16 层 / 单段超 128 / 总长超 1024。
 * 根目录（空串）合法。
 */
export function checkFolderPath(path: string): FolderPathCheck {
  if (path === '') return { ok: true }
  if (path.length > FOLDER_PATH_MAX) {
    return { ok: false, reason: `文件夹路径总长不能超过 ${FOLDER_PATH_MAX} 个字符` }
  }
  if (path.startsWith('/')) {
    return { ok: false, reason: '文件夹路径不能以 / 开头（根目录用空串表示）' }
  }
  const segments = path.split('/')
  if (segments.length > FOLDER_MAX_DEPTH) {
    return { ok: false, reason: `文件夹层级不能超过 ${FOLDER_MAX_DEPTH} 层` }
  }
  for (const segment of segments) {
    if (!segment.trim()) return { ok: false, reason: '文件夹路径不能有空段（不能有连续的 / 或结尾的 /）' }
    if (segment.length > FOLDER_SEGMENT_MAX) {
      return { ok: false, reason: `单层文件夹名不能超过 ${FOLDER_SEGMENT_MAX} 个字符` }
    }
  }
  return { ok: true }
}

/** 路径 → 末段名（根目录返回空串） */
export function folderNameOf(path: string): string {
  if (!path) return ''
  const idx = path.lastIndexOf('/')
  return idx === -1 ? path : path.slice(idx + 1)
}

/** 路径 → 父目录路径（根目录 / 一级文件夹的父都是空串） */
export function folderParentOf(path: string): string {
  if (!path) return ''
  const idx = path.lastIndexOf('/')
  return idx === -1 ? '' : path.slice(0, idx)
}

/** 父目录 + 末段名 → 完整路径（父为根时就是末段名本身） */
export function joinFolderPath(parent: string, name: string): string {
  return parent ? `${parent}/${name}` : name
}
