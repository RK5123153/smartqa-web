<template>
  <t-dialog
    :visible="visible"
    :header="mode === 'create' ? '新建自动化' : '编辑自动化'"
    :confirm-btn="{ content: mode === 'create' ? '创建' : '保存', theme: 'primary', loading: saving }"
    cancel-btn="取消"
    :close-on-esc="true"
    :close-on-overlay-click="false"
    width="640px"
    @confirm="handleSubmit"
    @close="emit('update:visible', false)"
  >
    <t-form :data="form" label-align="top">
      <t-form-item label="名称" required>
        <t-input v-model="form.name" placeholder="例：每日行业资讯速览" :maxlength="100" />
      </t-form-item>

      <t-form-item label="描述">
        <t-input v-model="form.description" placeholder="选填，说明这个自动化做什么" :maxlength="300" />
      </t-form-item>

      <t-form-item label="指令" required>
        <t-textarea
          v-model="form.instruction"
          placeholder="每次运行时发给模型的指令"
          :autosize="{ minRows: 3, maxRows: 8 }"
        />
      </t-form-item>

      <t-form-item label="模型">
        <t-input v-model="form.modelId" placeholder="留空 = 使用默认模型" />
      </t-form-item>

      <!-- 触发条件 -->
      <t-form-item label="触发方式">
        <t-radio-group v-model="form.triggerType">
          <t-radio-button value="cron">周期执行（cron）</t-radio-button>
          <t-radio-button value="once">只跑一次</t-radio-button>
        </t-radio-group>
      </t-form-item>

      <t-form-item v-if="form.triggerType === 'cron'" label="cron 表达式（6 段，秒起）" required>
        <div class="cron-field">
          <t-input
            v-model="form.expr"
            placeholder="秒 分 时 日 月 周，例：0 0 9 * * MON-FRI"
            @enter="handleValidate"
          />
          <t-button variant="outline" :loading="validating" @click="handleValidate">校验</t-button>
        </div>
        <p class="field-hint">
          ⚠️ <strong>必须 6 段（秒 分 时 日 月 周）</strong>，例 <code>0 0 9 * * MON-FRI</code> = 工作日每天 9 点整。
          <strong>不支持 <code>@daily</code> 这类 descriptor</strong>，5 段表达式也不支持（非法一律返回 20054）。
        </p>
        <p v-if="validateError" class="field-error">{{ validateError }}</p>
        <ul v-if="nextRuns.length" class="next-runs">
          <li v-for="(run, i) in nextRuns" :key="i">
            <span class="next-runs__label">第 {{ i + 1 }} 次</span>
            <span>{{ formatTime(run) }}</span>
          </li>
        </ul>
      </t-form-item>

      <t-form-item v-else label="触发时间（RFC3339）" required>
        <t-input v-model="form.at" placeholder="例：2026-12-06T09:00:00Z" />
        <p class="field-hint">一次性触发时间，用 RFC3339 格式（带时区后缀）。</p>
      </t-form-item>

      <t-form-item label="时区">
        <t-input v-model="form.timezone" placeholder="IANA 时区名，例：Asia/Shanghai" />
        <p class="field-hint">⚠️ 填 <strong>IANA 时区名</strong>（如 <code>Asia/Shanghai</code>）；<strong>留空 = UTC</strong>。</p>
      </t-form-item>

      <!-- 运行限制 -->
      <t-form-item label="单次运行最长时长（分钟）">
        <t-input-number v-model="form.maxDurationMinutes" :min="1" :max="1440" placeholder="留空 = 不限" />
        <p class="field-hint">只算「模型真的在跑」的那一段，不含排队和等审批的时间。</p>
      </t-form-item>

      <t-form-item label="等人工放行的超时（分钟）">
        <t-input-number v-model="form.approvalTimeoutMinutes" :min="1" :max="1440" placeholder="留空 = 用后端默认值" />
      </t-form-item>

      <t-form-item>
        <t-checkbox v-model="form.notifyOnSuccess">成功后发站内通知</t-checkbox>
      </t-form-item>

      <t-form-item>
        <t-checkbox v-model="form.carryLastResult">把上一次的结果带给下一次</t-checkbox>
      </t-form-item>
    </t-form>
  </t-dialog>
