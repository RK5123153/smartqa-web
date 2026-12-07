<template>
  <main class="automation-page">
    <!-- 页头标题行 -->
    <header class="automation-header">
      <div class="automation-title-row">
        <h2>
          <t-icon name="system-application" size="24px" />
          <span>自动化</span>
        </h2>
        <div class="automation-header-actions">
          <div class="automation-search">
            <t-input
              v-model="keyword"
              placeholder="搜索自动化"
              aria-label="搜索自动化"
              clearable
              @enter="handleSearch"
              @clear="handleSearch"
            >
              <template #prefix-icon><t-icon name="search" size="16px" /></template>
            </t-input>
          </div>
          <t-button
            variant="text"
            theme="default"
            size="small"
            class="automation-action-btn"
            :loading="loading"
            @click="reload"
          >
            <template #icon><t-icon name="refresh" size="16px" /></template>
            刷新
          </t-button>
          <t-button
            variant="text"
            theme="default"
            size="small"
            class="automation-action-btn"
            @click="openCreate"
          >
            <template #icon><t-icon name="add" size="16px" /></template>
            新建自动化
          </t-button>
        </div>
      </div>
      <p class="automation-subtitle">{{ subtitle }}</p>
    </header>

    <!-- 工具条：两个 tab 接 `enabled` -->
    <div class="automation-toolbar">
      <div class="automation-filter-tabs" role="tablist" aria-label="自动化状态">
        <button
          v-for="tab in TABS"
          :key="tab.key"
          type="button"
          role="tab"
          class="automation-filter-tab"
          :class="{ 'is-active': activeTab === tab.key }"
          :aria-selected="activeTab === tab.key"
          @click="selectTab(tab.key)"
        >
          <t-icon :name="tab.icon" size="14px" />
          <span>{{ tab.label }}</span>
        </button>
      </div>
    </div>

    <!-- 内容区 -->
    <div class="automation-main">
      <!-- 加载失败 -->
      <EmptyState
        v-if="listError && !loading"
        icon="error-circle"
        title="自动化列表加载失败"
        :description="listError"
      >
        <t-button variant="outline" @click="reload">重新加载</t-button>
      </EmptyState>

      <!-- 骨架屏 -->
      <div v-else-if="loading && automations.length === 0" class="automation-card-wrap">
        <div v-for="n in 4" :key="'skel-' + n" class="automation-card is-skeleton">
          <t-skeleton animation="gradient" :row-col="[{ width: '45%', height: '18px' }]" />
          <t-skeleton
            animation="gradient"
            :row-col="[{ width: '100%', height: '12px' }, { width: '70%', height: '12px' }]"
          />
        </div>
      </div>

      <!-- 列表 -->
      <div v-else-if="automations.length" class="automation-card-wrap">
        <div v-for="item in automations" :key="item.id" class="automation-card">
          <div class="automation-card__head">
            <div class="automation-card__title">
              <span class="automation-card__name" :title="item.name || ''">
                {{ item.name || '未命名自动化' }}
              </span>
              <t-tag :theme="item.enabled ? 'success' : 'default'" variant="light" size="small">
                {{ item.enabled ? '启用中' : '已暂停' }}
              </t-tag>
              <t-tag v-if="item.lastRunStatus" :theme="statusTheme(item.lastRunStatus)" variant="light" size="small">
                上次{{ statusLabel(item.lastRunStatus) }}
              </t-tag>
              <t-tag v-if="item.activeRunStatus" theme="primary" variant="light" size="small">
                正在运行
              </t-tag>
              <t-tag v-if="(item.consecutiveFailures ?? 0) > 0" theme="danger" variant="light" size="small">
                连续失败 {{ item.consecutiveFailures }} 次
              </t-tag>
            </div>
          </div>

          <p v-if="item.description" class="automation-card__desc">{{ item.description }}</p>

          <p class="automation-card__meta">
            <span class="automation-card__cron" :title="cronText(item)">
              <t-icon name="time" size="12px" />
              {{ cronText(item) }}
            </span>
            <span v-if="item.nextRunAt">下次 {{ formatTime(item.nextRunAt) }}</span>
            <span v-if="item.lastRunAt">上次 {{ formatTime(item.lastRunAt) }}</span>
            <span v-if="!item.enabled && item.pausedReason" class="automation-card__paused">
              {{ item.pausedReason }}
            </span>
          </p>

          <div class="automation-card__actions">
            <t-button
              variant="text"
              theme="default"
              size="small"
              :loading="runningId === item.id"
              @click="handleRunNow(item)"
            >
              <template #icon><t-icon name="play-circle" size="16px" /></template>
              立即运行
            </t-button>
            <t-button
              v-if="item.enabled"
              variant="text"
              theme="default"
              size="small"
              :loading="togglingId === item.id"
              @click="handlePause(item)"
            >
              <template #icon><t-icon name="pause-circle" size="16px" /></template>
              暂停
            </t-button>
            <t-button
              v-else
              variant="text"
              theme="default"
              size="small"
              :loading="togglingId === item.id"
              @click="handleResume(item)"
            >
              <template #icon><t-icon name="play-circle" size="16px" /></template>
              恢复
            </t-button>
            <t-button variant="text" theme="default" size="small" @click="openEdit(item)">
              <template #icon><t-icon name="edit" size="16px" /></template>
              编辑
            </t-button>
            <t-button variant="text" theme="default" size="small" @click="openRuns(item)">
              <template #icon><t-icon name="time" size="16px" /></template>
              运行历史
            </t-button>
            <t-button variant="text" theme="default" size="small" @click="openGrants(item)">
              <template #icon><t-icon name="secured" size="16px" /></template>
              授权
            </t-button>
            <t-button variant="text" theme="danger" size="small" @click="confirmDelete(item)">
              <template #icon><t-icon name="delete" size="16px" /></template>
              删除
            </t-button>
          </div>
        </div>

        <!-- 分页 -->
        <div v-if="total > pageSize" class="automation-pagination">
          <t-pagination
            v-model="currentPage"
            :total="total"
            :page-size="pageSize"
            :show-jumper="true"
            @change="loadList"
          />
        </div>
      </div>

      <!-- 搜索 / tab 无结果 -->
      <EmptyState
        v-else-if="!loading && hasFilter"
        icon="search"
        title="没有找到匹配的自动化"
        description="换个关键词或状态试试，或者清空筛选条件。"
      >
        <t-button variant="outline" @click="resetFilters">清空筛选</t-button>
      </EmptyState>

      <!-- 空状态 -->
      <EmptyState
        v-else-if="!loading"
        icon="system-application"
        title="还没有自动化任务"
        description="按计划自动触发问答任务，并把结果沉淀到知识库或通知渠道。"
      >
        <t-button theme="primary" @click="openCreate">
          <template #icon><t-icon name="add" /></template>
          新建自动化
        </t-button>
      </EmptyState>
    </div>

    <!-- 编辑器（新建 / 编辑） -->
    <AutomationEditorModal
      v-model:visible="editorVisible"
      :mode="editorMode"
      :automation="editorTarget"
      @success="handleEditorSuccess"
    />

    <!-- 运行历史 -->
    <AutomationRunsDrawer
      :visible="runsVisible"
      :automation="drawerTarget"
      @close="runsVisible = false"
    />

    <!-- 授权管理 -->
    <AutomationGrantsDrawer
      :visible="grantsVisible"
      :automation="drawerTarget"
      @close="grantsVisible = false"
    />

    <!-- 删除二次确认 -->
    <t-dialog
      :visible="deleteDialogVisible"
      header="删除自动化"
      :confirm-btn="{ content: '删除', theme: 'danger', loading: deleting }"
      cancel-btn="取消"
      :close-on-esc="true"
      :close-on-overlay-click="false"
      @confirm="handleDeleteConfirm"
      @close="deleteDialogVisible = false"
    >
      确定要删除自动化「{{ pendingDelete?.name || '未命名自动化' }}」吗？删除后不可恢复。
    </t-dialog>
  </main>
