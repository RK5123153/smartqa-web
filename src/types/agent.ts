/**
 * 智能体（Agent）接口类型
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-service/docs/API-UNIFICATION.md` 的「智能体（13 条）」+「智能体 → VO 字典」，
 *          以及 `smartqa-catalog/.../agent/model/vo/agent/*.java`（字段以源码为准）。
 *
 * ⚠️ **三个必须记住的口径**：
 *   1. `disabledByMe` 是「对本人停用」，**≠ 全局 `enabled`** —— `POST /v1/agents/toggle` 改的是前者。
 *   2. `lastUsedAt` 列存在，但**后端目前没有任何代码写它** ——「最近使用」tab 会一直是空的。
 *   3. `AgentConfig` 是**全指针语义**：没带的字段 = 保留原值（不是置空），
 *      所以所有字段都是可选的，前端不要用 `null` 表达「没改」。
 *
 * ⚠️ 前端原本没有智能体类型（`src/types/api.d.ts` 只覆盖 chat/knowledge/catalog/media/SSE），
 *    这里新建独立文件，**不修改 `api.d.ts`**。
 */

/* ==================================================================
 * 枚举（后端 validateConfig 里写死的白名单）
 * ================================================================== */

/** 运行模式：quick-answer（RAG 直答）| smart-reasoning（ReAct 调工具） */
export type AgentMode = 'quick-answer' | 'smart-reasoning'

/** 智能体类型（与 `GET /v1/agents/type-presets` 的预设 ID 一一对应） */
export type AgentType = 'rag-qa' | 'wiki-qa' | 'hybrid-rag-wiki' | 'data-analysis' | 'custom'

/** 知识库 / MCP / 技能的选择模式 */
export type SelectionMode = 'all' | 'selected' | 'none'

/** 权限范围（空 = auto_write） */
export type AgentAccessLevel = 'read_only' | 'confirm' | 'auto_write'

/** 兜底策略 */
export type AgentFallbackStrategy = 'fixed' | 'model'

/** 推理强度 */
export type AgentReasoningEffort =
  | 'off'
  | 'auto'
  | 'minimal'
  | 'low'
  | 'medium'
  | 'high'
  | 'xhigh'
  | 'max'

/** 列表范围：全部 / 我创建的 / 收藏 / 最近使用 */
export type AgentScope = 'all' | 'mine' | 'favorites' | 'recents'

/** 创建者过滤：全部 / 我创建的 / 别人创建的 */
export type AgentCreatorFilter = 'all' | 'mine' | 'others'

/** 工具分组：base | rag | wiki_read | wiki_edit | wiki_issue | data */
export type AgentToolGroup = 'base' | 'rag' | 'wiki_read' | 'wiki_edit' | 'wiki_issue' | 'data'

/* ==================================================================
 * 配置体
 * ================================================================== */

/**
 * 智能体配置体（`AgentConfigVO`）。
 *
 * ⚠️ **全指针语义**：更新时只覆盖非 null 字段，没带的保留原值。
 * ⚠️ 比契约 §4.2 多 5 个可选字段：`mcpSelectionMode` / `mcpServices` /
 *    `skillsSelectionMode` / `selectedSkills`（AgentVO 的四个徽章要它们）+ `starterQuestions`。
 */
