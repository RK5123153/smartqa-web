<template>
  <section class="notification-panel">
    <!-- 头部：标题 + 未读角标 + 全部已读 -->
    <header class="notification-panel__header">
      <div class="notification-panel__heading">
        <t-icon name="notification" size="18px" class="notification-panel__icon" />
        <h3 class="notification-panel__title">通知</h3>
        <t-tag v-if="unread > 0" theme="danger" variant="light" size="small">
          {{ unread }} 条未读
        </t-tag>
      </div>
      <div class="notification-panel__actions">
        <t-button
          variant="text"
          theme="default"
          size="small"
          :disabled="unread === 0"
          :loading="marking"
          @click="handleMarkAllRead"
        >
          全部已读
        </t-button>
        <t-button
          variant="text"
          shape="square"
          size="small"
          aria-label="刷新"
          :loading="loading"
          @click="reload"
        >
          <template #icon><t-icon name="refresh" /></template>
        </t-button>
        <t-button
          variant="text"
          shape="square"
          size="small"
          aria-label="关闭"
          @click="emit('close')"
        >
          <template #icon><t-icon name="close" /></template>
        </t-button>
      </div>
    </header>

    <div class="notification-panel__body">
      <!-- 加载失败 -->
      <EmptyState
        v-if="errorText && !loading"
        compact
        icon="error-circle"
        title="通知加载失败"
        :description="errorText"
      >
        <t-button variant="outline" size="small" @click="reload">重试</t-button>
      </EmptyState>

      <!-- 骨架屏 -->
      <div v-else-if="loading && items.length === 0" class="notification-list">
        <div v-for="n in 3" :key="'skel-' + n" class="notification-item is-skeleton">
          <t-skeleton animation="gradient" :row-col="[{ width: '60%', height: '16px' }]" />
          <t-skeleton animation="gradient" :row-col="[{ width: '100%', height: '12px' }]" />
        </div>
      </div>

      <template v-else>
        <!-- 待处理（pending 是**数组**，不是条数） -->
        <div v-if="pending.length" class="notification-section">
          <p class="notification-section__title">
            待处理
            <span class="notification-section__count">{{ pending.length }}</span>
          </p>
          <div class="notification-list">
            <div
              v-for="item in pending"
              :key="'pending-' + item.id"
              class="notification-item is-pending"
              :class="{ 'is-clickable': !!item.link }"
              :role="item.link ? 'button' : undefined"
              :tabindex="item.link ? 0 : undefined"
              @click="handleNavigate(item.link)"
              @keydown.enter.prevent="handleNavigate(item.link)"
            >
              <div class="notification-item__head">
                <t-tag :theme="kindTheme(item.kind)" variant="light" size="small">
                  {{ kindLabel(item.kind) }}
                </t-tag>
                <span class="notification-item__time">{{ formatTime(item.createTime) }}</span>
              </div>
              <p class="notification-item__title">{{ item.title || '未命名通知' }}</p>
              <p v-if="item.link" class="notification-item__link">
                <t-icon name="link" size="12px" />
                {{ item.link }}
              </p>
            </div>
          </div>
          <p class="notification-section__hint">
            「待处理」是还没人管的活（目前只有等人工放行）；<strong>标记已读不会把它清掉</strong>。
          </p>
        </div>

        <!-- 通知历史（items） -->
        <div class="notification-section">
          <p v-if="pending.length" class="notification-section__title">
            通知历史
            <span class="notification-section__count">{{ items.length }}</span>
          </p>

          <div v-if="items.length" class="notification-list">
            <div
              v-for="item in items"
              :key="item.id"
              class="notification-item"
              :class="{ 'is-unread': item.read === false }"
            >
              <div class="notification-item__head">
                <t-tag :theme="kindTheme(item.kind)" variant="light" size="small">
                  {{ kindLabel(item.kind) }}
                </t-tag>
                <t-tag v-if="item.read === false" theme="danger" variant="light" size="small">
                  未读
                </t-tag>
                <span class="notification-item__time">{{ formatTime(item.createTime) }}</span>
              </div>
              <p class="notification-item__title">{{ item.title || '未命名通知' }}</p>
              <p v-if="item.content" class="notification-item__content">{{ item.content }}</p>
            </div>

            <!-- 游标分页：nextCursor 为 null 表示没有下一页 -->
            <t-button
              v-if="nextCursor"
              variant="text"
              theme="default"
              size="small"
              class="notification-more"
              :loading="loadingMore"
              @click="handleLoadMore"
            >
              加载更多
            </t-button>
          </div>

          <EmptyState
            v-else-if="!loading"
            compact
            icon="notification"
            title="还没有通知"
            description="自动化跑成功 / 失败 / 等审批 / 被暂停时，会在这里收到站内信。"
          />
        </div>
      </template>
    </div>

    <footer v-if="readCount > 0 || unread > 0" class="notification-panel__footer">
      <span>未读 {{ unread }}</span>
      <span>已读 {{ readCount }}</span>
    </footer>
  </section>
