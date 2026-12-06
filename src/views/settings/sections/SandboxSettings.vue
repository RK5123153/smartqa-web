<template>
  <div class="settings-section">
    <div class="section-header">
      <div class="section-header__top">
        <div>
          <h2>沙箱</h2>
          <p class="section-description">
            配置清单来自 <code>POST /api/v13/engine/sandbox/config/list</code>。
            <strong>当前没有沙箱运行时</strong>：探活恒返回 <code>ok=false</code>、模板清单恒空、
            库存恒 <code>unverifiable=true</code> —— 这些都是后端如实给出的结果，原样展示。
          </p>
        </div>
        <div class="sb-header-actions">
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

    <!-- ============ 探活结果（原样展示） ============ -->
    <div v-if="checkResult" class="sb-result">
      <t-alert :theme="checkResult.ok ? 'success' : 'warning'" :message="checkResultText" />
      <div class="sb-result__detail">
        <span>provider：{{ checkResult.provider ?? '（后端未给出）' }}</span>
        <span>checks：{{ checkResult.checks.length }} 项</span>
        <span>capabilities：{{ Object.keys(checkResult.capabilities ?? {}).length }} 项</span>
      </div>
    </div>

    <!-- ============ 库存（原样展示） ============ -->
    <div v-if="inventory" class="sb-result">
      <t-alert :theme="inventory.unverifiable ? 'warning' : 'success'" :message="inventoryText" />
    </div>

    <!-- ============ 模板查询（原样展示） ============ -->
    <div v-if="templateResult" class="sb-result">
      <t-alert
        :theme="templateResult.provisioned ? 'success' : 'warning'"
        :message="templateResultText"
      />
    </div>

    <t-loading :loading="loading" size="small">
      <div v-if="configs.length === 0 && !error" class="section-empty">
        <EmptyState
          compact
          icon="code"
          title="还没有沙箱配置"
          description="点右上角「新建」加一条配置；配置体是自由 JSON，由后端原样存取。"
        />
      </div>

      <div v-else class="resource-list">
        <div v-for="config in configs" :key="config.id" class="resource-row">
          <div class="resource-row__main">
            <div class="resource-row__title">
              <span>{{ config.name }}</span>
              <t-tag theme="primary" variant="light" size="small">
                {{ config.sandboxType || '未指定类型' }}
              </t-tag>
            </div>
            <p class="resource-row__desc">
              {{ config.description || '暂无说明' }}
              <template v-if="config.updatedAt"> · 更新于 {{ config.updatedAt }}</template>
            </p>
          </div>
          <div class="resource-row__meta">{{ formatConfigSummary(config.config) }}</div>
          <div class="resource-row__actions">
            <t-button
              variant="text"
              theme="default"
              size="small"
              :loading="rowBusy === `check:${config.id}`"
              @click="onCheckRow(config)"
            >
              探活
            </t-button>
            <t-button
              variant="text"
              theme="default"
              size="small"
              :loading="rowBusy === `inventory:${config.id}`"
              @click="onInventory(config)"
            >
              查库存
            </t-button>
            <t-button
              variant="text"
              theme="default"
              size="small"
              :loading="rowBusy === `template:${config.id}`"
              @click="onTemplate(config)"
            >
              查模板
            </t-button>
            <t-button variant="text" theme="default" size="small" @click="openEdit(config)">
              编辑
            </t-button>
            <t-popconfirm
              theme="warning"
              attach="body"
              placement="top-right"
              :content="`确定删除沙箱配置「${config.name}」吗？`"
              :confirm-btn="{ content: '删除', theme: 'danger' }"
              :cancel-btn="{ content: '取消' }"
              @confirm="onDelete(config)"
            >
              <t-button
                variant="text"
                theme="danger"
                size="small"
                :loading="rowBusy === `delete:${config.id}`"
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
      :header="editingId ? '编辑沙箱配置' : '新建沙箱配置'"
      :confirm-btn="{ content: editingId ? '保存' : '创建', theme: 'primary', loading: saving }"
      cancel-btn="取消"
      :close-on-esc="true"
      :close-on-overlay-click="false"
      @confirm="onSubmit"
      @close="dialogVisible = false"
    >
      <div class="sb-field">
        <label class="sb-field__label">名称（必填）</label>
        <t-input v-model="form.name" placeholder="例如：默认 Python 沙箱" />
      </div>

      <div class="sb-field">
        <label class="sb-field__label">说明</label>
        <t-textarea
          v-model="form.description"
          placeholder="选填"
          :autosize="{ minRows: 2, maxRows: 4 }"
        />
      </div>

      <div class="sb-field">
        <label class="sb-field__label">sandboxType</label>
        <t-input v-model="form.sandboxType" placeholder="例如 docker" clearable />
        <p class="sb-field-hint">
          修改接口不单独落库这个字段，提交时会自动写进 <code>config.sandboxType</code> 以免丢失。
        </p>
      </div>

      <div class="sb-field">
        <label class="sb-field__label">config（JSON 对象）</label>
        <t-textarea
          v-model="form.configText"
          class="sb-config-text"
          placeholder='例如 { "image": "python:3.12", "timeoutSeconds": 300 }'
          :autosize="{ minRows: 5, maxRows: 14 }"
        />
        <p class="sb-field-hint">
          留空按空对象提交；必须是 JSON <strong>对象</strong>，数组或标量会被后端拒。
        </p>
      </div>

      <div class="sb-dialog-test">
        <t-button variant="outline" size="small" :loading="dialogTesting" @click="onCheckDraft">
          <template #icon><t-icon name="link" size="16px" /></template>
          用当前草稿探活
        </t-button>
        <p v-if="dialogCheckResult" class="sb-dialog-test__result">
          {{ formatCheckResult(dialogCheckResult) }}
        </p>
      </div>
    </t-dialog>
  </div>
