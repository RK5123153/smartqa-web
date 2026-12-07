<template>
  <div class="settings-section">
    <div class="section-header">
      <div class="section-header__top">
        <div>
          <h2>存储后端</h2>
          <p class="section-description">
            类型来自 <code>GET /v1/engines/storage/types</code>，清单来自
            <code>POST /v1/engines/storage/list</code>。
            <strong>密钥出参只有掩码</strong>（<code>secretAccessKey</code> 走独立凭据表）。
          </p>
        </div>
        <div class="st-header-actions">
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

    <!-- 连通性测试结果：后端原文原样展示 -->
    <div v-if="testResult" class="st-test-result">
      <t-alert :theme="testResult.ok ? 'success' : 'warning'" :message="testResultText" />
    </div>

    <t-loading :loading="loading" size="small">
      <div v-if="backends.length === 0 && !error" class="section-empty">
        <EmptyState
          compact
          icon="cloud"
          title="还没有配置存储后端"
          description="点右上角「新建」，选一个类型（minio / aliyun-oss / tencent-cos / s3 / local）填连接信息。"
        />
      </div>

      <div v-else class="resource-list">
        <div v-for="backend in backends" :key="backend.id" class="resource-row">
          <div class="resource-row__main">
            <div class="resource-row__title">
              <span>{{ backend.name }}</span>
              <t-tag theme="primary" variant="light" size="small">
                {{ backend.provider || '未知类型' }}
              </t-tag>
              <t-tag v-if="backend.id === defaultId" theme="success" variant="light" size="small">
                默认
              </t-tag>
              <t-tag :theme="secretConfigured(backend) ? 'success' : 'warning'" variant="light" size="small">
                密钥{{ secretConfigured(backend) ? '已配置' : '未配置' }}
              </t-tag>
            </div>
            <p class="resource-row__desc">
              <template v-if="descriptionOf(backend)">{{ descriptionOf(backend) }}</template>
              <template v-if="backend.config.endpoint">地址：{{ backend.config.endpoint }}</template>
              <template v-else>（未填地址）</template>
              <template v-if="backend.config.bucketName"> · 桶：{{ backend.config.bucketName }}</template>
              <template v-if="backend.updatedAt"> · 更新于 {{ backend.updatedAt }}</template>
            </p>
          </div>
          <div class="resource-row__meta">{{ backend.status || '—' }}</div>
          <div class="resource-row__actions">
            <t-button
              variant="text"
              theme="default"
              size="small"
              :loading="rowBusy === `test:${backend.id}`"
              @click="onTestRow(backend)"
            >
              测试
            </t-button>
            <t-button
              variant="text"
              theme="default"
              size="small"
              :disabled="backend.id === defaultId"
              :loading="rowBusy === `default:${backend.id}`"
              @click="onSetDefault(backend)"
            >
              设为默认
            </t-button>
            <t-button variant="text" theme="default" size="small" @click="openEdit(backend)">
              编辑
            </t-button>
            <t-popconfirm
              theme="warning"
              attach="body"
              placement="top-right"
              :content="`确定删除存储后端「${backend.name}」吗？`"
              :confirm-btn="{ content: '删除', theme: 'danger' }"
              :cancel-btn="{ content: '取消' }"
              @confirm="onDelete(backend)"
            >
              <t-button
                variant="text"
                theme="danger"
                size="small"
                :loading="rowBusy === `delete:${backend.id}`"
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
      :header="editingId ? '编辑存储后端' : '新建存储后端'"
      :confirm-btn="{ content: editingId ? '保存' : '创建', theme: 'primary', loading: saving }"
      cancel-btn="取消"
      :close-on-esc="true"
      :close-on-overlay-click="false"
      @confirm="onSubmit"
      @close="dialogVisible = false"
    >
      <t-alert
        v-if="editingId"
        class="st-dialog-note"
        theme="info"
        message="修改接口只搬运 7 个连接字段（mode / endpoint / region / accessKeyId / bucketName / pathPrefix / appId），其余字段后端做深合并 —— useSsl、forcePathStyle、临时桶和密钥都会原样保留，不会被清空。"
      />

      <div class="st-field">
        <label class="st-field__label">名称（必填）</label>
        <t-input v-model="form.name" placeholder="例如：主对象存储" />
      </div>

      <div class="st-field">
        <label class="st-field__label">类型</label>
        <t-select
          v-model="form.provider"
          :options="typeOptions"
          placeholder="选一个类型"
          :disabled="Boolean(editingId)"
        />
      </div>

      <div class="st-field">
        <label class="st-field__label">说明</label>
        <t-textarea
          v-model="form.description"
          placeholder="选填"
          :autosize="{ minRows: 2, maxRows: 4 }"
        />
      </div>

      <div class="st-field">
        <label class="st-field__label">状态</label>
        <t-input v-model="form.status" placeholder="active" />
      </div>

      <div class="st-field st-field--inline">
        <label class="st-field__label">设为默认</label>
        <t-switch v-model="form.isDefault" />
      </div>

      <div class="st-field-group">连接配置</div>

      <div v-for="field in CONNECTION_FIELDS" :key="field.key" class="st-field">
        <label class="st-field__label">{{ field.label }}</label>
        <t-input
          v-model="form[field.key]"
          :placeholder="field.placeholder"
          clearable
          :aria-label="field.label"
        />
        <p class="st-field-hint">{{ field.hint }}</p>
      </div>

      <!-- 密钥与开关只在新建时可填：修改接口不搬运它们（深合并会原样保留） -->
      <template v-if="!editingId">
        <div class="st-field">
          <label class="st-field__label">secretAccessKey（密钥）</label>
          <t-input
            v-model="form.secretAccessKey"
            type="password"
            placeholder="写入后永不回显明文"
            clearable
            aria-label="secretAccessKey"
          />
          <p class="st-field-hint">
            走独立凭据表加密存储；出参只回掩码（如 <code>sup****123</code>）。
          </p>
        </div>

        <div class="st-field-group">高级开关（仅新建时可设置，编辑时保留原值）</div>

        <div class="st-field st-field--inline">
          <label class="st-field__label">useSsl</label>
          <t-switch v-model="form.useSsl" />
        </div>
        <div class="st-field st-field--inline">
          <label class="st-field__label">forcePathStyle</label>
          <t-switch v-model="form.forcePathStyle" />
        </div>
        <div class="st-field st-field--inline">
          <label class="st-field__label">useTempBucket</label>
          <t-switch v-model="form.useTempBucket" />
        </div>
        <div class="st-field">
          <label class="st-field__label">tempBucketName</label>
          <t-input v-model="form.tempBucketName" placeholder="选填" clearable />
        </div>
        <div class="st-field">
          <label class="st-field__label">tempRegion</label>
          <t-input v-model="form.tempRegion" placeholder="选填" clearable />
        </div>
      </template>

      <div class="st-dialog-test">
        <t-button variant="outline" size="small" :loading="dialogTesting" @click="onTestDraft">
          <template #icon><t-icon name="link" size="16px" /></template>
          用当前草稿测连通性
        </t-button>
        <p v-if="dialogTestResult" class="st-dialog-test__result">
          {{ formatTestResult(dialogTestResult) }}
        </p>
      </div>
    </t-dialog>
  </div>
