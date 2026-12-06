<template>
  <div class="settings-section">
    <div class="section-header">
      <div class="section-header__top">
        <div>
          <h2>任务队列</h2>
          <p class="section-description">
            来自 <code>GET /api/customer-service/runtime/queue/list</code> 的实时快照，
            任务明细走 <code>POST /api/customer-service/runtime/task/list</code>（游标分页）。
            队列宿主是知识库的 worker 进程，取不到指标时后端会返回
            <code>available=false</code>，本页面**不做任何兜底假数据**。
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
      <!-- 后端取不到指标 -->
      <div v-if="overview && !overview.available" class="section-empty">
        <EmptyState
          compact
          icon="time"
          title="后端没有上报队列指标"
          description="队列宿主是知识库的 worker 进程，当前取不到运行态数据。等 worker 起来后点「刷新」再看。"
        />
      </div>

      <template v-else-if="overview">
        <!-- ============ 并发与线程池 ============ -->
        <section class="settings-group">
          <div class="setting-row">
            <div class="setting-info">
              <span class="setting-label">并发上限</span>
              <p class="setting-desc">后端上报的三个并发配置，worker 按它们决定同时跑几个任务。</p>
            </div>
            <div class="setting-control">
              <span class="stat-pill">上游 <b>{{ overview.upstreamConcurrency }}</b></span>
              <span class="stat-pill">解析 <b>{{ overview.parseConcurrency }}</b></span>
              <span class="stat-pill">Wiki <b>{{ overview.wikiConcurrency }}</b></span>
            </div>
          </div>

          <div class="setting-row">
            <div class="setting-info">
              <span class="setting-label">Worker 线程池</span>
              <p class="setting-desc">
                <code>instances</code> / <code>clusterCapacity</code> 为 0 说明当前没有常驻 worker 实例。
              </p>
            </div>
            <div class="setting-control setting-control--wide">
              <div v-if="overview.pools.length === 0" class="inline-empty">后端没有上报线程池</div>
              <div v-else class="pool-list">
                <div v-for="pool in overview.pools" :key="pool.name" class="pool-item">
                  <span class="pool-item__name">{{ pool.name }}</span>
                  <span class="pool-item__meta">
                    并发 {{ pool.concurrency }} · 队列 {{ pool.queueCount }} · 在跑 {{ pool.active }} ·
                    利用率 {{ formatPercent(pool.utilization) }}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div class="setting-row">
            <div class="setting-info">
              <span class="setting-label">模型并发限流</span>
              <p class="setting-desc">
                本项目**没有**模型并发限流器，后端 <code>modelLimiterAvailable</code> 恒为 false、
                <code>models</code> 恒为空数组 —— 这里如实展示，不填任何数字。
              </p>
            </div>
            <div class="setting-control">
              <t-tag :theme="overview.modelLimiterAvailable ? 'success' : 'default'" variant="light" size="small">
                {{ overview.modelLimiterAvailable ? '已接入' : '未接入' }}
              </t-tag>
              <span v-if="overview.models.length" class="stat-pill">
                {{ overview.models.length }} 个模型
              </span>
            </div>
          </div>
        </section>

        <!-- ============ 队列总览 ============ -->
        <section class="settings-group">
          <div class="group-title">
            <h3>队列总览</h3>
            <span class="group-title__hint">点「查看任务」列该队列里的任务明细</span>
          </div>

          <div v-if="overview.queues.length === 0" class="section-empty">
            <EmptyState compact icon="time" title="后端没有上报任何队列" description="请确认 smartqa-service 网关与知识库 worker 已启动。" />
          </div>

          <div v-else class="resource-list">
            <div v-for="queue in overview.queues" :key="queue.name" class="resource-row">
              <div class="resource-row__main">
                <div class="resource-row__title">
                  <span>{{ queue.name }}</span>
                  <t-tag size="small" variant="light" :theme="queue.paused ? 'warning' : 'success'">
                    {{ queue.paused ? '已暂停' : '运行中' }}
                  </t-tag>
                  <span class="queue-pool">池 {{ queue.pool }} · 权重 {{ queue.weight }}</span>
                </div>
                <p class="resource-row__desc">
                  积压 {{ queue.pending }} · 在跑 {{ queue.active }} · 待重试 {{ queue.retry }} ·
                  归档 {{ queue.archived }} · 已完成 {{ queue.completed }} · 失败 {{ queue.failed }}
                </p>
              </div>
              <div class="resource-row__meta">
                队列长度 {{ queue.size }}<br />
                延迟 {{ formatLatency(queue.latencyMs) }}
              </div>
              <div class="resource-row__actions">
                <t-button
                  size="small"
                  variant="outline"
                  :theme="selectedQueue === queue.name ? 'primary' : 'default'"
                  @click="selectQueue(queue.name)"
                >
                  查看任务
                </t-button>
                <t-popconfirm
                  theme="warning"
                  attach="body"
                  placement="top-right"
                  :content="`清理「${queue.name}」的归档任务（当前归档 ${queue.archived} 条）？已归档的任务会被物理删除，不可恢复。`"
                  :confirm-btn="{ content: '清理归档', theme: 'danger', loading: purgingQueue === queue.name }"
                  cancel-btn="取消"
                  @confirm="handlePurge(queue.name)"
                >
                  <t-button size="small" variant="text" theme="default" :disabled="queue.archived === 0">
                    清理归档
                  </t-button>
                </t-popconfirm>
              </div>
            </div>
          </div>
        </section>

        <!-- ============ 任务明细 ============ -->
        <section class="settings-group">
          <div class="group-title">
            <h3>任务明细</h3>
            <span class="group-title__hint">
              当前队列：<b>{{ selectedQueue || '未选择' }}</b>
            </span>
          </div>

          <div class="task-toolbar">
            <t-select
              v-model="selectedQueue"
              class="task-toolbar__select"
              placeholder="选择队列"
              :options="queueOptions"
              @change="reloadTasks"
            />
            <t-radio-group v-model="selectedState" variant="default-filled" @change="reloadTasks">
              <t-radio-button v-for="opt in stateOptions" :key="opt.value" :value="opt.value">
                {{ opt.label }}
              </t-radio-button>
            </t-radio-group>
          </div>

          <div v-if="taskError" class="section-error">
            <t-alert theme="error" :message="taskError" />
          </div>

          <t-loading :loading="tasksLoading" size="small">
            <div v-if="!selectedQueue" class="section-empty">
              <EmptyState compact icon="time" title="先选一个队列" description="在上面选队列，或点某个队列的「查看任务」。" />
            </div>

            <div v-else-if="tasks.length === 0" class="section-empty">
              <EmptyState
                compact
                icon="time"
                title="这个筛选下没有任务"
                :description="`队列「${selectedQueue}」在「${stateLabel}」状态下没有任务。`"
              />
            </div>

            <div v-else class="resource-list">
              <div v-for="task in tasks" :key="task.id" class="resource-row">
                <div class="resource-row__main">
                  <div class="resource-row__title">
                    <span class="task-id">#{{ task.id }}</span>
                    <t-tag size="small" variant="light" :theme="stateTheme(task.state)">
                      {{ stateText(task.state) }}
                    </t-tag>
                    <span class="queue-pool">{{ task.type }} · worker {{ task.worker || '--' }}</span>
                    <t-tag v-if="task.isOrphaned" size="small" theme="warning" variant="light">孤儿任务</t-tag>
                  </div>
                  <p class="resource-row__desc">
                    入队 {{ formatInstant(task.enqueuedAt) }} ·
                    开始 {{ formatInstant(task.startedAt) }} ·
                    完成 {{ formatInstant(task.completedAt) }} ·
                    重试 {{ task.retried }} / {{ task.maxRetry }}
                  </p>
                  <p v-if="task.lastError" class="resource-row__desc task-error">
                    最近错误：{{ task.lastError }}
                  </p>
                </div>
                <div class="resource-row__actions">
                  <template v-if="task.allowedActions.length">
                    <t-popconfirm
                      v-for="action in task.allowedActions"
                      :key="action"
                      theme="warning"
                      attach="body"
                      placement="top-right"
                      :content="actionConfirmText(action, task.id)"
                      :confirm-btn="{
                        content: actionLabel(action),
                        theme: action === 'delete' ? 'danger' : 'primary',
                        loading: actingKey === `${task.id}:${action}`,
                      }"
                      cancel-btn="取消"
                      @confirm="handleTaskAction(task, action)"
                    >
                      <t-button size="small" variant="text" :theme="action === 'delete' ? 'danger' : 'primary'">
                        {{ actionLabel(action) }}
                      </t-button>
                    </t-popconfirm>
                  </template>
                  <span v-else class="inline-empty">当前状态无可执行动作</span>
                </div>
              </div>
            </div>

            <div v-if="selectedQueue && tasks.length" class="task-more">
              <t-button v-if="hasMore" variant="outline" size="small" :loading="loadingMore" @click="loadMore">
                加载更多
              </t-button>
              <span v-else class="inline-empty">已到末页</span>
            </div>
          </t-loading>
        </section>

        <p class="snapshot-note">
          快照时间：{{ formatInstant(new Date(overview.timestamp).toISOString()) }}
        </p>
      </template>

      <div v-else-if="!error" class="section-empty">
        <EmptyState compact icon="time" title="没有拿到队列数据" description="请确认 smartqa-service 网关已启动。" />
      </div>
    </t-loading>
  </div>
