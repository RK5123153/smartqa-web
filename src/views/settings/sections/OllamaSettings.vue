<template>
  <div class="settings-section">
    <div class="section-header">
      <div class="section-header__top">
        <div>
          <h2>Ollama</h2>
          <p class="section-description">
            本地模型运行时。状态来自 <code>GET /api/v13/engine/ollama/status</code>，
            模型清单来自 <code>POST /api/v13/engine/ollama/model/list</code>。
            <strong>下载是异步的</strong>：触发后要轮询
            <code>GET /api/v13/engine/ollama/download/progress</code> 才能看到进度。
          </p>
        </div>
        <t-button variant="outline" size="small" :loading="loading" @click="reload">
          <template #icon><t-icon name="refresh" size="16px" /></template>
          刷新
        </t-button>
      </div>
    </div>

    <div v-if="error" class="section-error">
      <t-alert theme="error" :message="error" />
    </div>

    <t-loading :loading="loading" size="small">
      <!-- ============ 服务状态 ============ -->
      <div class="settings-group">
        <div class="setting-row">
          <div class="setting-info">
            <span class="setting-label">服务状态</span>
            <p class="setting-desc">
              连不上也是正常返回（<code>available=false</code> + 后端给的原因），不是接口报错。
            </p>
          </div>
          <div class="setting-control ollama-status">
            <t-tag :theme="status?.available ? 'success' : 'warning'" variant="light" size="small">
              {{ status?.available ? '可用' : '不可用' }}
            </t-tag>
            <span class="ollama-status__meta">版本：{{ status?.version || '—' }}</span>
            <span class="ollama-status__meta">地址：{{ status?.baseUrl || '—' }}</span>
          </div>
        </div>

        <div v-if="status && !status.available" class="setting-row">
          <div class="setting-info">
            <span class="setting-label">不可用原因</span>
            <p class="setting-desc">后端原文，原样展示。</p>
          </div>
          <div class="setting-control">
            <span class="ollama-reason">{{ status.error || '后端未给出原因' }}</span>
          </div>
        </div>
      </div>

      <!-- ============ 已装模型 ============ -->
      <div class="settings-group">
        <div class="setting-row">
          <div class="setting-info">
            <span class="setting-label">已装模型（{{ models.length }}）</span>
            <p class="setting-desc">
              <code>POST /api/v13/engine/ollama/model/list</code> 的实时清单，只读。
            </p>
          </div>
          <div class="setting-control">
            <t-button variant="outline" size="small" :loading="modelsLoading" @click="loadModels">
              重新拉取
            </t-button>
          </div>
        </div>

        <div v-if="models.length === 0" class="section-empty">
          <EmptyState
            compact
            icon="server"
            title="本地没有已装的模型"
            description="确认 Ollama 已启动且地址可达；也可以在下面触发一次模型下载。"
          />
        </div>
        <div v-else class="resource-list">
          <div v-for="model in models" :key="model.name" class="resource-row">
            <div class="resource-row__main">
              <div class="resource-row__title">
                <span>{{ model.name }}</span>
              </div>
              <p class="resource-row__desc">
                大小：{{ formatBytes(model.size) }} · 修改于 {{ model.modifiedAt || '—' }}
              </p>
            </div>
            <div class="resource-row__meta">{{ model.digest ? shortDigest(model.digest) : '—' }}</div>
          </div>
        </div>
      </div>

      <!-- ============ 模型检查 ============ -->
      <div class="settings-group">
        <div class="setting-row">
          <div class="setting-info">
            <span class="setting-label">检查模型是否已装</span>
            <p class="setting-desc">
              <code>POST /api/v13/engine/ollama/model/check</code>，一次可以查多个，
              用逗号或空格分隔。结果原样展示。
            </p>
          </div>
          <div class="setting-control ollama-inline">
            <t-input
              v-model="checkInput"
              class="ollama-inline__input"
              placeholder="例如 llama3, qwen2.5:7b"
              clearable
              aria-label="要检查的模型名"
              @enter="onCheck"
            />
            <t-button
              theme="primary"
              size="small"
              :loading="checking"
              :disabled="checkNames.length === 0"
              @click="onCheck"
            >
              检查
            </t-button>
          </div>
        </div>

        <div v-if="checkResult" class="setting-row">
          <div class="setting-info">
            <span class="setting-label">检查结果</span>
            <p class="setting-desc">模型名 → 是否已装在本地。</p>
          </div>
          <div class="setting-control ollama-check-result">
            <t-tag
              v-for="(installed, name) in checkResult"
              :key="name"
              :theme="installed ? 'success' : 'warning'"
              variant="light"
              size="small"
            >
              {{ name }}：{{ installed ? '已装' : '未装' }}
            </t-tag>
          </div>
        </div>
      </div>

      <!-- ============ 模型下载 ============ -->
      <div class="settings-group">
        <div class="setting-row">
          <div class="setting-info">
            <span class="setting-label">下载模型</span>
            <p class="setting-desc">
              <code>POST /api/v13/engine/ollama/model/download</code> 只负责受理，
              真实进度靠轮询。有任务在跑时本分区会自动轮询，全部结束后自动停。
            </p>
          </div>
          <div class="setting-control ollama-inline">
            <t-input
              v-model="downloadInput"
              class="ollama-inline__input"
              placeholder="模型名，例如 llama3"
              clearable
              aria-label="要下载的模型名"
              @enter="onDownload"
            />
            <t-button
              theme="primary"
              size="small"
              :loading="downloading"
              :disabled="!downloadInput.trim()"
              @click="onDownload"
            >
              下载
            </t-button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <span class="setting-label">
              下载任务（{{ tasks.length }}）
              <t-tag v-if="polling" theme="primary" variant="light" size="small">轮询中</t-tag>
            </span>
            <p class="setting-desc">
              任务存在后端内存里，重启即清空。失败时 <code>error</code> 可能是
              <code>null</code>（连接类异常本身没有 message），所以状态以 <code>status</code> 为准。
            </p>
          </div>
          <div class="setting-control">
            <t-button variant="outline" size="small" :loading="tasksLoading" @click="loadTasks">
              刷新任务
            </t-button>
          </div>
        </div>

        <div v-if="tasks.length === 0" class="section-empty">
          <EmptyState
            compact
            icon="download"
            title="还没有下载任务"
            description="在上面填模型名点「下载」，任务会出现在这里并自动刷新进度。"
          />
        </div>
        <div v-else class="resource-list">
          <div v-for="task in tasks" :key="task.taskId" class="resource-row">
            <div class="resource-row__main">
              <div class="resource-row__title">
                <span>{{ task.modelName || '（未知模型）' }}</span>
                <t-tag :theme="taskTheme(task.status)" variant="light" size="small">
                  {{ taskStatusLabel(task.status) }}
                </t-tag>
              </div>
              <p class="resource-row__desc">
                <template v-if="task.error">失败原因：{{ task.error }}</template>
                <template v-else>进度：{{ task.progress ?? 0 }}%</template>
              </p>
              <t-progress
                class="ollama-progress"
                theme="plump"
                :percentage="clampPercent(task.progress)"
              />
            </div>
            <div class="resource-row__actions">
              <t-button
                variant="text"
                theme="default"
                size="small"
                :loading="rowBusy === task.taskId"
                @click="refreshOne(task.taskId)"
              >
                <template #icon><t-icon name="refresh" size="16px" /></template>
                查进度
              </t-button>
            </div>
          </div>
        </div>
      </div>
    </t-loading>
  </div>
