<template>
  <t-dialog
    :visible="visible"
    :header="isEdit ? (builtin ? '查看 Agent（内置）' : '编辑 Agent') : '新建 Agent'"
    width="760px"
    dialog-class-name="agent-editor-dialog"
    :close-on-esc="true"
    :close-on-overlay-click="false"
    @close="requestClose"
  >
    <t-loading :loading="loading" size="small">
      <div class="agent-editor">
        <t-alert v-if="loadError" theme="error" :message="loadError" />
        <t-alert
          v-if="builtin"
          theme="warning"
          message="内置 Agent 不可修改（后端会返回 20033），这里只能查看配置。"
        />

        <!-- 基础信息 -->
        <section class="editor-section">
          <h3 class="section-title">基础信息</h3>
          <div class="form-grid">
            <div class="form-item">
              <label class="form-label required" for="agent-name">名称</label>
              <t-input
                id="agent-name"
                v-model="form.name"
                placeholder="给这个 Agent 起个名字"
                :maxlength="60"
                :status="nameError ? 'error' : undefined"
                :tips="nameError"
                @blur="nameError = ''"
              />
            </div>

            <div class="form-item">
              <label class="form-label" for="agent-avatar">头像</label>
              <t-input
                id="agent-avatar"
                v-model="form.avatar"
                placeholder="emoji 或图标名，如 🤖"
                :maxlength="512"
              />
            </div>
          </div>

          <div class="form-item">
            <label class="form-label" for="agent-desc">说明</label>
            <t-textarea
              id="agent-desc"
              v-model="form.description"
              placeholder="简要说明这个 Agent 擅长什么"
              :maxlength="255"
              :autosize="{ minRows: 2, maxRows: 4 }"
            />
          </div>
        </section>

        <!-- 类型预设 -->
        <section class="editor-section">
          <h3 class="section-title">类型与模型</h3>
          <p class="section-desc">
            类型预设来自 <code>GET /v13/agent/type-presets</code>，选中后会把系统提示词模板、工具白名单、
            知识库范围一次性填好，之后可以逐项改。
          </p>

          <div class="form-grid">
            <div class="form-item">
              <label class="form-label">智能体类型</label>
              <t-select v-model="form.agentType" placeholder="选择类型" @change="handleTypeChange">
                <t-option
                  v-for="preset in presets"
                  :key="preset.id"
                  :value="preset.id"
                  :label="preset.i18n?.label || preset.id"
                />
              </t-select>
              <p v-if="currentPresetDesc" class="form-tip">{{ currentPresetDesc }}</p>
            </div>

            <div class="form-item">
              <label class="form-label">运行模式</label>
              <t-radio-group v-model="form.agentMode" variant="default-filled">
                <t-radio-button value="quick-answer">RAG 直答</t-radio-button>
                <t-radio-button value="smart-reasoning">ReAct 调工具</t-radio-button>
              </t-radio-group>
            </div>
          </div>

          <div class="form-grid">
            <div class="form-item">
              <label class="form-label">对话模型</label>
              <t-select v-model="form.modelId" placeholder="不绑定（用服务端默认）" clearable>
                <t-option
                  v-for="model in models"
                  :key="model.code"
                  :value="model.code"
                  :label="model.name || model.code"
                />
              </t-select>
              <p class="form-tip">后端会校验模型是否存在且启用，不存在会报 20036。</p>
            </div>

            <div class="form-item">
              <label class="form-label">重排模型</label>
              <t-select v-model="form.rerankModelId" placeholder="不绑定" clearable>
                <t-option
                  v-for="model in models"
                  :key="`rerank-${model.code}`"
                  :value="model.code"
                  :label="model.name || model.code"
                />
              </t-select>
            </div>
          </div>
        </section>

        <!-- 系统提示词 -->
        <section class="editor-section">
          <h3 class="section-title">系统提示词</h3>
          <div class="form-item">
            <label class="form-label" for="agent-system-prompt">提示词正文</label>
            <t-textarea
              id="agent-system-prompt"
              v-model="form.systemPrompt"
              placeholder="留空则使用系统提示词模板（systemPromptId）"
              :autosize="{ minRows: 4, maxRows: 10 }"
            />
          </div>

          <div class="form-item">
            <label class="form-label">系统提示词模板 ID</label>
            <t-input v-model="form.systemPromptId" placeholder="如 progressive_rag_agent" />
            <p class="form-tip">类型预设会自动填这一项。</p>
          </div>

          <!-- 占位符目录（只读参考） -->
          <div class="placeholder-panel">
            <div class="placeholder-panel__head">
              <span class="placeholder-panel__title">可用占位符（后端目录）</span>
              <t-select v-model="placeholderGroup" size="small" style="width: 200px">
                <t-option
                  v-for="group in placeholderGroups"
                  :key="group.value"
                  :value="group.value"
                  :label="group.label"
                />
              </t-select>
            </div>
            <p class="form-tip">
              来自 <code>GET /v13/agent/placeholders</code>，按提示词字段类型分组。
              占位符由后端在渲染提示词时替换，这里只做展示。
            </p>
            <ul v-if="currentPlaceholders.length" class="placeholder-list">
              <li v-for="item in currentPlaceholders" :key="item.name">
                <code class="placeholder-name">{{ item.name }}</code>
                <span class="placeholder-label">{{ item.label }}</span>
                <span class="placeholder-desc">{{ item.description }}</span>
              </li>
            </ul>
            <p v-else class="form-tip">该分组没有占位符。</p>
          </div>
        </section>

        <!-- 工具 -->
        <section class="editor-section">
          <div class="section-head">
            <h3 class="section-title">工具</h3>
            <t-button variant="text" size="small" @click="applyDefaultTools">恢复默认工具</t-button>
          </div>
          <p class="section-desc">
            来自 <code>GET /v13/agent/tools</code>。标红的是破坏性工具（会改写 Wiki）。
            「开关管理」的工具不在勾选列表里，由联网搜索 / 沙箱等开关控制。
          </p>

          <div v-for="group in toolGroups" :key="group.key" class="tool-group">
            <div class="tool-group__title">
              <span>{{ group.label }}</span>
              <span class="tool-group__count">{{ group.items.length }}</span>
            </div>
            <t-checkbox-group v-model="form.allowedTools" class="tool-checkbox-group">
              <div v-for="tool in group.items" :key="tool.name" class="tool-item">
                <t-checkbox :value="tool.name">
                  <span class="tool-label">{{ tool.label || tool.name }}</span>
                  <t-tag v-if="tool.danger" theme="danger" variant="light" size="small">危险</t-tag>
                </t-checkbox>
                <p class="tool-desc">
                  {{ tool.description }}
                  <span v-if="requirementText(tool)" class="tool-req">
                    需要知识库能力：{{ requirementText(tool) }}
                  </span>
                </p>
              </div>
            </t-checkbox-group>
          </div>

          <p v-if="switchManagedTools.length" class="form-tip">
            开关管理的工具（不参与勾选）：{{ switchManagedTools.join('、') }}
          </p>
        </section>

        <!-- 知识库 / MCP / 技能 -->
        <section class="editor-section">
          <h3 class="section-title">知识库 / MCP / 技能</h3>
          <p class="section-desc">
            绑定的是<strong>不透明 ID 数组</strong>，后端不做跨服务校验 —— 填错了不会报错，但也不会生效。
          </p>

          <div class="form-item">
            <label class="form-label">知识库范围</label>
            <t-radio-group v-model="form.kbSelectionMode" variant="default-filled">
              <t-radio-button value="all">全部</t-radio-button>
              <t-radio-button value="selected">指定</t-radio-button>
              <t-radio-button value="none">不用</t-radio-button>
            </t-radio-group>
            <t-tag-input
              v-if="form.kbSelectionMode === 'selected'"
              v-model="form.knowledgeBases"
              placeholder="输入知识库 ID 后回车"
              class="tag-input"
            />
          </div>

          <div class="form-item">
            <label class="form-label">MCP 服务</label>
            <t-radio-group v-model="form.mcpSelectionMode" variant="default-filled">
              <t-radio-button value="all">全部</t-radio-button>
              <t-radio-button value="selected">指定</t-radio-button>
              <t-radio-button value="none">不用</t-radio-button>
            </t-radio-group>
            <t-tag-input
              v-if="form.mcpSelectionMode === 'selected'"
              v-model="form.mcpServices"
              placeholder="输入 MCP 服务 ID 后回车"
              class="tag-input"
            />
          </div>

          <div class="form-item">
            <label class="form-label">技能</label>
            <t-radio-group v-model="form.skillsSelectionMode" variant="default-filled">
              <t-radio-button value="all">全部</t-radio-button>
              <t-radio-button value="selected">指定</t-radio-button>
              <t-radio-button value="none">不用</t-radio-button>
            </t-radio-group>
            <t-tag-input
              v-if="form.skillsSelectionMode === 'selected'"
              v-model="form.selectedSkills"
              placeholder="输入技能名后回车"
              class="tag-input"
            />
          </div>
        </section>

        <!-- 对话行为 -->
        <section class="editor-section">
          <h3 class="section-title">对话行为</h3>
          <div class="form-grid">
            <div class="form-item">
              <label class="form-label">联网搜索</label>
              <div class="switch-row">
                <t-switch v-model="form.webSearchEnabled" />
                <span class="switch-hint">{{ form.webSearchEnabled ? '已开启' : '未开启' }}</span>
              </div>
            </div>

            <div class="form-item">
              <label class="form-label">多轮对话</label>
              <div class="switch-row">
                <t-switch v-model="form.multiTurnEnabled" />
                <span class="switch-hint">{{ form.multiTurnEnabled ? '已开启' : '未开启' }}</span>
              </div>
            </div>
          </div>

          <div class="form-grid">
            <div class="form-item">
              <label class="form-label">采样温度（0 ~ 2）</label>
              <t-input-number
                v-model="form.temperature"
                :min="0"
                :max="2"
                :step="0.1"
                :decimal-places="2"
                placeholder="不填 = 用后端默认"
              />
            </div>

            <div class="form-item">
              <label class="form-label">最大轮数（-1 = 不限）</label>
              <t-input-number v-model="form.maxIterations" :min="-1" :step="1" placeholder="不填 = 用后端默认" />
            </div>
          </div>

          <div class="form-grid">
            <div class="form-item">
              <label class="form-label">最大回复长度（token）</label>
              <t-input-number v-model="form.maxCompletionTokens" :min="1" :step="1" placeholder="不填 = 不限" />
            </div>

            <div class="form-item">
              <label class="form-label">联网搜索条数上限</label>
              <t-input-number v-model="form.webSearchMaxResults" :min="1" :step="1" placeholder="不填 = 用后端默认" />
            </div>
          </div>

          <div class="form-grid">
            <div class="form-item">
              <label class="form-label">多轮带入历史轮数</label>
              <t-input-number v-model="form.historyTurns" :min="0" :step="1" placeholder="不填 = 用后端默认" />
            </div>

            <div class="form-item">
              <label class="form-label">答案带引用出处</label>
              <div class="switch-row">
                <t-switch v-model="form.citationEnabled" />
                <span class="switch-hint">{{ form.citationEnabled ? '带引用' : '不带引用' }}</span>
              </div>
            </div>
          </div>
        </section>

        <!-- 开场推荐问题 -->
        <section class="editor-section">
          <div class="section-head">
            <h3 class="section-title">开场推荐问题</h3>
            <t-button
              v-if="isEdit"
              variant="text"
              size="small"
              :loading="previewLoading"
              @click="previewSuggestedQuestions"
            >
              预览后端返回
            </t-button>
          </div>
          <p class="section-desc">
            智能体自己配一组开场问题，<code>POST /v13/agent/suggested-questions</code> 返回的就是它
            （后端够不着知识库，做不了「按知识库内容自动生成」）。
          </p>
          <t-tag-input v-model="form.starterQuestions" placeholder="输入一个问题后回车" class="tag-input" />

          <div v-if="previewError" class="preview-error">{{ previewError }}</div>
          <ul v-if="previewList.length" class="preview-list">
            <li v-for="(item, index) in previewList" :key="`${index}-${item.question}`">
              <span class="preview-question">{{ item.question }}</span>
              <t-tag size="small" variant="light">{{ item.source }}</t-tag>
            </li>
          </ul>
          <p v-else-if="previewLoaded && !previewError" class="form-tip">
            后端没有返回推荐问题（当前保存的配置里没有开场问题）。
          </p>
        </section>
      </div>
    </t-loading>

    <template #footer>
      <div class="editor-footer">
        <span v-if="saveError" class="footer-error">{{ saveError }}</span>
        <t-button variant="outline" @click="requestClose">取消</t-button>
        <t-button v-if="!builtin" theme="primary" :loading="saving" @click="handleSave">
          {{ isEdit ? '保存' : '创建' }}
        </t-button>
      </div>
    </template>
  </t-dialog>
