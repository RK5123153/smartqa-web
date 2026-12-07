<template>
  <div class="settings-section">
    <div class="section-header">
      <div class="section-header__top">
        <div>
          <h2>审计日志</h2>
          <p class="section-description">
            来自 <code>POST /v1/audit-logs/list</code>。
            <strong>游标分页</strong>：按 id 倒序往下翻，
            <code>nextCursor = "0"</code> 表示已经没有更老的记录。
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

    <!-- 过滤器 -->
    <div class="audit-filters">
      <t-input
        v-model="filters.action"
        class="audit-filters__item"
        placeholder="动作（精确匹配，如 tenant.update）"
        aria-label="按动作过滤"
        clearable
        @enter="reload"
        @clear="reload"
      />
      <t-select
        v-model="filters.outcome"
        class="audit-filters__item"
        placeholder="结果"
        aria-label="按结果过滤"
        clearable
        :options="outcomeOptions"
        @change="reload"
      />
      <t-input
        v-model="filters.actor"
        class="audit-filters__item"
        placeholder="操作者（精确匹配 user_id）"
        aria-label="按操作者过滤"
        clearable
        @enter="reload"
        @clear="reload"
      />
      <t-button variant="outline" size="small" @click="reload"> 查询 </t-button>
      <t-button variant="text" size="small" :disabled="!hasFilters" @click="clearFilters">
        清空
      </t-button>
    </div>

    <t-loading :loading="loading" size="small">
      <div v-if="logs.length === 0 && !error" class="section-empty">
        <EmptyState
          compact
          icon="history"
          :title="hasFilters ? '没有匹配的审计记录' : '还没有审计记录'"
          :description="
            hasFilters
              ? '放宽过滤条件再试试。动作和操作者都是精确匹配。'
              : '后端会在每次写操作时记录审计日志，这里很快就会有内容。'
          "
        />
      </div>

      <template v-else>
        <div class="resource-list">
          <div v-for="log in logs" :key="log.id" class="resource-row audit-row">
            <div class="resource-row__main">
              <div class="resource-row__title">
                <span>{{ log.action }}</span>
                <t-tag :theme="outcomeTheme(log.outcome)" variant="light" size="small">
                  {{ outcomeLabel(log.outcome) }}
                </t-tag>
                <t-tag v-if="log.tenantId === null" theme="default" variant="light" size="small">
                  平台级
                </t-tag>
              </div>
              <p class="resource-row__desc">
                {{ log.requestMethod || '—' }} {{ log.requestPath || '—' }}
                <template v-if="log.actorUserId">
                  <br />操作者：{{ log.actorUserId }}
                  <template v-if="log.actorRole">（{{ log.actorRole }}）</template>
                </template>
                <template v-if="log.scopeType || log.scopeId">
                  <br />作用域：{{ log.scopeType || '—' }} / {{ log.scopeId || '—' }}
                </template>
                <template v-if="log.targetType || log.targetId">
                  <br />目标：{{ log.targetType || '—' }} / {{ log.targetId || '—' }}
                  <template v-if="log.targetUserId"> · 目标用户 {{ log.targetUserId }}</template>
                </template>
                <template v-if="hasDetails(log)">
                  <br />扩展：<code class="audit-details">{{ formatDetails(log.details) }}</code>
                </template>
              </p>
            </div>
            <div class="resource-row__meta">
              #{{ log.id }}
              <br />
              {{ log.createTime || '—' }}
            </div>
          </div>
        </div>

        <!-- 游标加载更多 -->
        <div class="audit-more">
          <t-button
            v-if="hasMore"
            variant="outline"
            :loading="loadingMore"
            @click="loadMore"
          >
            <template #icon><t-icon name="chevron-down" size="16px" /></template>
            加载更早的记录
          </t-button>
          <span v-else class="audit-more__end">已到最早一条，共 {{ logs.length }} 条</span>
        </div>
      </template>
    </t-loading>
  </div>
</template>

<script setup lang="ts">
/**
 * 审计日志 —— `POST /v1/audit-logs/list`（**游标分页**）
 * ---------------------------------------------------------------
 * ⚠️ 游标语义：`afterId` = 「取 id **比它更小**的行」（不含等于），数据按 id **倒序**。
 *    不给 `afterId` 就是从头取最新的。
 * ⚠️ `size` / `hasMore` / `nextCursor` 在**信封顶层**（不在 `data` 里）——
 *    用 `unwrapEnvelopeWithMeta` 拆。
 * ⚠️ 🔴 **`nextCursor` 为 `"0"` 表示没有更老的行**（字符串 `"0"`，不是 null、也不是数字 0）。
 *    `api/audit` 里只用 `hasMore === true` 时的游标，`hasMore=false` 一律归一成 `"0"`。
 * ⚠️ `action` / `actor` 都是**精确匹配**（不是模糊搜索）。
 * ⚠️ 后端写入审计前统一过了掩码——`details` 里**不会出现明文密钥 / 密码 / token**。
 */
