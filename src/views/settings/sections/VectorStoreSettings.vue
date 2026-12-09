<template>
  <div class="settings-section">
    <div class="section-header">
      <div class="section-header__top">
        <div>
          <h2>向量库引擎</h2>
          <p class="section-description">
            类型元数据来自 <code>GET /v1/engines/vector-store/types</code>（表单字段由后端下发），
            实体清单来自 <code>POST /v1/engines/vector-store/list</code>。
            <strong>密钥出参只有掩码</strong>，修改时留空即不改动。
          </p>
        </div>
        <div class="vs-header-actions">
          <t-button theme="primary" size="small" @click="openCreate">
            <template #icon><t-icon name="add" size="16px" /></template>
            新建
          </t-button>
          <t-button variant="outline" size="small" :loading="loading" @click="reload">
            <template #icon><t-icon name="refresh" size="16px" /></template>
            刷新
          </t-button>
        </div>
      </div>
    </div>

    <div v-if="error" class="section-error">
      <t-alert theme="error" :message="error" />
    </div>

    <!-- 连通性测试结果：后端原文原样展示，前端不判断成功失败 -->
    <div v-if="testResult" class="vs-test-result">
      <t-alert :theme="testResult.ok ? 'success' : 'warning'" :message="testResultText" />
    </div>

    <t-loading :loading="loading" size="small">
      <div v-if="entities.length === 0 && !error" class="section-empty">
        <EmptyState
          compact
          icon="data-base"
          title="还没有配置向量库"
          description="点右上角「新建」，选一个引擎类型（Elasticsearch / Qdrant / Milvus / pgvector）填连接信息。"
        />
      </div>

      <div v-else class="resource-list">
        <div v-for="entity in entities" :key="entity.id" class="resource-row">
          <div class="resource-row__main">
            <div class="resource-row__title">
              <span>{{ entity.name }}</span>
              <t-tag theme="primary" variant="light" size="small">
                {{ displayNameOf(entity.engineType) }}
              </t-tag>
              <t-tag v-if="entity.readonly" theme="default" variant="light" size="small">只读</t-tag>
            </div>
            <p class="resource-row__desc">
              <template v-if="descriptionOf(entity)">{{ descriptionOf(entity) }}</template>
              <template v-if="probeUrlOf(entity.connectionConfig)">
                地址：{{ probeUrlOf(entity.connectionConfig) }}
              </template>
              <template v-else-if="!descriptionOf(entity)">（未填地址）</template>
              <template v-if="entity.updatedAt"> · 更新于 {{ entity.updatedAt }}</template>
            </p>
          </div>
          <div class="resource-row__meta">{{ formatConfigSummary(entity.connectionConfig) }}</div>
          <div class="resource-row__actions">
            <t-button
              variant="text"
              theme="default"
              size="small"
              :loading="rowBusy === `test:${entity.id}`"
              @click="onTestRow(entity)"
            >
              测试
            </t-button>
            <t-button
              variant="text"
              theme="default"
              size="small"
              :disabled="entity.readonly === true"
              @click="openEdit(entity)"
            >
              编辑
            </t-button>
            <t-popconfirm
              theme="warning"
              attach="body"
              placement="top-right"
              :content="`确定删除向量库「${entity.name}」吗？`"
              :confirm-btn="{ content: '删除', theme: 'danger' }"
              :cancel-btn="{ content: '取消' }"
              @confirm="onDelete(entity)"
            >
              <t-button
                variant="text"
                theme="danger"
                size="small"
                :disabled="entity.readonly === true"
                :loading="rowBusy === `delete:${entity.id}`"
              >
                删除
              </t-button>
            </t-popconfirm>
          </div>
        </div>
      </div>
    </t-loading>

    <!-- ============ 新建 / 编辑弹窗 ============ -->
    <t-dialog
      :visible="dialogVisible"
      :header="editingId ? '编辑向量库' : '新建向量库'"
      :confirm-btn="{ content: editingId ? '保存' : '创建', theme: 'primary', loading: saving }"
      cancel-btn="取消"
      :close-on-esc="true"
      :close-on-overlay-click="false"
      @confirm="onSubmit"
      @close="dialogVisible = false"
    >
      <div class="vs-field">
        <label class="vs-field__label">名称（必填）</label>
        <t-input v-model="form.name" placeholder="例如：主向量库" />
      </div>

      <div class="vs-field">
        <label class="vs-field__label">说明</label>
        <t-textarea
          v-model="form.description"
          placeholder="选填（后端出参不返回说明，编辑时无法回填）"
          :autosize="{ minRows: 2, maxRows: 4 }"
        />
      </div>

      <div class="vs-field">
        <label class="vs-field__label">引擎类型</label>
        <t-select
          v-model="form.engineType"
          :options="typeOptions"
          placeholder="选一个引擎类型"
          :disabled="Boolean(editingId)"
          @change="onEngineTypeChange"
        />
      </div>

      <!-- 连接字段：完全由后端 types 接口下发 -->
      <template v-if="connectionFields.length > 0">
        <div class="vs-field-group">连接配置</div>
        <div v-for="field in connectionFields" :key="`conn-${field.name}`" class="vs-field">
          <label class="vs-field__label">{{ fieldLabel(field) }}</label>
          <t-input-number
            v-if="field.type === 'number'"
            :value="numberValue(form.connection, field.name)"
            :min="field.min ?? undefined"
            :max="field.max ?? undefined"
            @change="(value: unknown) => setNumber(form.connection, field.name, value)"
          />
          <t-switch
            v-else-if="field.type === 'boolean'"
            :value="Boolean(form.connection[field.name])"
            @change="(value: unknown) => setField(form.connection, field.name, Boolean(value))"
          />
          <t-select
            v-else-if="field.enumValues && field.enumValues.length > 0"
            :value="stringValue(form.connection, field.name)"
            :options="enumOptions(field)"
            @change="(value: unknown) => setField(form.connection, field.name, value)"
          />
          <t-input
            v-else
            :value="stringValue(form.connection, field.name)"
            :type="field.sensitive ? 'password' : 'text'"
            :placeholder="fieldPlaceholder(field)"
            @change="(value: unknown) => setField(form.connection, field.name, value)"
          />
          <p v-if="field.description" class="vs-field-hint">{{ field.description }}</p>
        </div>
      </template>

      <!-- 索引字段：同样由后端下发 -->
      <template v-if="indexFields.length > 0">
        <div class="vs-field-group">索引配置</div>
        <div v-for="field in indexFields" :key="`idx-${field.name}`" class="vs-field">
          <label class="vs-field__label">{{ fieldLabel(field) }}</label>
          <t-input-number
            v-if="field.type === 'number'"
            :value="numberValue(form.index, field.name)"
            :min="field.min ?? undefined"
            :max="field.max ?? undefined"
            @change="(value: unknown) => setNumber(form.index, field.name, value)"
          />
          <t-switch
            v-else-if="field.type === 'boolean'"
            :value="Boolean(form.index[field.name])"
            @change="(value: unknown) => setField(form.index, field.name, Boolean(value))"
          />
          <t-select
            v-else-if="field.enumValues && field.enumValues.length > 0"
            :value="stringValue(form.index, field.name)"
            :options="enumOptions(field)"
            @change="(value: unknown) => setField(form.index, field.name, value)"
          />
          <t-input
            v-else
            :value="stringValue(form.index, field.name)"
            :placeholder="fieldPlaceholder(field)"
            @change="(value: unknown) => setField(form.index, field.name, value)"
          />
          <p v-if="field.description" class="vs-field-hint">{{ field.description }}</p>
        </div>
      </template>

      <div class="vs-field">
        <label class="vs-field__label">状态</label>
        <t-input v-model="form.status" placeholder="active" />
      </div>

      <div class="vs-field vs-field--inline">
        <label class="vs-field__label">设为默认</label>
        <t-switch v-model="form.isDefault" />
      </div>

      <div class="vs-dialog-test">
        <t-button variant="outline" size="small" :loading="dialogTesting" @click="onTestDraft">
          <template #icon><t-icon name="link" size="16px" /></template>
          用当前草稿测连通性
        </t-button>
        <p v-if="dialogTestResult" class="vs-dialog-test__result">
          {{ formatTestResult(dialogTestResult) }}
        </p>
      </div>
    </t-dialog>
  </div>