</template>

<script setup lang="ts">
/**
 * 沙箱分区 —— `/v13/engine/sandbox/**`
 * ---------------------------------------------------------------
 * 端点：
 *   POST /v13/engine/sandbox/config/list      配置清单（`{ sandboxConfigs: [] }`）
 *   POST /v13/engine/sandbox/config/create    新建
 *   POST /v13/engine/sandbox/config/update    修改（只写 name / description / config）
 *   POST /v13/engine/sandbox/config/delete    删除
 *   GET  /v13/engine/sandbox/config/inventory 库存（当前恒 unverifiable=true）
 *   POST /v13/engine/sandbox/check            探活（当前恒 ok=false）
 *   POST /v13/engine/sandbox/template/query   模板查询（当前恒空清单）
 *
 * ⚠️ 关键口径：
 *   - smartqa 现在**没有**沙箱运行时，所以探活 / 模板 / 库存都是「如实说没有」，
 *     前端不要把 `sandboxCount: 0` 解读成「沙箱都被清了」；
 *   - `update` 不单独落 `sandboxType`，要保留就得自己塞进 `config.sandboxType`
 *     （出参会用 `name` 兜底，所以不塞也不会报错，但会丢类型）。
 */
import { computed, onMounted, reactive, ref } from 'vue'
import EmptyState from '@/components/EmptyState.vue'
import {
  checkSandbox,
  createSandboxConfig,
  deleteSandboxConfig,
  getSandboxInventory,
  listSandboxConfigs,
  querySandboxTemplates,
  updateSandboxConfig,
} from '@/api/engine'
import type {
  EngineConfigMap,
  SandboxCheckResult,
  SandboxConfigRecord,
  SandboxInventory,
  SandboxTemplateQueryResult,
} from '@/types/engine'

const configs = ref<SandboxConfigRecord[]>([])
const loading = ref(false)
const error = ref('')

/** 正在忙的行：`check:<id>` / `inventory:<id>` / `template:<id>` / `delete:<id>` */
const rowBusy = ref('')

const checkResult = ref<SandboxCheckResult | null>(null)
const dialogCheckResult = ref<SandboxCheckResult | null>(null)
const dialogTesting = ref(false)
const inventory = ref<SandboxInventory | null>(null)
const templateResult = ref<SandboxTemplateQueryResult | null>(null)

const dialogVisible = ref(false)
const saving = ref(false)
const editingId = ref('')

const form = reactive({
  name: '',
  description: '',
  sandboxType: '',
  /** config 用文本编辑，提交时解析成对象 */
  configText: '',
})

const checkResultText = computed(() =>
  checkResult.value ? formatCheckResult(checkResult.value) : '',
)

const inventoryText = computed(() => {
  const value = inventory.value
  if (!value) return ''
  if (value.unverifiable) {
    return `后端如实告知「查不到」：没有沙箱运行时，库存不可核实（sandboxCount=${value.sandboxCount}，userSandboxCount=${value.userSandboxCount}）。不要把这个 0 当成「沙箱都被清了」。`
  }
  return `沙箱数：${value.sandboxCount}，用户沙箱数：${value.userSandboxCount}`
})

const templateResultText = computed(() => {
  const value = templateResult.value
  if (!value) return ''
  const templates = Array.isArray(value.templates) ? value.templates : []
  if (!value.provisioned) {
    return `后端未配置沙箱运行时（provisioned=false），模板清单为空（${templates.length} 项）。`
  }
  return `模板 ${templates.length} 项`
})

/** 探活结果文案：后端给的原样拼出来 */
function formatCheckResult(result: SandboxCheckResult): string {
  const parts = [`ok=${result.ok}`]
  if (result.provider) parts.push(`provider=${result.provider}`)
  parts.push(`checks=${Array.isArray(result.checks) ? result.checks.length : 0} 项`)
  parts.push(
    `capabilities=${Object.keys((result.capabilities as EngineConfigMap) ?? {}).length} 项`,
  )
  return parts.join(' · ')
}

/** config 是自由 JSON，只做摘要展示 */
function formatConfigSummary(config: EngineConfigMap | null | undefined): string {
  const entries = Object.entries(config ?? {})
  if (entries.length === 0) return '（空配置）'
  return entries.map(([key, value]) => `${key}=${String(value)}`).join('  ')
}

function toMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback
}

function resetForm(): void {
  form.name = ''
  form.description = ''
  form.sandboxType = ''
  form.configText = ''
  dialogCheckResult.value = null
}

function openCreate(): void {
  editingId.value = ''
  resetForm()
  dialogVisible.value = true
}

function openEdit(config: SandboxConfigRecord): void {
  editingId.value = config.id
  form.name = config.name
  form.description = config.description ?? ''
  form.sandboxType = config.sandboxType ?? ''
  form.configText = Object.keys(config.config ?? {}).length > 0
    ? JSON.stringify(config.config, null, 2)
    : ''
  dialogCheckResult.value = null
  dialogVisible.value = true
}

/**
 * 解析 config 文本。
 *
 * @returns 解析成功返回对象；失败返回 null 并把原因写进 error
 */
function parseConfigText(): EngineConfigMap | null {
  const text = form.configText.trim()
  if (!text) return {}
  try {
    const parsed: unknown = JSON.parse(text)
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      error.value = 'config 必须是 JSON 对象（不能是数组或标量）'
      return null
    }
    return parsed as EngineConfigMap
  } catch {
    error.value = 'config 不是合法的 JSON'
    return null
  }
}

async function onSubmit(): Promise<void> {
  if (!form.name.trim()) {
    error.value = '名称不能为空'
    return
  }
  const config = parseConfigText()
  if (config === null) return

  saving.value = true
  error.value = ''
  try {
    const sandboxType = form.sandboxType.trim()
    // sandboxType 写进 config，修改接口才不会丢
    const body: EngineConfigMap = { ...config }
    if (sandboxType) body.sandboxType = sandboxType

    if (editingId.value) {
      await updateSandboxConfig({
        id: editingId.value,
        name: form.name.trim(),
        description: form.description.trim() || null,
        config: body,
      })
    } else {
      await createSandboxConfig({
        name: form.name.trim(),
        description: form.description.trim() || null,
        sandboxType: sandboxType || null,
        config: body,
      })
    }
    dialogVisible.value = false
    await reload()
  } catch (err) {
    error.value = toMessage(err, '保存失败')
  } finally {
    saving.value = false
  }
}

async function onDelete(config: SandboxConfigRecord): Promise<void> {
  rowBusy.value = `delete:${config.id}`
  error.value = ''
  try {
    await deleteSandboxConfig(config.id)
    await reload()
  } catch (err) {
    error.value = toMessage(err, '删除失败')
  } finally {
    rowBusy.value = ''
  }
}

async function onCheckRow(config: SandboxConfigRecord): Promise<void> {
  rowBusy.value = `check:${config.id}`
  error.value = ''
  try {
    checkResult.value = await checkSandbox({ configId: config.id })
  } catch (err) {
    checkResult.value = null
    error.value = toMessage(err, '沙箱探活失败')
  } finally {
    rowBusy.value = ''
  }
}

async function onInventory(config: SandboxConfigRecord): Promise<void> {
  rowBusy.value = `inventory:${config.id}`
  error.value = ''
  try {
    inventory.value = await getSandboxInventory(config.id)
  } catch (err) {
    inventory.value = null
    error.value = toMessage(err, '查询库存失败')
  } finally {
    rowBusy.value = ''
  }
}

async function onTemplate(config: SandboxConfigRecord): Promise<void> {
  rowBusy.value = `template:${config.id}`
  error.value = ''
  try {
    templateResult.value = await querySandboxTemplates({ configId: config.id })
  } catch (err) {
    templateResult.value = null
    error.value = toMessage(err, '查询模板失败')
  } finally {
    rowBusy.value = ''
  }
}

/** 用弹窗里的草稿探活（不落库） */
async function onCheckDraft(): Promise<void> {
  const config = parseConfigText()
  if (config === null) return
  dialogTesting.value = true
  try {
    dialogCheckResult.value = await checkSandbox({ config })
  } catch (err) {
    dialogCheckResult.value = null
    error.value = toMessage(err, '沙箱探活失败')
  } finally {
    dialogTesting.value = false
  }
}

async function reload(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    configs.value = await listSandboxConfigs()
  } catch (err) {
    configs.value = []
    error.value = toMessage(err, '沙箱配置清单加载失败')
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void reload()
})
</script>

<style lang="less" scoped>
.sb-header-actions {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
}

.sb-result {
  margin-bottom: var(--app-space-4);

  &__detail {
    display: flex;
    flex-wrap: wrap;
    gap: var(--app-space-3);
    margin-top: var(--app-space-2);
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-md);
  }
}

.sb-field {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-2);
  margin-bottom: var(--app-space-4);

  &__label {
    color: var(--td-text-color-primary);
    font-size: var(--app-text-md);
    font-weight: 500;
  }
}

.sb-field-hint {
  margin: 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
}

.sb-config-text {
  font-family: var(--td-font-family-mono);
}

.sb-dialog-test {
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