export interface AgentConfig {
  /** 运行模式 */
  agentMode?: AgentMode
  /** 智能体类型 */
  agentType?: AgentType
  /** 系统提示词 */
  systemPrompt?: string | null
  /** 系统提示词模板 ID（类型预设会填它） */
  systemPromptId?: string | null
  /** 上下文模板 ID */
  contextTemplateId?: string | null
  /** 上下文模板正文 */
  contextTemplate?: string | null
  /** 对话模型 ID —— 后端会校验「存不存在且启用」，不存在报 20036 */
  modelId?: string | null
  /** 重排模型 ID（同样会被校验） */
  rerankModelId?: string | null
  /** 采样温度（0 ~ 2） */
  temperature?: number | null
  /** 单次回复最大 token 数（> 0） */
  maxCompletionTokens?: number | null
  /** 是否开启思考模式 */
  thinking?: boolean | null
  /** 推理强度 */
  reasoningEffort?: AgentReasoningEffort | null
  /** 最终答案是否带引用出处 */
  citationEnabled?: boolean | null
  /** ReAct 循环最大轮数（-1 = 不限） */
  maxIterations?: number | null
  /** 单次 LLM 调用超时秒数 */
  llmCallTimeout?: number | null
  /** 允许使用的工具（工具名数组，存的就是 `AgentTool.name`） */
  allowedTools?: string[] | null
  /** 是否开启反思 */
  reflectionEnabled?: boolean | null
  /** 权限范围 */
  accessLevel?: AgentAccessLevel | null
  /** MCP 选择模式 */
  mcpSelectionMode?: SelectionMode | null
  /** 绑定的 MCP 服务 ID（不透明字符串数组，后端不校验） */
  mcpServices?: string[] | null
  /** 技能选择模式 */
  skillsSelectionMode?: SelectionMode | null
  /** 绑定的技能名（不透明字符串数组） */
  selectedSkills?: string[] | null
  /** 知识库选择模式 */
  kbSelectionMode?: SelectionMode | null
  /** 绑定的知识库 ID（不透明字符串数组） */
  knowledgeBases?: string[] | null
  /** 只有被 @ 提及时才检索知识库 */
  retrieveKbOnlyWhenMentioned?: boolean | null
  /** 是否开启联网搜索 */
  webSearchEnabled?: boolean | null
  /** 联网搜索服务 ID */
  webSearchProviderId?: string | null
  /** 联网搜索返回条数上限（> 0） */
  webSearchMaxResults?: number | null
  /** 是否开启多轮对话 */
  multiTurnEnabled?: boolean | null
  /** 多轮带入的历史轮数 */
  historyTurns?: number | null
  /** 是否开启记忆 */
  memoryEnabled?: boolean | null
  /** 向量召回条数（> 0） */
  embeddingTopK?: number | null
  /** 关键词召回阈值 */
  keywordThreshold?: number | null
  /** 向量召回阈值 */
  vectorThreshold?: number | null
  /** 重排后保留条数（> 0） */
  rerankTopK?: number | null
  /** 重排阈值 */
  rerankThreshold?: number | null
  /** 是否开启查询扩展 */
  enableQueryExpansion?: boolean | null
  /** 是否开启问题改写 */
  enableRewrite?: boolean | null
  /** 兜底策略 */
  fallbackStrategy?: AgentFallbackStrategy | null
  /** 兜底固定回复 */
  fallbackResponse?: string | null
  /** 开场推荐问题 —— `POST /v1/agents/suggested-questions` 返回的就是它 */
  starterQuestions?: string[] | null
}

/* ==================================================================
 * 展示对象
 * ================================================================== */

/** 智能体列表项（`AgentVO`） */
export interface AgentVO {
  /** 主键 */
  id: number
  /** 机器可读标识（`agent-<uuid>`） */
  code: string
  /** 展示名 */
  name: string
  /** 说明 */
  description?: string | null
  /** 头像（emoji / 图标名） */
  avatar?: string | null
  /** 内置智能体不可删、不可改（删 → 20032，改 → 20033） */
  isBuiltin: boolean
  /** 全局软开关（后端目前只在建表时写 true） */
  enabled: boolean
  /** **对本人停用**（≠ `enabled`）—— `toggle` 改的就是它 */
  disabledByMe: boolean
  /** 绑定的对话模型 ID */
  modelId?: string | null
  /** 运行模式徽章 */
  agentMode?: AgentMode | null
  /** 联网搜索徽章 */
  webSearchEnabled: boolean
  /** 知识库徽章 */
  kbSelectionMode?: SelectionMode | null
  /** 绑定的知识库 ID */
  knowledgeBases?: string[] | null
  /** 多轮徽章 */
  multiTurnEnabled: boolean
  /** MCP 徽章 */
  mcpSelectionMode?: SelectionMode | null
  /** 绑定的 MCP 服务 ID */
  mcpServices?: string[] | null
  /** 技能徽章 */
  skillsSelectionMode?: SelectionMode | null
  /** 绑定的技能名 */
  selectedSkills?: string[] | null
  /** 来源徽章：创建者展示名（取不到时为 null） */
  creatorName?: string | null
  /** 最近使用时间 —— ⚠️ 后端目前没有任何代码写它，永远是 null */
  lastUsedAt?: string | null
  /** 创建时间（ISO-8601） */
  createTime?: string | null
  /** 更新时间（ISO-8601） */
  updateTime?: string | null
}

/** 智能体详情（`AgentDetailVO`）= 列表项 + 配置体 */
export interface AgentDetailVO extends AgentVO {
  config: AgentConfig
}

/* ==================================================================
 * 请求体
 * ================================================================== */

/** 列表入参（`AgentListReqVO` + `BasePageQuery`） */
export interface AgentListReq {
  /** 页码，从 1 开始 */
  current?: number
  /** 每页条数（1 ~ 100，缺省 10） */
  size?: number
  /** 创建者过滤（不传 = all） */
  creator?: AgentCreatorFilter
  /** 关键字：匹配名称 / 说明 / code */
  keyword?: string
  /** 列表范围（不传 = all） */
  scope?: AgentScope
}

/** 只带 ID 的入参（detail / delete / copy） */
export interface AgentIdReq {
  id: number
}

/** 新建入参（`AgentCreateReqVO`）：name 必填且 ≤ 60，description ≤ 255，avatar ≤ 512 */
export interface AgentCreateReq {
  name: string
  description?: string
  avatar?: string
  config?: AgentConfig
}