</template>

<script setup lang="ts">
/**
 * 向量库引擎分区 —— `/v1/engines/vector-store/**`
 * ---------------------------------------------------------------
 * 端点：
 *   GET  /v1/engines/vector-store/types   类型元数据（connectionFields / indexFields）
 *   POST /v1/engines/vector-store/list     实体清单
 *   POST /v1/engines/vector-store/create   新建
 *   POST /v1/engines/vector-store/update   修改（config 深合并）
 *   POST /v1/engines/vector-store/delete   删除
 *   POST /v1/engines/vector-store/test     连通性测试
 *
 * ⚠️ 三个必须知道的口径：
 *   1. `config` 的形状必须是 `{ engineType, connectionConfig }` —— 后端出参就按这两个键取；
 *   2. 密钥出参只有掩码（后端落库前挪进凭据表），所以编辑时敏感字段留空即「不改动」；
 *   3. `test` 只从 `config` **顶层**找 endpoint/baseUrl/url，而实体存的是嵌套的
 *      `connectionConfig.url`，所以这里用 `buildProbeConfig` 把地址拍平再发。
 *
 * ✅ `VectorStoreEntityVO` 现在**有** `description` 出参了，列表页直接展示。
 */
import { computed, onMounted, reactive, ref } from 'vue'
import EmptyState from '@/components/EmptyState.vue'
import {
  buildProbeConfig,
  createVectorStore,
  deleteVectorStore,
  listVectorStoreTypes,
  listVectorStores,
  pickProbeUrl,
  testVectorStore,
  updateVectorStore,
} from '@/api/engine'
import type {
  EngineConfigMap,
  EngineFieldSchema,
  EngineTestResult,
  VectorStoreEntity,
  VectorStoreTypeInfo,
} from '@/types/engine'