</template>

<script setup lang="ts">
/**
 * 自动化编辑器（新建 / 编辑）
 * ---------------------------------------------------------------
 * 端点：`POST /v13/automation/create`、`POST /v13/automation/update`、
 *      `POST /v13/automation/validate-trigger`
 *
 * 🔴 **cron 一律 6 段（秒起）**：`秒 分 时 日 月 周`，例 `0 0 9 * * MON-FRI`。
 *    **`@daily` 这类 descriptor 不支持**（非法 → `20054`）—— 表单默认给 6 段模板。
 * ⚠️ `trigger.timezone` 是 **IANA 名**（如 `Asia/Shanghai`），空 = UTC。
 * ⚠️ 触发条件的 cron 字段叫 **`expr`**（不是 `cron`），类型字段叫 `type`。
 *
 * ⚠️ **本表单不提交 `sessionMode` / `misfirePolicy` / `overlapPolicy` / `accessLevel`**：
 *    后端对它们没有枚举校验，只在创建时用默认值兜底（`per_run` / `skip` / `skip` / `read_only`）。
 *    前端不知道完整取值域，**不猜枚举** —— 创建时交给后端默认值，编辑时不传（局部更新，保持原值）。
 */
import { reactive, ref, watch } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import { createAutomation, updateAutomation, validateAutomationTrigger } from '@/api/automation'
import type { Automation, AutomationTrigger } from '@/types/automation'

/** 表单默认值 —— cron 给 6 段模板，别让用户从空串猜格式 */
function createDefaultForm() {
  return {
    name: '',
    description: '',
    instruction: '',
    modelId: '',
    triggerType: 'cron' as 'cron' | 'once',
    /** 🔴 6 段（秒起）：秒 分 时 日 月 周 */
    expr: '0 0 9 * * MON-FRI',
    at: '',
    timezone: 'Asia/Shanghai',
    maxDurationMinutes: null as number | null,
    approvalTimeoutMinutes: null as number | null,
    notifyOnSuccess: true,
    carryLastResult: false,
  }
}

const props = defineProps<{
  /** 弹窗是否可见 */
  visible: boolean
  /** `create` = 新建；`edit` = 编辑（局部更新） */
  mode: 'create' | 'edit'
  /** 编辑对象；新建时传 `null` */
  automation: Automation | null
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'success', value: Automation): void
}>()

const form = reactive(createDefaultForm())
const saving = ref(false)

/** 触发条件校验 */
const validating = ref(false)
const validateError = ref('')
const nextRuns = ref<string[]>([])

/** ISO-8601 → 本地时间 */
function formatTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('zh-CN', { hour12: false })
}

/** 打开时回填 / 重置 */
function hydrate(): void {
  Object.assign(form, createDefaultForm())
  validateError.value = ''
  nextRuns.value = []
  if (props.mode === 'edit' && props.automation) {
    const target = props.automation
    form.name = target.name ?? ''
    form.description = target.description ?? ''
    form.instruction = target.instruction ?? ''
    form.modelId = target.modelId ?? ''
    const trigger = target.trigger
    if (trigger) {
      form.triggerType = trigger.type === 'once' ? 'once' : 'cron'
      form.expr = trigger.expr ?? ''
      form.at = trigger.at ?? ''
      form.timezone = trigger.timezone ?? ''
    }
    form.maxDurationMinutes = target.limits?.maxDurationMinutes ?? null
    form.approvalTimeoutMinutes = target.approvalTimeoutMinutes ?? null
    form.notifyOnSuccess = target.notifyOnSuccess ?? true
    form.carryLastResult = target.carryLastResult ?? false
  }
}

