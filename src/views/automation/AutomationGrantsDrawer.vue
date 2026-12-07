<template>
  <t-drawer
    :visible="visible"
    :header="false"
    :footer="false"
    width="560px"
    :close-btn="false"
    placement="right"
    attach="body"
    destroy-on-close
    class="automation-grants-drawer"
    @close="emit('close')"
  >
    <div class="grants-drawer">
      <header class="grants-drawer__header">
        <div class="grants-drawer__heading">
          <t-icon name="secured" size="18px" class="grants-drawer__icon" />
          <div class="grants-drawer__titles">
            <h3 class="grants-drawer__title">授权管理</h3>
            <p class="grants-drawer__meta">{{ automation?.name || '自动化任务' }}</p>
          </div>
        </div>
        <div class="grants-drawer__actions">
          <t-button
            variant="text"
            shape="square"
            size="small"
            aria-label="刷新"
            :loading="loading"
            @click="loadGrants"
          >
            <template #icon><t-icon name="refresh" /></template>
          </t-button>
          <t-button variant="text" shape="square" size="small" aria-label="关闭" @click="emit('close')">
            <template #icon><t-icon name="close" /></template>
          </t-button>
        </div>
      </header>

      <div class="grants-drawer__body">
        <!-- 新增授权 -->
        <div class="grant-create">
          <t-input
            v-model="promptId"
            placeholder="要放行的 promptId"
            aria-label="要放行的 promptId"
            @enter="handleCreate"
          />
          <t-button theme="primary" :loading="creating" @click="handleCreate">新增授权</t-button>
        </div>
        <p class="grant-create__hint">
          新增授权会放行对应的 prompt，并<strong>同时把等审批的运行推上队列</strong>。
        </p>

        <!-- 加载失败 -->
        <EmptyState
          v-if="errorText && !loading"
          icon="error-circle"
          title="授权列表加载失败"
          :description="errorText"
        >
          <t-button variant="outline" @click="loadGrants">重试</t-button>
        </EmptyState>

        <!-- 骨架屏 -->
        <div v-else-if="loading && grants.length === 0" class="grant-list">
          <div v-for="n in 3" :key="'skel-' + n" class="grant-card is-skeleton">
            <t-skeleton animation="gradient" :row-col="[{ width: '50%', height: '16px' }]" />
          </div>
        </div>

        <!-- 列表 -->
        <div v-else-if="grants.length" class="grant-list">
          <div v-for="grant in grants" :key="grant.id" class="grant-card">
            <div class="grant-card__main">
              <div class="grant-card__title">
                <span class="grant-card__label" :title="grant.label || grant.grantKey || ''">
                  {{ grant.label || grant.grantKey || '未命名授权' }}
                </span>
                <t-tag v-if="grant.risk" theme="warning" variant="light" size="small">
                  风险 {{ grant.risk }}
                </t-tag>
              </div>
              <p class="grant-card__meta">
                <span v-if="grant.promptId">promptId {{ grant.promptId }}</span>
                <span v-if="grant.createTime">创建 {{ formatTime(grant.createTime) }}</span>
                <span v-if="grant.lastUsedAt">最近使用 {{ formatTime(grant.lastUsedAt) }}</span>
                <span v-if="grant.lapse" class="grant-card__lapse">{{ grant.lapse }}</span>
              </p>
            </div>
            <t-button
              variant="text"
              theme="danger"
              size="small"
              :loading="revokingId === grant.id"
              @click="handleRevoke(grant)"
            >
              撤销
            </t-button>
          </div>
        </div>

        <!-- 空状态 -->
        <EmptyState
          v-else-if="!loading"
          icon="secured"
          title="还没有任何授权"
          description="自动化需要放行某些 prompt 时，在这里新增授权。"
        />
      </div>
    </div>
  </t-drawer>
</template>

<script setup lang="ts">
/**
 * 自动化授权管理抽屉
 * ---------------------------------------------------------------
 * 端点：`POST /v1/automations/grant/list`、`POST /v1/automations/grant/create`、
 *      `POST /v1/automations/grant/delete`
 *
 * ⚠️ 新增授权会**同时把等审批的运行推上队列**。
 * ⚠️ 撤销是**软删**；记录不存在返回 `20059`。
 */