</template>

<script setup lang="ts">
/**
 * 站内通知面板
 * ---------------------------------------------------------------
 * 端点：`GET /v1/notifications/list`（**GET + query**，游标分页）、
 *      `POST /v1/notifications/read`（全部已读，返影响行数）
 *
 * 🔴 **两处实测口径**：
 *   1. `data` 是**对象** `{items, pending, unread, readCount, nextCursor}`，**不是裸数组**。
 *   2. `pending` 是**数组**（`PendingNotification[]`，每项 `{id,title,kind,link,createTime}`），
 *      **不是条数** —— BACKFILL-API.md 的 VO 字典把它写成了 `long`，以源码和线上响应为准。
 *      标记已读**不会**把待处理项清掉。
 *
 * ⚠️ 本组件**只管自己**（数据 + 渲染），不碰任何顶栏 / 布局文件。
 *    父组件通过 `unread-change` 事件拿未读数渲染角标，通过 `navigate` 事件接跳转。
 */
import { ref, watch } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import EmptyState from '@/components/EmptyState.vue'
import { listNotifications, markAllNotificationsRead } from '@/api/automation'
import type { Notification, PendingNotification } from '@/types/automation'

const props = withDefaults(
  defineProps<{
    /**
     * 面板是否可见 —— 挂在 popup / drawer 里时由父组件控制。
     * 变成 `true` 时自动拉一次；也支持父组件用 `ref` 调 `reload()` 手动刷新。
     */
    visible?: boolean
    /** 一页多少条（后端默认 20，最多 100） */
    limit?: number
  }>(),
  { visible: true, limit: 20 },
)

const emit = defineEmits<{
  /** 父组件要点关闭按钮时 */
  (e: 'close'): void
  /** 未读数变化 —— 父组件用它渲染顶栏角标 */
  (e: 'unread-change', unread: number): void
  /** 全部已读成功 —— 带上影响行数 */
  (e: 'read-all', count: number): void
  /** 点了带 `link` 的待处理项 —— 父组件自己决定怎么跳（组件不碰路由） */
  (e: 'navigate', link: string): void
}>()

const items = ref<Notification[]>([])
/** 🔴 数组，不是条数 */
const pending = ref<PendingNotification[]>([])
const unread = ref(0)
const readCount = ref(0)
/** 下一页游标；`null` = 没有下一页 */
const nextCursor = ref<string | null>(null)

const loading = ref(false)
const loadingMore = ref(false)
const marking = ref(false)
const errorText = ref('')

/** ISO-8601 → 本地时间 */
function formatTime(value: string | null | undefined): string {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('zh-CN', { hour12: false })
}

/** 通知种类 → 文案 */
function kindLabel(kind: string | null): string {
  switch (kind) {
    case 'automation_success':
      return '成功'
    case 'automation_failed':
      return '失败'
    case 'automation_approval':
      return '待审批'
    case 'automation_paused':
      return '已暂停'
    default:
      return kind || '通知'
  }
}

/** 通知种类 → tag 主题 */
function kindTheme(kind: string | null): 'success' | 'danger' | 'warning' | 'default' {
  switch (kind) {
    case 'automation_success':
      return 'success'
    case 'automation_failed':
      return 'danger'
    case 'automation_approval':
      return 'warning'
    default:
      return 'default'
  }
}

/** 把未读数同步给父组件（角标用） */
function syncUnread(): void {
  emit('unread-change', unread.value)
}

/** 拉第一页 */
async function load(): Promise<void> {
  loading.value = true
  errorText.value = ''
  try {
    const data = await listNotifications({ limit: props.limit })
    items.value = data.items
    pending.value = data.pending
    unread.value = data.unread
    readCount.value = data.readCount
    nextCursor.value = data.nextCursor
    syncUnread()
  } catch (e) {
    errorText.value = e instanceof Error ? e.message : '通知加载失败'
    items.value = []
    pending.value = []
    unread.value = 0
    readCount.value = 0
    nextCursor.value = null
    syncUnread()
  } finally {
    loading.value = false
  }
}