/** 组装触发条件 —— `type=cron` 用 `expr`，`type=once` 用 `at` */
function buildTrigger(): AutomationTrigger {
  return {
    type: form.triggerType,
    ...(form.triggerType === 'cron' ? { expr: form.expr.trim() } : { at: form.at.trim() }),
    timezone: form.timezone.trim() || null,
  }
}

/** 校验触发条件 → 未来 3 次触发时间（UTC） */
async function handleValidate(): Promise<void> {
  validating.value = true
  validateError.value = ''
  nextRuns.value = []
  try {
    const result = await validateAutomationTrigger({ trigger: buildTrigger() })
    nextRuns.value = Array.isArray(result?.nextRuns) ? result.nextRuns : []
    if (!nextRuns.value.length) validateError.value = '后端没有返回未来的触发时间'
  } catch (e) {
    // 20054 的 message 是中文（含「不支持 @daily 这类描述符」），直接展示
    validateError.value = e instanceof Error ? e.message : '触发条件校验失败'
  } finally {
    validating.value = false
  }
}

/** 提交 */
async function handleSubmit(): Promise<void> {
  if (!form.name.trim()) {
    MessagePlugin.warning('请填写名称')
    return
  }
  if (!form.instruction.trim()) {
    MessagePlugin.warning('请填写指令')
    return
  }
  if (form.triggerType === 'cron' && !form.expr.trim()) {
    MessagePlugin.warning('请填写 cron 表达式')
    return
  }
  if (form.triggerType === 'once' && !form.at.trim()) {
    MessagePlugin.warning('请填写触发时间')
    return
  }

  saving.value = true
  try {
    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      modelId: form.modelId.trim(),
      instruction: form.instruction.trim(),
      trigger: buildTrigger(),
      notifyOnSuccess: form.notifyOnSuccess,
      carryLastResult: form.carryLastResult,
      ...(form.approvalTimeoutMinutes !== null
        ? { approvalTimeoutMinutes: form.approvalTimeoutMinutes }
        : {}),
      ...(form.maxDurationMinutes !== null
        ? { limits: { maxDurationMinutes: form.maxDurationMinutes } }
        : {}),
    }

    const saved =
      props.mode === 'edit' && props.automation
        ? await updateAutomation({ id: props.automation.id, ...payload })
        : await createAutomation(payload)

    MessagePlugin.success(props.mode === 'create' ? '自动化已创建' : '自动化已保存')
    emit('success', saved)
    emit('update:visible', false)
  } catch (e) {
    // 后端的中文 message 直接展示（20051 名称为空 / 20052 / 20054 cron 非法）
    MessagePlugin.error(e instanceof Error ? e.message : '保存失败')
  } finally {
    saving.value = false
  }
}

watch(
  () => [props.visible, props.mode, props.automation?.id] as const,
  ([visible]) => {
    if (visible) hydrate()
  },
  { immediate: true },
)
</script>

<style scoped lang="less">
.cron-field {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  width: 100%;
}

.field-hint {
  margin: var(--app-space-1) 0 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 18px;

  code {
    padding: 1px 4px;
    border-radius: var(--app-radius-xs);
    background: var(--td-bg-color-secondarycontainer);
    font-family: var(--app-font-family-mono);
  }
}

.field-error {
  margin: var(--app-space-1) 0 0;
  color: var(--td-error-color);
  font-size: var(--app-text-xs);
  line-height: 18px;
}

.next-runs {
  margin: var(--app-space-2) 0 0;
  padding: var(--app-space-2) var(--app-space-3);
  border-radius: var(--app-radius-sm);
  background: var(--td-bg-color-secondarycontainer);
  list-style: none;

  li {
    display: flex;
    align-items: center;
    gap: var(--app-space-3);
    color: var(--td-text-color-primary);
    font-size: var(--app-text-sm);
    line-height: 22px;
  }
}

.next-runs__label {
  flex-shrink: 0;
  color: var(--td-text-color-secondary);
}
</style>
