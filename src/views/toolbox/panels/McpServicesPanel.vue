<template>
  <section class="toolbox-panel">
    <!-- 面板头 -->
    <div class="panel-head">
      <div class="panel-head__text">
        <h3>MCP 服务</h3>
        <p>
          来自 <code>POST /v13/toolbox/mcp-service/list</code>。
          凭据只回「已配置 / 未配置」，明文永不回下发。
        </p>
      </div>
      <div class="panel-head__actions">
        <t-button variant="outline" size="small" :loading="loading" @click="reload">
          <template #icon><t-icon name="refresh" size="16px" /></template>
          刷新
        </t-button>
        <t-button theme="primary" size="small" @click="openEditor('create', null)">
          <template #icon><t-icon name="add" size="16px" /></template>
          新建服务
        </t-button>
      </div>
    </div>

    <t-alert v-if="error" theme="error" :message="error" class="panel-alert" />

    <t-loading :loading="loading" size="small">
      <EmptyState
        v-if="services.length === 0 && !error"
        compact
        icon="server"
        title="还没有 MCP 服务"
        description="新建一个 MCP 服务，把外部工具接进来给智能体用。"
      >
        <t-button theme="primary" @click="openEditor('create', null)">新建服务</t-button>
      </EmptyState>

      <div v-else class="resource-list">
        <article v-for="svc in services" :key="svc.id" class="resource-row">
          <div class="resource-row__main">
            <div class="resource-row__title">
              <span class="resource-row__name">{{ svc.name }}</span>
              <t-tag :theme="svc.enabled ? 'success' : 'default'" variant="light" size="small">
                {{ svc.enabled ? '已启用' : '已停用' }}
              </t-tag>
              <t-tag v-if="svc.isBuiltin" theme="warning" variant="light" size="small">内置</t-tag>
              <t-tag theme="default" variant="light" size="small">
                {{ svc.transportType || '未设传输' }}
              </t-tag>
              <t-tag
                v-if="svc.catalog"
                :theme="svc.catalog.stale ? 'warning' : 'success'"
                variant="light"
                size="small"
              >
                {{ svc.catalog.toolCount }} 个工具{{ svc.catalog.stale ? '（快照过期）' : '' }}
              </t-tag>
            </div>
            <p class="resource-row__desc">{{ svc.description || '暂无说明' }}</p>
            <p class="resource-row__meta">
              <span>地址：{{ svc.url || '未填' }}</span>
              <span v-if="credentialSummary(svc)">凭据：{{ credentialSummary(svc) }}</span>
            </p>
          </div>

          <div class="resource-row__actions">
            <t-button variant="text" size="small" @click="openDetail(svc)">详情</t-button>
            <t-button
              variant="text"
              size="small"
              :loading="testingId === svc.id"
              @click="handleTest(svc)"
            >
              测试
            </t-button>
            <t-button
              variant="text"
              size="small"
              :loading="toolListId === svc.id"
              @click="openToolList(svc)"
            >
              工具清单
            </t-button>
            <t-button variant="text" size="small" @click="openCredential(svc)">凭据</t-button>
            <t-button variant="text" size="small" @click="openEditor('edit', svc)">编辑</t-button>
            <t-button
              variant="text"
              theme="danger"
              size="small"
              :disabled="svc.isBuiltin === true"
              @click="confirmDelete(svc)"
            >
              删除
            </t-button>
          </div>
        </article>
      </div>
    </t-loading>

    <!-- 详情 -->
    <t-dialog
      v-model:visible="detailVisible"
      header="MCP 服务详情"
      :footer="false"
      :close-on-esc="true"
      width="640px"
    >
      <div v-if="detail" class="detail-grid">
        <div class="detail-item">
          <span class="detail-label">ID</span>
          <span class="detail-value">{{ detail.id }}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">名称</span>
          <span class="detail-value">{{ detail.name }}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">传输方式</span>
          <span class="detail-value">{{ detail.transportType || '未设' }}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">地址</span>
          <span class="detail-value">{{ detail.url || '未填' }}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">启用</span>
          <span class="detail-value">{{ detail.enabled ? '是' : '否' }}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">内置</span>
          <span class="detail-value">{{ detail.isBuiltin ? '是' : '否' }}</span>
        </div>
        <div class="detail-item detail-item--wide">
          <span class="detail-label">说明</span>
          <span class="detail-value">{{ detail.description || '暂无' }}</span>
        </div>
        <div class="detail-item detail-item--wide">
          <span class="detail-label">使用说明</span>
          <span class="detail-value">{{ detail.usageInstructions || '暂无' }}</span>
        </div>
        <div class="detail-item detail-item--wide">
          <span class="detail-label">认证方式</span>
          <span class="detail-value">{{ detail.authConfig?.authType || '未设' }}</span>
        </div>
        <div class="detail-item detail-item--wide">
          <span class="detail-label">请求头</span>
          <span class="detail-value">{{ formatMap(detail.headers) }}</span>
        </div>
        <div class="detail-item detail-item--wide">
          <span class="detail-label">环境变量</span>
          <span class="detail-value">{{ formatMap(detail.envVars) }}</span>
        </div>
        <div class="detail-item detail-item--wide">
          <span class="detail-label">凭据状态</span>
          <span class="detail-value">{{ credentialSummary(detail) || '未配置任何凭据' }}</span>
        </div>
        <div class="detail-item detail-item--wide">
          <span class="detail-label">工具目录快照</span>
          <span class="detail-value">
            {{ detail.catalog?.toolCount ?? 0 }} 个工具 ·
            {{ detail.catalog?.stale ? '已过期' : '新鲜' }} ·
            同步于 {{ detail.catalog?.syncedAt || '从未同步' }}
          </span>
        </div>
        <div class="detail-item">
          <span class="detail-label">创建时间</span>
          <span class="detail-value">{{ detail.createTime || '—' }}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">更新时间</span>
          <span class="detail-value">{{ detail.updateTime || '—' }}</span>
        </div>
      </div>
    </t-dialog>

    <!-- 新建 / 编辑 -->
    <t-dialog
      v-model:visible="editorVisible"
      :header="editorMode === 'create' ? '新建 MCP 服务' : '编辑 MCP 服务'"
      :confirm-btn="{ content: '保存', theme: 'primary', loading: saving }"
      cancel-btn="取消"
      :close-on-esc="true"
      :close-on-overlay-click="false"
      width="640px"
      @confirm="handleSave"
    >
      <t-form :data="form" label-align="top">
        <t-form-item label="名称" required>
          <t-input v-model="form.name" placeholder="例如：高德地图" />
        </t-form-item>
        <t-form-item label="说明">
          <t-input v-model="form.description" placeholder="一句话说明这个服务干什么" />
        </t-form-item>
        <t-form-item label="使用说明">
          <t-textarea v-model="form.usageInstructions" placeholder="给智能体看的调用提示" />
        </t-form-item>
        <t-form-item label="传输方式">
          <t-select v-model="form.transportType" :options="transportOptions" />
        </t-form-item>
        <t-form-item v-if="form.transportType !== 'stdio'" label="服务地址">
          <t-input v-model="form.url" placeholder="https://example.com/mcp" />
        </t-form-item>
        <t-form-item v-if="form.transportType === 'stdio'" label="启动命令">
          <t-input v-model="form.stdioCommand" placeholder="uvx / npx" />
        </t-form-item>
        <t-form-item v-if="form.transportType === 'stdio'" label="命令参数">
          <t-input v-model="form.stdioArgs" placeholder="空格分隔，例如：mcp-server-amap --port 8080" />
        </t-form-item>
        <t-form-item label="启用">
          <t-switch v-model="form.enabled" />
        </t-form-item>
        <t-form-item label="请求头（每行 KEY=VALUE）">
          <t-textarea v-model="form.headersText" placeholder="X-Custom=value" />
        </t-form-item>
        <t-form-item label="环境变量（每行 KEY=VALUE）">
          <t-textarea v-model="form.envVarsText" placeholder="API_HOST=https://example.com" />
        </t-form-item>
      </t-form>
      <t-alert
        v-if="editorMode === 'edit'"
        theme="warning"
        message="密钥请到「凭据」里配 —— 这里的请求头 / 环境变量只存非机密值，机密键会被后端挪进凭据表并只回掩码。"
      />
    </t-dialog>

    <!-- 工具清单 -->
    <t-dialog
      v-model:visible="toolListVisible"
      :header="`工具清单 · ${toolListTarget?.name ?? ''}`"
      :footer="false"
      :close-on-esc="true"
      width="720px"
    >
      <t-alert v-if="toolListError" theme="error" :message="toolListError" />
      <EmptyState
        v-else-if="tools.length === 0"
        compact
        icon="tools"
        title="这个服务没有返回工具"
        description="对方连上了，但 tools/list 没给出任何工具。"
      />
      <div v-else class="tool-list">
        <div v-for="tool in tools" :key="tool.name" class="tool-item">
          <div class="tool-item__head">
            <span class="tool-item__name">{{ tool.name }}</span>
            <t-tag v-if="tool.enabled === false" theme="default" variant="light" size="small">
              未启用
            </t-tag>
            <t-tag v-if="tool.requireApproval" theme="warning" variant="light" size="small">
              需人工确认
            </t-tag>
          </div>
          <p class="tool-item__desc">{{ tool.description || '暂无说明' }}</p>
          <pre v-if="tool.inputSchema" class="tool-item__schema">{{
            JSON.stringify(tool.inputSchema, null, 2)
          }}</pre>
        </div>
      </div>
    </t-dialog>

    <!-- 凭据 -->
    <t-dialog
      v-model:visible="credentialVisible"
      :header="`凭据配置 · ${credentialTarget?.name ?? ''}`"
      :confirm-btn="{ content: '保存凭据', theme: 'primary', loading:credentialSaving }"
      cancel-btn="关闭"
      :close-on-esc="true"
      :close-on-overlay-click="false"
      width="640px"
      @confirm="handleCredentialSave"
    >
      <t-alert
        theme="info"
        message="凭据只写不读：保存后后端只回「已配置」和掩码，明文永远拿不回来。"
        class="panel-alert"
      />
      <div v-if="credentialFields.length > 0" class="credential-list">
        <div v-for="field in credentialFields" :key="field.name" class="credential-row">
          <div class="credential-row__main">
            <span class="credential-row__name">{{ field.name }}</span>
            <t-tag :theme="field.configured ? 'success' : 'default'" variant="light" size="small">
              {{ field.configured ? '已配置' : '未配置' }}
            </t-tag>
            <span v-if="field.masked" class="credential-row__masked">掩码 {{ field.masked }}</span>
          </div>
          <t-button
            variant="text"
            theme="danger"
            size="small"
            :disabled="!field.configured"
            :loading="credentialDeleting === field.name"
            @click="handleCredentialDelete(field.name)"
          >
            删除
          </t-button>
        </div>
      </div>
      <EmptyState
        v-else
        compact
        icon="lock-on"
        title="还没有配置任何凭据"
        description="在下面填字段名和值，保存后写入后端凭据表。"
      />
      <t-form :data="credentialForm" label-align="top" class="credential-form">
        <t-form-item label="字段名">
          <t-input v-model="credentialForm.field" placeholder="apiKey / token / clientSecret" />
        </t-form-item>
        <t-form-item label="值（明文，提交后不可回读）">
          <t-input v-model="credentialForm.secret" type="password" placeholder="粘贴密钥" />
        </t-form-item>
      </t-form>
    </t-dialog>

    <!-- 删除确认 -->
    <t-dialog
      v-model:visible="deleteVisible"
      header="删除 MCP 服务"
      :confirm-btn="{ content: '删除', theme: 'danger', loading: deleting }"
      cancel-btn="取消"
      :close-on-esc="true"
      :close-on-overlay-click="false"
      @confirm="handleDelete"
    >
      确定要删除「{{ pendingDelete?.name }}」吗？删除后它的凭据和工具快照会一并清掉，不可恢复。
    </t-dialog>
  </section>