</template>

<script setup lang="ts">
/**
 * Ollama 分区 —— `/v13/engine/ollama/**`
 * ---------------------------------------------------------------
 * 端点：
 *   GET  /v13/engine/ollama/status              服务状态（连不上也 200）
 *   POST /v13/engine/ollama/model/list           已装模型
 *   POST /v13/engine/ollama/model/check          批量查模型在不在
 *   POST /v13/engine/ollama/model/download       触发下载（异步）
 *   GET  /v13/engine/ollama/download/progress    查一次进度（任务不存在 → data:null）
 *   POST /v13/engine/ollama/download/task/list   全部任务
 *
 * ⚠️ 下载是异步的：`model/download` 只返回「已受理」的任务，
 *    进度必须轮询。有活跃任务时才轮询，全部结束后自动停，组件卸载时也会停。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import EmptyState from '@/components/EmptyState.vue'
import {
  checkOllamaModels,
  downloadOllamaModel,
  getOllamaDownloadProgress,
  getOllamaStatus,
  listOllamaDownloadTasks,
  listOllamaModels,
} from '@/api/engine'
import type { DownloadTask, OllamaModel, OllamaStatus } from '@/types/engine'

/** 轮询间隔（毫秒）——后端探测自带 4 秒超时，2 秒一次不会把网关压垮 */
const POLL_INTERVAL_MS = 2000

