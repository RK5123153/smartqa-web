<template>
  <t-dialog
    :visible="visible"
    :header="mode === 'create' ? '新建组织' : '组织设置'"
    :confirm-btn="{ content: mode === 'create' ? '创建' : '保存', theme: 'primary', loading: saving }"
    cancel-btn="取消"
    :close-on-esc="true"
    :close-on-overlay-click="false"
    width="560px"
    @confirm="handleSave"
    @close="requestClose"
  >
    <t-loading :loading="loading" size="small">
      <div class="org-editor">
        <div class="form-item">
          <label class="form-label required">组织名称</label>
          <t-input
            v-model="form.name"
            placeholder="请输入组织名称"
            :maxlength="120"
            :status="nameError ? 'error' : undefined"
            :tips="nameError"
            @blur="nameError = ''"
          />
        </div>

        <div class="form-item">
          <label class="form-label">描述</label>
          <t-textarea
            v-model="form.description"
            placeholder="简要说明这个组织是做什么的"
            :maxlength="512"
            :autosize="{ minRows: 3, maxRows: 6 }"
          />
          <p class="form-tip">{{ (form.description || '').length }}/512</p>
        </div>

        <div class="form-item">
          <label class="form-label">头像地址</label>
          <t-input v-model="form.avatar" placeholder="图片 URL，可留空" :maxlength="512" />
        </div>

        <div class="form-item">
          <label class="form-label">邀请码有效天数</label>
          <t-input-number
            v-model="form.inviteCodeValidityDays"
            :min="0"
            :max="365"
            theme="normal"
            placeholder="7"
          />
          <p class="form-tip">0 = 永不过期。重新生成邀请码时按这个天数算过期时间。</p>
        </div>

        <div class="form-item">
          <label class="form-label">成员上限</label>
          <t-input-number v-model="form.memberLimit" :min="0" theme="normal" placeholder="50" />
          <p class="form-tip">0 = 不限。达到上限后别人就加入不进来了。</p>
        </div>

        <div class="form-item">
          <label class="form-label">加入需要审批</label>
          <div class="switch-row">
            <t-switch v-model="form.requireApproval" />
            <span class="switch-hint">
              {{
                form.requireApproval
                  ? '开启：凭邀请码 / 按 ID 加入都只是提交申请，要 admin 审批。'
                  : '关闭：凭邀请码 / 按 ID 加入直接成为成员。'
              }}
            </span>
          </div>
        </div>

        <div class="form-item">
          <label class="form-label">可被搜索到</label>
          <div class="switch-row">
            <t-switch v-model="form.searchable" />
            <span class="switch-hint">
              {{
                form.searchable
                  ? '开启：别人能在「搜索组织」里搜到并申请加入。'
                  : '关闭：只能凭邀请码加入。'
              }}
            </span>
          </div>
        </div>

        <p v-if="saveError" class="save-error">{{ saveError }}</p>
      </div>
    </t-loading>
  </t-dialog>
</template>

<script setup lang="ts">
/**
 * 组织编辑器弹窗（新建 / 设置）
 * ---------------------------------------------------------------
 * 字段严格照 `OrgCreateReqVO` / `OrgUpdateReqVO`：
 *   `name`（必填 ≤120）、`description`（≤512）、`avatar`（≤512）、
 *   `inviteCodeValidityDays`（0~365）、`memberLimit`（≥0）、`requireApproval`、`searchable`。
 *
 * ⚠️ **更新是「局部更新」**：传 `null` 的字段后端保持原值不动 ——
 *    所以这里对每个字段都显式传值（空串也照传），把表单当整体提交。
 * ⚠️ **只有 `admin` 能改**；权限不足后端报 20069，中文 message 直接展示。
 */
import { ref, watch } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import { createOrganization, getOrganizationDetail, updateOrganization } from '@/api/org'
import type { OrganizationVO } from '@/types/org'

export type OrgEditorMode = 'create' | 'edit'

const props = withDefaults(
  defineProps<{
    visible: boolean
    mode?: OrgEditorMode
    /** 编辑模式下的组织 id */
    orgId?: string | null
  }>(),
  { mode: 'create', orgId: null },
)

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'success', org: OrganizationVO): void
}>()

const loading = ref(false)
const saving = ref(false)
const saveError = ref('')
const nameError = ref('')

/** 表单 */
const form = ref({
  name: '',
  description: '',
  avatar: '',
  inviteCodeValidityDays: 7 as number | null,
  memberLimit: 50 as number | null,
  requireApproval: false,
  searchable: true,
})

/** 重置表单（新建模式的默认值对齐后端默认：7 天 / 50 人 / 免审批 / 可搜索） */
function resetForm(): void {
  form.value = {
    name: '',
    description: '',
    avatar: '',
    inviteCodeValidityDays: 7,
    memberLimit: 50,
    requireApproval: false,
    searchable: true,
  }
  saveError.value = ''
  nameError.value = ''
}

/** 编辑模式：拉详情填充表单 */
async function loadDetail(): Promise<void> {
  if (!props.orgId) return
  loading.value = true
  saveError.value = ''
  try {
    const detail = await getOrganizationDetail({ id: props.orgId })
    form.value = {
      name: detail.name ?? '',
      description: detail.description ?? '',
      avatar: detail.avatar ?? '',
      inviteCodeValidityDays: detail.inviteCodeValidityDays ?? 7,
      memberLimit: detail.memberLimit ?? 50,
      requireApproval: Boolean(detail.requireApproval),
      searchable: detail.searchable !== false,
    }
  } catch (e) {
    saveError.value = e instanceof Error ? e.message : '组织信息加载失败'
  } finally {
    loading.value = false
  }
}

watch(
  () => props.visible,
  (visible) => {
    if (!visible) return
    resetForm()
    if (props.mode === 'edit') void loadDetail()
  },
  { immediate: true },
)

/** 关闭（保存中不允许关） */
function requestClose(): void {
  if (saving.value) return
  emit('update:visible', false)
}

/** 保存 */
async function handleSave(): Promise<void> {
  const name = form.value.name.trim()
  if (!name) {
    nameError.value = '组织名称不能为空'
    return
  }

  saving.value = true
  saveError.value = ''
  try {
    const payload = {
      name,
      description: form.value.description.trim(),
      avatar: form.value.avatar.trim(),
      inviteCodeValidityDays: form.value.inviteCodeValidityDays ?? 0,
      memberLimit: form.value.memberLimit ?? 0,
      requireApproval: form.value.requireApproval,
      searchable: form.value.searchable,
    }
    const org =
      props.mode === 'create'
        ? await createOrganization(payload)
        : await updateOrganization({ id: props.orgId ?? '', ...payload })
    MessagePlugin.success(props.mode === 'create' ? '组织创建成功' : '组织设置已保存')
    emit('success', org)
    emit('update:visible', false)
  } catch (e) {
    // 后端的中文 message 直接展示（重名 20062 / 权限不足 20069 / 参数校验 10001）
    saveError.value = e instanceof Error ? e.message : '保存失败'
    MessagePlugin.error(saveError.value)
  } finally {
    saving.value = false
  }
}
</script>

<style scoped lang="less">
.org-editor {
  padding: var(--app-space-1) 0;
}

.form-item {
  margin-bottom: var(--app-space-5);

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

.switch-row {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
}

.switch-hint {
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
  line-height: 18px;
}

.save-error {
  margin: var(--app-space-4) 0 0;
  color: var(--td-error-color);
  font-size: var(--app-text-sm);
  line-height: 18px;
}
</style>
