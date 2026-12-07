<template>
  <t-drawer
    :visible="visible"
    :header="org ? org.name : '组织详情'"
    :footer="false"
    size="720px"
    :close-on-esc="true"
    :close-on-overlay-click="false"
    @close="emit('update:visible', false)"
  >
    <div v-if="org" class="org-detail">
      <!-- 概要 -->
      <div class="detail-summary">
        <div class="org-avatar">
          <img v-if="org.avatar" :src="org.avatar" alt="" />
          <t-icon v-else name="usergroup" size="20px" />
        </div>
        <div class="summary-main">
          <p class="summary-desc">{{ org.description || '暂无描述' }}</p>
          <div class="summary-tags">
            <t-tag v-if="org.myRole" :theme="roleTheme(org.myRole)" variant="light" size="small">
              我的角色：{{ ORG_ROLE_LABELS[org.myRole] }}
            </t-tag>
            <t-tag v-else theme="default" variant="light" size="small">我不是成员</t-tag>
            <t-tag v-if="org.isOwner" theme="success" variant="light" size="small">我创建的</t-tag>
            <t-tag v-if="org.requireApproval" theme="warning" variant="light" size="small">
              加入需审批
            </t-tag>
            <t-tag v-if="org.searchable === false" theme="default" variant="light" size="small">
              不可搜索
            </t-tag>
          </div>
          <p class="summary-meta">
            {{ org.memberCount }} 成员<template v-if="org.memberLimit">
              / 上限 {{ org.memberLimit }}</template
            >
            · {{ org.agentShareCount }} 个共享智能体
            <template v-if="org.pendingJoinRequestCount">
              · {{ org.pendingJoinRequestCount }} 条待审申请
            </template>
            · 创建于 {{ formatDateTime(org.createTime) }}
          </p>
        </div>
      </div>

      <t-tabs v-model="activeTab" theme="normal">
        <!-- ================= 成员 ================= -->
        <t-tab-panel value="members" :label="`成员${memberTotal ? `（${memberTotal}）` : ''}`">
          <div class="panel">
            <div class="panel-toolbar">
              <t-button
                v-if="isAdmin"
                theme="primary"
                size="small"
                @click="inviteVisible = true"
              >
                <template #icon><t-icon name="user-add" size="16px" /></template>
                邀请成员
              </t-button>
              <span v-else class="panel-hint">只有管理员能邀请成员、改角色、移除成员。</span>
              <t-button variant="text" theme="default" size="small" :loading="loadingMembers" @click="loadMembers">
                <template #icon><t-icon name="refresh" size="16px" /></template>
                刷新
              </t-button>
            </div>

            <p v-if="memberError" class="error-text">{{ memberError }}</p>

            <div v-if="members.length" class="row-list">
              <div v-for="member in members" :key="member.id" class="row">
                <div class="member-avatar">
                  <img v-if="member.avatar" :src="member.avatar" alt="" />
                  <t-icon v-else name="user" size="16px" />
                </div>
                <div class="row-main">
                  <div class="row-title">
                    <span class="row-name">{{ member.username || member.userId }}</span>
                    <t-tag :theme="roleTheme(member.role)" variant="light" size="small">
                      {{ ORG_ROLE_LABELS[member.role] ?? member.role }}
                    </t-tag>
                  </div>
                  <p class="row-sub">
                    <span>ID：{{ member.userId }}</span>
                    <template v-if="member.email"> · {{ member.email }}</template>
                    <template v-if="member.tenantName"> · 空间：{{ member.tenantName }}</template>
                    · 加入于 {{ formatDateTime(member.joinedAt) }}
                  </p>
                </div>
                <div v-if="isAdmin" class="row-actions">
                  <t-select
                    :value="member.role"
                    size="small"
                    class="role-select"
                    @change="(value: unknown) => handleRoleChange(member, String(value))"
                  >
                    <t-option
                      v-for="role in ORG_ROLES"
                      :key="role"
                      :value="role"
                      :label="ORG_ROLE_LABELS[role]"
                    />
                  </t-select>
                  <t-button
                    theme="danger"
                    variant="text"
                    size="small"
                    :loading="removingUserId === member.userId"
                    @click="confirmRemove(member)"
                  >
                    移除
                  </t-button>
                </div>
              </div>
            </div>

            <EmptyState
              v-else-if="!loadingMembers"
              compact
              icon="usergroup"
              title="还没有成员"
              :description="isAdmin ? '邀请第一个成员进来吧。' : '这个组织暂时没有成员。'"
            />
          </div>
        </t-tab-panel>

        <!-- ================= 加入申请 ================= -->
        <t-tab-panel value="requests" :label="`加入申请${pendingCount ? `（${pendingCount}）` : ''}`">
          <div class="panel">
            <div class="panel-toolbar">
              <t-select
                v-model="requestStatus"
                size="small"
                class="status-select"
                @change="loadJoinRequests"
              >
                <t-option value="" label="全部状态" />
                <t-option value="pending" label="待审批" />
                <t-option value="approved" label="已通过" />
                <t-option value="rejected" label="已驳回" />
                <t-option value="canceled" label="已撤销" />
              </t-select>
              <span v-if="!isAdmin" class="panel-hint">只有管理员能看申请列表。</span>
              <t-button
                variant="text"
                theme="default"
                size="small"
                :loading="loadingRequests"
                @click="loadJoinRequests"
              >
                <template #icon><t-icon name="refresh" size="16px" /></template>
                刷新
              </t-button>
            </div>

            <p v-if="requestError" class="error-text">{{ requestError }}</p>

            <div v-if="joinRequests.length" class="row-list">
              <div v-for="req in joinRequests" :key="req.id" class="row">
                <div class="row-main">
                  <div class="row-title">
                    <span class="row-name">{{ req.username || req.userId }}</span>
                    <t-tag
                      :theme="req.requestType === 'upgrade' ? 'primary' : 'default'"
                      variant="light"
                      size="small"
                    >
                      {{ JOIN_REQUEST_TYPE_LABELS[req.requestType] ?? req.requestType }}
                    </t-tag>
                    <t-tag :theme="statusTheme(req.status)" variant="light" size="small">
                      {{ JOIN_REQUEST_STATUS_LABELS[req.status] ?? req.status }}
                    </t-tag>
                  </div>
                  <p class="row-sub">
                    <template v-if="req.requestType === 'upgrade'">
                      {{ ORG_ROLE_LABELS[req.prevRole as OrgRole] ?? '—' }} →
                    </template>
                    申请角色：{{
                      req.requestedRole
                        ? (ORG_ROLE_LABELS[req.requestedRole] ?? req.requestedRole)
                        : '未指定'
                    }}
                    · 提交于 {{ formatDateTime(req.createTime) }}
                    <template v-if="req.reviewedAt">
                      · 审批于 {{ formatDateTime(req.reviewedAt) }}</template
                    >
                  </p>
                  <p v-if="req.message" class="row-message">附言：{{ req.message }}</p>
                </div>
                <div v-if="isAdmin && req.status === 'pending'" class="row-actions">
                  <t-button
                    theme="primary"
                    variant="outline"
                    size="small"
                    :loading="reviewingId === req.id"
                    @click="openReview(req, true)"
                  >
                    通过
                  </t-button>
                  <t-button
                    theme="danger"
                    variant="text"
                    size="small"
                    :loading="reviewingId === req.id"
                    @click="openReview(req, false)"
                  >
                    驳回
                  </t-button>
                </div>
              </div>
            </div>

            <EmptyState
              v-else-if="!loadingRequests"
              compact
              icon="task"
              title="没有申请记录"
              description="加入申请和角色升级申请都会出现在这里。"
            />
          </div>
        </t-tab-panel>

        <!-- ================= 智能体共享 ================= -->
        <t-tab-panel value="shares" :label="`智能体共享${shareTotal ? `（${shareTotal}）` : ''}`">
          <div class="panel">
            <div class="panel-toolbar">
              <t-button
                v-if="isAdmin"
                theme="primary"
                size="small"
                @click="emit('request-share')"
              >
                <template #icon><t-icon name="share" size="16px" /></template>
                共享智能体
              </t-button>
              <span v-else class="panel-hint">只有管理员能共享 / 取消共享。</span>
              <t-button variant="text" theme="default" size="small" :loading="loadingShares" @click="loadShares">
                <template #icon><t-icon name="refresh" size="16px" /></template>
                刷新
              </t-button>
            </div>

            <p v-if="shareError" class="error-text">{{ shareError }}</p>

            <div v-if="shares.length" class="row-list">
              <div v-for="share in shares" :key="share.id" class="row">
                <div class="member-avatar">
                  <img v-if="share.agentAvatar" :src="share.agentAvatar" alt="" />
                  <t-icon v-else name="robot" size="16px" />
                </div>
                <div class="row-main">
                  <div class="row-title">
                    <span class="row-name">{{ share.agentName || `智能体 #${share.agentId}` }}</span>
                    <t-tag :theme="roleTheme(share.permission)" variant="light" size="small">
                      {{ ORG_ROLE_LABELS[share.permission] ?? share.permission }}
                    </t-tag>
                  </div>
                  <p class="row-sub">
                    智能体 ID：{{ share.agentId }} · {{ share.scopeKbCount ?? 0 }} 个知识库 ·
                    {{ share.scopeMcpCount ?? 0 }} 个 MCP ·
                    {{ share.scopeWebSearch ? '可联网搜索' : '不可联网搜索' }} · 共享于
                    {{ formatDateTime(share.createTime) }}
                  </p>
                </div>
                <div v-if="isAdmin" class="row-actions">
                  <t-button
                    theme="danger"
                    variant="text"
                    size="small"
                    :loading="removingShareId === share.id"
                    @click="confirmUnshare(share)"
                  >
                    取消共享
                  </t-button>
                </div>
              </div>
            </div>

            <EmptyState
              v-else-if="!loadingShares"
              compact
              icon="robot"
              title="还没有共享智能体"
              :description="isAdmin ? '把智能体共享进来，组织成员就能用了。' : '这个组织暂时没有共享智能体。'"
            />
          </div>
        </t-tab-panel>

        <!-- ================= 邀请码 ================= -->
        <t-tab-panel value="invite" label="邀请码">
          <div class="panel">
            <div class="invite-box">
              <p class="invite-label">当前邀请码</p>
              <div class="invite-code-row">
                <code class="invite-code">{{ org.inviteCode || '尚未生成' }}</code>
                <t-button
                  v-if="org.inviteCode"
                  variant="text"
                  theme="default"
                  size="small"
                  @click="copyText(org.inviteCode, '邀请码已复制')"
                >
                  <template #icon><t-icon name="file-copy" size="16px" /></template>
                  复制
                </t-button>
              </div>
              <p class="invite-tip">
                <template v-if="org.inviteCode">
                  有效期 {{ org.inviteCodeValidityDays ?? 0 }} 天<template v-if="org.inviteCodeExpiresAt">
                    ，过期时间 {{ formatDateTime(org.inviteCodeExpiresAt) }}</template
                  >
                </template>
                <template v-else>生成邀请码后，别人凭码就能加入这个组织。</template>
              </p>
              <p class="invite-tip">
                {{ org.requireApproval ? '这个组织开了「加入需审批」—— 凭码加入只是提交申请。' : '这个组织没开审批 —— 凭码加入直接成为成员。' }}
              </p>
              <div class="invite-actions">
                <t-button
                  v-if="isAdmin"
                  theme="primary"
                  variant="outline"
                  size="small"
                  :loading="generatingCode"
                  @click="handleGenerateCode"
                >
                  <template #icon><t-icon name="refresh" size="16px" /></template>
                  {{ org.inviteCode ? '重新生成邀请码' : '生成邀请码' }}
                </t-button>
                <span v-else class="panel-hint">只有管理员能生成邀请码。</span>
              </div>
            </div>
          </div>
        </t-tab-panel>
      </t-tabs>
    </div>

    <!-- ============ 邀请成员弹窗 ============ -->
    <t-dialog
      :visible="inviteVisible"
      header="邀请成员"
      :confirm-btn="{ content: '邀请', theme: 'primary', loading: inviting }"
      cancel-btn="取消"
      width="520px"
      @confirm="handleInvite"
      @close="inviteVisible = false"
    >
      <div class="invite-member">
        <div class="form-item">
          <label class="form-label">从空间里挑代表用户</label>
          <div class="inline-row">
            <t-input
              v-model="tenantKeyword"
              placeholder="搜空间名（必填，不能为空串）"
              clearable
              @enter="handleTenantSearch"
            />
            <t-button
              theme="primary"
              variant="outline"
              :loading="searchingTenants"
              @click="handleTenantSearch"
            >
              搜索
            </t-button>
          </div>
          <p class="form-tip">
            候选来自 <code>POST /v1/organizations/tenant-search</code>；选中后自动带出代表用户和空间 ID。
          </p>
        </div>

        <p v-if="tenantError" class="error-text">{{ tenantError }}</p>

        <div v-if="tenantCandidates.length" class="candidate-list">
          <div
            v-for="candidate in tenantCandidates"
            :key="candidate.tenantId"
            class="candidate"
            :class="{ 'is-selected': inviteForm.tenantId === candidate.tenantId }"
            role="button"
            tabindex="0"
            @click="selectCandidate(candidate)"
            @keydown.enter.prevent="selectCandidate(candidate)"
          >
            <span class="candidate-name">{{ candidate.tenantName || `空间 #${candidate.tenantId}` }}</span>
            <span class="candidate-sub">
              代表：{{ candidate.representativeUsername || candidate.representativeUserId || '无' }}
              <template v-if="candidate.representativeEmail">
                · {{ candidate.representativeEmail }}</template
              >
            </span>
          </div>
        </div>
        <p v-else-if="tenantSearched && !searchingTenants" class="form-tip">没有搜到匹配的空间。</p>

        <div class="form-item">
          <label class="form-label required">被邀请人用户 ID</label>
          <t-input v-model="inviteForm.userId" placeholder="可以从上面选，也可以直接填" :maxlength="128" />
        </div>

        <div class="form-item">
          <label class="form-label required">角色</label>
          <t-select v-model="inviteForm.role" placeholder="请选择角色">
            <t-option v-for="role in ORG_ROLES" :key="role" :value="role" :label="ORG_ROLE_LABELS[role]" />
          </t-select>
          <p class="form-tip">
            {{ ORG_ROLE_HINTS[inviteForm.role] }}（已经是成员的话，邀请会更新他的角色，不报错）
          </p>
        </div>

        <p v-if="inviteError" class="error-text">{{ inviteError }}</p>
      </div>
    </t-dialog>

    <!-- ============ 移除成员确认 ============ -->
    <t-dialog
      :visible="Boolean(pendingRemove)"
      header="移除成员"
      :confirm-btn="{ content: '移除', theme: 'danger', loading: removingUserId !== null }"
      cancel-btn="取消"
      width="420px"
      @confirm="handleRemove"
      @close="pendingRemove = null"
    >
      确定要把「{{ pendingRemove?.username || pendingRemove?.userId }}」移出组织吗？
      <p class="confirm-note">
        ⚠️ 如果他是组织里最后一个管理员，后端会拒绝（20067「至少要保留一个管理员，不能移除最后一个」）。
      </p>
    </t-dialog>

    <!-- ============ 取消共享确认 ============ -->
    <t-dialog
      :visible="Boolean(pendingUnshare)"
      header="取消智能体共享"
      :confirm-btn="{ content: '取消共享', theme: 'danger', loading: removingShareId !== null }"
      cancel-btn="取消"
      width="420px"
      @confirm="handleUnshare"
      @close="pendingUnshare = null"
    >
      确定要取消「{{ pendingUnshare?.agentName || `智能体 #${pendingUnshare?.agentId}` }}」在组织里的共享吗？
    </t-dialog>

    <!-- ============ 审批确认 ============ -->
    <t-dialog
      :visible="Boolean(pendingReview)"
      :header="pendingReview?.approved ? '通过申请' : '驳回申请'"
      :confirm-btn="{
        content: pendingReview?.approved ? '通过' : '驳回',
        theme: pendingReview?.approved ? 'primary' : 'danger',
        loading: reviewingId !== null,
      }"
      cancel-btn="取消"
      width="460px"
      @confirm="handleReview"
      @close="pendingReview = null"
    >
      <div v-if="pendingReview" class="review">
        <p class="review-target">
          申请人：{{ pendingReview.request.username || pendingReview.request.userId }}
        </p>
        <div v-if="pendingReview.approved" class="form-item">
          <label class="form-label">授予角色</label>
          <t-select v-model="reviewRole" placeholder="请选择角色">
            <t-option v-for="role in ORG_ROLES" :key="role" :value="role" :label="ORG_ROLE_LABELS[role]" />
          </t-select>
          <p class="form-tip">
            不改就按申请里的角色（{{
              pendingReview.request.requestedRole
                ? (ORG_ROLE_LABELS[pendingReview.request.requestedRole] ??
                  pendingReview.request.requestedRole)
                : '未指定'
            }}）授予。
          </p>
        </div>
        <div class="form-item">
          <label class="form-label">审批备注</label>
          <t-textarea
            v-model="reviewMessage"
            placeholder="可不填"
            :maxlength="200"
            :autosize="{ minRows: 2, maxRows: 4 }"
          />
        </div>
      </div>
    </t-dialog>
  </t-drawer>