/** 表单里可编辑的值（后端 config 是自由 JSON，这里收窄成能渲染的类型） */
type FieldValue = string | number | boolean | null

const types = ref<VectorStoreTypeInfo[]>([])
const entities = ref<VectorStoreEntity[]>([])
const loading = ref(false)
const error = ref('')

/** 正在忙的行：`test:<id>` / `delete:<id>` */
const rowBusy = ref('')

const testResult = ref<EngineTestResult | null>(null)
const dialogTestResult = ref<EngineTestResult | null>(null)
const dialogTesting = ref(false)

const dialogVisible = ref(false)
const saving = ref(false)
/** 编辑时是实体 ID；新建时为空串 */
const editingId = ref('')

const form = reactive({
  name: '',
  description: '',
  engineType: '',
  status: 'active',
  isDefault: false,
  connection: {} as Record<string, FieldValue>,
  index: {} as Record<string, FieldValue>,
})

/** 当前选中类型的连接字段 / 索引字段（后端下发） */
const currentType = computed(() => types.value.find((item) => item.type === form.engineType) ?? null)
const connectionFields = computed<EngineFieldSchema[]>(() => currentType.value?.connectionFields ?? [])
const indexFields = computed<EngineFieldSchema[]>(() => currentType.value?.indexFields ?? [])

const typeOptions = computed(() =>
  types.value.map((item) => ({ label: item.displayName || item.type, value: item.type })),
)

/** 测试结果文案：后端原文 + 状态码 / 耗时，原样拼出来给用户看 */
const testResultText = computed(() => (testResult.value ? formatTestResult(testResult.value) : ''))

function formatTestResult(result: EngineTestResult): string {
  const parts = [result.message || '（后端未给出文案）']
  if (typeof result.statusCode === 'number') parts.push(`HTTP ${result.statusCode}`)
  if (typeof result.elapsedMs === 'number') parts.push(`耗时 ${result.elapsedMs}ms`)
  if (result.bucketCreated !== null && result.bucketCreated !== undefined) {
    parts.push(`bucketCreated=${result.bucketCreated}`)
  }
  return parts.join(' · ')
}

function displayNameOf(engineType: string | null): string {
  if (!engineType) return '未知类型'
  return types.value.find((item) => item.type === engineType)?.displayName ?? engineType
}

