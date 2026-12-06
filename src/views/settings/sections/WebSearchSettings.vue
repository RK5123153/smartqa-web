<template>
  <div class="settings-section">
    <div class="section-header">
      <div class="section-header__top">
        <div>
          <h2>联网搜索</h2>
          <p class="section-description">
            供应商类型来自 <code>GET /api/v13/engine/web-search/types</code>（表单字段由后端下发），
            清单来自 <code>POST /api/v13/engine/web-search/list</code>。
            <strong>凭据出参只有 <code>{ configured, masked }</code>，明文永不回下发</strong>。
          </p>
        </div>
        <div class="ws-header-actions">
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
    <div v-if="testResult" class="ws-test-result">
      <t-alert :theme="testResult.ok ? 'success' : 'warning'" :message="testResultText" />
    </div>

    <t-loading :loading="loading" size="small">
      <div v-if="providers.length === 0 && !error" class="section-empty">
        <EmptyState
          compact
          icon="search"
          title="还没有配置联网搜索供应商"
          description="点右上角「新建」，选一个供应商（Brave / Bing / Google / Tavily / SearXNG …）填参数。"
        />
      </div>

      <div v-else class="resource-list">
        <div v-for="provider in providers" :key="provider.id" class="resource-row">
          <div class="resource-row__main">
            <div class="resource-row__title">
              <span>{{ provider.name }}</span>
              <t-tag theme="primary" variant="light" size="small">
                {{ typeNameOf(provider.provider) }}
              </t-tag>
              <t-tag v-if="provider.isDefault" theme="success" variant="light" size="small">默认</t-tag>
              <t-tag
                :theme="apiKeyConfigured(provider) ? 'success' : 'warning'"
                variant="light"
                size="small"
              >
                API Key {{ apiKeyConfigured(provider) ? '已配置' : '未配置' }}
              </t-tag>
            </div>
            <p class="resource-row__desc">
              {{ provider.description || '暂无说明' }}
              <template v-if="maskedOf(provider)"> · 掩码：{{ maskedOf(provider) }}</template>
            </p>
          </div>
          <div class="resource-row__meta">{{ formatParams(provider.parameters) }}</div>
          <div class="resource-row__actions">
            <t-button
              variant="text"
              theme="default"
              size="small"
              :loading="rowBusy === `test:${provider.id}`"
              @click="onTestRow(provider)"
            >
              测试
            </t-button>
            <t-button
              variant="text"
              theme="default"
              size="small"
              :disabled="provider.isDefault === true"
              :loading="rowBusy === `default:${provider.id}`"
              @click="onSetDefault(provider)"
            >
              设为默认
            </t-button>
            <t-button variant="text" theme="default" size="small" @click="openPatch(provider)">
              改展示属性
            </t-button>
            <t-button variant="text" theme="default" size="small" @click="openEdit(provider)">
              编辑
            </t-button>
            <t-popconfirm
              theme="warning"
              attach="body"
              placement="top-right"
              :content="`确定删除供应商「${provider.name}」吗？`"
              :confirm-btn="{ content: '删除', theme: 'danger' }"
              :cancel-btn="{ content: '取消' }"
              @confirm="onDelete(provider)"
            >
              <t-button
                variant="text"
                theme="danger"
                size="small"
                :loading="rowBusy === `delete:${provider.id}`"
              >
                删除
              </t-button>
            </t-popconfirm>
          </div>
        </div>
      </div>
    </t-loading>

    <!-- ============ 新建 / 编辑（改全部） ============ -->
    <t-dialog
      :visible="dialogVisible"
      :header="editingId ? '编辑供应商' : '新建供应商'"
      :confirm-btn="{ content: editingId ? '保存' : '创建', theme: 'primary', loading: saving }"
      cancel-btn="取消"
      :close-on-esc="true"
      :close-on-overlay-click="false"
      @confirm="onSubmit"
      @close="dialogVisible = false"
    >
      <div class="ws-field">
        <label class="ws-field__label">名称（必填）</label>
        <t-input v-model="formName" placeholder="例如：主搜索" />
      </div>

      <div class="ws-field">
        <label class="ws-field__label">供应商类型</label>
        <t-select
          v-model="formProvider"
          :options="typeOptions"
          placeholder="选一个供应商类型"
          :disabled="Boolean(editingId)"
          @change="onProviderChange"
        />
        <p v-if="currentType?.description" class="ws-type-desc">
          {{ currentType.description }}
          <template v-if="currentType.docsUrl">
            <br />
            <a :href="currentType.docsUrl" target="_blank" rel="noopener noreferrer">
              {{ currentType.docsUrl }}
            </a>
          </template>
        </p>
      </div>

      <div class="ws-field">
        <label class="ws-field__label">说明</label>
        <t-textarea
          v-model="formDescription"
          placeholder="选填"
          :autosize="{ minRows: 2, maxRows: 4 }"
        />
      </div>

      <div class="ws-field ws-field--inline">
        <label class="ws-field__label">设为默认</label>
        <t-switch v-model="formIsDefault" />
      </div>

      <div class="ws-field-group">参数（按类型元数据渲染）</div>

      <div v-if="showApiKey" class="ws-field">
        <label class="ws-field__label">{{ apiKeyLabel }}</label>
        <t-input
          v-model="formApiKey"
          type="password"
          :placeholder="editingId ? '留空即不改动已有密钥' : '写入后永不回显明文'"
          clearable
          aria-label="apiKey"
        />
        <p class="ws-field-hint">
          走独立凭据表加密存储；出参只有 <code>{ configured, masked }</code>。
        </p>
      </div>

      <div v-if="currentType?.requiresEngineId" class="ws-field">
        <label class="ws-field__label">engineId（必填）</label>
        <t-input v-model="formEngineId" placeholder="搜索引擎 ID" clearable />
      </div>

      <div v-if="currentType?.requiresBaseUrl" class="ws-field">
        <label class="ws-field__label">baseUrl（必填）</label>
        <t-input v-model="formBaseUrl" placeholder="例如 http://127.0.0.1:8080" clearable />
        <p class="ws-field-hint">连通性测试探的就是它。</p>
      </div>

      <div v-if="currentType?.supportsProxy" class="ws-field">
        <label class="ws-field__label">proxy</label>
        <t-input v-model="formProxy" placeholder="选填" clearable aria-label="proxy" />
      </div>

      <div class="ws-dialog-test">
        <t-button variant="outline" size="small" :loading="dialogTesting" @click="onTestDraft">
          <template #icon><t-icon name="link" size="16px" /></template>
          用当前草稿测连通性
        </t-button>
        <p v-if="dialogTestResult" class="ws-dialog-test__result">
          {{ formatTestResult(dialogTestResult) }}
        </p>
      </div>
    </t-dialog>

    <!-- ============ 只改展示属性（patch） ============ -->
    <t-dialog
      :visible="patchVisible"
      header="只改展示属性"
      :confirm-btn="{ content: '保存', theme: 'primary', loading: patching }"
      cancel-btn="取消"
      :close-on-esc="true"
      :close-on-overlay-click="false"
      @confirm="onPatchSubmit"
      @close="patchVisible = false"
    >
      <t-alert
        class="ws-patch-note"
        theme="info"
        message="patch 只改名字 / 说明 / 是否默认，不碰 parameters（密钥与连接参数）。要改参数请用「编辑」。"
      />
      <div class="ws-field">
        <label class="ws-field__label">名称</label>
        <t-input v-model="patchName" placeholder="留空即不改动" clearable aria-label="名称" />
      </div>
      <div class="ws-field">
        <label class="ws-field__label">说明</label>
        <t-textarea
          v-model="patchDescription"
          placeholder="留空即不改动"
          :autosize="{ minRows: 2, maxRows: 4 }"
        />
      </div>
      <div class="ws-field ws-field--inline">
        <label class="ws-field__label">设为默认</label>
        <t-switch v-model="patchIsDefault" />
      </div>
    </t-dialog>
  </div>