</template>

<script setup lang="ts">
/**
 * 组织详情抽屉 —— 成员 / 加入申请 / 智能体共享 / 邀请码 四个页签
 * ---------------------------------------------------------------
 * 覆盖的端点：`member/list`、`member/invite`、`member/update-role`、`member/delete`、
 * `join-request/list`、`join-request/review`、`agent-share/list`、`agent-share/delete`、
 * `invite-code`、`tenant-search`。
 *
 * ⚠️ **角色口径**：只有 `admin` / `editor` / `viewer` 三档；非法值后端报 20068。
 * ⚠️ **不能移除 / 降级最后一个 admin** → 后端报 20067「至少要保留一个管理员，不能移除最后一个」，
 *    这里把后端的中文 message 原样展示。
 * ⚠️ **权限判定全在后端**：本轮没有鉴权层，「我是谁」靠请求体 `operatorUserId`（缺省
 *    `default-user`），所以「我是不是 admin」直接用列表项里的 `myRole`。
 * ⚠️ 成员列表 / 申请列表 / 共享列表**不是成员就看不到**（20069），这里不做本地兜底。
 */
import { computed, ref, watch } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import EmptyState from '@/components/EmptyState.vue'
import {
  deleteAgentShare,
  deleteOrgMember,
  generateInviteCode,
  inviteOrgMember,
  listAgentShares,
  listJoinRequests,
  listOrgMembers,
  reviewJoinRequest,
  searchInvitableTenants,
  updateOrgMemberRole,
} from '@/api/org'
import { formatDateTime } from '@/utils/fileFormat'
import {
  JOIN_REQUEST_STATUS_LABELS,
  JOIN_REQUEST_TYPE_LABELS,
  ORG_ROLES,
  ORG_ROLE_HINTS,
  ORG_ROLE_LABELS,
  type AgentShareVO,
  type JoinRequestStatus,
  type JoinRequestVO,
  type OrgRole,
  type OrganizationMemberVO,
  type OrganizationVO,
  type TenantInviteCandidateVO,
} from '@/types/org'