function probeUrlOf(config: EngineConfigMap | null | undefined): string | null {
  return pickProbeUrl(config)
}

/** 出参里的说明（后端 VO 已补出参，老数据可能是 null） */
function descriptionOf(entity: VectorStoreEntity): string {
  return (entity as { description?: string | null }).description ?? ''
}

/** 出参里的密钥本来就是掩码，原样列出即可（不要试图「还原」） */
function formatConfigSummary(config: EngineConfigMap | null | undefined): string {
  const entries = Object.entries(config ?? {})
  if (entries.length === 0) return '（无连接信息）'
  return entries.map(([key, value]) => `${key}=${String(value)}`).join('  ')
}

function fieldLabel(field: EngineFieldSchema): string {
  return field.required ? `${field.name}（必填）` : field.name
}

function enumOptions(field: EngineFieldSchema): Array<{ label: string; value: string }> {
  return (field.enumValues ?? []).map((value) => ({ label: value, value }))
}

function fieldPlaceholder(field: EngineFieldSchema): string {
  if (field.sensitive) return '已配置则留空不改动'
  if (field.defaultValue !== null && field.defaultValue !== undefined) {
    return `默认 ${String(field.defaultValue)}`
  }
  return field.required ? '必填' : '选填'
}

function stringValue(bag: Record<string, FieldValue>, key: string): string {
  const value = bag[key]
  if (typeof value === 'string') return value
  if (value === null || value === undefined) return ''
  return String(value)
}

function numberValue(bag: Record<string, FieldValue>, key: string): number | undefined {
  const value = bag[key]
  return typeof value === 'number' ? value : undefined
}

function setField(bag: Record<string, FieldValue>, key: string, value: unknown): void {
  if (value === '' || value === null || value === undefined) {
    delete bag[key]
    return
  }
  bag[key] = value as FieldValue
}

function setNumber(bag: Record<string, FieldValue>, key: string, value: unknown): void {
  if (value === '' || value === null || value === undefined) {
    delete bag[key]
    return
  }
  const parsed = typeof value === 'number' ? value : Number(value)
  if (Number.isNaN(parsed)) {
    delete bag[key]
    return
  }
  bag[key] = parsed
}

function toMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback
}

/** 切换引擎类型：把该类型的默认值灌进表单，并清掉上一个类型留下的字段 */
function onEngineTypeChange(): void {
  const next = currentType.value
  const connection: Record<string, FieldValue> = {}
  const index: Record<string, FieldValue> = {}
  for (const field of next?.connectionFields ?? []) {
    if (field.defaultValue !== null && field.defaultValue !== undefined && !field.sensitive) {
      connection[field.name] = field.defaultValue as FieldValue
    }
  }
  for (const field of next?.indexFields ?? []) {
    if (field.defaultValue !== null && field.defaultValue !== undefined && !field.sensitive) {
      index[field.name] = field.defaultValue as FieldValue
    }
  }
  form.connection = connection
  form.index = index
}

function resetForm(): void {
  form.name = ''
  form.description = ''
  form.engineType = types.value[0]?.type ?? ''
  form.status = 'active'
  form.isDefault = false
  form.connection = {}
  form.index = {}
  dialogTestResult.value = null
}

function openCreate(): void {
  editingId.value = ''
  resetForm()
  onEngineTypeChange()
  dialogVisible.value = true
}

function openEdit(entity: VectorStoreEntity): void {
  editingId.value = entity.id
  form.name = entity.name
  // ✅ `VectorStoreEntityVO` 现在**有** description 出参了（后端已补）→ 直接回填。
  // ⚠️ **不能留空**：后端 update 是**直接赋值**（`setDescription(req.getDescription())`，
  //    没有 COALESCE），提交 null 会把已有的说明**清空** —— 改个别的字段也会丢说明。
  form.description = descriptionOf(entity)
  form.engineType = entity.engineType ?? ''
  form.status = 'active'
  form.isDefault = false
  dialogTestResult.value = null

  // 敏感字段（掩码）不回填 —— 留空即「不改动」，避免把掩码当明文再存一遍
  const sensitive = new Set(
    connectionFields.value.filter((field) => field.sensitive).map((field) => field.name),
  )
  const connection: Record<string, FieldValue> = {}
  for (const [key, value] of Object.entries(entity.connectionConfig ?? {})) {
    if (sensitive.has(key)) continue
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      connection[key] = value
    }
  }
  form.connection = connection

  const index: Record<string, FieldValue> = {}
  for (const [key, value] of Object.entries(entity.indexConfig ?? {})) {
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      index[key] = value
    }
  }
  form.index = index

  dialogVisible.value = true
}