</template>

<script setup lang="ts">
/**
 * 任务队列 —— `/customer-service/runtime/**`（4 条）
 * ---------------------------------------------------------------
 * 契约真源：`smartqa-service/docs/BACKFILL-API.md` §任务队列。
 *
 * ⚠️ 三条实测口径（照着写就不会对不上）：
 *   1. `state` 白名单只有 `pending` / `active` / `completed` / `retry`
 *      —— 传 `failed` 后端回 `10001`「状态只能是 pending / active / completed / retry」。
 *   2. `action` 白名单只有 `cancel` / `run_now` / `delete`；
 *      一条任务当前能做什么**以后端返回的 `allowedActions` 为准**（空数组 = 没得操作）。
 *   3. `modelLimiterAvailable` 恒为 false、`models` 恒为空（本项目没有模型并发限流器）——
 *      **不许伪造模型数据**。
 *
 * 任务列表是**游标分页**：`hasMore` / `nextCursor` 在 `data` 里（不是信封顶层）。
 */
import { computed, onMounted, ref } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import EmptyState from '@/components/EmptyState.vue'
import {
  getRuntimeQueues,
  getRuntimeTaskList,
  purgeArchivedTasks,
  runRuntimeTaskAction,
} from '@/api/knowledge/runtime'
import type {
  RuntimeQueuesVO,
  RuntimeTaskAction,
  RuntimeTaskState,
  RuntimeTaskVO,
} from '@/types/knowledgeExt'

