<template>
  <t-drawer
    :visible="visible"
    :header="false"
    :footer="false"
    width="720px"
    :close-btn="false"
    placement="right"
    attach="body"
    destroy-on-close
    class="automation-runs-drawer"
    @close="emit('close')"
  >
    <div class="runs-drawer">
      <header class="runs-drawer__header">
        <div class="runs-drawer__heading">
          <t-icon name="time" size="18px" class="runs-drawer__icon" />
          <div class="runs-drawer__titles">
            <h3 class="runs-drawer__title">运行历史</h3>
            <p class="runs-drawer__meta">{{ automation?.name || '自动化任务' }}</p>
          </div>
        </div>
        <div class="runs-drawer__actions">
          <t-button
            variant="text"
            shape="square"
            size="small"
            aria-label="刷新"
            :loading="loading"
            @click="loadRuns"
          >
            <template #icon><t-icon name="refresh" /></template>
          </t-button>
          <t-button variant="text" shape="square" size="small" aria-label="关闭" @click="emit('close')">
            <template #icon><t-icon name="close" /></template>
          </t-button>
        </div>
      </header>

      <div class="runs-drawer__body">
        <!-- 加载失败 -->
        <EmptyState
          v-if="errorText && !loading"
          icon="error-circle"
          title="运行历史加载失败"
          :description="errorText"
        >
          <t-button variant="outline" @click="loadRuns">重试</t-button>
        </EmptyState>

        <!-- 骨架屏 -->
        <div v-else-if="loading && runs.length === 0" class="runs-list">
          <div v-for="n in 4" :key="'skel-' + n" class="run-card is-skeleton">
            <t-skeleton animation="gradient" :row-col="[{ width: '50%', height: '16px' }]" />
            <t-skeleton animation="gradient" :row-col="[{ width: '100%', height: '12px' }]" />
          </div>
        </div>

        <!-- 列表 -->
        <div v-else-if="runs.length" class="runs-list">
          <div v-for="run in runs" :key="run.id" class="run-card">
            <div class="run-card__head">
              <t-tag :theme="statusTheme(run.status)" variant="light" size="small">
                {{ statusLabel(run.status) }}
              </t-tag>
              <t-tag v-if="run.triggerKind" theme="default" variant="light" size="small">
                {{ run.triggerKind === 'manual' ? '手动触发' : run.triggerKind }}
              </t-tag>
              <t-tag v-if="run.cancelRequested" theme="warning" variant="light" size="small">
                已请求取消
              </t-tag>
              <span class="run-card__time">{{ formatTime(run.scheduledAt || run.createTime) }}</span>
              <t-button
                v-if="canApprove(run)"
                theme="primary"
                size="small"
                :loading="approvingId === run.id"
                @click="handleApprove(run)"
              >
                放行
              </t-button>
              <t-button
                v-if="cancellable(run)"
                variant="text"
                theme="danger"
                size="small"
                :loading="cancellingId === run.id"
                @click="handleCancel(run)"
              >
                取消
              </t-button>
            </div>

            <p v-if="run.answer" class="run-card__answer">{{ run.answer }}</p>
            <p v-if="run.error" class="run-card__error">{{ run.error }}</p>

            <p class="run-card__meta">
              <span v-if="run.startedAt">开始 {{ formatTime(run.startedAt) }}</span>
              <span v-if="run.finishedAt">结束 {{ formatTime(run.finishedAt) }}</span>
              <span v-if="run.sessionId">会话 {{ run.sessionId }}</span>
            </p>
          </div>

          <div v-if="total > pageSize" class="runs-pagination">
            <t-pagination
              v-model="currentPage"
              :total="total"
              :page-size="pageSize"
              :show-jumper="true"
              @change="loadRuns"
            />
          </div>
        </div>

        <!-- 空状态 -->
        <EmptyState
          v-else-if="!loading"
          icon="time"
          title="还没有运行记录"
          description="点「立即运行」手动触发一次，或者等计划时间到了自动跑。"
        />
      </div>
    </div>
  </t-drawer>
</template>

<script setup lang="ts">
/**
 * 自动化运行历史抽屉
 * ---------------------------------------------------------------
 * 端点：`POST /v1/automations/runs/list`（页码分页，按时间倒序）、
 *      `POST /v1/automations/run/cancel`、
 *      `POST /v1/automations/grant/create`（放行等审批的运行）
 *
 * ⚠️ 取消的语义：**排队中 / 等审批的直接置为 cancelled；运行中的只打取消标记**
 *    （`cancelRequested=true`），等它自己收尾 —— 所以返回的 `status` 可能还是
 *    `running` / `succeeded`，这不是失败。
 *
 * 🔴 **等审批的状态值是 `awaiting_approval`**（后端 `AutomationRunVO` 的 8 值枚举）。
 *    「放行」= 用 `pendingPromptId` 调 `grant/create` ——
 *    **没有独立的 approve 端点**，而且 `confirm` 档的每一次运行都要单独放行。
 */
import { ref, watch } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import EmptyState from '@/components/EmptyState.vue'
import { cancelAutomationRun, createAutomationGrant, listAutomationRuns } from '@/api/automation'
import type { Automation, AutomationRun } from '@/types/automation'

const PAGE_SIZE = 10

const props = defineProps<{
  /** 抽屉是否可见 */
  visible: boolean
  /** 所属自动化；`null` 时不加载 */
  automation: Automation | null
}>()

const emit = defineEmits<{ (e: 'close'): void }>()