</template>

<script setup lang="ts">
/**
 * 联网搜索分区 —— `/v13/engine/web-search/**`
 * ---------------------------------------------------------------
 * 端点：
 *   GET  /v13/engine/web-search/types   类型元数据（决定要填哪些参数）
 *   POST /v13/engine/web-search/list     供应商清单
 *   POST /v13/engine/web-search/create   新建
 *   POST /v13/engine/web-search/update   修改（改全部，含 parameters）
 *   POST /v13/engine/web-search/patch    **只改展示属性**（名字 / 说明 / 是否默认）
 *   POST /v13/engine/web-search/delete   删除
 *   POST /v13/engine/web-search/test     连通性测试
 *
 * ⚠️ 三个必须知道的口径：
 *   1. API Key 走 `parameters.apiKey`，后端落库前挪进凭据表 —— 出参
 *      `credentials.apiKey` 只有 `{ configured, masked }`，`parameters.apiKey` 是掩码串；
 *   2. `patch` 与 `update` 是两回事：patch 不碰 `parameters`，未传字段走 COALESCE 不改动；
 *   3. `test` 只从 `config` 顶层找 endpoint/baseUrl/url，而参数存在 `parameters` 里，
 *      所以这里用 `buildProbeConfig` 把 baseUrl 拍平再发（没有 baseUrl 的供应商会得到
 *      后端原文「没填地址，测不了」，原样展示）。
 */