const props = defineProps<{
  visible: boolean
  org: OrganizationVO | null
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  /** 成员 / 申请 / 共享 / 邀请码变了，让列表页刷新 */
  (e: 'changed'): void
  /** 列表页要打开「共享智能体」弹窗 */
  (e: 'request-share'): void
}>()

const activeTab = ref<'members' | 'requests' | 'shares' | 'invite'>('members')

/** 我是不是这个组织的管理员（后端判定口径：成员角色 = admin，或我是 owner） */
const isAdmin = computed(() => props.org?.myRole === 'admin')

/* ---------------- 成员 ---------------- */
const members = ref<OrganizationMemberVO[]>([])
const memberTotal = ref(0)
const loadingMembers = ref(false)
const memberError = ref('')
const removingUserId = ref<string | null>(null)
const pendingRemove = ref<OrganizationMemberVO | null>(null)

/* ---------------- 邀请成员 ---------------- */
const inviteVisible = ref(false)
const inviting = ref(false)
const inviteError = ref('')
const tenantKeyword = ref('')
const tenantSearched = ref(false)
const searchingTenants = ref(false)
const tenantError = ref('')
const tenantCandidates = ref<TenantInviteCandidateVO[]>([])
const inviteForm = ref({
  userId: '',
  role: 'viewer' as OrgRole,
  tenantId: null as number | null,
})

