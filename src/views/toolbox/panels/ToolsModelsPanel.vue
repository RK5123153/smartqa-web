<template>
  <section class="toolbox-panel">
    <!-- ============ 浏览器连接 ============ -->
    <div class="panel-head">
      <div class="panel-head__text">
        <h3>浏览器连接</h3>
        <p>来自 <code>GET /v13/toolbox/browser/status</code>。</p>
      </div>
      <div class="panel-head__actions">
        <t-button variant="outline" size="small" :loading="browserLoading" @click="loadBrowser">
          <template #icon><t-icon name="refresh" size="16px" /></template>
          刷新
        </t-button>
      </div>
    </div>

    <t-alert v-if="browserError" theme="error" :message="browserError" class="panel-alert" />

    <div class="status-cards">
      <div class="status-card">
        <span class="status-card__label">能力开关</span>
        <t-tag :theme="browser?.enabled ? 'success' : 'default'" variant="light" size="small">
          {{ browser?.enabled ? '已开启' : '未开启' }}
        </t-tag>
      </div>
      <div class="status-card">
        <span class="status-card__label">连接状态</span>
        <t-tag :theme="browser?.connected ? 'success' : 'warning'" variant="light" size="small">
          {{ browser?.connected ? '已连接' : '未连接' }}
        </t-tag>
      </div>
      <div class="status-card">
        <span class="status-card__label">浏览器扩展</span>
        <t-tag
          :theme="browser?.extensionAvailable ? 'success' : 'default'"
          variant="light"
          size="small"
        >
          {{ browser?.extensionAvailable ? '可用' : '不可用' }}
        </t-tag>
      </div>
    </div>

    <t-divider />

    <!-- ============ 工具目录 ============ -->
    <div class="panel-head">
      <div class="panel-head__text">
        <h3>工具目录</h3>
        <p>
          来自 <code>GET /v13/toolbox/tools/catalog</code>，选择存到
          <code>POST /v13/toolbox/tools/selection</code>。
          只有「开关托管」的工具能勾选。
        </p>
      </div>
      <div class="panel-head__actions">
        <t-button variant="outline" size="small" :loading="toolsLoading" @click="loadTools">
          <template #icon><t-icon name="refresh" size="16px" /></template>
          刷新
        </t-button>
        <t-button
          theme="primary"
          size="small"
          :loading="savingSelection"
          :disabled="!selectionDirty"
          @click="handleSaveSelection"
        >
          保存选择
        </t-button>
      </div>
    </div>

    <t-alert v-if="toolsError" theme="error" :message="toolsError" class="panel-alert" />
    <t-alert
      v-if="selectionSavedNote"
      theme="success"
      :message="selectionSavedNote"
      class="panel-alert"
    />

    <t-loading :loading="toolsLoading" size="small">
      <EmptyState
        v-if="toolGroups.length === 0 && !toolsError"
        compact
        icon="tools"
        title="后端没有返回任何工具"
        description="请确认网关已启动，并检查服务端的工具注册配置。"
      />
      <div v-else class="tool-groups">
        <div v-for="group in toolGroups" :key="group.key" class="tool-group">
          <h4 class="tool-group__title">{{ group.label }}</h4>
          <div class="tool-group__body">
            <div v-for="tool in group.items" :key="tool.name" class="tool-row">
              <t-checkbox
                :checked="selectedTools.includes(tool.name)"
                :disabled="!isSwitchManaged(tool.name) || tool.available === false"
                @change="(checked: boolean) => toggleTool(tool.name, checked)"
              />
              <div class="tool-row__main">
                <div class="tool-row__title">
                  <span class="tool-row__label">{{ tool.label || tool.name }}</span>
                  <span class="tool-row__name">{{ tool.name }}</span>
                  <t-tag v-if="tool.danger" theme="danger" variant="light" size="small">
                    破坏性
                  </t-tag>
                  <t-tag
                    :theme="tool.available === false ? 'warning' : 'success'"
                    variant="light"
                    size="small"
                  >
                    {{ tool.available === false ? '不可用' : '可用' }}
                  </t-tag>
                  <t-tag v-if="tool.defaultEnabled" theme="default" variant="light" size="small">
                    默认开启
                  </t-tag>
                  <t-tag v-if="!isSwitchManaged(tool.name)" theme="default" variant="light" size="small">
                    不可勾选
                  </t-tag>
                </div>
                <p class="tool-row__desc">{{ tool.description || '暂无说明' }}</p>
                <p v-if="tool.available === false && tool.unavailableReason" class="tool-row__reason">
                  不可用原因：{{ tool.unavailableReason }}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </t-loading>

    <t-divider />

    <!-- ============ 模型管理 ============ -->
    <div class="panel-head">
      <div class="panel-head__text">
        <h3>模型管理</h3>
        <p>
          清单来自 <code>GET /v13/models</code>（只读），写操作走
          <code>POST /v13/models/create|update|delete|credential/*</code>。
        </p>
      </div>
      <div class="panel-head__actions">
        <t-button variant="outline" size="small" :loading="modelsLoading" @click="loadModels">
          <template #icon><t-icon name="refresh" size="16px" /></template>
          刷新
        </t-button>
        <t-button theme="primary" size="small" @click="openModelEditor('create', null)">
          <template #icon><t-icon name="add" size="16px" /></template>
          新建模型
        </t-button>
      </div>
    </div>

    <t-alert v-if="modelsError" theme="error" :message="modelsError" class="panel-alert" />
    <t-alert
      theme="warning"
      message="清单口径提示：GET /v13/models 只列「provider 在 application-models.yml 里配了 key」的模型，且带 30 秒内存缓存 —— 新建/修改的模型写的是数据库，不一定立刻出现在这个清单里。"
      class="panel-alert"
    />

    <t-loading :loading="modelsLoading" size="small">
      <EmptyState
        v-if="models.length === 0 && !modelsError"
        compact
        icon="control-platform"
        title="清单里没有模型"
        description="GET /v13/models 没有返回任何模型。"
      />
      <div v-else class="resource-list">
        <article v-for="model in models" :key="model.code" class="resource-row">
          <div class="resource-row__main">
            <div class="resource-row__title">
              <span class="resource-row__name">{{ model.name }}</span>
              <span class="resource-row__code">{{ model.code }}</span>
              <t-tag v-if="model.webSearch" theme="success" variant="light" size="small">
                支持联网搜索
              </t-tag>
            </div>
            <p class="resource-row__desc">{{ model.description || '暂无说明' }}</p>
            <p class="resource-row__meta">
              <span>提供方：{{ model.provider || '未知' }}</span>
            </p>
          </div>
          <div class="resource-row__actions">
            <t-button
              variant="text"
              size="small"
              :loading="modelCredentialStatusLoading === model.code"
              @click="openModelCredential(model.code)"
            >
              凭据
            </t-button>
            <t-button variant="text" size="small" @click="openModelEditor('edit', model)">
              编辑
            </t-button>
            <t-button variant="text" theme="danger" size="small" @click="confirmModelDelete(model)">
              删除
            </t-button>
          </div>
        </article>
      </div>
    </t-loading>

    <!-- 新建 / 编辑模型 -->
    <t-dialog
      v-model:visible="modelEditorVisible"
      :header="modelEditorMode === 'create' ? '新建模型' : '编辑模型'"
      :confirm-btn="{ content: '保存', theme: 'primary', loading: modelSaving }"
      cancel-btn="取消"
      :close-on-esc="true"
      :close-on-overlay-click="false"
      width="560px"
      @confirm="handleModelSave"
    >
      <t-form :data="modelForm" label-align="top">
        <t-form-item label="模型 code" required>
          <t-input
            v-model="modelForm.code"
            :disabled="modelEditorMode === 'edit'"
            placeholder="调用时 ?model= 传它"
          />
        </t-form-item>
        <t-form-item label="展示名" required>
          <t-input v-model="modelForm.name" placeholder="例如：MiniMax-M3" />
        </t-form-item>
        <t-form-item label="提供方" required>
          <t-input v-model="modelForm.provider" placeholder="例如：minimax / openai" />
        </t-form-item>
        <t-form-item label="Base URL">
          <t-input v-model="modelForm.baseUrl" placeholder="https://api.example.com/v1" />
        </t-form-item>
        <t-form-item label="说明">
          <t-input v-model="modelForm.description" placeholder="一句话说明" />
        </t-form-item>
        <t-form-item label="支持联网搜索">
          <t-switch v-model="modelForm.webSearch" />
        </t-form-item>
        <t-form-item label="启用">
          <t-switch v-model="modelForm.enabled" />
        </t-form-item>
      </t-form>
      <t-alert
        theme="info"
        message="API Key 请到「凭据」里配 —— 写入后只回「已配置」和掩码，明文永不回下发。"
      />
    </t-dialog>

    <!-- 模型凭据 -->
    <t-dialog
      v-model:visible="modelCredentialVisible"
      :header="`模型凭据 · ${modelCredentialCode}`"
      :confirm-btn="{ content: '保存凭据', theme: 'primary', loading: modelCredentialSaving }"
      cancel-btn="关闭"
      :close-on-esc="true"
      :close-on-overlay-click="false"
      width="560px"
      @confirm="handleModelCredentialSave"
    >
      <t-alert
        theme="info"
        message="凭据只写不读：保存后后端只回「已配置」和掩码，明文永远拿不回来。"
        class="panel-alert"
      />
      <div v-if="modelCredentialFields.length > 0" class="credential-list">
        <div v-for="field in modelCredentialFields" :key="field.name" class="credential-row">
          <div class="credential-row__main">
            <span class="credential-row__name">{{ field.name }}</span>
            <t-tag :theme="field.configured ? 'success' : 'default'" variant="light" size="small">
              {{ field.configured ? '已配置' : '未配置' }}
            </t-tag>
            <span v-if="field.masked" class="credential-row__masked">掩码 {{ field.masked }}</span>
          </div>
        </div>
      </div>
      <EmptyState
        v-else
        compact
        icon="lock-on"
        title="还没有配置任何凭据"
        description="在下面填字段名和值，保存后写入后端凭据表。"
      />
      <t-form :data="modelCredentialForm" label-align="top" class="credential-form">
        <t-form-item label="字段名">
          <t-input v-model="modelCredentialForm.field" placeholder="apiKey / appSecret" />
        </t-form-item>
        <t-form-item label="值（明文，提交后不可回读）">
          <t-input v-model="modelCredentialForm.secret" type="password" placeholder="粘贴密钥" />
        </t-form-item>
      </t-form>
    </t-dialog>

    <!-- 删除模型 -->
    <t-dialog
      v-model:visible="modelDeleteVisible"
      header="删除模型"
      :confirm-btn="{ content: '删除', theme: 'danger', loading: modelDeleting }"
      cancel-btn="取消"
      :close-on-esc="true"
      :close-on-overlay-click="false"
      @confirm="handleModelDelete"
    >
      确定要删除模型「{{ pendingModelDelete?.name }}」（code: {{ pendingModelDelete?.code }}）吗？不可恢复。
    </t-dialog>
  </section>
</template>

<script setup lang="ts">
/**
 * 工具与模型面板
 * ---------------------------------------------------------------
 * 三块内容：
 *   1. 浏览器连接状态 —— `GET /v13/toolbox/browser/status`
 *   2. 工具目录 + 保存选择 —— `GET tools/catalog`、`GET/POST tools/selection`
 *   3. 模型管理 —— 读走 `src/api/catalog` 的 `getModelList()`（**不改它**），
 *      写走 `/v13/models/create|update|delete|credential/update|credential/status`
 *
 * ⚠️ **四个必须记住的口径**：
 *   1. **凭据只写不读** —— 出参只有 `{ configured, masked }`。
 *   2. **`POST tools/selection` 不能传空串**（后端 `@NotBlank` → `10001`），
 *      「全关」要传 `none`；全开传 `all`。
 *   3. **`GET tools/selection` 没存过时返回 `null`**（不是空串）—— 当成「走默认值」。
 *   4. **新建的模型不一定出现在 `GET /v13/models`** —— 读接口只给
 *      「provider 在 application-models.yml 里配了 key」的模型 + 30 秒缓存，
 *      写接口写的是 DB。界面如实提示，**不伪造列表**。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import EmptyState from '@/components/EmptyState.vue'
import { getModelList } from '@/api/catalog'
import {
  createModel,
  deleteModel,
  getBrowserStatus,
  getModelCredentialStatus,
  getToolCatalog,
  getToolSelection,
  saveToolSelection,
  updateModel,
  updateModelCredential,
} from '@/api/toolbox'
import type { ModelInfo } from '@/types/api'
import type {
  AvailableTool,
  BrowserStatus,
  CredentialStatusMap,
  ModelSavePayload,
  ToolCatalog,
} from '@/types/toolbox'

/* ==================================================================
 * 浏览器
 * ================================================================== */