</template>

<script setup lang="ts">
/**
 * MCP 服务面板
 * ---------------------------------------------------------------
 * 覆盖 `/v13/toolbox/mcp-service/**` 全部 9 个端点：
 * list / detail / create / update / delete / test / tool/list /
 * credential/update / credential/delete。
 *
 * ⚠️ **三个必须记住的口径**：
 *   1. **凭据只写不读** —— 出参只有 `{ configured, masked }`，
 *      界面只能展示「已配置 / 未配置」+ 掩码，**永远拿不回明文**。
 *   2. **连通性测试的「连不上」不是错误** —— 信封 `success` 仍是 true，
 *      要看 `data.success` + `data.message`。
 *   3. **`tool/list` 连不上会抛 `20073`**，不是返回空数组 ——
 *      界面把后端的中文原因原样展示。
 */
import { computed, onMounted, ref } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import EmptyState from '@/components/EmptyState.vue'
import {
  createMcpService,
  deleteMcpCredential,
  deleteMcpService,
  getMcpServiceDetail,
  listMcpServices,
  listMcpTools,
  testMcpService,
  updateMcpCredential,
  updateMcpService,
} from '@/api/toolbox'
import type { McpService, McpServiceSavePayload, McpTool } from '@/types/toolbox'

const emit = defineEmits<{
  /** 列表有增删改 → 让外层刷新角标 */
  (e: 'changed'): void
}>()