/* ---------------- 加入申请 ---------------- */
const joinRequests = ref<JoinRequestVO[]>([])
const loadingRequests = ref(false)
const requestError = ref('')
const requestStatus = ref<'' | JoinRequestStatus>('')
const reviewingId = ref<string | null>(null)
const pendingReview = ref<{ request: JoinRequestVO; approved: boolean } | null>(null)
const reviewRole = ref<OrgRole>('viewer')
const reviewMessage = ref('')

/* ---------------- 智能体共享 ---------------- */
const shares = ref<AgentShareVO[]>([])
const shareTotal = ref(0)
const loadingShares = ref(false)
const shareError = ref('')
const removingShareId = ref<string | null>(null)
const pendingUnshare = ref<AgentShareVO | null>(null)

/* ---------------- 邀请码 ---------------- */
const generatingCode = ref(false)

/** 待审申请条数（页签角标） */
const pendingCount = computed(
  () => joinRequests.value.filter((item) => item.status === 'pending').length,
)

/** 角色 → 标签色 */
function roleTheme(role: OrgRole | null | undefined): 'success' | 'primary' | 'default' {
  if (role === 'admin') return 'success'
  if (role === 'editor') return 'primary'
  return 'default'
}

/** 申请状态 → 标签色 */
function statusTheme(status: JoinRequestStatus): 'warning' | 'success' | 'danger' | 'default' {
  if (status === 'pending') return 'warning'
  if (status === 'approved') return 'success'
  if (status === 'rejected') return 'danger'
  return 'default'
}