</template>

<script setup lang="ts">
/**
 * 自动化任务列表
 * ---------------------------------------------------------------
 * 接入 `smartqa-service` §自动化与通知（16 条，模块 smartqa-chat）。
 *
 * 🔴 **口径**：
 *   - 两个 tab 接 `enabled`：**启用中** → `enabled=true`，**已暂停** → `enabled=false`，
 *     **全部** → 不传 `enabled`。
 *   - 搜索接 `keyword`。
 *   - cron 一律 **6 段（秒起）** `秒 分 时 日 月 周`；`@daily` 这类 descriptor 不支持（→ `20054`）。
 *   - `trigger.timezone` 是 **IANA 名**（如 `Asia/Shanghai`），空 = UTC。
 *   - ⚠️ `lastRunStatus` 没有运行过时是**空字符串 `""`**，不是 `null` —— 这里的 tag 用 `v-if` 判真值。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { MessagePlugin } from 'tdesign-vue-next'
import EmptyState from '@/components/EmptyState.vue'
import AutomationEditorModal from '@/views/automation/AutomationEditorModal.vue'
import AutomationRunsDrawer from '@/views/automation/AutomationRunsDrawer.vue'
import AutomationGrantsDrawer from '@/views/automation/AutomationGrantsDrawer.vue'
import {
  deleteAutomation,
  getAutomationDetail,
  listAutomations,
  pauseAutomation,
  resumeAutomation,
  runAutomationNow,
} from '@/api/automation'
import type { Automation } from '@/types/automation'

const route = useRoute()

/** 每页条数（后端 `BasePageQuery` 默认 10，上限 100） */
const PAGE_SIZE = 10