</template>

<script setup lang="ts">
/**
 * Agent 编辑器弹窗（新建 / 编辑）
 * ---------------------------------------------------------------
 * 用到的后端端点：
 *   - `GET  /v13/agent/placeholders`  占位符目录（提示词字段能填什么）
 *   - `GET  /v13/agent/type-presets`  类型预设（选中后预填配置）
 *   - `GET  /v13/agent/tools`         工具目录（分组 / 危险标记 / 知识库能力要求）
 *   - `POST /v13/agent/detail`        编辑模式下回填表单
 *   - `POST /v13/agent/create|update` 保存
 *   - `POST /v13/agent/suggested-questions` 预览开场推荐问题
 *
 * ⚠️ **编辑是全指针语义**：没带的字段保留原值。所以这里只在用户真的填了值时才带上对应字段，
 *    数字留空 = 不带（保留原值），清空下拉 = 带空串（清空）。
 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import {
  createAgent,
  getAgentDetail,
  getAgentPlaceholders,
  getAgentToolCatalog,
  getAgentTypePresets,
  getSuggestedQuestions,
  updateAgent,
} from '@/api/agent'
import { getModelList } from '@/api/catalog'
import type {
  AgentConfig,
  AgentDetailVO,
  AgentMode,
  AgentTool,
  AgentType,
  PlaceholderItem,
  SelectionMode,
  SuggestedQuestion,
  TypePreset,
} from '@/types/agent'
import type { ModelInfo } from '@/types/api'

const props = defineProps<{
  /** 弹窗是否可见 */
  visible: boolean
  /** 编辑的智能体 ID；null = 新建 */
  agentId: number | null
  /** 内置智能体：不可修改，只能查看（后端 update 会返回 20033） */
  builtin?: boolean
}>()