const browser = ref<BrowserStatus | null>(null)
const browserLoading = ref(false)
const browserError = ref('')

async function loadBrowser(): Promise<void> {
  browserLoading.value = true
  browserError.value = ''
  try {
    browser.value = await getBrowserStatus()
  } catch (err) {
    browser.value = null
    browserError.value = err instanceof Error ? err.message : '浏览器状态读取失败'
  } finally {
    browserLoading.value = false
  }
}

/* ==================================================================
 * 工具目录
 * ================================================================== */

const catalog = ref<ToolCatalog | null>(null)
const toolsLoading = ref(false)
const toolsError = ref('')
const selectedTools = ref<string[]>([])
const savedTools = ref<string[]>([])
const savingSelection = ref(false)
const selectionSavedNote = ref('')

/** 工具分组的中文名（分组值来自后端，未知值原样展示） */
const GROUP_LABELS: Record<string, string> = {
  base: '基础',
  rag: '知识库检索',
  wiki_read: '页面读取',
  wiki_edit: '页面编辑',
  wiki_issue: '问题单',
  data: '数据',
}

/** 按 group 分组展示 */
const toolGroups = computed(() => {
  const tools = catalog.value?.tools ?? []
  const buckets = new Map<string, AvailableTool[]>()
  tools.forEach((tool) => {
    const key = tool.group || 'other'
    const list = buckets.get(key) ?? []
    list.push(tool)
    buckets.set(key, list)
  })
  return Array.from(buckets.entries()).map(([key, items]) => ({
    key,
    label: GROUP_LABELS[key] ?? key,
    items,
  }))
})

