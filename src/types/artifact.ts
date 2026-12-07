/**
 * 产物库类型
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-service/docs/API-UNIFICATION.md` §产物库（5 条，模块 smartqa-chat）
 *          + `smartqa-chat/.../model/vo/artifact/*.java`
 *
 * 🔴 **本文件里有两个 `fileType`，含义完全不同，不要混用**：
 *   - `Artifact.fileType`      = **扩展名**（`pdf` / `docx` / `png` …）→ 支撑分类 tab 与 `fileTypes` 过滤
 *   - `ArtifactContent.fileType` = **预览类型**（`markdown` / `pdf` / `text`）→ 决定怎么渲染
 *
 * ⚠️ 本模块**不涉及操作者鉴权字段**（chat 模块，不是 catalog / memory）。
 */

/* ==================================================================
 * 列表项
 * ================================================================== */

/** 产物列表项 —— `POST /v1/artifacts/list` 的一行 */
export interface Artifact {
  /** 产物主键 */
  id: number
  /** 来源会话 ID */
  sessionId: string | null
  /** 来源会话标题 */
  sessionTitle: string | null
  /** 来源消息 ID */
  messageId: string | null
  /**
   * 产物序号 —— **对外协议名**（数据库列叫 `artifact_idx`，前端只用 `index`）。
   */
  index: number | null
  /** 产物句柄 */
  handle: string | null
  /** 文件名 */
  fileName: string | null
  /** 🔴 **扩展名**（小写、不带点）—— 分类 tab 与 `fileTypes` 过滤就靠它 */
  fileType: string | null
  /** 字节数 */
  fileSize: number | null
  /**
   * ⚠️ **存储相对路径，不是可访问 URL** —— 列表不返 URL，
   * 字节一律走 `GET /v1/artifacts/download`（服务端重新校验归属）。
   */
  sourcePath: string | null
  /** 创建时间（ISO-8601 字符串，后端 `java.time.Instant`） */
  createTime: string | null
  /** 该源文件的版本数 */
  versionCount: number | null
}

/* ==================================================================
 * 请求
 * ================================================================== */

/** 页码分页入参（后端 `BasePageQuery`：current 从 1 开始，size 上限 100） */
export interface ArtifactPageQuery {
  /** 当前页号，**从 1 开始** */
  current?: number
  /** 每页条数（默认 10，上限 100） */
  size?: number
}

/** `POST /v1/artifacts/list` 入参 */
export interface ArtifactListPayload extends ArtifactPageQuery {
  /** 关键字（最长 200） */
  keyword?: string
  /** 扩展名白名单（最多 100 项）—— 分类 tab 展开成这个数组 */
  fileTypes?: string[]
}

/**
 * 产物定位 —— 「按 id」或「按来源三元组」二选一。
 *
 * `delete` 走请求体，`download` / `content` 走 query 参数，两边字段同名。
 */
export interface ArtifactLocator {
  /** 产物主键（推荐；服务端优先按它定位） */
  id?: number
  /** 来源会话 ID */
  sessionId?: string
  /** 来源消息 ID */
  messageId?: string
  /** 产物序号 */
  index?: number
}

/* ==================================================================
 * 响应
 * ================================================================== */

/** `POST /v1/artifacts/delete` 出参 —— 墓碑软删，删的是这份源文件的全部版本 */
export interface ArtifactDeleteResult {
  /** 被删的文件名 */
  fileName: string | null
  /** 实际删掉的行数 */
  deleted: number | null
}

/**
 * `GET /v1/artifacts/content` 出参 —— 产物文本内容（预览用）。
 *
 * ⚠️ **PDF 的 `content` 是 `null`，不是报错**；
 *    `docx` / `xlsx` / `pptx` / 图片 → 错误码 `20046`（能下载，不能在线看）。
 */
export interface ArtifactContent {
  /** 文件名 */
  fileName: string | null
  /** 🔴 **预览类型**（`markdown` / `pdf` / `text`）—— 和 `Artifact.fileType` 同名不同义 */
  fileType: string | null
  /** 文本内容；PDF 为 `null` */
  content: string | null
}