const emit = defineEmits<{
  'update:visible': [value: boolean]
  /** 保存成功（带上后端返回的详情，列表页据此刷新） */
  saved: [detail: AgentDetailVO]
}>()

const isEdit = computed(() => props.agentId !== null)

/* ==================================================================
 * 表单状态
 * ================================================================== */

/** 表单 —— 数字用 `undefined` 表达「没填」，保存时不带该字段（= 保留原值） */
interface AgentFormState {
  name: string
  description: string
  avatar: string
  agentType: AgentType
  agentMode: AgentMode
  modelId: string
  rerankModelId: string
  systemPrompt: string
  systemPromptId: string
  temperature: number | undefined
  maxIterations: number | undefined
  maxCompletionTokens: number | undefined
  allowedTools: string[]
  kbSelectionMode: SelectionMode
  knowledgeBases: string[]
  mcpSelectionMode: SelectionMode
  mcpServices: string[]
  skillsSelectionMode: SelectionMode
  selectedSkills: string[]
  webSearchEnabled: boolean
  webSearchMaxResults: number | undefined
  multiTurnEnabled: boolean
  historyTurns: number | undefined
  citationEnabled: boolean
  starterQuestions: string[]
}

function emptyForm(): AgentFormState {
  return {
    name: '',
    description: '',
    avatar: '',
    agentType: 'rag-qa',
    agentMode: 'quick-answer',
    modelId: '',
    rerankModelId: '',
    systemPrompt: '',
    systemPromptId: '',
    temperature: undefined,
    maxIterations: undefined,
    maxCompletionTokens: undefined,
    allowedTools: [],
    kbSelectionMode: 'none',
    knowledgeBases: [],
    mcpSelectionMode: 'none',
    mcpServices: [],
    skillsSelectionMode: 'none',
    selectedSkills: [],
    webSearchEnabled: false,
    webSearchMaxResults: undefined,
    multiTurnEnabled: true,
    historyTurns: undefined,
    citationEnabled: true,
    starterQuestions: [],
  }
}