/* ==================================================================
 * 列表
 * ================================================================== */

const services = ref<McpService[]>([])
const loading = ref(false)
const error = ref('')

async function reload(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const list = await listMcpServices()
    services.value = Array.isArray(list) ? list : []
  } catch (err) {
    services.value = []
    error.value = err instanceof Error ? err.message : 'MCP 服务列表加载失败'
  } finally {
    loading.value = false
  }
}

/** 凭据摘要 —— 只说「哪几个字段配了」，不给值 */
function credentialSummary(svc: McpService): string {
  const entries = Object.entries(svc.credentials ?? {})
  if (entries.length === 0) return ''
  const configured = entries.filter(([, field]) => field?.configured).map(([name]) => name)
  return configured.length > 0 ? `已配置 ${configured.join('、')}` : '全部未配置'
}

/** map → 一行文本（只展示，非机密值原样、机密值后端已给掩码） */
function formatMap(map: Record<string, string> | null | undefined): string {
  if (!map || Object.keys(map).length === 0) return '无'
  return Object.entries(map)
    .map(([k, v]) => `${k}=${v}`)
    .join('；')
}

/* ==================================================================
 * 详情
 * ================================================================== */

const detailVisible = ref(false)
const detail = ref<McpService | null>(null)

async function openDetail(svc: McpService): Promise<void> {
  try {
    // 详情走独立端点，不复用列表行 —— 列表里的凭据状态可能已经变了
    detail.value = await getMcpServiceDetail(svc.id)
    detailVisible.value = true
  } catch (err) {
    MessagePlugin.error(err instanceof Error ? err.message : '读取详情失败')
  }
}