/* ==================================================================
 * 加载
 * ================================================================== */

async function loadMembers(): Promise<void> {
  const org = props.org
  if (!org) return
  loadingMembers.value = true
  memberError.value = ''
  try {
    const meta = await listOrgMembers({ id: org.id, current: 1, size: 100 })
    members.value = meta.data
    memberTotal.value = meta.total ?? meta.data.length
  } catch (e) {
    members.value = []
    memberTotal.value = 0
    memberError.value = e instanceof Error ? e.message : '成员列表加载失败'
  } finally {
    loadingMembers.value = false
  }
}

async function loadJoinRequests(): Promise<void> {
  const org = props.org
  if (!org) return
  loadingRequests.value = true
  requestError.value = ''
  try {
    const meta = await listJoinRequests({
      id: org.id,
      status: requestStatus.value || undefined,
      current: 1,
      size: 100,
    })
    joinRequests.value = meta.data
  } catch (e) {
    joinRequests.value = []
    requestError.value = e instanceof Error ? e.message : '申请列表加载失败'
  } finally {
    loadingRequests.value = false
  }
}

async function loadShares(): Promise<void> {
  const org = props.org
  if (!org) return
  loadingShares.value = true
  shareError.value = ''
  try {
    const meta = await listAgentShares({ id: org.id, current: 1, size: 100 })
    shares.value = meta.data
    shareTotal.value = meta.total ?? meta.data.length
  } catch (e) {
    shares.value = []
    shareTotal.value = 0
    shareError.value = e instanceof Error ? e.message : '共享列表加载失败'
  } finally {
    loadingShares.value = false
  }
}

