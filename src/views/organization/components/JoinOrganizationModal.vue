<template>
  <t-dialog
    :visible="visible"
    header="加入组织"
    :footer="false"
    :close-on-esc="true"
    :close-on-overlay-click="false"
    width="620px"
    @close="emit('update:visible', false)"
  >
    <div class="join-org">
      <!-- 两个入口：凭邀请码 / 搜组织 -->
      <t-tabs v-model="activeTab" theme="normal">
        <!-- ============ 凭邀请码 ============ -->
        <t-tab-panel value="code" label="凭邀请码">
          <div class="panel">
            <div class="form-item">
              <label class="form-label required">邀请码</label>
              <div class="inline-row">
                <t-input
                  v-model="inviteCode"
                  placeholder="粘贴组织管理员给的邀请码"
                  :maxlength="64"
                  clearable
                  @enter="handlePreview"
                />
                <t-button theme="primary" variant="outline" :loading="previewing" @click="handlePreview">
                  预览
                </t-button>
              </div>
              <p class="form-tip">先预览确认是哪个组织，再决定加入。</p>
            </div>

            <p v-if="previewError" class="error-text">{{ previewError }}</p>

            <!-- 预览结果 -->
            <div v-if="preview" class="preview-card">
              <div class="preview-head">
                <div class="org-avatar">
                  <img v-if="preview.avatar" :src="preview.avatar" alt="" />
                  <t-icon v-else name="usergroup" size="18px" />
                </div>
                <div class="preview-title">
                  <span class="preview-name">{{ preview.name }}</span>
                  <span class="preview-desc">{{ preview.description || '暂无描述' }}</span>
                </div>
              </div>
              <div class="preview-badges">
                <span class="badge">
                  <t-icon name="user" size="14px" />
                  {{ preview.memberCount }} 成员
                </span>
                <span class="badge">
                  <t-icon name="robot" size="14px" />
                  {{ preview.agentShareCount }} 个共享智能体
                </span>
                <t-tag v-if="preview.requireApproval" theme="warning" variant="light" size="small">
                  需要审批
                </t-tag>
                <t-tag v-else theme="success" variant="light" size="small">直接加入</t-tag>
              </div>
              <p class="preview-time">创建于 {{ formatDateTime(preview.createTime) }}</p>

              <div class="preview-actions">
                <t-button v-if="preview.isAlreadyMember" theme="default" variant="outline" disabled>
                  你已经是这个组织的成员了
                </t-button>
                <t-button v-else theme="primary" :loading="joining" @click="handleJoinByCode">
                  {{ preview.requireApproval ? '提交加入申请' : '加入组织' }}
                </t-button>
              </div>
            </div>
          </div>
        </t-tab-panel>

        <!-- ============ 搜索组织 ============ -->
        <t-tab-panel value="search" label="搜索组织">
          <div class="panel">
            <div class="form-item">
              <label class="form-label">关键字</label>
              <div class="inline-row">
                <t-input
                  v-model="searchKeyword"
                  placeholder="按组织名 / 描述搜索"
                  clearable
                  @enter="handleSearch"
                />
                <t-button theme="primary" variant="outline" :loading="searching" @click="handleSearch">
                  搜索
                </t-button>
              </div>
              <p class="form-tip">只搜「可被搜索到」的组织；搜不到就找管理员要邀请码。</p>
            </div>

            <p v-if="searchError" class="error-text">{{ searchError }}</p>

            <div v-if="searchResults.length" class="search-list">
              <div v-for="item in searchResults" :key="item.id" class="search-row">
                <div class="org-avatar">
                  <img v-if="item.avatar" :src="item.avatar" alt="" />
                  <t-icon v-else name="usergroup" size="18px" />
                </div>
                <div class="search-main">
                  <div class="search-name-row">
                    <span class="search-name">{{ item.name }}</span>
                    <t-tag v-if="item.requireApproval" theme="warning" variant="light" size="small">
                      需要审批
                    </t-tag>
                    <t-tag v-else theme="success" variant="light" size="small">直接加入</t-tag>
                  </div>
                  <p class="search-desc">{{ item.description || '暂无描述' }}</p>
                  <p class="search-meta">
                    {{ item.memberCount }} 成员<template v-if="item.memberLimit">
                      / 上限 {{ item.memberLimit }}</template
                    >
                    · {{ item.agentShareCount }} 个共享智能体
                  </p>
                </div>
                <div class="search-actions">
                  <t-button v-if="item.isAlreadyMember" variant="text" theme="default" size="small" disabled>
                    已加入
                  </t-button>
                  <t-button
                    v-else
                    theme="primary"
                    variant="outline"
                    size="small"
                    :loading="joiningById === item.id"
                    @click="openJoinById(item)"
                  >
                    {{ item.requireApproval ? '申请' : '加入' }}
                  </t-button>
                </div>
              </div>
            </div>

            <EmptyState
              v-else-if="searched && !searching"
              compact
              icon="search"
              title="没有找到可加入的组织"
              description="换个关键词试试，或者直接找管理员要邀请码。"
            />
          </div>
        </t-tab-panel>
      </t-tabs>

      <!-- 按 ID 申请加入的附言 / 角色 -->
      <t-dialog
        :visible="Boolean(pendingJoin)"
        header="申请加入组织"
        :confirm-btn="{ content: '提交', theme: 'primary', loading: joining }"
        cancel-btn="取消"
        width="480px"
        @confirm="handleJoinByIdConfirm"
        @close="pendingJoin = null"
      >
        <div v-if="pendingJoin" class="join-by-id">
          <p class="join-target">目标组织：{{ pendingJoin.name }}</p>
          <div class="form-item">
            <label class="form-label">申请角色</label>
            <t-select v-model="joinRole" placeholder="查看者">
              <t-option v-for="role in ORG_ROLES" :key="role" :value="role" :label="ORG_ROLE_LABELS[role]" />
            </t-select>
            <p class="form-tip">{{ ORG_ROLE_HINTS[joinRole] }}</p>
          </div>
          <div class="form-item">
            <label class="form-label">附言</label>
            <t-textarea
              v-model="joinMessage"
              placeholder="跟管理员说明一下你为什么要加入（可不填）"
              :maxlength="200"
              :autosize="{ minRows: 2, maxRows: 4 }"
            />
          </div>
          <p v-if="joinError" class="error-text">{{ joinError }}</p>
        </div>
      </t-dialog>
    </div>
  </t-dialog>