const form = reactive<AgentFormState>(emptyForm())

const loading = ref(false)
const saving = ref(false)
const loadError = ref('')
const saveError = ref('')
const nameError = ref('')

/* ==================================================================
 * 目录（占位符 / 类型预设 / 工具 / 模型）
 * ================================================================== */

const presets = ref<TypePreset[]>([])
const toolCatalog = ref<AgentTool[]>([])
const defaultTools = ref<string[]>([])
const switchManagedTools = ref<string[]>([])
const models = ref<ModelInfo[]>([])
const placeholders = ref<Record<string, PlaceholderItem[]>>({})

/** 目录只拉一次（都是静态清单） */
let catalogsLoaded = false

/** 占位符分组 */
const placeholderGroups = [
  { value: 'agentSystemPrompt', label: '智能体系统提示词' },
  { value: 'systemPrompt', label: '系统提示词' },
  { value: 'contextTemplate', label: '上下文模板' },
  { value: 'rewriteSystemPrompt', label: '改写系统提示词' },
  { value: 'rewritePrompt', label: '改写提示词' },
  { value: 'fallbackPrompt', label: '兜底提示词' },
  { value: 'all', label: '全部' },
]

const placeholderGroup = ref('agentSystemPrompt')

const currentPlaceholders = computed<PlaceholderItem[]>(() => placeholders.value[placeholderGroup.value] || [])