/** 这个工具能不能被用户勾选 */
function isSwitchManaged(name: string): boolean {
  return (catalog.value?.switchManagedTools ?? []).includes(name)
}

/** 有改动才允许保存 */
const selectionDirty = computed(() => {
  const a = [...selectedTools.value].sort().join(',')
  const b = [...savedTools.value].sort().join(',')
  return a !== b
})

function toggleTool(name: string, checked: boolean): void {
  if (checked) {
    if (!selectedTools.value.includes(name)) selectedTools.value = [...selectedTools.value, name]
  } else {
    selectedTools.value = selectedTools.value.filter((v) => v !== name)
  }
}

/**
 * 后端存的选择串 → 勾选状态。
 *
 * `null` = 从没存过 → 用 `defaultTools`（∩ 开关托管）；
 * `all` / `none` / 逗号列表 → 各自展开。
 */
function resolveSelection(raw: string | null): string[] {
  const managed = catalog.value?.switchManagedTools ?? []
  if (raw === null || raw === undefined || raw === '') {
    return (catalog.value?.defaultTools ?? []).filter((name) => managed.includes(name))
  }
  const text = raw.trim()
  if (text === 'all') return [...managed]
  if (text === 'none') return []
  return text
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)
}

async function loadTools(): Promise<void> {
  toolsLoading.value = true
  toolsError.value = ''
  selectionSavedNote.value = ''
  try {
    const [toolCatalog, selection] = await Promise.all([getToolCatalog(), getToolSelection()])
    catalog.value = toolCatalog
    const resolved = resolveSelection(selection)
    selectedTools.value = resolved
    savedTools.value = [...resolved]
  } catch (err) {
    catalog.value = null
    toolsError.value = err instanceof Error ? err.message : '工具目录加载失败'
  } finally {
    toolsLoading.value = false
  }
}