const status = ref<OllamaStatus | null>(null)
const models = ref<OllamaModel[]>([])
const tasks = ref<DownloadTask[]>([])

const loading = ref(false)
const modelsLoading = ref(false)
const tasksLoading = ref(false)
const checking = ref(false)
const downloading = ref(false)
/** 正在单行查进度的 taskId */
const rowBusy = ref('')
const error = ref('')

const checkInput = ref('')
const downloadInput = ref('')
const checkResult = ref<Record<string, boolean> | null>(null)

const polling = ref(false)
let pollTimer: ReturnType<typeof setInterval> | null = null

/** 还没跑完的任务 —— 只有存在这类任务时才值得轮询 */
const activeTaskCount = computed(
  () => tasks.value.filter((task) => isActiveStatus(task.status)).length,
)

/** 把输入框拆成模型名数组（逗号 / 空格 / 换行都能分隔） */
const checkNames = computed(() =>
  checkInput.value
    .split(/[,，\s]+/)
    .map((name) => name.trim())
    .filter(Boolean),
)

function isActiveStatus(value: string | null | undefined): boolean {
  return value === 'pending' || value === 'running'
}

/** 进度条只吃 0-100，后端给 null / 越界都要兜住 */
function clampPercent(value: number | null | undefined): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return 0
  return Math.min(100, Math.max(0, value))
}

/** 状态文案 —— 只做「翻译」，不改语义 */
function taskStatusLabel(value: string | null | undefined): string {
  switch (value) {
    case 'pending':
      return '排队中'
    case 'running':
      return '下载中'
    case 'success':
      return '已完成'
    case 'failed':
      return '失败'
    default:
      return value || '未知'
  }
}

function taskTheme(value: string | null | undefined): 'success' | 'warning' | 'danger' | 'default' {
  switch (value) {
    case 'success':
      return 'success'
    case 'failed':
      return 'danger'
    case 'pending':
    case 'running':
      return 'warning'
    default:
      return 'default'
  }
}

/** 字节数 → 可读文案（后端给的是 Long，可能为 null） */
function formatBytes(size: number | null | undefined): string {
  if (typeof size !== 'number' || Number.isNaN(size)) return '—'
  if (size <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const index = Math.min(units.length - 1, Math.floor(Math.log(size) / Math.log(1024)))
  const value = size / 1024 ** index
  return `${value.toFixed(index === 0 ? 0 : 1)} ${units[index]}`
}

/** digest 只留头尾，中间太长会撑破行 */
function shortDigest(digest: string): string {
  if (digest.length <= 20) return digest
  return `${digest.slice(0, 12)}…${digest.slice(-6)}`
}

function toMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback
}

async function loadStatus(): Promise<void> {
  status.value = await getOllamaStatus()
}