/** 每页任务条数 */
const TASK_PAGE_SIZE = 20

/** 状态筛选项（`全部` = 不传 state） */
const stateOptions: { label: string; value: '' | RuntimeTaskState }[] = [
  { label: '全部', value: '' },
  { label: '待处理', value: 'pending' },
  { label: '在跑', value: 'active' },
  { label: '待重试', value: 'retry' },
  { label: '已完成', value: 'completed' },
]

const overview = ref<RuntimeQueuesVO | null>(null)
const loading = ref(false)
const error = ref('')

/* ---------- 任务明细 ---------- */
const selectedQueue = ref<string>('')
const selectedState = ref<'' | RuntimeTaskState>('')
const tasks = ref<RuntimeTaskVO[]>([])
const tasksLoading = ref(false)
const taskError = ref('')
const hasMore = ref(false)
const nextCursor = ref<string | null>(null)
const loadingMore = ref(false)
const actingKey = ref('')
const purgingQueue = ref('')

const queueOptions = computed(() =>
  (overview.value?.queues ?? []).map((q) => ({ label: q.name, value: q.name })),
)

const stateLabel = computed(
  () => stateOptions.find((o) => o.value === selectedState.value)?.label ?? '全部',
)

/* ==================================================================
 * 总览
 * ================================================================== */