/**
 * 编辑入参（`AgentUpdateReqVO`）—— 全指针语义。
 *
 * - `name` 不传 = 保留；传空串 = 非法（20030）
 * - `description` / `avatar` 不传 = 保留；**传空串 = 清空**
 * - `config` 不传 = 整块保留；带了 = 逐字段合并
 */
export interface AgentUpdateReq {
  id: number
  name?: string
  description?: string
  avatar?: string
  config?: AgentConfig
}

/** 启停入参（`AgentToggleReqVO`）：`disabled=true` = 对本人停用 */
export interface AgentToggleReq {
  id: number
  disabled: boolean
}

/** 收藏入参（`AgentFavoriteToggleReqVO`） */
export interface AgentFavoriteToggleReq {
  id: number
  favorite: boolean
}

/** 推荐问题入参（`SuggestedQuestionReqVO`） */
export interface SuggestedQuestionReq {
  id: number
  /** 限定到这些知识库（可空 = 用智能体自己绑的那些） */
  knowledgeBaseIds?: string[]
  /** 限定到具体文档（可空 = 不限） */
  knowledgeIds?: string[]
  /** 返回条数上限（不传 = 5，上限 30） */
  limit?: number
}

/* ==================================================================
 * 编辑器目录
 * ================================================================== */

/** 一个提示词占位符（`PlaceholderItemVO`） */
export interface PlaceholderItem {
  /** 占位符名（不带花括号） */
  name: string
  /** 短标签 */
  label: string
  /** 说明 */
  description: string
}

/** 占位符目录（`PlaceholderVO`）—— 按提示词字段类型分组 */
export interface PlaceholderCatalog {
  /** 全部 */
  all: PlaceholderItem[]
  /** 系统提示词 */
  systemPrompt: PlaceholderItem[]
  /** 智能体系统提示词 */
  agentSystemPrompt: PlaceholderItem[]
  /** 上下文模板 */
  contextTemplate: PlaceholderItem[]
  /** 改写系统提示词 */
  rewriteSystemPrompt: PlaceholderItem[]
  /** 改写提示词 */
  rewritePrompt: PlaceholderItem[]
  /** 兜底提示词 */
  fallbackPrompt: PlaceholderItem[]
}

/** 类型预设的多语言文案（`TypePresetI18nVO`） */
export interface TypePresetI18n {
  label: string
  description: string
}

/**
 * 类型预设预填的配置（`TypePresetConfigVO`）。
 *
 * ⚠️ 语义：**零值 = 不应用**（用户原来的值留着），不是「应用成零」。
 */
export interface TypePresetConfig {
  systemPromptId?: string | null
  temperature?: number | null
  maxIterations?: number | null
  allowedTools?: string[] | null
  kbSelectionMode?: SelectionMode | null
  webSearchEnabled?: boolean | null
}

/** 预设对知识库的筛选规则（`KbFilterVO`）：能力名 vector / keyword / wiki / graph / faq */
export interface KbFilter {
  anyOf?: string[] | null
  allOf?: string[] | null
  noneOf?: string[] | null
}

/** 智能体类型预设（`TypePresetVO`） */
export interface TypePreset {
  /** 预设 ID，等于 `AgentConfig.agentType` */
  id: AgentType | string
  i18n: TypePresetI18n
  /** 预填配置（custom 预设为 null） */
  config?: TypePresetConfig | null
  /** 知识库筛选规则（null = 所有知识库都能选） */
  kbFilter?: KbFilter | null
}

/** 工具对知识库能力的要求（`ToolRequirementVO`） */
export interface ToolRequirement {
  /** 知识库至少要暴露其中一种能力 */
  anyOf?: string[] | null
  /** 知识库必须暴露全部这些能力 */
  allOf?: string[] | null
}

/** 一个可勾选的智能体工具（`AgentToolVO`） */
export interface AgentTool {
  /** 工具名 —— 存进 `allowedTools` 的就是它 */
  name: string
  /** 展示名 */
  label: string
  /** 说明 */
  description: string
  /** 分组 */
  group: AgentToolGroup | string
  /** 是否是破坏性工具（编辑器要标红） */
  danger: boolean
  /** 对知识库能力的要求（null = 无要求） */
  requirement?: ToolRequirement | null
}

/** 工具目录（`AgentToolCatalogVO`） */
export interface AgentToolCatalog {
  tools: AgentTool[]
  /** 默认勾选的工具 */
  defaultTools: string[]
  /** 由开关管理的工具（不在勾选列表里，由联网搜索 / 沙箱等开关控制） */
  switchManagedTools: string[]
}

/** 一条推荐问题（`SuggestedQuestionVO`） */
export interface SuggestedQuestion {
  question: string
  /** 来源：agent（智能体自带的开场问题） */
  source: string
  knowledgeBaseId?: string | null
  knowledgeId?: string | null
}