</template>

<script setup lang="ts">
/**
 * 存储后端分区 —— `/v1/engines/storage/**`
 * ---------------------------------------------------------------
 * 端点：
 *   GET  /v1/engines/storage/types        支持的类型（裸字符串数组）
 *   POST /v1/engines/storage/list         清单 + defaultStorageBackendId
 *   POST /v1/engines/storage/create       新建（secretAccessKey 走凭据表）
 *   POST /v1/engines/storage/update       修改（**只搬运 7 个连接字段**）
 *   POST /v1/engines/storage/delete       删除
 *   POST /v1/engines/storage/set-default  设默认
 *   POST /v1/engines/storage/test         连通性测试
 *
 * ⚠️ 三个必须知道的口径：
 *   1. `StorageBackendVO` **没有** `isDefault` 字段 —— 默认后端只能从
 *      `defaultStorageBackendId` 认（没设默认时这个键整个不存在）；
 *   2. `secretAccessKey` 出参是凭据表里的掩码，`accessKeyId` 因为键名「看起来像密钥」
 *      也会被后端挪进凭据表并掩码 —— 两者都拿不到明文；
 *   3. ✅ `update` 的 `config` 现在是**深合并** —— 只搬运 7 个连接字段，
 *      但没传的字段（useSsl / forcePathStyle / 临时桶…）**原样保留，不会被清空**。
 *      （早前是整体替换，保存一次就把这些字段静默清成 null。）
 */