/** 状态 tab —— 只有两个是「接 `enabled`」的，「全部」不传该字段 */
type TabKey = 'all' | 'enabled' | 'disabled'

const TABS: Array<{ key: TabKey; label: string; icon: string }> = [
  { key: 'all', label: '全部', icon: 'app' },
  { key: 'enabled', label: '启用中', icon: 'play-circle' },
  { key: 'disabled', label: '已暂停', icon: 'pause-circle' },
]

/** 列表数据 */
const automations = ref<Automation[]>([])
const loading = ref(false)
const listError = ref('')
const total = ref(0)
const currentPage = ref(1)
const pageSize = PAGE_SIZE

/** 筛选 */
const keyword = ref('')
const activeTab = ref<TabKey>('all')

/** 行内动作的 loading */
const runningId = ref<string | null>(null)
const togglingId = ref<string | null>(null)

/** 编辑器 */
const editorVisible = ref(false)
const editorMode = ref<'create' | 'edit'>('create')
const editorTarget = ref<Automation | null>(null)

/** 抽屉 */
const runsVisible = ref(false)
const grantsVisible = ref(false)
const drawerTarget = ref<Automation | null>(null)

/** 删除 */
const deleteDialogVisible = ref(false)
const deleting = ref(false)
const pendingDelete = ref<Automation | null>(null)

/** 是否带了筛选条件（区分「没有任务」和「没搜到」） */
const hasFilter = computed(() => keyword.value.trim() !== '' || activeTab.value !== 'all')

/** 副标题 */
const subtitle = computed(() =>
  total.value > 0
    ? `共 ${total.value} 个自动化任务`
    : '按计划自动触发问答任务，并把结果沉淀到知识库或通知渠道。',
)

/** ISO-8601 → 本地时间 */
function formatTime(value: string | null | undefined): string {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('zh-CN', { hour12: false })
}

/** 触发条件文案 —— cron 表达式 + 时区 */
function cronText(item: Automation): string {
  const trigger = item.trigger
  if (!trigger) return '未配置触发条件'
  if (trigger.type === 'once') {
    return `只跑一次 · ${formatTime(trigger.at)}`
  }
  const expr = trigger.expr || '未配置'
  return `${expr}${trigger.timezone ? ` · ${trigger.timezone}` : ' · UTC'}`
}