import { computed, onMounted, reactive, ref } from 'vue'
import EmptyState from '@/components/EmptyState.vue'
import { AUDIT_PAGE_SIZE, listAuditLogs } from '@/api/audit'
import { AUDIT_OUTCOMES, type AuditLog } from '@/types/systemSettings'

const logs = ref<AuditLog[]>([])
const hasMore = ref(false)
/** 下一页游标；`"0"` = 没有更老的行 */
const nextCursor = ref('0')

const loading = ref(false)
const loadingMore = ref(false)
const error = ref('')

const filters = reactive<{ action: string; outcome: string; actor: string }>({
  action: '',
  outcome: '',
  actor: '',
})

const outcomeOptions = AUDIT_OUTCOMES.map((item) => ({ label: item.label, value: item.value }))

const hasFilters = computed(
  () => Boolean(filters.action.trim() || filters.outcome || filters.actor.trim()),
)

function outcomeLabel(outcome: string): string {
  return AUDIT_OUTCOMES.find((item) => item.value === outcome)?.label ?? outcome ?? '未知'
}

function outcomeTheme(outcome: string): 'success' | 'warning' | 'danger' | 'default' {
  if (outcome === 'success') return 'success'
  if (outcome === 'failed' || outcome === 'denied') return 'danger'
  if (outcome === 'partial' || outcome === 'canceled') return 'warning'
  return 'default'
}

function hasDetails(log: AuditLog): boolean {
  return Boolean(log.details) && Object.keys(log.details).length > 0
}

/** 扩展信息压成一行 JSON；太长就截断，完整内容看后端 */
function formatDetails(details: Record<string, unknown>): string {
  const text = JSON.stringify(details)
  return text.length > 160 ? `${text.slice(0, 160)}…` : text
}

/** 拼过滤条件（三项都是精确匹配，空串不传） */
function buildPayload(afterId?: number) {
  return {
    afterId,
    limit: AUDIT_PAGE_SIZE,
    action: filters.action.trim() || undefined,
    outcome: filters.outcome || undefined,
    actor: filters.actor.trim() || undefined,
  }
}

/** 从头重新拉 —— 过滤条件变了必须走这里（游标不能复用） */
async function reload(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const page = await listAuditLogs(buildPayload())
    logs.value = page.data
    hasMore.value = page.hasMore
    nextCursor.value = page.nextCursor
  } catch (err) {
    logs.value = []
    hasMore.value = false
    nextCursor.value = '0'
    error.value = err instanceof Error ? err.message : '审计日志加载失败'
  } finally {
    loading.value = false
  }
}

/** 往下翻一页 —— 用上一页的 `nextCursor` 当 `afterId`，追加到现有列表后面 */
async function loadMore(): Promise<void> {
  // `hasMore` 为 false 时游标一定是 "0"，不能再翻
  if (!hasMore.value || nextCursor.value === '0') return
  const cursor = Number(nextCursor.value)
  if (!Number.isFinite(cursor)) {
    error.value = '后端返回了无法解析的游标，请刷新重试'
    return
  }
  loadingMore.value = true
  error.value = ''
  try {
    const page = await listAuditLogs(buildPayload(cursor))
    logs.value = [...logs.value, ...page.data]
    hasMore.value = page.hasMore
    nextCursor.value = page.nextCursor
  } catch (err) {
    error.value = err instanceof Error ? err.message : '加载更早的记录失败'
  } finally {
    loadingMore.value = false
  }
}

function clearFilters(): void {
  filters.action = ''
  filters.outcome = ''
  filters.actor = ''
  void reload()
}

onMounted(() => {
  void reload()
})
</script>

<style lang="less" scoped>
.audit-filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--app-space-3);

  &__item {
    width: 240px;
  }
}

.audit-row {
  align-items: flex-start;
}

.audit-details {
  padding: 1px 5px;
  border-radius: var(--app-radius-xs);
  background: var(--td-bg-color-secondarycontainer);
  color: var(--td-text-color-secondary);
  font-family: var(--td-font-family-mono);
  font-size: var(--app-text-sm);
  word-break: break-all;
}

.audit-more {
  display: flex;
  align-items: center;
  justify-content: center;
  padding-top: var(--app-space-4);

  &__end {
    color: var(--td-text-color-placeholder);
    font-size: var(--app-text-sm);
  }
}
</style>