/** 游标分页：拿 nextCursor 续上一页 */
async function handleLoadMore(): Promise<void> {
  if (!nextCursor.value || loadingMore.value) return
  loadingMore.value = true
  try {
    const data = await listNotifications({ limit: props.limit, cursor: nextCursor.value })
    items.value = [...items.value, ...data.items]
    // pending / 计数以最新一页为准
    pending.value = data.pending
    unread.value = data.unread
    readCount.value = data.readCount
    nextCursor.value = data.nextCursor
    syncUnread()
  } catch (e) {
    MessagePlugin.error(e instanceof Error ? e.message : '加载更多失败')
  } finally {
    loadingMore.value = false
  }
}

/** 全部已读 —— `POST /v1/notifications/read`（返影响行数） */
async function handleMarkAllRead(): Promise<void> {
  if (marking.value) return
  marking.value = true
  try {
    const count = await markAllNotificationsRead()
    MessagePlugin.success(count > 0 ? `已把 ${count} 条通知标为已读` : '没有未读通知')
    emit('read-all', count)
    // 重新拉一遍：read 标记和 unread 计数都要以后端为准
    // ⚠️ pending 不会被「已读」清掉 —— 这是后端口径，不是 bug
    await load()
  } catch (e) {
    MessagePlugin.error(e instanceof Error ? e.message : '标记已读失败')
  } finally {
    marking.value = false
  }
}

/** 点了带 link 的待处理项 —— 只发事件，路由交给父组件 */
function handleNavigate(link: string | null): void {
  if (!link) return
  emit('navigate', link)
}

/** 手动刷新（父组件可通过 ref 调用） */
function reload(): void {
  void load()
}

defineExpose({
  /** 手动刷新（例：父组件在别处触发运行后想立刻看有没有新通知） */
  reload,
  /** 当前未读数（父组件也可以直接听 `unread-change`） */
  unread,
})

watch(
  () => props.visible,
  (visible) => {
    if (visible) void load()
  },
  { immediate: true },
)
</script>

<style scoped lang="less">
.notification-panel {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 420px;
  max-height: 560px;
  min-height: 0;
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-lg);
  background: var(--td-bg-color-container);
  color: var(--td-text-color-primary);
  overflow: hidden;
}

.notification-panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-2);
  flex-shrink: 0;
  padding: var(--app-space-3) var(--app-space-2) var(--app-space-3) var(--app-space-4);
  border-bottom: 1px solid var(--td-component-stroke);
}

.notification-panel__heading {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  min-width: 0;
}

.notification-panel__icon {
  flex-shrink: 0;
  color: var(--td-text-color-secondary);
}

.notification-panel__title {
  margin: 0;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-lg);
  font-weight: 600;
  line-height: 24px;
}

.notification-panel__actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.notification-panel__body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: var(--app-space-3) var(--app-space-4);
}

.notification-section {
  & + & {
    margin-top: var(--app-space-4);
  }
}

.notification-section__title {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  margin: 0 0 var(--app-space-2);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-xs);
  font-weight: 600;
  line-height: 18px;
}

.notification-section__count {
  padding: 0 6px;
  border-radius: var(--app-radius-pill);
  background: var(--td-bg-color-secondarycontainer);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-2xs);
  line-height: 16px;
}

.notification-section__hint {
  margin: var(--app-space-2) 0 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-2xs);
  line-height: 16px;
}

.notification-list {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-2);
}

.notification-item {
  padding: var(--app-space-3);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-container);

  &.is-skeleton {
    display: flex;
    flex-direction: column;
    gap: var(--app-space-2);
  }

  &.is-unread {
    border-color: var(--app-selection-border);
    background: var(--app-selection-bg);
  }

  &.is-pending {
    border-color: var(--td-warning-color);
  }

  &.is-clickable {
    cursor: pointer;
    transition: background var(--app-motion-fast) ease;

    &:hover {
      background: var(--td-bg-color-container-hover);
    }
  }
}

.notification-item__head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--app-space-2);
}

.notification-item__time {
  margin-left: auto;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-2xs);
}

.notification-item__title {
  margin: var(--app-space-2) 0 0;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-md);
  font-weight: 500;
  line-height: 20px;
  word-break: break-word;
}

.notification-item__content {
  margin: var(--app-space-1) 0 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
  line-height: 18px;
  white-space: pre-wrap;
  word-break: break-word;
}

.notification-item__link {
  display: flex;
  align-items: center;
  gap: var(--app-space-1);
  margin: var(--app-space-1) 0 0;
  color: var(--td-brand-color);
  font-size: var(--app-text-2xs);
  line-height: 16px;
  word-break: break-all;
}

.notification-more {
  align-self: center;
}

.notification-panel__footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--app-space-3);
  flex-shrink: 0;
  padding: var(--app-space-2) var(--app-space-4);
  border-top: 1px solid var(--td-component-stroke);
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-2xs);
  line-height: 16px;
}
</style>