async function handleSaveSelection(): Promise<void> {
  const managed = catalog.value?.switchManagedTools ?? []
  const picked = selectedTools.value.filter((name) => managed.includes(name))
  // ⚠️ 不能传空串 —— 全关传 none，全开传 all
  let value: string
  if (picked.length === 0) {
    value = 'none'
  } else if (picked.length === managed.length && managed.length > 0) {
    value = 'all'
  } else {
    value = picked.join(',')
  }
  savingSelection.value = true
  try {
    const saved = await saveToolSelection(value)
    const resolved = resolveSelection(saved)
    selectedTools.value = resolved
    savedTools.value = [...resolved]
    selectionSavedNote.value = `工具选择已保存（后端存的值：${saved}）`
    MessagePlugin.success('工具选择已保存')
  } catch (err) {
    MessagePlugin.error(err instanceof Error ? err.message : '保存工具选择失败')
  } finally {
    savingSelection.value = false
  }
}

/* ==================================================================
 * 模型管理
 * ================================================================== */

const models = ref<ModelInfo[]>([])
const modelsLoading = ref(false)
const modelsError = ref('')

async function loadModels(): Promise<void> {
  modelsLoading.value = true
  modelsError.value = ''
  try {
    const list = await getModelList()
    models.value = Array.isArray(list) ? list : []
  } catch (err) {
    models.value = []
    modelsError.value = err instanceof Error ? err.message : '模型清单加载失败'
  } finally {
    modelsLoading.value = false
  }
}