/* ==================================================================
 * 新建 / 编辑
 * ================================================================== */

const transportOptions = [
  { label: 'http', value: 'http' },
  { label: 'sse', value: 'sse' },
  { label: 'stdio（本机进程）', value: 'stdio' },
]

const editorVisible = ref(false)
const editorMode = ref<'create' | 'edit'>('create')
const editingId = ref<string | null>(null)
const saving = ref(false)

/**
 * 表单对象一律用 `ref()` 而不是 `reactive()`。
 *
 * ⚠️ 实测：`<t-form :data="X">` + `v-model="X.prop"` 这种组合下，
 * vue-tsc 会给绑定追加 `.value`（对 ref 正确，对 reactive 报
 * `Property 'value' does not exist`）。改用 ref 后类型检查通过。
 */
const form = ref({
  name: '',
  description: '',
  usageInstructions: '',
  transportType: 'http',
  url: '',
  stdioCommand: '',
  stdioArgs: '',
  enabled: true,
  headersText: '',
  envVarsText: '',
})

/** `KEY=VALUE` 多行文本 → map；空行和没有 `=` 的行忽略 */
function parseMapText(text: string): Record<string, string> {
  const out: Record<string, string> = {}
  text.split('\n').forEach((line) => {
    const trimmed = line.trim()
    if (!trimmed) return
    const idx = trimmed.indexOf('=')
    if (idx <= 0) return
    out[trimmed.slice(0, idx).trim()] = trimmed.slice(idx + 1).trim()
  })
  return out
}

/** map → `KEY=VALUE` 多行文本 */
function toMapText(map: Record<string, string> | null | undefined): string {
  if (!map) return ''
  return Object.entries(map)
    .map(([k, v]) => `${k}=${v ?? ''}`)
    .join('\n')
}