</template>

<script setup lang="ts">
/**
 * 加入组织 —— 两条路：凭邀请码 / 搜组织后按 ID 申请
 * ---------------------------------------------------------------
 * 1. **凭邀请码**：`GET /v1/organizations/preview?inviteCode=…` 先预览（组织名 / 成员数 /
 *    要不要审批 / 我是不是已经在里面），确认无误再 `POST /v1/organizations/join`。
 *    邀请码无效或过期后端报 20064。
 * 2. **搜索组织**：`POST /v1/organizations/search`（只搜 `searchable=true` 的），
 *    选一个再 `POST /v1/organizations/join-by-id`（可带角色和附言）。
 *
 * ⚠️ **组织开了「需审批」时，`join` / `join-by-id` 只是提交申请** —— 返回的组织里
 *    `myRole` 是 `null`，要等 admin 在「加入申请」里审批。所以这里的成功提示分两种。
 * ⚠️ 已经是成员后端报 20066（中文 message 直接展示）。
 */
import { ref, watch } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import EmptyState from '@/components/EmptyState.vue'
import {
  joinOrganization,
  joinOrganizationById,
  previewOrganization,
  searchOrganizations,
} from '@/api/org'
import { formatDateTime } from '@/utils/fileFormat'
import {
  ORG_ROLES,
  ORG_ROLE_HINTS,
  ORG_ROLE_LABELS,
  type OrgRole,
  type OrganizationPreviewVO,
  type SearchableOrganizationVO,
} from '@/types/org'

const props = defineProps<{ visible: boolean }>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'joined'): void
}>()

const activeTab = ref<'code' | 'search'>('code')

/* ---------------- 凭邀请码 ---------------- */
const inviteCode = ref('')
const previewing = ref(false)
const previewError = ref('')
const preview = ref<OrganizationPreviewVO | null>(null)
const joining = ref(false)

/* ---------------- 搜索组织 ---------------- */
const searchKeyword = ref('')
const searching = ref(false)
const searched = ref(false)
const searchError = ref('')
const searchResults = ref<SearchableOrganizationVO[]>([])

/* ---------------- 按 ID 申请 ---------------- */
const pendingJoin = ref<SearchableOrganizationVO | null>(null)
const joiningById = ref<string | null>(null)
const joinRole = ref<OrgRole>('viewer')
const joinMessage = ref('')
const joinError = ref('')

/** 打开时复位 */
watch(
  () => props.visible,
  (visible) => {
    if (!visible) return
    activeTab.value = 'code'
    inviteCode.value = ''
    preview.value = null
    previewError.value = ''
    searchKeyword.value = ''
    searchResults.value = []
    searched.value = false
    searchError.value = ''
    pendingJoin.value = null
    joinRole.value = 'viewer'
    joinMessage.value = ''
    joinError.value = ''
  },
  { immediate: true },
)

