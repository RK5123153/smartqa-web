<template>
  <div class="settings-section">
    <div class="section-header">
      <div class="section-header__top">
        <div>
          <h2>成员管理</h2>
          <p class="section-description">
            来自 <code>POST /api/v13/member/list</code>（页码分页）。
            <strong>角色只有 admin / editor / viewer 三档</strong>，且不能移除或降级最后一个
            <code>admin</code>（后端 <code>20067</code>）。
          </p>
        </div>
        <div class="members-header-actions">
          <t-button theme="primary" size="small" @click="openInvite">
            <template #icon><t-icon name="user-add" size="16px" /></template>
            邀请成员
          </t-button>
          <t-popconfirm
            theme="warning"
            attach="body"
            placement="bottom-right"
            content="确定要退出这个空间吗？退出后你将失去访问权限，且需要被重新邀请才能回来。"
            :confirm-btn="{ content: '退出空间', theme: 'danger' }"
            :cancel-btn="{ content: '取消' }"
            @confirm="onLeave"
          >
            <t-button variant="outline" size="small" theme="danger" :loading="leaving">
              退出空间
            </t-button>
          </t-popconfirm>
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

    <!-- 搜索 -->
    <div class="members-toolbar">
      <t-input
        v-model="keyword"
        class="members-search"
        placeholder="按邮箱或用户名搜索"
        aria-label="搜索成员"
        clearable
        @enter="onSearch"
        @clear="onSearch"
      >
        <template #prefix-icon><t-icon name="search" size="16px" /></template>
      </t-input>
      <span class="members-toolbar__count">共 {{ total }} 人</span>
    </div>

    <t-loading :loading="loading" size="small">
      <div v-if="members.length === 0 && !error" class="section-empty">
        <EmptyState
          compact
          icon="usergroup"
          :title="keyword ? '没有匹配的成员' : '这个空间还没有成员'"
          :description="
            keyword
              ? '换个关键字试试，或清空搜索条件。'
              : '点右上角「邀请成员」，用邮箱把同事加进来。'
          "
        />
      </div>

      <template v-else>
        <div class="resource-list">
          <div v-for="member in members" :key="member.userId" class="resource-row">
            <div class="resource-row__main">
              <div class="resource-row__title">
                <span>{{ member.username || member.email || member.userId }}</span>
                <t-tag :theme="statusTheme(member.status)" variant="light" size="small">
                  {{ statusLabel(member.status) }}
                </t-tag>
              </div>
              <p class="resource-row__desc">
                {{ member.email || '无邮箱' }}
                <template v-if="member.invitedBy"> · 邀请人：{{ member.invitedBy }}</template>
                <template v-if="member.joinedAt"> · 加入于 {{ member.joinedAt }}</template>
              </p>
            </div>

            <!-- 角色（直接改，失败会回滚） -->
            <div class="members-role">
              <t-select
                :value="member.role"
                class="members-role__select"
                size="small"
                :options="roleOptions"
                :disabled="rowBusy === member.userId"
                aria-label="成员角色"
                @change="(value: unknown) => onRoleChange(member, value)"
              />
            </div>

            <div class="resource-row__actions">
              <t-popconfirm
                theme="warning"
                attach="body"
                placement="top-right"
                :content="`确定把「${member.username || member.email || member.userId}」移出空间吗？`"
                :confirm-btn="{ content: '移除', theme: 'danger' }"
                :cancel-btn="{ content: '取消' }"
                @confirm="onRemove(member)"
              >
                <t-button
                  variant="text"
                  theme="danger"
                  size="small"
                  :loading="rowBusy === member.userId"
                >
                  <template #icon><t-icon name="user-clear" size="16px" /></template>
                  移除
                </t-button>
              </t-popconfirm>
            </div>
          </div>
        </div>

        <!-- 分页 -->
        <div v-if="total > pageSize" class="members-pagination">
          <t-pagination
            v-model="currentPage"
            :total="total"
            :page-size="pageSize"
            :show-jumper="true"
            @change="reload"
          />
        </div>
      </template>
    </t-loading>

    <!-- 邀请对话框 -->
    <t-dialog
      v-model:visible="inviteVisible"
      header="邀请成员"
      :width="480"
      :confirm-btn="{ content: '发送邀请', theme: 'primary', loading: inviting }"
      cancel-btn="取消"
      @confirm="onInvite"
    >
      <div class="members-invite">
        <div class="members-invite__field">
          <label for="invite-email">邮箱</label>
          <t-input
            id="invite-email"
            v-model="inviteForm.email"
            placeholder="colleague@example.com"
            clearable
            @enter="onInvite"
          />
          <p class="members-invite__hint">
            本项目没有用户目录，被邀请人的用户 ID 由邮箱派生——<strong>同一个邮箱就是同一个人</strong>。
            重复邀请会报「成员已加入」。
          </p>
        </div>

        <div class="members-invite__field">
          <label>角色</label>
          <t-radio-group v-model="inviteForm.role" variant="default-filled">
            <t-radio-button v-for="role in ORG_ROLES" :key="role.value" :value="role.value">
              {{ role.label }}
            </t-radio-button>
          </t-radio-group>
          <p class="members-invite__hint">{{ currentInviteRoleDesc }}</p>
        </div>

        <t-alert v-if="inviteError" theme="error" :message="inviteError" />
      </div>
    </t-dialog>
  </div>