/** 按当前页签懒加载（避免一打开就并发打四个接口） */
function loadActiveTab(): void {
  if (activeTab.value === 'members') void loadMembers()
  else if (activeTab.value === 'requests') void loadJoinRequests()
  else if (activeTab.value === 'shares') void loadShares()
}

watch(
  () => [props.visible, props.org?.id] as const,
  ([visible]) => {
    if (!visible || !props.org) return
    activeTab.value = 'members'
    void loadMembers()
  },
  { immediate: true },
)

watch(activeTab, () => {
  if (props.visible) loadActiveTab()
})

/* ==================================================================
 * 成员操作
 * ================================================================== */

/** 改角色 */
async function handleRoleChange(member: OrganizationMemberVO, role: string): Promise<void> {
  const org = props.org
  if (!org || role === member.role) return
  try {
    await updateOrgMemberRole({ id: org.id, userId: member.userId, role: role as OrgRole })
    MessagePlugin.success('角色已更新')
    await loadMembers()
    emit('changed')
  } catch (e) {
    // 降级最后一个 admin → 20067「至少要保留一个管理员，不能移除最后一个」
    MessagePlugin.error(e instanceof Error ? e.message : '改角色失败')
    await loadMembers()
  }
}

/** 打开移除确认 */
function confirmRemove(member: OrganizationMemberVO): void {
  pendingRemove.value = member
}

/** 移除成员 */
async function handleRemove(): Promise<void> {
  const org = props.org
  const member = pendingRemove.value
  if (!org || !member) return
  removingUserId.value = member.userId
  try {
    await deleteOrgMember({ id: org.id, userId: member.userId })
    MessagePlugin.success('成员已移除')
    pendingRemove.value = null
    await loadMembers()
    emit('changed')
  } catch (e) {
    MessagePlugin.error(e instanceof Error ? e.message : '移除失败')
    pendingRemove.value = null
  } finally {
    removingUserId.value = null
  }
}

/** 搜可邀请的空间（⚠️ q 必填，空串会被后端校验拦下） */
async function handleTenantSearch(): Promise<void> {
  const org = props.org
  if (!org) return
  const q = tenantKeyword.value.trim()
  if (!q) {
    tenantError.value = '请先填关键字（后端要求 q 不能为空）'
    return
  }
  searchingTenants.value = true
  tenantError.value = ''
  try {
    tenantCandidates.value = await searchInvitableTenants({ id: org.id, q, limit: 20 })
    tenantSearched.value = true
  } catch (e) {
    tenantCandidates.value = []
    tenantSearched.value = true
    tenantError.value = e instanceof Error ? e.message : '搜索空间失败'
  } finally {
    searchingTenants.value = false
  }
}