/** 工具分组展示名 */
const TOOL_GROUP_LABELS: Record<string, string> = {
  base: '基础',
  rag: '知识检索',
  wiki_read: 'Wiki 读取',
  wiki_edit: 'Wiki 编辑',
  wiki_issue: 'Wiki 问题',
  data: '数据分析',
}

const toolGroups = computed(() => {
  const map = new Map<string, AgentTool[]>()
  toolCatalog.value.forEach((tool) => {
    const key = tool.group || 'base'
    const bucket = map.get(key)
    if (bucket) bucket.push(tool)
    else map.set(key, [tool])
  })
  return Array.from(map.entries()).map(([key, items]) => ({
    key,
    label: TOOL_GROUP_LABELS[key] || key,
    items,
  }))
})

/** 工具对知识库能力的要求（展示用） */
function requirementText(tool: AgentTool): string {
  const req = tool.requirement
  if (!req) return ''
  const parts: string[] = []
  if (req.anyOf?.length) parts.push(`${req.anyOf.join(' / ')}（任一）`)
  if (req.allOf?.length) parts.push(`${req.allOf.join(' + ')}（全部）`)
  return parts.join('；')
}

/** 当前选中的类型预设说明 */
const currentPresetDesc = computed(() => {
  const preset = presets.value.find((item) => item.id === form.agentType)
  return preset?.i18n?.description || ''
})

/* ==================================================================
 * 加载
 * ================================================================== */