/* ---- 新建 / 编辑 ---- */

const modelEditorVisible = ref(false)
const modelEditorMode = ref<'create' | 'edit'>('create')
const modelSaving = ref(false)
/**
 * 表单对象一律用 `ref()` 而不是 `reactive()`。
 *
 * ⚠️ 实测：`<t-form :data="X">` + `v-model="X.prop"` 这种组合下，
 * vue-tsc 会给绑定追加 `.value`（对 ref 正确，对 reactive 报
 * `Property 'value' does not exist`）。改用 ref 后类型检查通过。
 */
const modelForm = ref({
  code: '',
  name: '',
  provider: '',
  baseUrl: '',
  description: '',
  webSearch: false,
  enabled: true,
})

function openModelEditor(mode: 'create' | 'edit', model: ModelInfo | null): void {
  modelEditorMode.value = mode
  if (model) {
    modelForm.value = {
      code: model.code ?? '',
      name: model.name ?? '',
      provider: model.provider ?? '',
      baseUrl: '',
      description: model.description ?? '',
      webSearch: model.webSearch === true,
      enabled: true,
    }
  } else {
    modelForm.value = {
      code: '',
      name: '',
      provider: '',
      baseUrl: '',
      description: '',
      webSearch: false,
      enabled: true,
    }
  }
  modelEditorVisible.value = true
}

async function handleModelSave(): Promise<void> {
  const draft = modelForm.value
  if (!draft.code.trim() || !draft.name.trim() || !draft.provider.trim()) {
    MessagePlugin.warning('code / 展示名 / 提供方都不能为空')
    return
  }
  const payload: ModelSavePayload = {
    code: draft.code.trim(),
    name: draft.name.trim(),
    provider: draft.provider.trim(),
    baseUrl: draft.baseUrl.trim() || null,
    description: draft.description.trim() || null,
    webSearch: draft.webSearch,
    enabled: draft.enabled,
  }
  modelSaving.value = true
  try {
    if (modelEditorMode.value === 'create') {
      const created = await createModel(payload)
      MessagePlugin.success(`模型「${created.name}」已创建`)
    } else {
      const updated = await updateModel(payload)
      MessagePlugin.success(`模型「${updated.name}」已更新`)
    }
    modelEditorVisible.value = false
    await loadModels()
  } catch (err) {
    // 20071 / 20072 / 20079 都是后端的中文原因
    MessagePlugin.error(err instanceof Error ? err.message : '保存模型失败')
  } finally {
    modelSaving.value = false
  }
}