/** 选中一个空间候选 → 带出代表用户和空间 ID */
function selectCandidate(candidate: TenantInviteCandidateVO): void {
  inviteForm.value.tenantId = candidate.tenantId
  if (candidate.representativeUserId) inviteForm.value.userId = candidate.representativeUserId
}

/** 邀请成员 */
async function handleInvite(): Promise<void> {
  const org = props.org
  if (!org) return
  const userId = inviteForm.value.userId.trim()
  if (!userId) {
    inviteError.value = '请填写被邀请人用户 ID'
    return
  }
  inviting.value = true
  inviteError.value = ''
  try {
    await inviteOrgMember({
      id: org.id,
      userId,
      role: inviteForm.value.role,
      tenantId: inviteForm.value.tenantId,
    })
    MessagePlugin.success('成员已邀请')
    inviteVisible.value = false
    await loadMembers()
    emit('changed')
  } catch (e) {
    inviteError.value = e instanceof Error ? e.message : '邀请失败'
    MessagePlugin.error(inviteError.value)
  } finally {
    inviting.value = false
  }
}

/** 打开邀请弹窗时复位 */
watch(inviteVisible, (visible) => {
  if (!visible) return
  tenantKeyword.value = ''
  tenantCandidates.value = []
  tenantSearched.value = false
  tenantError.value = ''
  inviteError.value = ''
  inviteForm.value = { userId: '', role: 'viewer', tenantId: null }
})

/* ==================================================================
 * 申请审批
 * ================================================================== */

/** 打开审批弹窗 */
function openReview(request: JoinRequestVO, approved: boolean): void {
  pendingReview.value = { request, approved }
  reviewRole.value = request.requestedRole ?? 'viewer'
  reviewMessage.value = ''
}

/** 提交审批 */
async function handleReview(): Promise<void> {
  const org = props.org
  const pending = pendingReview.value
  if (!org || !pending) return
  reviewingId.value = pending.request.id
  try {
    await reviewJoinRequest({
      id: org.id,
      requestId: pending.request.id,
      approved: pending.approved,
      role: pending.approved ? reviewRole.value : undefined,
      message: reviewMessage.value.trim() || undefined,
    })
    MessagePlugin.success(pending.approved ? '已通过申请' : '已驳回申请')
    pendingReview.value = null
    await loadJoinRequests()
    await loadMembers()
    emit('changed')
  } catch (e) {
    MessagePlugin.error(e instanceof Error ? e.message : '审批失败')
    pendingReview.value = null
  } finally {
    reviewingId.value = null
  }
}

/* ==================================================================
 * 智能体共享
 * ================================================================== */

/** 打开取消共享确认 */
function confirmUnshare(share: AgentShareVO): void {
  pendingUnshare.value = share
}

/**
 * 取消智能体共享。
 *
 * ⚠️ 后端要求 **`id`（智能体 ID）和 `shareId`（共享记录 ID）两个都传**，
 *    只传 `shareId` 会报 10001「id 智能体 ID 不能为空」。
 */
async function handleUnshare(): Promise<void> {
  const share = pendingUnshare.value
  if (!share) return
  removingShareId.value = share.id
  try {
    await deleteAgentShare({ id: Number(share.agentId), shareId: share.id })
    MessagePlugin.success('已取消共享')
    pendingUnshare.value = null
    await loadShares()
    emit('changed')
  } catch (e) {
    MessagePlugin.error(e instanceof Error ? e.message : '取消共享失败')
    pendingUnshare.value = null
  } finally {
    removingShareId.value = null
  }
}

/* ==================================================================
 * 邀请码
 * ================================================================== */

/** 重新生成邀请码 */
async function handleGenerateCode(): Promise<void> {
  const org = props.org
  if (!org) return
  generatingCode.value = true
  try {
    const result = await generateInviteCode({ id: org.id })
    MessagePlugin.success(`邀请码已生成：${result.inviteCode}`)
    emit('changed')
  } catch (e) {
    MessagePlugin.error(e instanceof Error ? e.message : '生成邀请码失败')
  } finally {
    generatingCode.value = false
  }
}

/** 复制到剪贴板 */
async function copyText(text: string | null, successMsg: string): Promise<void> {
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
    MessagePlugin.success(successMsg)
  } catch {
    MessagePlugin.warning('复制失败，请手动选中复制')
  }
}

/** 列表页刷新后把最新的 org 传进来时，重新拉当前页签 */
defineExpose({
  reload: loadActiveTab,
})
</script>