</template>

<script setup lang="ts">
/**
 * 成员管理 —— `POST /v13/member/{list,invite,update-role,delete,leave}`
 * ---------------------------------------------------------------
 * ⚠️ **角色只有 admin / editor / viewer 三档**（`owner` / `contributor` 已作废），
 *    传别的值会被 `20068` 挡回来。
 * ⚠️ **不能移除 / 降级最后一个 admin**（`20067`）—— 后端会拒绝，message 是中文原文。
 * ⚠️ 列表是**页码分页**：`total`/`size`/`current`/`pages` 在信封顶层，`data` 是裸数组。
 * ⚠️ 本项目没有用户目录，`userId` 由邮箱派生 —— 邮箱相同就是同一个人。
 */
import { computed, onMounted, reactive, ref } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import EmptyState from '@/components/EmptyState.vue'
import {
  inviteMember,
  leaveTenant,
  listMembers,
  removeMember,
  updateMemberRole,
} from '@/api/systemSettings'
import {
  MEMBER_STATUSES,
  ORG_ROLES,
  type OrgRole,
  type TenantMember,
} from '@/types/systemSettings'

/** 每页条数（后端默认 10、上限 100） */
const pageSize = 10

const members = ref<TenantMember[]>([])
const total = ref(0)
const currentPage = ref(1)
const keyword = ref('')

const loading = ref(false)
const leaving = ref(false)
const inviting = ref(false)
const error = ref('')

/** 正在做行内操作的成员 userId —— 用来禁用该行控件 */
const rowBusy = ref('')

/** 角色下拉选项 */
const roleOptions = ORG_ROLES.map((role) => ({ label: role.label, value: role.value }))

/* ---------------- 邀请表单 ---------------- */

const inviteVisible = ref(false)
const inviteError = ref('')
const inviteForm = reactive<{ email: string; role: OrgRole }>({ email: '', role: 'viewer' })

const currentInviteRoleDesc = computed(
  () => ORG_ROLES.find((role) => role.value === inviteForm.role)?.desc ?? '',
)

function openInvite(): void {
  inviteForm.email = ''
  inviteForm.role = 'viewer'
  inviteError.value = ''
  inviteVisible.value = true
}

/* ---------------- 状态展示 ---------------- */

function statusLabel(status: string): string {
  return MEMBER_STATUSES.find((item) => item.value === status)?.label ?? status ?? '未知'
}