async function loadCatalogs(): Promise<void> {
  const [presetList, catalog, modelList, placeholderCatalog] = await Promise.all([
    getAgentTypePresets(),
    getAgentToolCatalog(),
    getModelList().catch(() => [] as ModelInfo[]),
    getAgentPlaceholders(),
  ])
  presets.value = presetList
  toolCatalog.value = catalog?.tools || []
  defaultTools.value = catalog?.defaultTools || []
  switchManagedTools.value = catalog?.switchManagedTools || []
  models.value = Array.isArray(modelList) ? modelList : []
  placeholders.value = (placeholderCatalog || {}) as unknown as Record<string, PlaceholderItem[]>
  catalogsLoaded = true
}

/** 详情 → 表单 */
function fillForm(detail: AgentDetailVO): void {
  const config = detail.config || {}
  Object.assign(form, emptyForm())
  form.name = detail.name || ''
  form.description = detail.description || ''
  form.avatar = detail.avatar || ''
  form.agentType = (config.agentType as AgentType) || 'rag-qa'
  form.agentMode = (config.agentMode as AgentMode) || 'quick-answer'
  form.modelId = config.modelId || ''
  form.rerankModelId = config.rerankModelId || ''
  form.systemPrompt = config.systemPrompt || ''
  form.systemPromptId = config.systemPromptId || ''
  form.temperature = config.temperature ?? undefined
  form.maxIterations = config.maxIterations ?? undefined
  form.maxCompletionTokens = config.maxCompletionTokens ?? undefined
  form.allowedTools = [...(config.allowedTools || [])]
  form.kbSelectionMode = (config.kbSelectionMode as SelectionMode) || 'none'
  form.knowledgeBases = [...(config.knowledgeBases || [])]
  form.mcpSelectionMode = (config.mcpSelectionMode as SelectionMode) || 'none'
  form.mcpServices = [...(config.mcpServices || [])]
  form.skillsSelectionMode = (config.skillsSelectionMode as SelectionMode) || 'none'
  form.selectedSkills = [...(config.selectedSkills || [])]
  form.webSearchEnabled = config.webSearchEnabled === true
  form.webSearchMaxResults = config.webSearchMaxResults ?? undefined
  form.multiTurnEnabled = config.multiTurnEnabled !== false
  form.historyTurns = config.historyTurns ?? undefined
  form.citationEnabled = config.citationEnabled !== false
  form.starterQuestions = [...(config.starterQuestions || [])]
}

async function init(): Promise<void> {
  loading.value = true
  loadError.value = ''
  saveError.value = ''
  nameError.value = ''
  previewList.value = []
  previewError.value = ''
  previewLoaded.value = false
  try {
    if (!catalogsLoaded) await loadCatalogs()
    if (props.agentId !== null) {
      const detail = await getAgentDetail({ id: props.agentId })
      fillForm(detail)
    } else {
      Object.assign(form, emptyForm())
      // 新建：默认勾上后端给的默认工具
      form.allowedTools = [...defaultTools.value]
    }
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : '加载 Agent 失败'
  } finally {
    loading.value = false
  }
}

/**
 * 打开时才初始化。
 *
 * ⚠️ 不用 `immediate: true` —— 那会在弹窗还没打开时就把 4 个目录接口打一遍，
 *    而且回调会在 setup 同步阶段执行（后面的 `previewList` 等 ref 还没声明，会踩 TDZ）。
 */
watch(
  () => props.visible,
  (visible) => {
    if (visible) void init()
  },
)

onMounted(() => {
  if (props.visible) void init()
})

/* ==================================================================
 * 类型预设 / 默认工具
 * ================================================================== */

/** 选中类型预设 → 预填配置（**零值 = 不应用**，用户原来的值留着） */
function handleTypeChange(value: unknown): void {
  const presetId = String(value) as AgentType
  form.agentType = presetId
  const preset = presets.value.find((item) => item.id === presetId)
  const config = preset?.config
  if (!config) return
  if (config.systemPromptId) form.systemPromptId = config.systemPromptId
  if (config.temperature !== null && config.temperature !== undefined) {
    form.temperature = config.temperature
  }
  if (config.maxIterations !== null && config.maxIterations !== undefined) {
    form.maxIterations = config.maxIterations
  }
  if (config.allowedTools?.length) form.allowedTools = [...config.allowedTools]
  if (config.kbSelectionMode) form.kbSelectionMode = config.kbSelectionMode as SelectionMode
  if (config.webSearchEnabled !== null && config.webSearchEnabled !== undefined) {
    form.webSearchEnabled = config.webSearchEnabled
  }
}

