<template>
  <div class="org-list-container">
    <div class="org-list-content">
      <!-- 头部 -->
      <div class="header">
        <div class="header-title">
          <div class="title-row">
            <h2>
              <t-icon name="usergroup" size="24px" />
              组织
            </h2>
            <div class="header-actions">
              <t-button
                variant="text"
                theme="default"
                size="small"
                class="header-action-btn"
                @click="joinVisible = true"
              >
                <template #icon><t-icon name="login" size="16px" /></template>
                加入组织
              </t-button>
              <t-tooltip content="新建组织" placement="bottom">
                <t-button
                  variant="text"
                  theme="default"
                  size="small"
                  class="header-action-btn"
                  @click="openCreateEditor"
                >
                  <template #icon><t-icon name="add" size="16px" /></template>
                  新建组织
                </t-button>
              </t-tooltip>
            </div>
          </div>
          <p class="header-subtitle">
            {{ total ? `共 ${total} 个组织` : '按组织维度管理成员与共享的智能体' }}
          </p>
        </div>
      </div>

      <!-- 工具条：3 个范围页签 + 关键字搜索 -->
      <div class="org-toolbar">
        <div class="category-tabs" role="group" aria-label="组织范围">
          <button
            v-for="item in ORG_SCOPES"
            :key="item.value"
            type="button"
            :aria-pressed="scope === item.value"
            @click="handleScopeChange(item.value)"
          >
            {{ item.label }}
          </button>
        </div>
        <t-input
          v-model="keyword"
          class="search-input"
          placeholder="搜索组织"
          aria-label="搜索组织"
          clearable
          @enter="handleSearch"
          @clear="handleSearch"
        >
          <template #prefix-icon><t-icon name="search" size="16px" /></template>
        </t-input>
      </div>

      <!-- 主体 -->
      <div class="org-list-main">
        <!-- 搜索无结果 -->
        <EmptyState
          v-if="keyword.trim() && !loading && orgList.length === 0"
          icon="search"
          title="没有找到匹配的组织"
          description="换个关键词试试，或者清空搜索条件。"
        >
          <t-button variant="outline" @click="handleClearKeyword">清空搜索</t-button>
        </EmptyState>

        <!-- 加载失败 -->
        <EmptyState
          v-else-if="listError && !loading"
          icon="error-circle"
          title="组织列表加载失败"
          :description="listError"
        >
          <t-button variant="outline" @click="loadList">重新加载</t-button>
        </EmptyState>

        <!-- 骨架屏 -->
        <div v-else-if="loading && orgList.length === 0" class="org-card-wrap">
          <div v-for="n in 6" :key="'skel-' + n" class="org-card is-skeleton">
            <div class="card-header">
              <t-skeleton animation="gradient" :row-col="[{ width: '60%', height: '20px' }]" />
            </div>
            <div class="card-content">
              <t-skeleton
                animation="gradient"
                :row-col="[{ width: '100%', height: '14px' }, { width: '80%', height: '14px' }]"
              />
            </div>
            <div class="card-bottom">
              <t-skeleton animation="gradient" :row-col="[{ width: '120px', height: '18px' }]" />
            </div>
          </div>
        </div>

        <!-- 卡片网格 -->
        <div v-else-if="orgList.length" class="org-card-wrap">
          <div
            v-for="org in orgList"
            :key="org.id"
            class="org-card"
            role="link"
            tabindex="0"
            @click="openDetail(org)"
            @keydown.enter.self.prevent="openDetail(org)"
            @keydown.space.self.prevent="openDetail(org)"
          >
            <!-- 卡片头部 -->
            <div class="card-header">
              <div class="org-avatar">
                <img v-if="org.avatar" :src="org.avatar" alt="" />
                <t-icon v-else name="usergroup" size="18px" />
              </div>
              <span class="card-title" :title="org.name">
                <span class="card-title-text">{{ org.name }}</span>
              </span>
              <t-popup
                :visible="openMenuId === org.id"
                trigger="click"
                destroy-on-close
                placement="bottom-right"
                overlay-class-name="card-more-popup"
                @visible-change="(visible: boolean) => (openMenuId = visible ? org.id : null)"
              >
                <button
                  type="button"
                  aria-label="更多操作"
                  class="more-wrap"
                  :class="{ 'active-more': openMenuId === org.id }"
                  :aria-expanded="openMenuId === org.id"
                  aria-haspopup="true"
                  @click.stop
                >
                  <t-icon name="ellipsis" size="16px" aria-hidden="true" />
                </button>
                <template #content>
                  <div class="popup-menu" @click.stop>
                    <div class="popup-menu-item" @click.stop="openDetail(org)">
                      <t-icon class="menu-icon" name="view" />
                      <span>详情</span>
                    </div>
                    <div
                      v-if="org.myRole === 'admin'"
                      class="popup-menu-item"
                      @click.stop="openEditEditor(org)"
                    >
                      <t-icon class="menu-icon" name="setting" />
                      <span>设置</span>
                    </div>
                    <div
                      v-if="org.myRole === 'admin'"
                      class="popup-menu-item"
                      @click.stop="openShare(org)"
                    >
                      <t-icon class="menu-icon" name="share" />
                      <span>共享智能体</span>
                    </div>
                    <div
                      v-if="org.myRole && org.myRole !== 'admin'"
                      class="popup-menu-item"
                      @click.stop="openUpgrade(org)"
                    >
                      <t-icon class="menu-icon" name="arrow-up" />
                      <span>申请升级角色</span>
                    </div>
                    <div
                      v-if="org.myRole && !org.isOwner"
                      class="popup-menu-item"
                      @click.stop="confirmLeave(org)"
                    >
                      <t-icon class="menu-icon" name="logout" />
                      <span>退出组织</span>
                    </div>
                    <div
                      v-if="org.isOwner"
                      class="popup-menu-item delete"
                      @click.stop="confirmDelete(org)"
                    >
                      <t-icon class="menu-icon" name="delete" />
                      <span>删除</span>
                    </div>
                  </div>
                </template>
              </t-popup>
            </div>

            <!-- 卡片内容 -->
            <div class="card-content">
              <div
                class="card-description"
                :class="{ 'is-empty': !org.description }"
                :title="org.description || '暂无描述'"
              >
                {{ org.description || '暂无描述' }}
              </div>
              <div class="card-tags">
                <t-tag v-if="org.myRole" :theme="roleTheme(org.myRole)" variant="light" size="small">
                  {{ ORG_ROLE_LABELS[org.myRole] }}
                </t-tag>
                <t-tag v-if="org.isOwner" theme="success" variant="light" size="small">我创建的</t-tag>
                <t-tag v-if="org.requireApproval" theme="warning" variant="light" size="small">
                  需审批
                </t-tag>
                <t-tag v-if="org.hasPendingUpgrade" theme="warning" variant="light" size="small">
                  升级申请待审
                </t-tag>
              </div>
            </div>

            <!-- 卡片底部 -->
            <div class="card-bottom">
              <div class="bottom-left">
                <div class="feature-badges">
                  <t-tooltip content="成员数" placement="top">
                    <div class="feature-badge is-count">
                      <t-icon name="user" size="14px" />
                      <span class="badge-count">{{ org.memberCount ?? 0 }}</span>
                    </div>
                  </t-tooltip>
                  <t-tooltip content="共享的智能体数" placement="top">
                    <div class="feature-badge is-count">
                      <t-icon name="robot" size="14px" />
                      <span class="badge-count">{{ org.agentShareCount ?? 0 }}</span>
                    </div>
                  </t-tooltip>
                  <t-tooltip
                    v-if="org.pendingJoinRequestCount"
                    content="待审申请数"
                    placement="top"
                  >
                    <div class="feature-badge is-count is-pending">
                      <t-icon name="task" size="14px" />
                      <span class="badge-count">{{ org.pendingJoinRequestCount }}</span>
                    </div>
                  </t-tooltip>
                </div>
              </div>
              <div class="bottom-right">
                <span class="org-time">{{ formatDateTime(org.updateTime) }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- 空状态 -->
        <EmptyState
          v-else-if="!loading"
          icon="usergroup"
          title="还没有组织"
          description="新建一个组织把成员和智能体管起来，或者凭邀请码加入别人的组织。"
        >
          <t-button theme="primary" class="org-create-btn" @click="openCreateEditor">
            <template #icon><t-icon name="add" /></template>
            新建组织
          </t-button>
          <t-button variant="outline" @click="joinVisible = true">凭邀请码加入</t-button>
        </EmptyState>
      </div>
    </div>

    <!-- 组织编辑器（新建 / 设置） -->
    <OrganizationEditorModal
      :visible="editorVisible"
      :mode="editorMode"
      :org-id="editorOrgId"
      @update:visible="editorVisible = $event"
      @success="handleEditorSuccess"
    />

    <!-- 组织详情抽屉 -->
    <OrganizationDetailDrawer
      ref="detailDrawerRef"
      :visible="detailVisible"
      :org="activeOrg"
      @update:visible="detailVisible = $event"
      @changed="handleDetailChanged"
      @request-share="openShareFromDrawer"
    />

    <!-- 加入组织（凭邀请码 / 搜索后按 ID 申请） -->
    <JoinOrganizationModal
      :visible="joinVisible"
      @update:visible="joinVisible = $event"
      @joined="loadList"
    />

    <!-- 申请升级角色 -->
    <RequestUpgradeModal
      :visible="upgradeVisible"
      :org="activeOrg"
      @update:visible="upgradeVisible = $event"
      @submitted="handleUpgradeSubmitted"
    />

    <!-- 共享智能体到组织 -->
    <AgentShareModal
      :visible="shareVisible"
      :org="activeOrg"
      @update:visible="shareVisible = $event"
      @submitted="handleShareSubmitted"
    />

    <!-- 删除组织二次确认 -->
    <t-dialog
      :visible="deleteDialogVisible"
      header="删除组织"
      :confirm-btn="{ content: '删除', theme: 'danger', loading: deleting }"
      cancel-btn="取消"
      :close-on-esc="true"
      :close-on-overlay-click="false"
      @confirm="handleDeleteConfirm"
      @close="deleteDialogVisible = false"
    >
      确定要删除组织「{{ pendingDelete?.name }}」吗？
      <p class="confirm-note">
        ⚠️ 只有创建者能删；组织下还有别的成员时后端会拒绝（20063「组织下还有成员，请先清空成员」）。
      </p>
    </t-dialog>

    <!-- 退出组织二次确认 -->
    <t-dialog
      :visible="leaveDialogVisible"
      header="退出组织"
      :confirm-btn="{ content: '退出', theme: 'danger', loading: leaving }"
      cancel-btn="取消"
      :close-on-esc="true"
      :close-on-overlay-click="false"
      @confirm="handleLeaveConfirm"
      @close="leaveDialogVisible = false"
    >
      确定要退出组织「{{ pendingLeave?.name }}」吗？
      <p class="confirm-note">
        ⚠️ 如果你是组织里最后一个管理员，后端会拒绝（20067「至少要保留一个管理员，不能移除最后一个」）；
        组织创建者不能退出，要退得先删组织。
      </p>
    </t-dialog>
  </div>
</template>

<script setup lang="ts">
/**
 * 组织列表页
 * ---------------------------------------------------------------
 * 版式对齐 `views/knowledge/KnowledgeBaseList.vue`（`.resource-list-content()` +
 * 页头标题行 + 工具条 + 卡片网格），卡片复用 `resource-card.less` 的 mixin。
 *
 * 覆盖的端点（`/v1/organizations/**` 全部 21 个）：
 *   list / detail / create / update / delete / invite-code / preview / search /
 *   member(list|invite|update-role|delete) / join / join-by-id / leave /
 *   join-request(list|review) / request-upgrade / agent-share(list|create|delete) /
 *   tenant-search
 *
 * ⚠️ **组织角色只有 `admin` / `editor` / `viewer` 三档**（`owner/admin/contributor/viewer`
 *    已作废）；非法值后端报 20068。
 * ⚠️ **不能移除 / 降级最后一个 `admin`**（20067）—— 后端的中文 message 原样展示。
 * ⚠️ **本轮后端没有鉴权层**：「我是谁」由请求体 `operatorUserId` 决定，缺省 `default-user`。
 *    页面上的「我是不是 admin / 是不是我创建的」全部来自后端返回的 `myRole` / `isOwner`，
 *    前端不做本地推断，也不伪造数据。
 */
import { onMounted, ref } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import EmptyState from '@/components/EmptyState.vue'
import OrganizationEditorModal, {
  type OrgEditorMode,
} from './components/OrganizationEditorModal.vue'
import OrganizationDetailDrawer from './components/OrganizationDetailDrawer.vue'
import JoinOrganizationModal from './components/JoinOrganizationModal.vue'
import RequestUpgradeModal from './components/RequestUpgradeModal.vue'
import AgentShareModal from './components/AgentShareModal.vue'
import { deleteOrganization, getOrganizationDetail, leaveOrganization, listOrganizations } from '@/api/org'
import { formatDateTime } from '@/utils/fileFormat'
import { ORG_ROLE_LABELS, ORG_SCOPES, type OrgScope, type OrganizationVO } from '@/types/org'

/** 列表数据 */
const orgList = ref<OrganizationVO[]>([])
const total = ref(0)
const loading = ref(false)
const listError = ref('')

/** 筛选：3 个范围页签 + 关键字（都交给后端过滤） */
const scope = ref<OrgScope>('all')
const keyword = ref('')

/** 展开的更多菜单 */
const openMenuId = ref<string | null>(null)

/** 编辑器弹窗 */
const editorVisible = ref(false)
const editorMode = ref<OrgEditorMode>('create')
const editorOrgId = ref<string | null>(null)

/** 详情抽屉 / 升级 / 共享 共用当前组织 */
const activeOrg = ref<OrganizationVO | null>(null)
const detailVisible = ref(false)
const detailDrawerRef = ref<InstanceType<typeof OrganizationDetailDrawer> | null>(null)
const upgradeVisible = ref(false)
const shareVisible = ref(false)

/** 加入组织 */
const joinVisible = ref(false)

/** 删除二次确认 */
const deleteDialogVisible = ref(false)
const deleting = ref(false)
const pendingDelete = ref<OrganizationVO | null>(null)

/** 退出二次确认 */
const leaveDialogVisible = ref(false)
const leaving = ref(false)
const pendingLeave = ref<OrganizationVO | null>(null)

/** 角色 → 标签色 */
function roleTheme(role: OrganizationVO['myRole']): 'success' | 'primary' | 'default' {
  if (role === 'admin') return 'success'
  if (role === 'editor') return 'primary'
  return 'default'
}

/* ==================================================================
 * 数据加载
 * ================================================================== */

async function loadList(): Promise<void> {
  loading.value = true
  listError.value = ''
  try {
    const meta = await listOrganizations({
      scope: scope.value,
      keyword: keyword.value.trim() || undefined,
      current: 1,
      size: 100,
    })
    orgList.value = meta.data
    total.value = meta.total ?? meta.data.length
  } catch (e) {
    orgList.value = []
    total.value = 0
    listError.value = e instanceof Error ? e.message : '组织列表加载失败'
  } finally {
    loading.value = false
  }
}

/** 切范围页签 → 重新向后端要 */
function handleScopeChange(next: OrgScope): void {
  if (scope.value === next) return
  scope.value = next
  void loadList()
}

/** 回车 / 清空 → 重新向后端要 */
function handleSearch(): void {
  void loadList()
}

/** 清空搜索 */
function handleClearKeyword(): void {
  keyword.value = ''
  void loadList()
}

/* ==================================================================
 * 交互
 * ================================================================== */

/** 打开详情抽屉 */
function openDetail(org: OrganizationVO): void {
  openMenuId.value = null
  activeOrg.value = org
  detailVisible.value = true
}

/** 新建 */
function openCreateEditor(): void {
  editorMode.value = 'create'
  editorOrgId.value = null
  editorVisible.value = true
}

/** 设置 */
function openEditEditor(org: OrganizationVO): void {
  openMenuId.value = null
  editorMode.value = 'edit'
  editorOrgId.value = org.id
  editorVisible.value = true
}

/** 编辑器保存成功 → 刷新列表 */
function handleEditorSuccess(org: OrganizationVO): void {
  activeOrg.value = org
  void loadList()
}

/** 详情抽屉里改了成员 / 申请 / 共享 / 邀请码 → 刷新列表 */
function handleDetailChanged(): void {
  void loadList()
  // 抽屉里要展示最新的邀请码 / 计数，重新拉一次详情
  const current = activeOrg.value
  if (current) void refreshActiveOrg(current.id)
}

/** 重新拉一次当前组织详情（抽屉里的概要和邀请码靠它） */
async function refreshActiveOrg(id: string): Promise<void> {
  try {
    activeOrg.value = await getOrganizationDetail({ id })
  } catch {
    /* 详情拉不到就保持旧值，不打断用户 */
  }
}

/** 申请升级角色 */
function openUpgrade(org: OrganizationVO): void {
  openMenuId.value = null
  activeOrg.value = org
  upgradeVisible.value = true
}

/** 升级申请已提交 → 刷新列表（卡片上会出现「升级申请待审」标签） */
function handleUpgradeSubmitted(): void {
  void loadList()
}

/** 共享智能体（从卡片菜单进） */
function openShare(org: OrganizationVO): void {
  openMenuId.value = null
  activeOrg.value = org
  shareVisible.value = true
}

/** 共享智能体（从详情抽屉进） */
function openShareFromDrawer(): void {
  if (!activeOrg.value) return
  shareVisible.value = true
}

/** 共享成功 → 刷新列表 + 抽屉里的共享页签 */
function handleShareSubmitted(): void {
  void loadList()
  detailDrawerRef.value?.reload()
}

/** 删除二次确认 */
function confirmDelete(org: OrganizationVO): void {
  openMenuId.value = null
  pendingDelete.value = org
  deleteDialogVisible.value = true
}

/** 真正执行删除 */
async function handleDeleteConfirm(): Promise<void> {
  const org = pendingDelete.value
  if (!org) return
  deleting.value = true
  try {
    await deleteOrganization({ id: org.id })
    MessagePlugin.success(`组织「${org.name}」已删除`)
    deleteDialogVisible.value = false
    pendingDelete.value = null
    if (activeOrg.value?.id === org.id) detailVisible.value = false
    void loadList()
  } catch (e) {
    // 还有别的成员 → 20063「组织下还有成员，请先清空成员」；不是 owner → 20069
    MessagePlugin.error(e instanceof Error ? e.message : '删除失败')
    deleteDialogVisible.value = false
  } finally {
    deleting.value = false
  }
}

/** 退出二次确认 */
function confirmLeave(org: OrganizationVO): void {
  openMenuId.value = null
  pendingLeave.value = org
  leaveDialogVisible.value = true
}

/** 真正执行退出 */
async function handleLeaveConfirm(): Promise<void> {
  const org = pendingLeave.value
  if (!org) return
  leaving.value = true
  try {
    await leaveOrganization({ id: org.id })
    MessagePlugin.success(`已退出组织「${org.name}」`)
    leaveDialogVisible.value = false
    pendingLeave.value = null
    if (activeOrg.value?.id === org.id) detailVisible.value = false
    void loadList()
  } catch (e) {
    // 最后一个 admin → 20067；创建者 → 20069
    MessagePlugin.error(e instanceof Error ? e.message : '退出失败')
    leaveDialogVisible.value = false
  } finally {
    leaving.value = false
  }
}

/* ==================================================================
 * 生命周期
 * ================================================================== */

onMounted(() => {
  void loadList()
})
</script>

<style scoped lang="less">
@import (reference) '@/components/css/resource-card.less';

.org-list-container {
  flex: 1;
  display: flex;
  min-width: 0;
  min-height: 0;
}

.org-list-content {
  .resource-list-content();
}

.header {
  .resource-list-header();
}

.title-row {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  flex-wrap: wrap;

  h2 {
    display: flex;
    align-items: center;
    gap: var(--app-space-2);
    margin: 0;
    color: var(--td-text-color-primary);
    font-size: var(--app-text-4xl);
    font-weight: 600;
    line-height: 32px;
  }
}

.header-actions {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  margin-left: auto;
  flex-wrap: wrap;
}

.header-subtitle {
  margin: var(--app-space-1) 0 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-base);
  line-height: 20px;
}