/** 状态 → 文案 */
function statusLabel(status: string | null): string {
  switch (status) {
    case 'succeeded':
      return '成功'
    case 'failed':
      return '失败'
    case 'cancelled':
      return '已取消'
    case 'running':
      return '运行中'
    case 'queued':
      return '排队中'
    case 'skipped':
      return '已跳过'
    // ⚠️ 后端的状态值是 `awaiting_approval`（8 值枚举），不是 `pending_approval`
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

/* ==================================================================
 * 数据加载
 * ================================================================== */

async function loadList(): Promise<void> {
  loading.value = true
  listError.value = ''
  try {
    const text = keyword.value.trim()
    const meta = await listAutomations({
      current: currentPage.value,
      size: pageSize,
      // 「全部」不传 enabled —— 后端按「不传 = 全部」处理
      ...(activeTab.value === 'enabled' ? { enabled: true } : {}),
      ...(activeTab.value === 'disabled' ? { enabled: false } : {}),
      ...(text ? { keyword: text } : {}),
    })
    automations.value = meta.data
    total.value = meta.total ?? meta.data.length
  } catch (e) {
    listError.value = e instanceof Error ? e.message : '自动化列表加载失败'
    automations.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

function reload(): void {
  void loadList()
}

/** 搜索（回车 / 清空时触发） */
function handleSearch(): void {
  currentPage.value = 1
  void loadList()
}

/** 切状态 tab */
function selectTab(key: TabKey): void {
  if (activeTab.value === key) return
  activeTab.value = key
  currentPage.value = 1
  void loadList()
}

/** 清空筛选 */
function resetFilters(): void {
  keyword.value = ''
  activeTab.value = 'all'
  currentPage.value = 1
  void loadList()
}

/* ==================================================================
 * 交互
 * ================================================================== */

/** 新建 */
function openCreate(): void {
  editorMode.value = 'create'
  editorTarget.value = null
  editorVisible.value = true
}

/** 编辑 */
function openEdit(item: Automation): void {
  editorMode.value = 'edit'
  editorTarget.value = item
  editorVisible.value = true
}

/** 保存成功 → 刷新列表 */
function handleEditorSuccess(): void {
  void loadList()
}

/** 运行历史 */
function openRuns(item: Automation): void {
  drawerTarget.value = item
  runsVisible.value = true
}

/**
 * 深链：`/platform/automations/:automationId` → 直接打开该自动化的运行历史。
 *
 * ⚠️ 后端「等审批」的通知 link 就是 `/platform/automations/<id>`
 *    （`PendingNotificationVO` L96），用户点通知要能一步落到**放行入口**上，
 *    而不是停在列表页自己找。
 */
async function openRunsFromRoute(): Promise<void> {
  const raw = route.params.automationId
  const id = typeof raw === 'string' ? raw : ''
  if (!id) return
  try {
    const detail = await getAutomationDetail({ id })
    drawerTarget.value = detail
    runsVisible.value = true
  } catch (err) {
    MessagePlugin.error(err instanceof Error ? err.message : '自动化详情加载失败')
  }
}

/** 授权管理 */
function openGrants(item: Automation): void {
  drawerTarget.value = item
  grantsVisible.value = true
}

/** 立即运行 —— 返回的是本次运行记录（刚入队时 `status=queued`） */
async function handleRunNow(item: Automation): Promise<void> {
  if (runningId.value) return
  runningId.value = item.id
  try {
    await runAutomationNow({ id: item.id })
    MessagePlugin.success('已触发一次运行，可在「运行历史」里查看进度')
    // 列表上的 lastRunAt / activeRunStatus 会变，重新拉一遍
    void loadList()
  } catch (e) {
    // 20056 = 上一次还没跑完
    MessagePlugin.error(e instanceof Error ? e.message : '触发运行失败')
  } finally {
    runningId.value = null
  }
}

/** 暂停 */
async function handlePause(item: Automation): Promise<void> {
  if (togglingId.value) return
  togglingId.value = item.id
  try {
    const updated = await pauseAutomation({ id: item.id })
    replaceRow(updated)
    MessagePlugin.success('已暂停，暂停后不再按计划触发')
  } catch (e) {
    MessagePlugin.error(e instanceof Error ? e.message : '暂停失败')
  } finally {
    togglingId.value = null
  }
}

/** 恢复 —— 重新从现在排期，暂停期间错过的运行不补跑 */
async function handleResume(item: Automation): Promise<void> {
  if (togglingId.value) return
  togglingId.value = item.id
  try {
    const updated = await resumeAutomation({ id: item.id })
    replaceRow(updated)
    MessagePlugin.success('已恢复，暂停期间错过的运行不会补跑')
  } catch (e) {
    MessagePlugin.error(e instanceof Error ? e.message : '恢复失败')
  } finally {
    togglingId.value = null
  }
}

/** 用后端返回的最新行替换本地那一行 */
function replaceRow(updated: Automation): void {
  if (!updated?.id) {
    void loadList()
    return
  }
  automations.value = automations.value.map((item) => (item.id === updated.id ? updated : item))
}

/** 删除二次确认 */
function confirmDelete(item: Automation): void {
  pendingDelete.value = item
  deleteDialogVisible.value = true
}

/** 真正执行删除 */
async function handleDeleteConfirm(): Promise<void> {
  const target = pendingDelete.value
  if (!target) return
  deleting.value = true
  try {
    await deleteAutomation({ id: target.id })
    MessagePlugin.success(`自动化「${target.name || '未命名自动化'}」已删除`)
    deleteDialogVisible.value = false
    pendingDelete.value = null
    if (drawerTarget.value?.id === target.id) {
      runsVisible.value = false
      grantsVisible.value = false
      drawerTarget.value = null
    }
    // 删掉当前页最后一条时回退一页
    if (automations.value.length === 1 && currentPage.value > 1) currentPage.value -= 1
    void loadList()
  } catch (e) {
    // 20050 = 不存在；20057 = 有运行中的任务
    MessagePlugin.error(e instanceof Error ? e.message : '删除失败')
  } finally {
    deleting.value = false
  }
}

/* ==================================================================
 * 生命周期
 * ================================================================== */

onMounted(() => {
  void loadList()
  void openRunsFromRoute()
})

// 深链切换（从通知跳进来）→ 换目标自动化
watch(
  () => route.params.automationId,
  () => {
    void openRunsFromRoute()
  },
)
</script>

<style scoped lang="less">
.automation-page {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: var(--app-space-5) var(--app-space-8) 0;
  background: var(--td-bg-color-page);
  color: var(--td-text-color-primary);
}

.automation-header {
  flex-shrink: 0;
  margin-bottom: var(--app-space-3);
}

.automation-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-4);

  h2 {
    display: flex;
    align-items: center;
    gap: var(--app-space-2);
    margin: 0;
    font-family: var(--app-font-family);
    font-size: var(--app-text-4xl);
    font-weight: 600;
    line-height: 32px;
  }
}

.automation-header-actions {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
}

.automation-search {
  flex-shrink: 0;
  width: 260px;

  :deep(.t-input) {
    border-radius: var(--app-radius-sm);
  }
}

.automation-action-btn {
  width: auto;
  min-height: 32px;
  padding: 0 var(--app-space-3);
  gap: var(--app-space-2);
  font-size: var(--app-text-md);
  color: var(--td-text-color-primary);
  background: var(--td-bg-color-container);
  box-shadow: none;

  &:hover:not(:disabled) {
    background: var(--td-bg-color-container-hover);
  }
}

.automation-subtitle {
  margin: var(--app-space-1) 0 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-base);
  line-height: 20px;
}

.automation-toolbar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  min-height: 44px;
  padding-bottom: var(--app-space-2);
  border-bottom: 1px solid var(--td-component-stroke);
}