import { computed, onMounted, reactive, ref } from 'vue'
import EmptyState from '@/components/EmptyState.vue'
import {
  buildProbeConfig,
  createStorageBackend,
  deleteStorageBackend,
  listStorageBackends,
  listStorageTypes,
  setDefaultStorageBackend,
  testStorageBackend,
  updateStorageBackend,
} from '@/api/engine'
import type { EngineTestResult, StorageBackend, StorageBackendSaveReq } from '@/types/engine'

/** 修改接口真正会搬运的 7 个连接字段 */
const CONNECTION_FIELDS = [
  { key: 'mode', label: 'mode', hint: '后端原样存取。', placeholder: '例如 path' },
  { key: 'endpoint', label: 'endpoint', hint: '服务地址；连通性测试探的就是它。', placeholder: '例如 http://127.0.0.1:9000' },
  { key: 'region', label: 'region', hint: '后端原样存取。', placeholder: '例如 us-east-1' },
  { key: 'accessKeyId', label: 'accessKeyId', hint: '⚠️ 键名像密钥，后端会把它挪进凭据表，出参只回掩码。', placeholder: '选填' },
  { key: 'bucketName', label: 'bucketName', hint: '后端原样存取。', placeholder: '选填' },
  { key: 'pathPrefix', label: 'pathPrefix', hint: '后端原样存取。', placeholder: '选填' },
  { key: 'appId', label: 'appId', hint: '后端原样存取。', placeholder: '选填' },
] as const

type ConnectionFieldKey = (typeof CONNECTION_FIELDS)[number]['key']

const types = ref<string[]>([])
const backends = ref<StorageBackend[]>([])
const defaultId = ref('')
const loading = ref(false)
const error = ref('')

/** 正在忙的行：`test:<id>` / `default:<id>` / `delete:<id>` */
const rowBusy = ref('')

const testResult = ref<EngineTestResult | null>(null)
const dialogTestResult = ref<EngineTestResult | null>(null)
const dialogTesting = ref(false)

const dialogVisible = ref(false)
const saving = ref(false)
const editingId = ref('')

const form = reactive({
  name: '',
  provider: '',
  description: '',
  status: 'active',
  isDefault: false,
  mode: '',
  endpoint: '',
  region: '',
  accessKeyId: '',
  bucketName: '',
  pathPrefix: '',
  appId: '',
  secretAccessKey: '',
  useSsl: false,
  forcePathStyle: false,
  useTempBucket: false,
  tempBucketName: '',
  tempRegion: '',
})

const typeOptions = computed(() => types.value.map((value) => ({ label: value, value })))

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

/** 密钥有没有配：出参里 `secretAccessKey` 是掩码（配了）或 null（没配） */
function secretConfigured(backend: StorageBackend): boolean {
  const value = backend.config?.secretAccessKey
  return typeof value === 'string' && value.length > 0
}

/** 出参里的说明（后端 VO 已补出参，老数据可能是 null） */
function descriptionOf(backend: StorageBackend): string {
  return (backend as { description?: string | null }).description ?? ''
}

function toMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback
}

function resetForm(): void {
  form.name = ''
  form.provider = types.value[0] ?? ''
  form.description = ''
  form.status = 'active'
  form.isDefault = false
  form.mode = ''
  form.endpoint = ''
  form.region = ''
  form.accessKeyId = ''
  form.bucketName = ''
  form.pathPrefix = ''
  form.appId = ''
  form.secretAccessKey = ''
  form.useSsl = false
  form.forcePathStyle = false
  form.useTempBucket = false
  form.tempBucketName = ''
  form.tempRegion = ''
  dialogTestResult.value = null
}

function openCreate(): void {
  editingId.value = ''
  resetForm()
  dialogVisible.value = true
}