/** 恢复后端给的默认工具 */
function applyDefaultTools(): void {
  form.allowedTools = [...defaultTools.value]
}

/* ==================================================================
 * 开场推荐问题预览
 * ================================================================== */

const previewLoading = ref(false)
const previewList = ref<SuggestedQuestion[]>([])
const previewError = ref('')
const previewLoaded = ref(false)

async function previewSuggestedQuestions(): Promise<void> {
  if (props.agentId === null) return
  previewLoading.value = true
  previewError.value = ''
  try {
    previewList.value = await getSuggestedQuestions({ id: props.agentId, limit: 10 })
    previewLoaded.value = true
  } catch (err) {
    previewList.value = []
    previewError.value = err instanceof Error ? err.message : '推荐问题加载失败'
  } finally {
    previewLoading.value = false
  }
}

/* ==================================================================
 * 保存
 * ================================================================== */

/** 表单 → 配置体（只带用户真的填了的字段） */
function buildConfig(): AgentConfig {
  const config: AgentConfig = {
    agentType: form.agentType,
    agentMode: form.agentMode,
    // 空串 = 显式清空（后端 mergeConfig 只覆盖非 null 字段）
    systemPrompt: form.systemPrompt,
    systemPromptId: form.systemPromptId,
    // 下拉清空时组件可能给 undefined —— 统一成空串，否则「清空模型」不会生效
    modelId: form.modelId ?? '',
    rerankModelId: form.rerankModelId ?? '',
    allowedTools: [...form.allowedTools],
    kbSelectionMode: form.kbSelectionMode,
    knowledgeBases: [...form.knowledgeBases],
    mcpSelectionMode: form.mcpSelectionMode,
    mcpServices: [...form.mcpServices],
    skillsSelectionMode: form.skillsSelectionMode,
    selectedSkills: [...form.selectedSkills],
    webSearchEnabled: form.webSearchEnabled,
    multiTurnEnabled: form.multiTurnEnabled,
    citationEnabled: form.citationEnabled,
    starterQuestions: [...form.starterQuestions],
  }
  // 数字留空 = 不带（保留原值）
  if (form.temperature !== undefined) config.temperature = form.temperature
  if (form.maxIterations !== undefined) config.maxIterations = form.maxIterations
  if (form.maxCompletionTokens !== undefined) config.maxCompletionTokens = form.maxCompletionTokens
  if (form.webSearchMaxResults !== undefined) config.webSearchMaxResults = form.webSearchMaxResults
  if (form.historyTurns !== undefined) config.historyTurns = form.historyTurns
  return config
}

async function handleSave(): Promise<void> {
  // 内置智能体不可修改（后端会返回 20033），按钮已经隐藏，这里再兜一层
  if (props.builtin) return
  const name = form.name.trim()
  if (!name) {
    nameError.value = '智能体名称不能为空'
    return
  }
  saving.value = true
  saveError.value = ''
  try {
    const detail = isEdit.value
      ? await updateAgent({
          id: props.agentId as number,
          name,
          description: form.description,
          avatar: form.avatar,
          config: buildConfig(),
        })
      : await createAgent({
          name,
          description: form.description,
          avatar: form.avatar,
          config: buildConfig(),
        })
    MessagePlugin.success(isEdit.value ? '已保存' : '已创建')
    emit('saved', detail)
    emit('update:visible', false)
  } catch (err) {
    // 后端的中文 message 直接展示（重名 20031 / 配置不合法 20035 / 模型不存在 20036 / 内置不可改 20033）
    saveError.value = err instanceof Error ? err.message : '保存失败'
  } finally {
    saving.value = false
  }
}