.automation-filter-tabs {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  overflow-x: auto;
  scrollbar-width: none;
}

.automation-filter-tab {
  position: relative;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-1);
  height: 32px;
  padding: 0 var(--app-space-3);
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--td-text-color-secondary);
  font: inherit;
  font-size: var(--app-text-base);
  cursor: pointer;
  transition: background var(--app-motion-fast) ease, color var(--app-motion-fast) ease;

  &:hover {
    background: var(--td-bg-color-container-hover);
    color: var(--td-text-color-primary);
  }

  &.is-active {
    background: var(--td-bg-color-secondarycontainer);
    color: var(--td-brand-color);
    font-weight: 600;
  }
}

.automation-main {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
}

.automation-card-wrap {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
  padding: var(--app-space-3) 0 var(--app-space-6);
}

.automation-card {
  padding: var(--app-space-4);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-container);
  transition: border-color var(--app-motion-fast) ease;

  &:hover {
    border-color: var(--td-brand-color);
  }

  &.is-skeleton {
    display: flex;
    flex-direction: column;
    gap: var(--app-space-2);
    cursor: default;

    &:hover {
      border-color: var(--td-component-stroke);
    }
  }
}

.automation-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
}

.automation-card__title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--app-space-2);
  min-width: 0;
}

.automation-card__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-lg);
  font-weight: 600;
  line-height: 24px;
}

.automation-card__desc {
  margin: var(--app-space-2) 0 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-md);
  line-height: 20px;
}

.automation-card__meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--app-space-3);
  margin: var(--app-space-2) 0 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 16px;
}

.automation-card__cron {
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-1);
  font-family: var(--app-font-family-mono);
}

.automation-card__paused {
  color: var(--td-warning-color);
}

.automation-card__actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--app-space-1);
  margin-top: var(--app-space-3);
  padding-top: var(--app-space-3);
  border-top: 1px solid var(--td-component-stroke);
}

.automation-pagination {
  display: flex;
  justify-content: flex-end;
  padding-top: var(--app-space-3);
}

@media (max-width: 720px) {
  .automation-page {
    padding: var(--app-space-4) var(--app-space-4) 0;
  }

  .automation-search {
    width: 180px;
  }
}
</style>