/* ---------------- 工具条 ---------------- */
.org-toolbar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--app-space-3);
  padding-bottom: var(--app-space-3);
  border-bottom: 1px solid var(--td-component-stroke);
}

.category-tabs {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border-radius: var(--app-radius-sm);
  background: var(--td-bg-color-secondarycontainer);

  button {
    display: inline-flex;
    align-items: center;
    height: 26px;
    padding: 0 var(--app-space-3);
    border: 0;
    border-radius: var(--app-radius-xs);
    background: transparent;
    color: var(--td-text-color-secondary);
    font-family: var(--app-font-family);
    font-size: var(--app-text-md);
    cursor: pointer;
    transition:
      background-color var(--app-motion-fast) ease,
      color var(--app-motion-fast) ease;

    &[aria-pressed='true'] {
      background: var(--td-bg-color-container);
      color: var(--td-text-color-primary);
      font-weight: 500;
    }

    &:focus-visible {
      outline: 2px solid var(--td-brand-color);
      outline-offset: 1px;
    }
  }
}

.search-input {
  width: 260px;
  max-width: 100%;
  margin-left: auto;

  :deep(.t-input) {
    border-radius: var(--app-radius-sm);
  }
}

/* ---------------- 主体 ---------------- */
.org-list-main {
  .resource-list-main();
}