/** 预览邀请码对应的组织 */
async function handlePreview(): Promise<void> {
  const code = inviteCode.value.trim()
  if (!code) {
    previewError.value = '请先填写邀请码'
    return
  }
  previewing.value = true
  previewError.value = ''
  preview.value = null
  try {
    preview.value = await previewOrganization({ inviteCode: code })
  } catch (e) {
    // 邀请码无效 / 过期 → 20064「邀请码无效或已过期」
    previewError.value = e instanceof Error ? e.message : '邀请码预览失败'
  } finally {
    previewing.value = false
  }
}

/** 凭邀请码加入 */
async function handleJoinByCode(): Promise<void> {
  const code = inviteCode.value.trim()
  if (!code) return
  joining.value = true
  try {
    const org = await joinOrganization({ inviteCode: code })
    MessagePlugin.success(
      org.myRole ? `已加入「${org.name}」` : `已提交加入申请，等待「${org.name}」的管理员审批`,
    )
    emit('joined')
    emit('update:visible', false)
  } catch (e) {
    MessagePlugin.error(e instanceof Error ? e.message : '加入失败')
  } finally {
    joining.value = false
  }
}

/** 搜索可加入的组织 */
async function handleSearch(): Promise<void> {
  searching.value = true
  searchError.value = ''
  try {
    const meta = await searchOrganizations({ q: searchKeyword.value.trim(), limit: 20 })
    searchResults.value = meta.data
    searched.value = true
  } catch (e) {
    searchResults.value = []
    searched.value = true
    searchError.value = e instanceof Error ? e.message : '搜索失败'
  } finally {
    searching.value = false
  }
}

/** 打开「按 ID 申请」二次确认 */
function openJoinById(item: SearchableOrganizationVO): void {
  pendingJoin.value = item
  joinRole.value = 'viewer'
  joinMessage.value = ''
  joinError.value = ''
}

/** 按 ID 申请加入 */
async function handleJoinByIdConfirm(): Promise<void> {
  const target = pendingJoin.value
  if (!target) return
  joining.value = true
  joiningById.value = target.id
  joinError.value = ''
  try {
    const org = await joinOrganizationById({
      organizationId: target.id,
      role: joinRole.value,
      message: joinMessage.value.trim() || undefined,
    })
    MessagePlugin.success(
      org.myRole ? `已加入「${org.name}」` : `已提交加入申请，等待「${org.name}」的管理员审批`,
    )
    pendingJoin.value = null
    emit('joined')
    emit('update:visible', false)
  } catch (e) {
    joinError.value = e instanceof Error ? e.message : '加入失败'
  } finally {
    joining.value = false
    joiningById.value = null
  }
}
</script>

<style scoped lang="less">
.join-org {
  min-height: 240px;
}

.panel {
  padding-top: var(--app-space-4);
}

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
}

.inline-row {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
}

.error-text {
  margin: var(--app-space-3) 0 0;
  color: var(--td-error-color);
  font-size: var(--app-text-sm);
  line-height: 18px;
}

/* ---------------- 预览卡片 ---------------- */
.preview-card {
  margin-top: var(--app-space-4);
  padding: var(--app-space-4);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-container);
}

.preview-head {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
}

.org-avatar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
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

.preview-title {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-1);
  min-width: 0;
}

.preview-name {
  color: var(--td-text-color-primary);
  font-size: var(--app-text-lg);
  font-weight: 600;
  line-height: 22px;
}

.preview-desc {
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
  line-height: 18px;
}

.preview-badges {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--app-space-2);
  margin-top: var(--app-space-3);
}

.badge {
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-1);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
  line-height: 20px;
}

.preview-time {
  margin: var(--app-space-2) 0 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 18px;
}

.preview-actions {
  margin-top: var(--app-space-4);
}

/* ---------------- 搜索结果 ---------------- */
.search-list {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-2);
  margin-top: var(--app-space-4);
  max-height: 360px;
  overflow-y: auto;
}

.search-row {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  padding: var(--app-space-3);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-container);
}

.search-main {
  flex: 1;
  min-width: 0;
}

.search-name-row {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
}

.search-name {
  color: var(--td-text-color-primary);
  font-size: var(--app-text-base);
  font-weight: 600;
  line-height: 20px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.search-desc {
  margin: var(--app-space-1) 0 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
  line-height: 18px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.search-meta {
  margin: var(--app-space-1) 0 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 18px;
}

.search-actions {
  flex-shrink: 0;
}

/* ---------------- 按 ID 申请 ---------------- */
.join-target {
  margin: 0 0 var(--app-space-4);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-md);
  line-height: 20px;
}
</style>