function openEdit(backend: StorageBackend): void {
  editingId.value = backend.id
  form.name = backend.name
  form.provider = backend.provider ?? ''
  // 说明现在有出参了，可以回填；留空提交 null 时后端走 COALESCE → 原有说明保持不变。
  form.description = descriptionOf(backend)
  form.status = backend.status ?? 'active'
  form.isDefault = backend.id === defaultId.value
  const config = backend.config ?? {}
  for (const field of CONNECTION_FIELDS) {
    const value = config[field.key as ConnectionFieldKey]
    form[field.key] = typeof value === 'string' ? value : ''
  }
  // 密钥与高级开关在修改接口里不落库，这里不回填（回填了也存不进去）
  form.secretAccessKey = ''
  form.useSsl = false
  form.forcePathStyle = false
  form.useTempBucket = false
  form.tempBucketName = ''
  form.tempRegion = ''
  dialogTestResult.value = null
  dialogVisible.value = true
}

/** 组请求体：新建带全量字段，修改只带后端会搬运的那 7 个 */
function buildPayload(): StorageBackendSaveReq {
  const base: StorageBackendSaveReq = {
    name: form.name.trim(),
    provider: form.provider,
    description: form.description.trim() || null,
    status: form.status.trim() || 'active',
    isDefault: form.isDefault,
    config: {
      mode: form.mode.trim() || null,
      endpoint: form.endpoint.trim() || null,
      region: form.region.trim() || null,
      accessKeyId: form.accessKeyId.trim() || null,
      bucketName: form.bucketName.trim() || null,
      pathPrefix: form.pathPrefix.trim() || null,
      appId: form.appId.trim() || null,
    },
  }
  if (editingId.value) {
    return { ...base, id: editingId.value }
  }
  return {
    ...base,
    config: {
      ...base.config,
      secretAccessKey: form.secretAccessKey.trim() || null,
      useSsl: form.useSsl,
      forcePathStyle: form.forcePathStyle,
      useTempBucket: form.useTempBucket,
      tempBucketName: form.tempBucketName.trim() || null,
      tempRegion: form.tempRegion.trim() || null,
    },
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
      await updateStorageBackend(payload)
    } else {
      await createStorageBackend(payload)
    }
    dialogVisible.value = false
    await reload()
  } catch (err) {
    error.value = toMessage(err, '保存失败')
  } finally {
    saving.value = false
  }
}

async function onDelete(backend: StorageBackend): Promise<void> {
  rowBusy.value = `delete:${backend.id}`
  error.value = ''
  try {
    await deleteStorageBackend(backend.id)
    await reload()
  } catch (err) {
    error.value = toMessage(err, '删除失败')
  } finally {
    rowBusy.value = ''
  }
}

async function onSetDefault(backend: StorageBackend): Promise<void> {
  rowBusy.value = `default:${backend.id}`
  error.value = ''
  try {
    await setDefaultStorageBackend(backend.id)
    await reload()
  } catch (err) {
    error.value = toMessage(err, '设置默认失败')
  } finally {
    rowBusy.value = ''
  }
}

/** 用已存后端测：实体存的是 `connection.endpoint`，要拍平到顶层 */
async function onTestRow(backend: StorageBackend): Promise<void> {
  rowBusy.value = `test:${backend.id}`
  error.value = ''
  try {
    testResult.value = await testStorageBackend({
      id: backend.id,
      category: 'storage',
      config: buildProbeConfig(backend.config?.endpoint),
    })
  } catch (err) {
    testResult.value = null
    error.value = toMessage(err, '连通性测试失败')
  } finally {
    rowBusy.value = ''
  }
}

async function onTestDraft(): Promise<void> {
  dialogTesting.value = true
  try {
    dialogTestResult.value = await testStorageBackend({
      category: 'storage',
      config: buildProbeConfig(form.endpoint),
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
    const [typeList, result] = await Promise.all([listStorageTypes(), listStorageBackends()])
    types.value = typeList
    backends.value = result.storageBackends
    defaultId.value = result.defaultStorageBackendId ?? ''
  } catch (err) {
    types.value = []
    backends.value = []
    defaultId.value = ''
    error.value = toMessage(err, '存储后端清单加载失败')
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void reload()
})
</script>

<style lang="less" scoped>
.st-header-actions {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
}

.st-test-result {
  margin-bottom: var(--app-space-4);
}

.st-dialog-note {
  margin-bottom: var(--app-space-4);
}

.st-field-group {
  margin: var(--app-space-4) 0 var(--app-space-2);
  padding-top: var(--app-space-3);
  border-top: 1px solid var(--td-component-stroke);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-md);
  font-weight: 600;
}

.st-field {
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

.st-field-hint {
  margin: 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
}

.st-dialog-test {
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