async function loadOverview(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    overview.value = await getRuntimeQueues()
    // 首次进来自动选中第一个队列，省一次点击
    if (!selectedQueue.value && overview.value?.queues.length) {
      selectedQueue.value = overview.value.queues[0].name
    }
  } catch (err) {
    overview.value = null
    error.value = err instanceof Error ? err.message : '任务队列总览加载失败'
  } finally {
    loading.value = false
  }
}

async function reload(): Promise<void> {
  await loadOverview()
  if (selectedQueue.value) await loadTasks()
}

/* ==================================================================
 * 任务明细
 * ================================================================== */

async function loadTasks(): Promise<void> {
  if (!selectedQueue.value) {
    tasks.value = []
    hasMore.value = false
    nextCursor.value = null
    return
  }
  tasksLoading.value = true
  taskError.value = ''
  try {
    const res = await getRuntimeTaskList({
      queue: selectedQueue.value,
      state: selectedState.value || undefined,
      pageSize: TASK_PAGE_SIZE,
    })
    tasks.value = Array.isArray(res.tasks) ? res.tasks : []
    hasMore.value = Boolean(res.hasMore)
    nextCursor.value = res.nextCursor ?? null
  } catch (err) {
    tasks.value = []
    hasMore.value = false
    nextCursor.value = null
    taskError.value = err instanceof Error ? err.message : '任务列表加载失败'
  } finally {
    tasksLoading.value = false
  }
}

function reloadTasks(): void {
  void loadTasks()
}

/** 游标翻页：把下一页**追加**到当前列表后面 */
async function loadMore(): Promise<void> {
  if (!selectedQueue.value || !nextCursor.value) return
  loadingMore.value = true
  try {
    const res = await getRuntimeTaskList({
      queue: selectedQueue.value,
      state: selectedState.value || undefined,
      cursor: nextCursor.value,
      pageSize: TASK_PAGE_SIZE,
    })
    const more = Array.isArray(res.tasks) ? res.tasks : []
    // 游标可能回指到已加载的行 —— 按 id 去重，别让同一行出现两次
    const seen = new Set(tasks.value.map((t) => t.id))
    tasks.value = [...tasks.value, ...more.filter((t) => !seen.has(t.id))]
    hasMore.value = Boolean(res.hasMore)
    nextCursor.value = res.nextCursor ?? null
  } catch (err) {
    MessagePlugin.error(err instanceof Error ? err.message : '加载更多失败')
  } finally {
    loadingMore.value = false
  }
}

function selectQueue(name: string): void {
  selectedQueue.value = name
  reloadTasks()
}

/* ==================================================================
 * 动作
 * ================================================================== */

async function handleTaskAction(task: RuntimeTaskVO, action: string): Promise<void> {
  const key = `${task.id}:${action}`
  actingKey.value = key
  try {
    await runRuntimeTaskAction({
      queue: task.queue,
      taskId: task.id,
      action: action as RuntimeTaskAction,
    })
    MessagePlugin.success(`${actionLabel(action)}已提交`)
    await loadTasks()
    await loadOverview()
  } catch (err) {
    MessagePlugin.error(err instanceof Error ? err.message : '任务动作执行失败')
  } finally {
    actingKey.value = ''
  }
}