/* ---- 凭据 ---- */

const modelCredentialVisible = ref(false)
const modelCredentialCode = ref('')
const modelCredentialStatus = ref<CredentialStatusMap>({})
const modelCredentialStatusLoading = ref<string | null>(null)
const modelCredentialSaving = ref(false)
const modelCredentialForm = ref({ field: '', secret: '' })

const modelCredentialFields = computed(() =>
  Object.entries(modelCredentialStatus.value).map(([name, field]) => ({
    name,
    configured: field?.configured === true,
    masked: field?.masked ?? null,
  })),
)

async function openModelCredential(code: string): Promise<void> {
  modelCredentialCode.value = code
  modelCredentialStatus.value = {}
  modelCredentialForm.value = { field: '', secret: '' }
  modelCredentialVisible.value = true
  modelCredentialStatusLoading.value = code
  try {
    modelCredentialStatus.value = await getModelCredentialStatus(code)
  } catch (err) {
    MessagePlugin.error(err instanceof Error ? err.message : '读取凭据状态失败')
  } finally {
    modelCredentialStatusLoading.value = null
  }
}

async function handleModelCredentialSave(): Promise<void> {
  const code = modelCredentialCode.value
  const field = modelCredentialForm.value.field.trim()
  const secret = modelCredentialForm.value.secret
  if (!code) return
  if (!field) {
    MessagePlugin.warning('字段名不能为空')
    return
  }
  if (!secret) {
    MessagePlugin.warning('值不能为空')
    return
  }
  modelCredentialSaving.value = true
  try {
    modelCredentialStatus.value = await updateModelCredential({
      code,
      body: { [field]: secret },
    })
    MessagePlugin.success(`凭据「${field}」已保存`)
    modelCredentialForm.value = { field, secret: '' }
  } catch (err) {
    MessagePlugin.error(err instanceof Error ? err.message : '保存凭据失败')
  } finally {
    modelCredentialSaving.value = false
  }
}

/* ---- 删除 ---- */

const modelDeleteVisible = ref(false)
const modelDeleting = ref(false)
const pendingModelDelete = ref<ModelInfo | null>(null)

function confirmModelDelete(model: ModelInfo): void {
  pendingModelDelete.value = model
  modelDeleteVisible.value = true
}

async function handleModelDelete(): Promise<void> {
  const target = pendingModelDelete.value
  if (!target) return
  modelDeleting.value = true
  try {
    await deleteModel(target.code)
    MessagePlugin.success(`模型「${target.name}」已删除`)
    modelDeleteVisible.value = false
    pendingModelDelete.value = null
    await loadModels()
  } catch (err) {
    // 内置模型 20077 / 不存在 20070
    MessagePlugin.error(err instanceof Error ? err.message : '删除模型失败')
  } finally {
    modelDeleting.value = false
  }
}

/* ==================================================================
 * 生命周期
 * ================================================================== */

onMounted(() => {
  void loadBrowser()
  void loadTools()
  void loadModels()
})

// 清单变了（刷新）→ 重新按当前选择串解析勾选
watch(catalog, () => {
  const managed = catalog.value?.switchManagedTools ?? []
  selectedTools.value = selectedTools.value.filter((name) => managed.includes(name))
  savedTools.value = savedTools.value.filter((name) => managed.includes(name))
})
</script>

<style lang="less" scoped>
.toolbox-panel {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
}

.panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-4);
  flex-wrap: wrap;

  &__text {
    h3 {
      margin: 0;
      font-size: var(--app-text-lg);
      font-weight: 600;
      line-height: 24px;
    }

    p {
      margin: var(--app-space-1) 0 0;
      color: var(--td-text-color-secondary);
      font-size: var(--app-text-sm);
      line-height: 20px;
    }

    code {
      font-family: var(--app-font-family-mono);
      font-size: var(--app-text-xs);
    }
  }

  &__actions {
    display: flex;
    align-items: center;
    gap: var(--app-space-2);
  }
}

.panel-alert {
  margin-bottom: var(--app-space-3);
}

.status-cards {
  display: flex;
  gap: var(--app-space-3);
  flex-wrap: wrap;
}

.status-card {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  padding: var(--app-space-3) var(--app-space-4);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-container);

  &__label {
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-sm);
  }
}

.tool-groups {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
}

.tool-group {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-2);

  &__title {
    margin: 0;
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-sm);
    font-weight: 600;
    line-height: 20px;
  }

  &__body {
    display: flex;
    flex-direction: column;
    gap: var(--app-space-2);
  }
}

.tool-row {
  display: flex;
  align-items: flex-start;
  gap: var(--app-space-3);
  padding: var(--app-space-3);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-sm);
  background: var(--td-bg-color-container);

  &__main {
    flex: 1;
    min-width: 0;
  }

  &__title {
    display: flex;
    align-items: center;
    gap: var(--app-space-2);
    flex-wrap: wrap;
  }

  &__label {
    font-size: var(--app-text-sm);
    font-weight: 600;
    color: var(--td-text-color-primary);
  }

  &__name {
    font-family: var(--app-font-family-mono);
    font-size: var(--app-text-xs);
    color: var(--td-text-color-placeholder);
  }

  &__desc {
    margin: var(--app-space-1) 0 0;
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-xs);
    line-height: 18px;
  }

  &__reason {
    margin: var(--app-space-1) 0 0;
    color: var(--td-warning-color);
    font-size: var(--app-text-xs);
    line-height: 18px;
  }
}

.resource-list {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
}

.resource-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-4);
  padding: var(--app-space-4);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-container);
  flex-wrap: wrap;

  &__main {
    flex: 1;
    min-width: 0;
  }

  &__title {
    display: flex;
    align-items: center;
    gap: var(--app-space-2);
    flex-wrap: wrap;
  }

  &__name {
    font-size: var(--app-text-md);
    font-weight: 600;
    color: var(--td-text-color-primary);
  }

  &__code {
    font-family: var(--app-font-family-mono);
    font-size: var(--app-text-xs);
    color: var(--td-text-color-placeholder);
  }

  &__desc {
    margin: var(--app-space-2) 0 0;
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-sm);
    line-height: 20px;
  }

  &__meta {
    display: flex;
    gap: var(--app-space-4);
    flex-wrap: wrap;
    margin: var(--app-space-2) 0 0;
    color: var(--td-text-color-placeholder);
    font-size: var(--app-text-xs);
    line-height: 18px;
  }

  &__actions {
    display: flex;
    align-items: center;
    gap: var(--app-space-1);
    flex-shrink: 0;
    flex-wrap: wrap;
  }
}

.credential-list {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-2);
  margin-bottom: var(--app-space-4);
}

.credential-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  padding: var(--app-space-2) var(--app-space-3);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-sm);
  background: var(--td-bg-color-secondarycontainer);

  &__main {
    display: flex;
    align-items: center;
    gap: var(--app-space-2);
    min-width: 0;
    flex-wrap: wrap;
  }

  &__name {
    font-family: var(--app-font-family-mono);
    font-size: var(--app-text-sm);
    color: var(--td-text-color-primary);
  }

  &__masked {
    color: var(--td-text-color-placeholder);
    font-size: var(--app-text-xs);
  }
}

.credential-form {
  margin-top: var(--app-space-3);
  padding-top: var(--app-space-3);
  border-top: 1px solid var(--td-component-stroke);
}
</style>