function openEditor(mode: 'create' | 'edit', svc: McpService | null): void {
  editorMode.value = mode
  editingId.value = svc?.id ?? null
  if (svc) {
    form.value = {
      name: svc.name ?? '',
      description: svc.description ?? '',
      usageInstructions: svc.usageInstructions ?? '',
      transportType: svc.transportType || 'http',
      url: svc.url ?? '',
      stdioCommand: svc.stdioConfig?.command ?? '',
      stdioArgs: (svc.stdioConfig?.args ?? []).join(' '),
      enabled: svc.enabled !== false,
      headersText: toMapText(svc.headers),
      envVarsText: toMapText(svc.envVars),
    }
  } else {
    form.value = {
      name: '',
      description: '',
      usageInstructions: '',
      transportType: 'http',
      url: '',
      stdioCommand: '',
      stdioArgs: '',
      enabled: true,
      headersText: '',
      envVarsText: '',
    }
  }
  editorVisible.value = true
}

async function handleSave(): Promise<void> {
  const draft = form.value
  if (!draft.name.trim()) {
    MessagePlugin.warning('名称不能为空')
    return
  }
  const payload: McpServiceSavePayload = {
    name: draft.name.trim(),
    description: draft.description.trim() || null,
    usageInstructions: draft.usageInstructions.trim() || null,
    enabled: draft.enabled,
    transportType: draft.transportType,
    url: draft.transportType === 'stdio' ? null : draft.url.trim() || null,
    headers: parseMapText(draft.headersText),
    envVars: parseMapText(draft.envVarsText),
  }
  if (draft.transportType === 'stdio') {
    payload.stdioConfig = {
      command: draft.stdioCommand.trim() || null,
      args: draft.stdioArgs.trim() ? draft.stdioArgs.trim().split(/\s+/) : [],
    }
  }
  if (editorMode.value === 'edit' && editingId.value) {
    payload.id = editingId.value
  }

  saving.value = true
  try {
    if (editorMode.value === 'create') {
      await createMcpService(payload)
      MessagePlugin.success('MCP 服务已创建')
    } else {
      await updateMcpService(payload)
      MessagePlugin.success('MCP 服务已更新')
    }
    editorVisible.value = false
    await reload()
    emit('changed')
  } catch (err) {
    // 后端中文原因原样展示（重名 20072 / 名称空 20071 / 已知 update 500）
    MessagePlugin.error(err instanceof Error ? err.message : '保存失败')
  } finally {
    saving.value = false
  }
}

/* ==================================================================
 * 连通性测试
 * ================================================================== */

const testingId = ref<string | null>(null)

async function handleTest(svc: McpService): Promise<void> {
  testingId.value = svc.id
  try {
    const result = await testMcpService({ id: svc.id })
    if (result.success) {
      const toolCount = result.tools?.length ?? 0
      MessagePlugin.success(
        `「${svc.name}」连通正常${result.description ? `（${result.description}）` : ''}，拿到 ${toolCount} 个工具`,
      )
    } else {
      // ⚠️ 连不上是结论不是错误 —— 信封 success 仍是 true
      MessagePlugin.warning(`「${svc.name}」连不上：${result.message || '未知原因'}`)
    }
    // 测试会刷新工具快照，重新拉一遍列表让角标跟上
    await reload()
  } catch (err) {
    MessagePlugin.error(err instanceof Error ? err.message : '连通性测试失败')
  } finally {
    testingId.value = null
  }
}

/* ==================================================================
 * 工具清单
 * ================================================================== */

const toolListVisible = ref(false)
const toolListTarget = ref<McpService | null>(null)
const toolListId = ref<string | null>(null)
const toolListError = ref('')
const tools = ref<McpTool[]>([])

async function openToolList(svc: McpService): Promise<void> {
  toolListTarget.value = svc
  toolListId.value = svc.id
  toolListError.value = ''
  tools.value = []
  toolListVisible.value = true
  try {
    const list = await listMcpTools(svc.id)
    tools.value = Array.isArray(list) ? list : []
  } catch (err) {
    // 连不上会抛 20073 —— 把后端的中文原因原样展示
    toolListError.value = err instanceof Error ? err.message : '拉取工具清单失败'
  } finally {
    toolListId.value = null
  }
}

/* ==================================================================
 * 凭据
 * ================================================================== */