function statusTheme(status: string): 'success' | 'warning' | 'default' {
  if (status === 'active') return 'success'
  if (status === 'invited') return 'warning'
  return 'default'
}

/* ---------------- 加载 ---------------- */

async function reload(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const page = await listMembers({
      q: keyword.value.trim() || undefined,
      current: currentPage.value,
      size: pageSize,
    })
    members.value = page.data
    total.value = page.total
  } catch (err) {
    members.value = []
    total.value = 0
    error.value = err instanceof Error ? err.message : '成员列表加载失败'
  } finally {
    loading.value = false
  }
}

function onSearch(): void {
  currentPage.value = 1
  void reload()
}

/* ---------------- 行内操作 ---------------- */

/** 改角色 —— 成功才落地，失败整体重拉保证界面和后端一致 */
async function onRoleChange(member: TenantMember, value: unknown): Promise<void> {
  const role = String(value) as OrgRole
  if (role === member.role) return
  rowBusy.value = member.userId
  error.value = ''
  try {
    await updateMemberRole({ userId: member.userId, role })
    MessagePlugin.success(`已将「${member.username || member.email}」设为${roleLabel(role)}`)
    await reload()
  } catch (err) {
    // 失败（含「最后一个 admin 不能降级」）时重拉，让下拉框回到后端的真实值
    error.value = err instanceof Error ? err.message : '修改角色失败'
    await reload()
  } finally {
    rowBusy.value = ''
  }
}

function roleLabel(role: OrgRole): string {
  return ORG_ROLES.find((item) => item.value === role)?.label ?? role
}

/** 移除成员 */
async function onRemove(member: TenantMember): Promise<void> {
  rowBusy.value = member.userId
  error.value = ''
  try {
    await removeMember({ userId: member.userId })
    MessagePlugin.success(`已移除「${member.username || member.email}」`)
    // 删掉本页最后一条时往前翻一页
    if (members.value.length === 1 && currentPage.value > 1) currentPage.value -= 1
    await reload()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '移除失败'
  } finally {
    rowBusy.value = ''
  }
}

/** 退出空间（不给 userId = 操作者本人） */
async function onLeave(): Promise<void> {
  leaving.value = true
  error.value = ''
  try {
    await leaveTenant({})
    MessagePlugin.success('已退出空间')
    await reload()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '退出空间失败'
  } finally {
    leaving.value = false
  }
}

/* ---------------- 邀请 ---------------- */

async function onInvite(): Promise<void> {
  const email = inviteForm.email.trim()
  if (!email) {
    inviteError.value = '请填写邮箱'
    return
  }
  inviting.value = true
  inviteError.value = ''
  try {
    const member = await inviteMember({ email, role: inviteForm.role })
    MessagePlugin.success(`已邀请「${member.email || email}」`)
    inviteVisible.value = false
    currentPage.value = 1
    await reload()
  } catch (err) {
    // 后端中文原文：邮箱格式不对 / 角色不合法 / 成员已加入
    inviteError.value = err instanceof Error ? err.message : '邀请失败'
  } finally {
    inviting.value = false
  }
}

onMounted(() => {
  void reload()
})
</script>

<style lang="less" scoped>
.members-header-actions {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  flex-wrap: wrap;
  gap: var(--app-space-2);
}

.members-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-4);

  &__count {
    flex-shrink: 0;
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-sm);
  }
}

.members-search {
  max-width: 320px;
}

.members-role {
  flex-shrink: 0;

  &__select {
    width: 130px;
  }
}

.members-pagination {
  display: flex;
  justify-content: flex-end;
  padding-top: var(--app-space-4);
}

.members-invite {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-5);

  &__field {
    display: flex;
    flex-direction: column;
    gap: var(--app-space-2);

    label {
      color: var(--td-text-color-primary);
      font-size: var(--app-text-base);
      font-weight: 500;
    }
  }

  &__hint {
    margin: 0;
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-sm);
    line-height: 1.5;
  }
}
</style>