import { ref, watch } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import EmptyState from '@/components/EmptyState.vue'
import { createAutomationGrant, deleteAutomationGrant, listAutomationGrants } from '@/api/automation'
import type { Automation, AutomationGrant } from '@/types/automation'

const props = defineProps<{
  /** 抽屉是否可见 */
  visible: boolean
  /** 所属自动化；`null` 时不加载 */
  automation: Automation | null
}>()

const emit = defineEmits<{ (e: 'close'): void }>()

const grants = ref<AutomationGrant[]>([])
const loading = ref(false)
const errorText = ref('')
const promptId = ref('')
const creating = ref(false)
const revokingId = ref<string | null>(null)

/** ISO-8601 → 本地时间 */
function formatTime(value: string | null | undefined): string {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('zh-CN', { hour12: false })
}

/** 拉授权列表 */
async function loadGrants(): Promise<void> {
  const target = props.automation
  if (!target) return
  loading.value = true
  errorText.value = ''
  try {
    grants.value = await listAutomationGrants({ id: target.id })
  } catch (e) {
    errorText.value = e instanceof Error ? e.message : '授权列表加载失败'
    grants.value = []
  } finally {
    loading.value = false
  }
}

/** 新增授权 */
async function handleCreate(): Promise<void> {
  const target = props.automation
  const value = promptId.value.trim()
  if (!target || !value || creating.value) return
  creating.value = true
  try {
    const created = await createAutomationGrant({ id: target.id, promptId: value })
    MessagePlugin.success(`已放行「${created?.label || value}」`)
    promptId.value = ''
    await loadGrants()
  } catch (e) {
    MessagePlugin.error(e instanceof Error ? e.message : '新增授权失败')
  } finally {
    creating.value = false
  }
}

/** 撤销授权（软删） */
async function handleRevoke(grant: AutomationGrant): Promise<void> {
  if (revokingId.value) return
  revokingId.value = grant.id
  try {
    await deleteAutomationGrant({ grantId: grant.id })
    MessagePlugin.success('授权已撤销')
    grants.value = grants.value.filter((item) => item.id !== grant.id)
  } catch (e) {
    // 20059 = 授权记录不存在
    MessagePlugin.error(e instanceof Error ? e.message : '撤销授权失败')
  } finally {
    revokingId.value = null
  }
}

watch(
  () => [props.visible, props.automation?.id] as const,
  ([visible]) => {
    if (visible) {
      promptId.value = ''
      void loadGrants()
    }
  },
  { immediate: true },
)
</script>

<style lang="less">
.automation-grants-drawer {
  .t-drawer__body {
    padding: 0;
  }
}
</style>

<style scoped lang="less">
.grants-drawer {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.grants-drawer__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  flex-shrink: 0;
  padding: var(--app-space-3) var(--app-space-3) var(--app-space-3) var(--app-space-4);
  border-bottom: 1px solid var(--td-component-stroke);
}

.grants-drawer__heading {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  min-width: 0;
}

.grants-drawer__icon {
  flex-shrink: 0;
  color: var(--td-text-color-secondary);
}

.grants-drawer__titles {
  min-width: 0;
}

.grants-drawer__title {
  margin: 0;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-lg);
  font-weight: 600;
  line-height: 24px;
}

.grants-drawer__meta {
  margin: 2px 0 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 16px;
}

.grants-drawer__actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.grants-drawer__body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: var(--app-space-4);
}

.grant-create {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
}

.grant-create__hint {
  margin: var(--app-space-1) 0 var(--app-space-4);
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 18px;
}

.grant-list {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-2);
}

.grant-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  padding: var(--app-space-3) var(--app-space-4);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-container);

  &.is-skeleton {
    display: block;
  }
}

.grant-card__main {
  flex: 1;
  min-width: 0;
}

.grant-card__title {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  min-width: 0;
}

.grant-card__label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-base);
  font-weight: 500;
  line-height: 22px;
}

.grant-card__meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--app-space-3);
  margin: var(--app-space-1) 0 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 16px;
}

.grant-card__lapse {
  color: var(--td-warning-color);
}
</style>