/** 组请求体：`config` 必须是 `{ engineType, connectionConfig }` */
function buildPayload(): {
  name: string
  description: string | null
  status: string
  isDefault: boolean
  config: EngineConfigMap
  indexConfig: EngineConfigMap
} {
  return {
    name: form.name.trim(),
    description: form.description.trim() || null,
    status: form.status.trim() || 'active',
    isDefault: form.isDefault,
    config: {
      engineType: form.engineType,
      connectionConfig: { ...form.connection },
    },
    indexConfig: { ...form.index },
  }
}

async function onSubmit(): Promise<void> {
  if (!form.name.trim()) {
    error.value = '名称不能为空'
    return
  }
  saving.value = true
  error.value = ''
  try {
    const payload = buildPayload()
    if (editingId.value) {
      await updateVectorStore({ id: editingId.value, ...payload })
    } else {
      await createVectorStore(payload)
    }
    dialogVisible.value = false
    await reload()
  } catch (err) {
    error.value = toMessage(err, '保存失败')
  } finally {
    saving.value = false
  }
}

async function onDelete(entity: VectorStoreEntity): Promise<void> {
  rowBusy.value = `delete:${entity.id}`
  error.value = ''
  try {
    await deleteVectorStore(entity.id)
    await reload()
  } catch (err) {
    error.value = toMessage(err, '删除失败')
  } finally {
    rowBusy.value = ''
  }
}

/** 用已存实体测：把嵌套的 connectionConfig 里的地址拍平到顶层 */
async function onTestRow(entity: VectorStoreEntity): Promise<void> {
  rowBusy.value = `test:${entity.id}`
  error.value = ''
  try {
    testResult.value = await testVectorStore({
      id: entity.id,
      category: 'vectorstore',
      engineType: entity.engineType ?? undefined,
      config: buildProbeConfig(probeUrlOf(entity.connectionConfig)),
    })
  } catch (err) {
    testResult.value = null
    error.value = toMessage(err, '连通性测试失败')
  } finally {
    rowBusy.value = ''
  }
}

/** 用弹窗里的草稿测（不落库） */
async function onTestDraft(): Promise<void> {
  dialogTesting.value = true
  try {
    dialogTestResult.value = await testVectorStore({
      category: 'vectorstore',
      engineType: form.engineType || undefined,
      config: buildProbeConfig(probeUrlOf(form.connection)),
    })
  } catch (err) {
    dialogTestResult.value = null
    error.value = toMessage(err, '连通性测试失败')
  } finally {
    dialogTesting.value = false
  }
}

async function reload(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const [typeList, entityList] = await Promise.all([listVectorStoreTypes(), listVectorStores()])
    types.value = typeList
    entities.value = entityList
  } catch (err) {
    types.value = []
    entities.value = []
    error.value = toMessage(err, '向量库清单加载失败')
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void reload()
})
</script>

<style lang="less" scoped>
.vs-header-actions {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
}

.vs-test-result {
  margin-bottom: var(--app-space-4);
}

.vs-field-group {
  margin: var(--app-space-4) 0 var(--app-space-2);
  padding-top: var(--app-space-3);
  border-top: 1px solid var(--td-component-stroke);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-md);
  font-weight: 600;
}

.vs-field {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-2);
  margin-bottom: var(--app-space-4);

  &--inline {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }

  &__label {
    color: var(--td-text-color-primary);
    font-size: var(--app-text-md);
    font-weight: 500;
  }
}

.vs-field-hint {
  margin: 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
}

.vs-dialog-test {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--app-space-2);
  margin-top: var(--app-space-4);
  padding-top: var(--app-space-4);
  border-top: 1px solid var(--td-component-stroke);

  &__result {
    margin: 0;
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-md);
    word-break: break-all;
  }
}
</style>
