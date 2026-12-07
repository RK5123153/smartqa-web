<template>
  <t-dialog
    :visible="visible"
    header="共享智能体到组织"
    :confirm-btn="{ content: '共享', theme: 'primary', loading: submitting }"
    cancel-btn="取消"
    :close-on-esc="true"
    :close-on-overlay-click="false"
    width="520px"
    @confirm="handleSubmit"
    @close="emit('update:visible', false)"
  >
    <div v-if="org" class="share">
      <p class="share-target">组织：{{ org.name }}</p>

      <!-- 智能体选择器：优先用后端清单，列表为空 / 拉取失败时退回手填 ID -->
      <div class="form-item">
        <label class="form-label required">智能体</label>
        <t-select
          v-if="agentOptions.length"
          v-model="selectedAgentId"
          placeholder="选择一个智能体"
          :loading="loadingAgents"
          filterable
        >
          <t-option
            v-for="agent in agentOptions"
            :key="agent.id"
            :value="agent.id"
            :label="agent.name || `智能体 #${agent.id}`"
          />
        </t-select>
        <t-input-number
          v-else
          v-model="manualAgentId"
          theme="normal"
          placeholder="智能体 ID（数字）"
          :min="1"
        />
        <p class="form-tip">
          {{
            agentOptions.length
              ? '来自智能体清单（只读借调 POST /v1/agents/list）。'
              : '当前没有拉到智能体清单 —— 手动填智能体 ID 即可（后端不校验它存不存在，只在组织内查重）。'
          }}
        </p>
      </div>

      <div class="form-item">
        <label class="form-label">智能体名称</label>
        <t-input v-model="agentName" placeholder="选填，用于在组织里展示" :maxlength="120" />
      </div>

      <div class="form-item">
        <label class="form-label required">共享权限</label>
        <t-select v-model="permission" placeholder="请选择权限">
          <t-option v-for="role in ORG_ROLES" :key="role" :value="role" :label="ORG_ROLE_LABELS[role]" />
        </t-select>
        <p class="form-tip">
          权限走的是组织角色那三档（admin / editor / viewer），非法值后端报 20068。
        </p>
      </div>

      <div class="form-item">
        <label class="form-label">可见知识库</label>
        <t-tag-input
          v-model="scopeKb"
          placeholder="填知识库 ID 后回车，可留空"
          clearable
        />
      </div>

      <div class="form-item">
        <label class="form-label">可见 MCP 服务</label>
        <t-tag-input v-model="scopeMcp" placeholder="填 MCP 服务标识后回车，可留空" clearable />
      </div>

      <div class="form-item">
        <label class="form-label">允许联网搜索</label>
        <div class="switch-row">
          <t-switch v-model="scopeWebSearch" />
          <span class="switch-hint">开启后组织成员用这个智能体时可以联网搜索。</span>
        </div>
      </div>

      <p v-if="error" class="error-text">{{ error }}</p>
    </div>
  </t-dialog>
</template>

<script setup lang="ts">
/**
 * 共享智能体到组织 —— `POST /v1/organizations/agent-share/create`
 * ---------------------------------------------------------------
 * ⚠️ **只有组织 admin 能共享**（非 admin 报 20069）；重复共享报 20038。
 * ⚠️ `id` 传的是**智能体 ID**（数字），不是共享记录 ID。
 * ⚠️ `permission` 走组织角色那三档（`requireValidRole`，非法报 20068）。
 * ⚠️ 后端**不校验智能体存不存在**（智能体住在 catalog 服务里，memory 不跨模块 import），
 *    只在组织内查重 —— 所以这里允许手填 ID。
 *
 * 智能体候选是**只读借调** `POST /v1/agents/list`（智能体本体归 fe-agents），
 * 拉不到就退回手填，**不伪造假数据**。
 */
import { ref, watch } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import { createAgentShare, listAgentPickerItems } from '@/api/org'
import {
  ORG_ROLES,
  ORG_ROLE_LABELS,
  type AgentPickerItem,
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

const loadingAgents = ref(false)
const agentOptions = ref<AgentPickerItem[]>([])
const selectedAgentId = ref<number | null>(null)
const manualAgentId = ref<number | null>(null)
const agentName = ref('')
const permission = ref<OrgRole>('viewer')
const scopeKb = ref<string[]>([])
const scopeMcp = ref<string[]>([])
const scopeWebSearch = ref(false)
const submitting = ref(false)
const error = ref('')

/** 拉智能体候选（失败就退回手填，不报错打断） */
async function loadAgents(): Promise<void> {
  loadingAgents.value = true
  try {
    agentOptions.value = await listAgentPickerItems()
  } catch {
    agentOptions.value = []
  } finally {
    loadingAgents.value = false
  }
}

watch(
  () => props.visible,
  (visible) => {
    if (!visible) return
    selectedAgentId.value = null
    manualAgentId.value = null
    agentName.value = ''
    permission.value = 'viewer'
    scopeKb.value = []
    scopeMcp.value = []
    scopeWebSearch.value = false
    error.value = ''
    void loadAgents()
  },
  { immediate: true },
)

/** 选中智能体后把名字带出来（手填 ID 时没有名字可带） */
watch(selectedAgentId, (id) => {
  if (id === null) return
  const hit = agentOptions.value.find((item) => item.id === id)
  if (hit?.name) agentName.value = hit.name
})

async function handleSubmit(): Promise<void> {
  const org = props.org
  if (!org) return
  const agentId = agentOptions.value.length ? selectedAgentId.value : manualAgentId.value
  if (agentId === null || !Number.isFinite(agentId)) {
    error.value = '请先选择或填写智能体 ID'
    return
  }
  submitting.value = true
  error.value = ''
  try {
    await createAgentShare({
      id: Number(agentId),
      organizationId: org.id,
      permission: permission.value,
      agentName: agentName.value.trim() || undefined,
      scopeKb: scopeKb.value,
      scopeMcp: scopeMcp.value,
      scopeWebSearch: scopeWebSearch.value,
    })
    MessagePlugin.success('已共享到组织')
    emit('submitted')
    emit('update:visible', false)
  } catch (e) {
    // 重复共享 → 20038「已经共享过了，不用再共享一次」
    error.value = e instanceof Error ? e.message : '共享失败'
    MessagePlugin.error(error.value)
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped lang="less">
.share-target {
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

.error-text {
  margin: var(--app-space-3) 0 0;
  color: var(--td-error-color);
  font-size: var(--app-text-sm);
  line-height: 18px;
}
</style>
