<template>
  <div class="agent-selector">
    <t-select
      v-model="innerValue"
      class="agent-selector__select"
      size="small"
      :options="options"
      :loading="loading"
      :disabled="loading || loadFailed"
      placeholder="默认"
      :popup-props="{ overlayClassName: 'wk-popover' }"
      @change="onChange"
    />
    <t-tooltip
      v-if="loadFailed"
      content="智能体清单加载失败，不影响普通对话"
      placement="bottom"
    >
      <t-icon name="info-circle" size="14px" class="agent-selector__warn" />
    </t-tooltip>
  </div>
</template>

<script setup lang="ts">
/**
 * 智能体选择器（对话页顶栏）
 * ---------------------------------------------------------------
 * 端点：`POST /v1/agents/list`（清单）
 *
 * 🔴 **agentId 为空时行为必须与现在完全一致** —— 所以第一项恒是
 *    「默认（不用智能体）」，选中它时**不发** `agentId` 这个字段
 *    （`undefined` 会被 `JSON.stringify` 丢掉，请求体跟改造前一模一样）。
 *
 * ⚠️ 后端合并规则：**请求显式传了的优先，智能体只填请求没传的那几项**
 *    （系统提示词 / 模型 / 温度 / 工具 / 联网搜索）。所以用户手动选过的模型、
 *    温度不会被智能体悄悄改掉。
 *
 * ⚠️ 智能体列表**按归属过滤**（只看得到「我创建的」+「内置的」），
 *    所以这里不需要再按 owner 过滤。
 */
import { computed, onMounted, ref } from 'vue'
import { getAgentList } from '@/api/agent'
import type { AgentVO } from '@/types/agent'

/** 「不选智能体」的哨兵值 —— agentId 是数据库自增正整数，0 不会撞 */
const NONE_VALUE = 0

const props = defineProps<{
  /** 当前选中的智能体 ID；`null` = 不使用智能体 */
  modelValue: number | null
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: number | null): void
}>()

const agents = ref<AgentVO[]>([])
const loading = ref(false)
const loadFailed = ref(false)

const options = computed(() => [
  { label: '默认（不用智能体）', value: NONE_VALUE },
  ...agents.value.map((agent) => ({ label: agent.name, value: agent.id })),
])

/** 下拉框的值（哨兵 ↔ null 的互转） */
const innerValue = computed<number>({
  get: () => props.modelValue ?? NONE_VALUE,
  set: (value) => {
    emit('update:modelValue', typeof value === 'number' && value !== NONE_VALUE ? value : null)
  },
})

function onChange(value: unknown): void {
  const next = typeof value === 'number' ? value : NONE_VALUE
  emit('update:modelValue', next !== NONE_VALUE ? next : null)
}

/** 拉智能体清单；失败不阻塞普通对话 */
async function load(): Promise<void> {
  loading.value = true
  loadFailed.value = false
  try {
    const meta = await getAgentList({ current: 1, size: 100 })
    // 停用的（全局关掉或对本人停用）不选 —— 后端也会按「没传」处理
    agents.value = (meta.data ?? []).filter((agent) => agent.enabled && !agent.disabledByMe)
  } catch {
    agents.value = []
    loadFailed.value = true
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void load()
})
</script>

<style lang="less" scoped>
.agent-selector {
  display: flex;
  align-items: center;
  gap: var(--app-space-1);
  min-width: 0;
}

.agent-selector__select {
  min-width: 140px;
  max-width: 220px;
}

.agent-selector__warn {
  flex-shrink: 0;
  color: var(--td-warning-color);
}
</style>