import { computed, onMounted, ref } from 'vue'
import EmptyState from '@/components/EmptyState.vue'
import {
  buildProbeConfig,
  createWebSearchProvider,
  deleteWebSearchProvider,
  listWebSearchProviders,
  listWebSearchTypes,
  patchWebSearchProvider,
  pickProbeUrl,
  testWebSearchProvider,
  updateWebSearchProvider,
} from '@/api/engine'
import type {
  EngineConfigMap,
  EngineTestResult,
  WebSearchProvider,
  WebSearchProviderTypeInfo,
} from '@/types/engine'

const types = ref<WebSearchProviderTypeInfo[]>([])
const providers = ref<WebSearchProvider[]>([])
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

/* ---------------- 新建 / 编辑表单 ---------------- */
const formName = ref('')
const formProvider = ref('')
const formDescription = ref('')
const formIsDefault = ref(false)
const formApiKey = ref('')
const formEngineId = ref('')
const formBaseUrl = ref('')
const formProxy = ref('')
/** 编辑时保留「表单里没有的」其它参数，避免 update 整体替换时把它们丢掉 */
const extraParams = ref<EngineConfigMap>({})

/* ---------------- patch 表单（只改展示属性） ---------------- */
const patchVisible = ref(false)
const patching = ref(false)
const patchTargetId = ref('')
const patchName = ref('')
const patchDescription = ref('')
const patchIsDefault = ref(false)

const currentType = computed(() => types.value.find((item) => item.id === formProvider.value) ?? null)
const typeOptions = computed(() =>
  types.value.map((item) => ({ label: item.name || item.id, value: item.id })),
)

/** 必填 API Key 的类型必须渲染输入框；「可选」的类型也渲染（选填） */
const showApiKey = computed(
  () => Boolean(currentType.value?.requiresApiKey || currentType.value?.supportsOptionalApiKey),
)
const apiKeyLabel = computed(() =>
  currentType.value?.requiresApiKey ? 'apiKey（必填）' : 'apiKey（选填）',
)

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

function typeNameOf(provider: string | null): string {
  if (!provider) return '未知类型'
  return types.value.find((item) => item.id === provider)?.name ?? provider
}

/** 凭据只给 configured —— 这是前端唯一能判断「配没配」的依据 */
function apiKeyConfigured(provider: WebSearchProvider): boolean {
  return provider.credentials?.apiKey?.configured === true
}

function maskedOf(provider: WebSearchProvider): string | null {
  return provider.credentials?.apiKey?.masked ?? null
}

/** 参数里的密钥本来就是掩码，原样列出 */
function formatParams(parameters: EngineConfigMap | null | undefined): string {
  const entries = Object.entries(parameters ?? {})
  if (entries.length === 0) return '（无参数）'
  return entries.map(([key, value]) => `${key}=${String(value)}`).join('  ')
}

function toMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback
}

function resetForm(): void {
  formName.value = ''
  formProvider.value = types.value[0]?.id ?? ''
  formDescription.value = ''
  formIsDefault.value = false
  formApiKey.value = ''
  formEngineId.value = ''
  formBaseUrl.value = ''
  formProxy.value = ''
  extraParams.value = {}
  dialogTestResult.value = null
}

function openCreate(): void {
  editingId.value = ''
  resetForm()
  dialogVisible.value = true
}

function openEdit(provider: WebSearchProvider): void {
  editingId.value = provider.id
  formName.value = provider.name
  formProvider.value = provider.provider ?? ''
  formDescription.value = provider.description ?? ''
  formIsDefault.value = provider.isDefault === true
  formApiKey.value = ''
  const params = provider.parameters ?? {}
  formEngineId.value = typeof params.engineId === 'string' ? params.engineId : ''
  formBaseUrl.value = typeof params.baseUrl === 'string' ? params.baseUrl : ''
  formProxy.value = typeof params.proxy === 'string' ? params.proxy : ''
  // 表单里没有的其它参数原样保留（apiKey 是掩码，剔除掉：留空即不改动）
  const rest: EngineConfigMap = {}
  for (const [key, value] of Object.entries(params)) {
    if (key === 'apiKey' || key === 'engineId' || key === 'baseUrl' || key === 'proxy') continue
    rest[key] = value
  }
  extraParams.value = rest
  dialogTestResult.value = null
  dialogVisible.value = true
}