async function loadModels(): Promise<void> {
  modelsLoading.value = true
  try {
    models.value = await listOllamaModels()
  } catch (err) {
    models.value = []
    error.value = toMessage(err, '模型清单加载失败')
  } finally {
    modelsLoading.value = false
  }
}

async function loadTasks(): Promise<void> {
  tasksLoading.value = true
  try {
    tasks.value = await listOllamaDownloadTasks()
  } catch (err) {
    error.value = toMessage(err, '下载任务加载失败')
  } finally {
    tasksLoading.value = false
  }
}

/** 首次进分区：三个只读清单一起拉 */
async function reload(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    await loadStatus()
  } catch (err) {
    status.value = null
    error.value = toMessage(err, 'Ollama 状态加载失败')
  }
  await Promise.all([loadModels(), loadTasks()])
  loading.value = false
}

async function onCheck(): Promise<void> {
  if (checkNames.value.length === 0) return
  checking.value = true
  error.value = ''
  try {
    checkResult.value = await checkOllamaModels(checkNames.value)
  } catch (err) {
    checkResult.value = null
    error.value = toMessage(err, '模型检查失败')
  } finally {
    checking.value = false
  }
}

async function onDownload(): Promise<void> {
  const modelName = downloadInput.value.trim()
  if (!modelName) return
  downloading.value = true
  error.value = ''
  try {
    const task = await downloadOllamaModel(modelName)
    // 立刻用「查一次进度」把这个任务落到列表里，不等下一次轮询
    const seeded = await getOllamaDownloadProgress(task.taskId)
    upsertTask(seeded ?? task)
    downloadInput.value = ''
    startPolling()
  } catch (err) {
    error.value = toMessage(err, '触发下载失败')
  } finally {
    downloading.value = false
  }
}

/** 单行「查进度」——用 GET progress 精确刷这一条 */
async function refreshOne(taskId: string): Promise<void> {
  rowBusy.value = taskId
  error.value = ''
  try {
    const task = await getOllamaDownloadProgress(taskId)
    if (task) {
      upsertTask(task)
    } else {
      // 后端对未知 taskId 返回 data:null（不是 404）——任务可能已被后端重启清掉
      error.value = '后端查不到这个任务了（任务存在内存里，后端重启即清空）'
    }
  } catch (err) {
    error.value = toMessage(err, '查询进度失败')
  } finally {
    rowBusy.value = ''
  }
}

/** 按 taskId 合并：已有就替换，没有就追加 */
function upsertTask(task: DownloadTask): void {
  const index = tasks.value.findIndex((item) => item.taskId === task.taskId)
  if (index >= 0) {
    tasks.value.splice(index, 1, task)
  } else {
    tasks.value = [task, ...tasks.value]
  }
}

/* ---------------- 轮询 ---------------- */

function startPolling(): void {
  if (pollTimer) return
  polling.value = true
  pollTimer = setInterval(() => {
    void loadTasks()
  }, POLL_INTERVAL_MS)
}

function stopPolling(): void {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
  polling.value = false
}

// 有活跃任务才轮询；全部结束就停
watch(activeTaskCount, (count) => {
  if (count > 0) {
    startPolling()
  } else {
    stopPolling()
  }
})

onMounted(() => {
  void reload()
})

onBeforeUnmount(() => {
  stopPolling()
})
</script>

<style lang="less" scoped>
.ollama-status {
  justify-content: flex-end;
  gap: var(--app-space-3);

  &__meta {
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-md);
  }
}

.ollama-reason {
  color: var(--td-warning-color);
  font-size: var(--app-text-md);
  text-align: right;
  word-break: break-all;
}

.ollama-inline {
  &__input {
    min-width: 220px;
  }
}

.ollama-check-result {
  justify-content: flex-end;
  gap: var(--app-space-2);
}

.ollama-progress {
  margin-top: var(--app-space-2);
}
</style>