function requestClose(): void {
  emit('update:visible', false)
}
</script>

<style lang="less" scoped>
.agent-editor {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-5);
}

.editor-section {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
  padding-bottom: var(--app-space-4);
  border-bottom: 1px solid var(--td-component-stroke);

  &:last-child {
    border-bottom: 0;
    padding-bottom: 0;
  }
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
}

.section-title {
  margin: 0;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-lg);
  font-weight: 600;
  line-height: 22px;
}

.section-desc {
  margin: 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
  line-height: 18px;

  code {
    padding: 0 var(--app-space-1);
    border-radius: var(--app-radius-xs);
    background: var(--td-bg-color-secondarycontainer);
    font-size: var(--app-text-xs);
  }
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
  gap: var(--app-space-3);
}

.form-item {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-1);
  min-width: 0;
}

.form-label {
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-md);
  line-height: 20px;

  &.required::before {
    content: '*';
    margin-right: var(--app-space-1);
    color: var(--td-error-color);
  }
}

.form-tip {
  margin: 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 16px;

  code {
    font-size: var(--app-text-xs);
  }
}

.switch-row {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  min-height: 32px;
}

.switch-hint {
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
}

.tag-input {
  margin-top: var(--app-space-2);
}

/* ---------------- 占位符目录 ---------------- */
.placeholder-panel {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-2);
  padding: var(--app-space-3);
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-secondarycontainer);
}

.placeholder-panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  flex-wrap: wrap;
}

.placeholder-panel__title {
  color: var(--td-text-color-primary);
  font-size: var(--app-text-md);
  font-weight: 500;
}

.placeholder-list {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-2);
  margin: 0;
  padding: 0;
  list-style: none;
  max-height: 220px;
  overflow-y: auto;

  li {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: var(--app-space-2);
  }
}

.placeholder-name {
  padding: 0 var(--app-space-1);
  border-radius: var(--app-radius-xs);
  background: var(--td-bg-color-container);
  color: var(--td-text-color-primary);
  font-size: var(--app-text-xs);
}

.placeholder-label {
  color: var(--td-text-color-primary);
  font-size: var(--app-text-sm);
}

.placeholder-desc {
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-xs);
  line-height: 16px;
}

/* ---------------- 工具 ---------------- */
.tool-group {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-2);
}

.tool-group__title {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
  font-weight: 500;
}

.tool-group__count {
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  font-variant-numeric: tabular-nums;
}

.tool-checkbox-group {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr));
  gap: var(--app-space-2) var(--app-space-3);
  width: 100%;
}

.tool-item {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-1);
  min-width: 0;
}

.tool-label {
  color: var(--td-text-color-primary);
  font-size: var(--app-text-md);
}

.tool-desc {
  margin: 0;
  padding-left: var(--app-space-5);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-xs);
  line-height: 16px;
}

.tool-req {
  display: block;
  color: var(--td-text-color-placeholder);
}

/* ---------------- 推荐问题预览 ---------------- */
.preview-list {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-2);
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--app-space-2);
    padding: var(--app-space-2) var(--app-space-3);
    border-radius: var(--app-radius-sm);
    background: var(--td-bg-color-secondarycontainer);
  }
}

.preview-question {
  color: var(--td-text-color-primary);
  font-size: var(--app-text-md);
}

.preview-error {
  color: var(--td-error-color);
  font-size: var(--app-text-sm);
}

/* ---------------- 底部 ---------------- */
.editor-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--app-space-2);
  width: 100%;
}

.footer-error {
  margin-right: auto;
  color: var(--td-error-color);
  font-size: var(--app-text-sm);
}
</style>

<!--
  弹窗 body 的滚动由外层承载：t-dialog 的内容区默认不滚动，
  这里用非 scoped 样式把 body 限高 + 内部滚动（与占位页的全局样式块同一做法）。
-->
<style lang="less">
.agent-editor-dialog .t-dialog__body {
  max-height: min(68vh, 640px);
  overflow-y: auto;
}
</style>