async function handlePurge(queue: string): Promise<void> {
  purgingQueue.value = queue
  try {
    const res = await purgeArchivedTasks({ queue })
    MessagePlugin.success(`已清理 ${res.deleted} 条归档任务`)
    await loadOverview()
    if (selectedQueue.value === queue) await loadTasks()
  } catch (err) {
    MessagePlugin.error(err instanceof Error ? err.message : '清理归档失败')
  } finally {
    purgingQueue.value = ''
  }
}

/* ==================================================================
 * 展示辅助
 * ================================================================== */

function actionLabel(action: string): string {
  if (action === 'cancel') return '取消'
  if (action === 'run_now') return '立即执行'
  if (action === 'delete') return '删除'
  return action
}

function actionConfirmText(action: string, taskId: string): string {
  if (action === 'delete') return `删除任务 #${taskId}？该任务记录会被移除，不可恢复。`
  if (action === 'cancel') return `取消任务 #${taskId}？`
  if (action === 'run_now') return `立即执行任务 #${taskId}？`
  return `对任务 #${taskId} 执行「${action}」？`
}

function stateText(state: string): string {
  if (state === 'pending') return '待处理'
  if (state === 'active') return '在跑'
  if (state === 'retry') return '待重试'
  if (state === 'completed') return '已完成'
  return state || '未知'
}

function stateTheme(state: string): 'success' | 'warning' | 'primary' | 'default' {
  if (state === 'completed') return 'success'
  if (state === 'retry') return 'warning'
  if (state === 'active') return 'primary'
  return 'default'
}

/** ISO-8601 → "MM-DD HH:mm:ss"（后端给的是 UTC 的 Instant） */
function formatInstant(raw?: string | null): string {
  if (!raw) return '--'
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return raw
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

/** 毫秒 → 人话 */
function formatLatency(ms: number): string {
  if (!ms || ms <= 0) return '--'
  if (ms < 1000) return `${ms} ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`
  return `${(ms / 60_000).toFixed(1)} min`
}

function formatPercent(value: number): string {
  if (!Number.isFinite(value)) return '--'
  return `${(value * 100).toFixed(1)}%`
}

onMounted(() => {
  void reload()
})
</script>

<style lang="less" scoped>
.group-title {
  display: flex;
  align-items: baseline;
  gap: var(--app-space-3);
  padding: var(--app-space-5) 0 var(--app-space-3);

  h3 {
    margin: 0;
    color: var(--td-text-color-primary);
    font-size: var(--app-text-xl);
    font-weight: 600;
  }

  &__hint {
    color: var(--td-text-color-placeholder);
    font-size: var(--app-text-sm);
  }
}

.setting-control--wide {
  min-width: 320px;
  justify-content: flex-end;
}

.stat-pill {
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-1);
  height: 24px;
  padding: 0 var(--app-space-2);
  border-radius: var(--app-radius-sm);
  background: var(--td-bg-color-secondarycontainer);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
  white-space: nowrap;

  b {
    color: var(--td-text-color-primary);
    font-variant-numeric: tabular-nums;
  }
}

.pool-list {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-1);
  width: 100%;
}

.pool-item {
  display: flex;
  align-items: baseline;
  justify-content: flex-end;
  gap: var(--app-space-2);

  &__name {
    color: var(--td-text-color-primary);
    font-size: var(--app-text-md);
    font-weight: 500;
  }

  &__meta {
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-sm);
    font-variant-numeric: tabular-nums;
  }
}

.inline-empty {
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-sm);
}

.queue-pool {
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-sm);
}

.task-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--app-space-3);
  padding-bottom: var(--app-space-3);

  &__select {
    width: 200px;
  }
}

.task-id {
  font-family: var(--td-font-family-mono);
  font-size: var(--app-text-sm);
}

.task-error {
  color: var(--td-error-color);
}

.task-more {
  display: flex;
  justify-content: center;
  padding: var(--app-space-4) 0 0;
}

.snapshot-note {
  margin: 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  text-align: right;
}
</style>