const credentialVisible = ref(false)
const credentialTarget = ref<McpService | null>(null)
const credentialSaving = ref(false)
const credentialDeleting = ref<string | null>(null)
const credentialForm = ref({ field: '', secret: '' })

/** 目标服务当前已知的凭据字段（含未配置的） */
const credentialFields = computed(() => {
  const target = credentialTarget.value
  if (!target) return []
  return Object.entries(target.credentials ?? {}).map(([name, field]) => ({
    name,
    configured: field?.configured === true,
    masked: field?.masked ?? null,
  }))
})

function openCredential(svc: McpService): void {
  credentialTarget.value = svc
  credentialForm.value = { field: '', secret: '' }
  credentialVisible.value = true
}

async function handleCredentialSave(): Promise<void> {
  const target = credentialTarget.value
  const field = credentialForm.value.field.trim()
  const secret = credentialForm.value.secret
  if (!target) return
  if (!field) {
    MessagePlugin.warning('字段名不能为空')
    return
  }
  if (!secret) {
    MessagePlugin.warning('值不能为空')
    return
  }
  credentialSaving.value = true
  try {
    await updateMcpCredential({ id: target.id, body: { [field]: secret } })
    MessagePlugin.success(`凭据「${field}」已保存`)
    credentialForm.value = { field, secret: '' }
    // 重新拉详情，让「已配置 / 未配置」和掩码跟上
    credentialTarget.value = await getMcpServiceDetail(target.id)
    await reload()
  } catch (err) {
    MessagePlugin.error(err instanceof Error ? err.message : '保存凭据失败')
  } finally {
    credentialSaving.value = false
  }
}

async function handleCredentialDelete(field: string): Promise<void> {
  const target = credentialTarget.value
  if (!target) return
  credentialDeleting.value = field
  try {
    await deleteMcpCredential({ id: target.id, field })
    MessagePlugin.success(`凭据「${field}」已删除`)
    credentialTarget.value = await getMcpServiceDetail(target.id)
    await reload()
  } catch (err) {
    MessagePlugin.error(err instanceof Error ? err.message : '删除凭据失败')
  } finally {
    credentialDeleting.value = null
  }
}

/* ==================================================================
 * 删除
 * ================================================================== */

const deleteVisible = ref(false)
const deleting = ref(false)
const pendingDelete = ref<McpService | null>(null)

function confirmDelete(svc: McpService): void {
  pendingDelete.value = svc
  deleteVisible.value = true
}

async function handleDelete(): Promise<void> {
  const target = pendingDelete.value
  if (!target) return
  deleting.value = true
  try {
    await deleteMcpService(target.id)
    MessagePlugin.success(`「${target.name}」已删除`)
    deleteVisible.value = false
    pendingDelete.value = null
    await reload()
    emit('changed')
  } catch (err) {
    // 内置服务 20077 / 服务不存在 20070 —— 都是后端的中文原因
    MessagePlugin.error(err instanceof Error ? err.message : '删除失败')
  } finally {
    deleting.value = false
  }
}

onMounted(() => {
  void reload()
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

.detail-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--app-space-3);
}

.detail-item {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-1);
  min-width: 0;

  &--wide {
    grid-column: 1 / -1;
  }
}

.detail-label {
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 18px;
}

.detail-value {
  color: var(--td-text-color-primary);
  font-size: var(--app-text-sm);
  line-height: 20px;
  word-break: break-all;
}

.tool-list {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
}

.tool-item {
  padding: var(--app-space-3);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-sm);
  background: var(--td-bg-color-secondarycontainer);

  &__head {
    display: flex;
    align-items: center;
    gap: var(--app-space-2);
    flex-wrap: wrap;
  }

  &__name {
    font-family: var(--app-font-family-mono);
    font-size: var(--app-text-sm);
    font-weight: 600;
    color: var(--td-text-color-primary);
  }

  &__desc {
    margin: var(--app-space-1) 0 0;
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-xs);
    line-height: 18px;
  }

  &__schema {
    margin: var(--app-space-2) 0 0;
    padding: var(--app-space-2);
    max-height: 180px;
    overflow: auto;
    border-radius: var(--app-radius-xs);
    background: var(--td-bg-color-container);
    color: var(--td-text-color-secondary);
    font-family: var(--app-font-family-mono);
    font-size: var(--app-text-2xs);
    line-height: 16px;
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
