<template>
  <t-dialog
    :visible="visible"
    header="申请升级角色"
    :confirm-btn="{ content: '提交申请', theme: 'primary', loading: submitting }"
    cancel-btn="取消"
    :close-on-esc="true"
    :close-on-overlay-click="false"
    width="480px"
    @confirm="handleSubmit"
    @close="emit('update:visible', false)"
  >
    <div v-if="org" class="upgrade">
      <p class="upgrade-target">组织：{{ org.name }}</p>

      <div class="form-item">
        <label class="form-label">我当前的角色</label>
        <t-tag :theme="roleTheme(org.myRole)" variant="light" size="small">
          {{ org.myRole ? ORG_ROLE_LABELS[org.myRole] : '非成员' }}
        </t-tag>
      </div>

      <div class="form-item">
        <label class="form-label required">申请升级到</label>
        <t-select v-model="requestedRole" placeholder="请选择目标角色">
          <t-option
            v-for="role in availableRoles"
            :key="role"
            :value="role"
            :label="ORG_ROLE_LABELS[role]"
          />
        </t-select>
        <p class="form-tip">{{ ORG_ROLE_HINTS[requestedRole] }}</p>
      </div>

      <div class="form-item">
        <label class="form-label">附言</label>
        <t-textarea
          v-model="message"
          placeholder="跟管理员说明一下为什么需要更高权限（可不填）"
          :maxlength="200"
          :autosize="{ minRows: 2, maxRows: 4 }"
        />
      </div>

      <p v-if="org.hasPendingUpgrade" class="pending-note">
        你已经有一条待审的升级申请了 —— 再提交会刷新那条申请的内容，不会重复建一条。
      </p>
      <p v-if="error" class="error-text">{{ error }}</p>
    </div>
  </t-dialog>
</template>

<script setup lang="ts">
/**
 * 申请升级角色 —— `POST /v1/organizations/request-upgrade`
 * ---------------------------------------------------------------
 * ⚠️ 申请和「加入组织」**共用一张表**（`requestType = upgrade`），由组织 admin
 *    在「加入申请」页签里审批。
 * ⚠️ 已经有待审申请时，后端**刷新那条**而不是重复插一条（幂等）。
 * ⚠️ 目标角色只能是 `admin` / `editor` / `viewer`（`requireValidRole`，非法报 20068）。
 */
import { computed, ref, watch } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import { requestRoleUpgrade } from '@/api/org'
import {
  ORG_ROLES,
  ORG_ROLE_HINTS,
  ORG_ROLE_LABELS,
  type OrgRole,
  type OrganizationVO,
} from '@/types/org'

const props = defineProps<{
  visible: boolean
  org: OrganizationVO | null
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'submitted'): void
}>()

const requestedRole = ref<OrgRole>('editor')
const message = ref('')
const submitting = ref(false)
const error = ref('')

/** 只能申请「比当前角色高」的档位；已经是 admin 就没得升了 */
const availableRoles = computed<OrgRole[]>(() => {
  const current = props.org?.myRole ?? null
  if (!current) return [...ORG_ROLES]
  const index = ORG_ROLES.indexOf(current)
  // ORG_ROLES 是「权限从高到低」，所以比当前高的在它前面
  return index <= 0 ? [] : ORG_ROLES.slice(0, index)
})

/** 角色 → 标签色 */
function roleTheme(role: OrgRole | null): 'success' | 'primary' | 'default' {
  if (role === 'admin') return 'success'
  if (role === 'editor') return 'primary'
  return 'default'
}

watch(
  () => props.visible,
  (visible) => {
    if (!visible) return
    error.value = ''
    message.value = ''
    // 默认选「比当前高一档」的那一个
    const options = availableRoles.value
    requestedRole.value = options[0] ?? 'admin'
  },
  { immediate: true },
)

async function handleSubmit(): Promise<void> {
  const org = props.org
  if (!org) return
  if (!availableRoles.value.length) {
    error.value = '你已经是管理员了，没有可升级的角色'
    return
  }
  submitting.value = true
  error.value = ''
  try {
    await requestRoleUpgrade({
      id: org.id,
      requestedRole: requestedRole.value,
      message: message.value.trim() || undefined,
    })
    MessagePlugin.success('升级申请已提交，等待管理员审批')
    emit('submitted')
    emit('update:visible', false)
  } catch (e) {
    error.value = e instanceof Error ? e.message : '提交失败'
    MessagePlugin.error(error.value)
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped lang="less">
.upgrade-target {
  margin: 0 0 var(--app-space-4);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-md);
  line-height: 20px;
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

.pending-note {
  margin: var(--app-space-4) 0 0;
  color: var(--td-warning-color);
  font-size: var(--app-text-sm);
  line-height: 18px;
}

.error-text {
  margin: var(--app-space-3) 0 0;
  color: var(--td-error-color);
  font-size: var(--app-text-sm);
  line-height: 18px;
}
</style>