.org-card-wrap {
  .resource-card-grid();
}

.org-card {
  .resource-card();
  .resource-card-footer();
}

.org-avatar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  overflow: hidden;
  border-radius: var(--app-radius-sm);
  background: var(--td-bg-color-secondarycontainer);
  color: var(--td-text-color-secondary);

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}

.card-tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--app-space-1);
  margin-top: var(--app-space-2);
}

.feature-badge.is-pending {
  color: var(--td-warning-color);
}

.org-time {
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 18px;
  white-space: nowrap;
}

.org-create-btn {
  margin-top: var(--app-space-1);
}

.confirm-note {
  margin: var(--app-space-3) 0 0;
  color: var(--td-warning-color);
  font-size: var(--app-text-sm);
  line-height: 18px;
}

@media (max-width: 720px) {
  .search-input {
    width: 100%;
  }
}
</style>

<!--
  卡片「更多」菜单的内容由 <t-popup> 的 #content 插槽渲染，弹层挂到 body 上，
  拿不到本组件的 scoped 样式 —— 用一份非 scoped 的全局样式承载（与 KnowledgeBaseList 同款）。
-->
<style lang="less">
.card-more-popup .popup-menu {
  display: flex;
  flex-direction: column;
  min-width: 148px;
  padding: var(--app-space-1);
}

.card-more-popup .popup-menu-item {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  padding: var(--app-space-2) var(--app-space-3);
  border-radius: var(--app-radius-xs);
  color: var(--td-text-color-primary);
  font-size: var(--app-text-md);
  line-height: 20px;
  cursor: pointer;
  transition: background-color var(--app-motion-fast) ease;

  &:hover {
    background: var(--td-bg-color-container-hover);
  }

  &.delete {
    color: var(--td-error-color);
  }

  .menu-icon {
    flex-shrink: 0;
    font-size: var(--app-text-xl);
  }
}
</style>