const runs = ref<AutomationRun[]>([])
const loading = ref(false)
const errorText = ref('')
const total = ref(0)
const currentPage = ref(1)
const pageSize = PAGE_SIZE
const cancellingId = ref<string | null>(null)
const approvingId = ref<string | null>(null)

/** ISO-8601 → 本地时间 */
function formatTime(value: string | null | undefined): string {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('zh-CN', { hour12: false })
}

/** 状态 → 文案 */
function statusLabel(status: string | null): string {
  switch (status) {
    case 'queued':
      return '排队中'
    case 'running':
      return '运行中'
    case 'succeeded':
      return '成功'
    case 'failed':
      return '失败'
    case 'cancelled':
      return '已取消'
    case 'skipped':
      return '已跳过'
    case 'awaiting_approval':
      return '等审批'
    case 'needs_attention':
      return '需处理'
    default:
      return status || '未知'
  }
}

/** 状态 → tag 主题 */
function statusTheme(status: string | null): 'success' | 'danger' | 'warning' | 'primary' | 'default' {
  switch (status) {
    case 'succeeded':
      return 'success'
    case 'failed':
    case 'needs_attention':
      return 'danger'
    case 'cancelled':
    case 'awaiting_approval':
      return 'warning'
    case 'running':
    case 'queued':
      return 'primary'
    default:
      return 'default'
  }
}

/** 只有还没跑完的才给「取消」 */
function cancellable(run: AutomationRun): boolean {
  if (run.cancelRequested) return false
  return (
    run.status === 'queued' ||
    run.status === 'running' ||
    run.status === 'awaiting_approval'
  )
}

/** 等审批且拿到 promptId 的才能放行（promptId 是 `grant/create` 的必填项） */
function canApprove(run: AutomationRun): boolean {
  return run.status === 'awaiting_approval' && !!run.pendingPromptId
}

/**
 * 放行一次等审批的运行 —— `POST /v1/automations/grant/create`。
 *
 * ⚠️ **没有独立的「审批」端点** —— 放行就是建一条带 `promptId` 的授权，
 *    后端会顺带把这条运行推上队列。
 */
async function handleApprove(run: AutomationRun): Promise<void> {
  const target = props.automation
  if (!target || !run.pendingPromptId || approvingId.value) return
  approvingId.value = run.id
  try {
    await createAutomationGrant({ id: target.id, promptId: run.pendingPromptId })
    MessagePlugin.success('已放行，运行已重新入队')
    await loadRuns()
  } catch (e) {
    MessagePlugin.error(e instanceof Error ? e.message : '放行失败')
  } finally {
    approvingId.value = null
  }
}

/** 拉运行历史 */
async function loadRuns(): Promise<void> {
  const target = props.automation
  if (!target) return
  loading.value = true
  errorText.value = ''
  try {
    const meta = await listAutomationRuns({
      id: target.id,
      current: currentPage.value,
      size: pageSize,
    })
    runs.value = meta.data
    total.value = meta.total ?? meta.data.length
  } catch (e) {
    errorText.value = e instanceof Error ? e.message : '运行历史加载失败'
    runs.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

/** 取消一次运行 */
async function handleCancel(run: AutomationRun): Promise<void> {
  if (cancellingId.value) return
  cancellingId.value = run.id
  try {
    const updated = await cancelAutomationRun({ runId: run.id })
    // 排队中 / 等审批的会直接变成 cancelled；运行中的只打取消标记
    runs.value = runs.value.map((item) => (item.id === run.id ? updated : item))
    MessagePlugin.success(
      updated?.status === 'cancelled' ? '运行已取消' : '已请求取消，等本次运行收尾后生效',
    )
  } catch (e) {
    // 20055 = 运行记录不存在 / 已结束
    MessagePlugin.error(e instanceof Error ? e.message : '取消失败')
  } finally {
    cancellingId.value = null
  }
}

watch(
  () => [props.visible, props.automation?.id] as const,
  ([visible]) => {
    if (visible) {
      currentPage.value = 1
      void loadRuns()
    }
  },
  { immediate: true },
)
</script>

<style lang="less">
.automation-runs-drawer {
  .t-drawer__body {
    padding: 0;
  }
}
</style>

<style scoped lang="less">
.runs-drawer {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.runs-drawer__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  flex-shrink: 0;
  padding: var(--app-space-3) var(--app-space-3) var(--app-space-3) var(--app-space-4);
  border-bottom: 1px solid var(--td-component-stroke);
}

.runs-drawer__heading {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  min-width: 0;
}

.runs-drawer__icon {
  flex-shrink: 0;
  color: var(--td-text-color-secondary);
}

.runs-drawer__titles {
  min-width: 0;
}

.runs-drawer__title {
  margin: 0;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-lg);
  font-weight: 600;
  line-height: 24px;
}

.runs-drawer__meta {
  margin: 2px 0 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 16px;
}

.runs-drawer__actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.runs-drawer__body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: var(--app-space-4);
}

.runs-list {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
}

.run-card {
  padding: var(--app-space-3) var(--app-space-4);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-container);

  &.is-skeleton {
    display: flex;
    flex-direction: column;
    gap: var(--app-space-2);
  }
}

.run-card__head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--app-space-2);
}

.run-card__time {
  margin-left: auto;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
}

.run-card__answer {
  margin: var(--app-space-2) 0 0;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-md);
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}

.run-card__error {
  margin: var(--app-space-2) 0 0;
  color: var(--td-error-color);
  font-size: var(--app-text-md);
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}

.run-card__meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--app-space-3);
  margin: var(--app-space-2) 0 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 16px;
}

.runs-pagination {
  display: flex;
  justify-content: flex-end;
  padding-top: var(--app-space-2);
}
</style>