<style scoped lang="less">
.org-detail {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
}

/* ---------------- 概要 ---------------- */
.detail-summary {
  display: flex;
  align-items: flex-start;
  gap: var(--app-space-3);
  padding: var(--app-space-4);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-container);
}

.org-avatar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  overflow: hidden;
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-secondarycontainer);
  color: var(--td-text-color-secondary);

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}

.summary-main {
  flex: 1;
  min-width: 0;
}

.summary-desc {
  margin: 0;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-md);
  line-height: 20px;
}

.summary-tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--app-space-2);
  margin-top: var(--app-space-2);
}

.summary-meta {
  margin: var(--app-space-2) 0 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 18px;
}

/* ---------------- 面板 ---------------- */
.panel {
  padding-top: var(--app-space-3);
}

.panel-toolbar {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  margin-bottom: var(--app-space-3);
}

.panel-hint {
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-sm);
  line-height: 18px;
}

.role-select {
  width: 108px;
}

.status-select {
  width: 120px;
}

.error-text {
  margin: 0 0 var(--app-space-3);
  color: var(--td-error-color);
  font-size: var(--app-text-sm);
  line-height: 18px;
}

/* ---------------- 行 ---------------- */
.row-list {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-2);
}

.row {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  padding: var(--app-space-3);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-container);
}

.member-avatar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  overflow: hidden;
  border-radius: var(--app-radius-pill);
  background: var(--td-bg-color-secondarycontainer);
  color: var(--td-text-color-secondary);

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}

.row-main {
  flex: 1;
  min-width: 0;
}

.row-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--app-space-2);
}

.row-name {
  color: var(--td-text-color-primary);
  font-size: var(--app-text-base);
  font-weight: 600;
  line-height: 20px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row-sub {
  margin: var(--app-space-1) 0 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 18px;
}

.row-message {
  margin: var(--app-space-1) 0 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
  line-height: 18px;
}

.row-actions {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
}

/* ---------------- 邀请码 ---------------- */
.invite-box {
  padding: var(--app-space-4);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-container);
}

.invite-label {
  margin: 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
  line-height: 18px;
}

.invite-code-row {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  margin-top: var(--app-space-2);
}

.invite-code {
  padding: var(--app-space-2) var(--app-space-3);
  border-radius: var(--app-radius-sm);
  background: var(--td-bg-color-secondarycontainer);
  color: var(--td-text-color-primary);
  font-family: var(--app-font-family-mono);
  font-size: var(--app-text-xl);
  letter-spacing: 1px;
}

.invite-tip {
  margin: var(--app-space-2) 0 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-sm);
  line-height: 18px;
}

.invite-actions {
  margin-top: var(--app-space-4);
}

/* ---------------- 邀请成员弹窗 ---------------- */
.form-item {
  margin-bottom: var(--app-space-4);

  &:last-of-type {
    margin-bottom: 0;
  }
}

.form-label {
  display: block;
  margin-bottom: var(--app-space-2);
  color: var(--td-text-color-primary);
  font-size: var(--app-text-md);
  font-weight: 500;
  line-height: 20px;

  &.required::after {
    content: '*';
    margin-left: var(--app-space-1);
    color: var(--td-error-color);
  }
}

.form-tip {
  margin: var(--app-space-2) 0 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-sm);
  line-height: 18px;

  code {
    font-family: var(--app-font-family-mono);
    font-size: 0.9em;
  }
}

.inline-row {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
}

.candidate-list {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-2);
  margin-bottom: var(--app-space-4);
  max-height: 200px;
  overflow-y: auto;
}

.candidate {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-1);
  padding: var(--app-space-2) var(--app-space-3);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-sm);
  background: var(--td-bg-color-container);
  cursor: pointer;
  transition: border-color var(--app-motion-fast) ease;

  &:hover {
    border-color: var(--td-component-border);
  }

  &.is-selected {
    border-color: var(--td-brand-color);
  }
}

.candidate-name {
  color: var(--td-text-color-primary);
  font-size: var(--app-text-md);
  font-weight: 500;
  line-height: 20px;
}

.candidate-sub {
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 18px;
}

/* ---------------- 二次确认 ---------------- */
.confirm-note {
  margin: var(--app-space-3) 0 0;
  color: var(--td-warning-color);
  font-size: var(--app-text-sm);
  line-height: 18px;
}

.review-target {
  margin: 0 0 var(--app-space-4);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-md);
  line-height: 20px;
}
</style>