function onProviderChange(): void {
  // 换类型后旧类型的参数不再适用，清掉（密钥本来也不回显）
  formApiKey.value = ''
  formEngineId.value = ''
  formBaseUrl.value = ''
  formProxy.value = ''
  extraParams.value = {}
  dialogTestResult.value = null
}

/** 组 parameters：表单字段 + 保留的其它参数；apiKey 留空就不带（= 不改动） */
function buildParameters(): EngineConfigMap {
  const params: EngineConfigMap = { ...extraParams.value }
  if (formApiKey.value.trim()) params.apiKey = formApiKey.value.trim()
  if (formEngineId.value.trim()) params.engineId = formEngineId.value.trim()
  if (formBaseUrl.value.trim()) params.baseUrl = formBaseUrl.value.trim()
  if (formProxy.value.trim()) params.proxy = formProxy.value.trim()
  return params
}

async function onSubmit(): Promise<void> {
  if (!formName.value.trim()) {
    error.value = '名称不能为空'
    return
  }
  saving.value = true
  error.value = ''
  try {
    const payload = {
      name: formName.value.trim(),
      provider: formProvider.value,
      description: formDescription.value.trim() || null,
      parameters: buildParameters(),
      isDefault: formIsDefault.value,
    }
    if (editingId.value) {
      await updateWebSearchProvider({ id: editingId.value, ...payload })
    } else {
      await createWebSearchProvider(payload)
    }
    dialogVisible.value = false
    await reload()
  } catch (err) {
    error.value = toMessage(err, '保存失败')
  } finally {
    saving.value = false
  }
}

/* ---------------- patch：只改展示属性 ---------------- */

function openPatch(provider: WebSearchProvider): void {
  patchTargetId.value = provider.id
  patchName.value = provider.name
  patchDescription.value = provider.description ?? ''
  patchIsDefault.value = provider.isDefault === true
  patchVisible.value = true
}

async function onPatchSubmit(): Promise<void> {
  if (!patchTargetId.value) return
  patching.value = true
  error.value = ''
  try {
    await patchWebSearchProvider({
      id: patchTargetId.value,
      name: patchName.value.trim() || null,
      description: patchDescription.value.trim() || null,
      isDefault: patchIsDefault.value,
    })
    patchVisible.value = false
    await reload()
  } catch (err) {
    error.value = toMessage(err, '修改展示属性失败')
  } finally {
    patching.value = false
  }
}

/** 「设为默认」也走 patch —— 只改展示属性，不碰参数 */
async function onSetDefault(provider: WebSearchProvider): Promise<void> {
  rowBusy.value = `default:${provider.id}`
  error.value = ''
  try {
    await patchWebSearchProvider({ id: provider.id, isDefault: true })
    await reload()
  } catch (err) {
    error.value = toMessage(err, '设置默认失败')
  } finally {
    rowBusy.value = ''
  }
}

async function onDelete(provider: WebSearchProvider): Promise<void> {
  rowBusy.value = `delete:${provider.id}`
  error.value = ''
  try {
    await deleteWebSearchProvider(provider.id)
    await reload()
  } catch (err) {
    error.value = toMessage(err, '删除失败')
  } finally {
    rowBusy.value = ''
  }
}

/** 用已存供应商测：参数里的 baseUrl 要拍平到顶层 */
async function onTestRow(provider: WebSearchProvider): Promise<void> {
  rowBusy.value = `test:${provider.id}`
  error.value = ''
  try {
    testResult.value = await testWebSearchProvider({
      id: provider.id,
      category: 'websearch',
      config: buildProbeConfig(pickProbeUrl(provider.parameters, ['baseUrl', 'endpoint', 'url'])),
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
    dialogTestResult.value = await testWebSearchProvider({
      category: 'websearch',
      config: buildProbeConfig(formBaseUrl.value.trim() || null),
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
    const [typeList, providerList] = await Promise.all([
      listWebSearchTypes(),
      listWebSearchProviders(),
    ])
    types.value = typeList
    providers.value = providerList
  } catch (err) {
    types.value = []
    providers.value = []
    error.value = toMessage(err, '联网搜索供应商加载失败')
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void reload()
})
</script>

<style lang="less" scoped>
.ws-header-actions {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
}

.ws-test-result {
  margin-bottom: var(--app-space-4);
}

.ws-patch-note {
  margin-bottom: var(--app-space-4);
}

.ws-field-group {
  margin: var(--app-space-4) 0 var(--app-space-2);
  padding-top: var(--app-space-3);
  border-top: 1px solid var(--td-component-stroke);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-md);
  font-weight: 600;
}

.ws-field {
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

.ws-field-hint {
  margin: 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
}

.ws-type-desc {
  margin: 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-md);
  word-break: break-all;
}

.ws-dialog-test {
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
