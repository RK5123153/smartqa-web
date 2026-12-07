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

      <!--
        ⚠️ 下面四个枚举字段的取值域**全部来自后端**（`GET /v1/automations/options`），
           前端不自己维护一份中文文案 —— 后端加值时前端不用跟着改。
      -->
      <t-alert v-if="optionsError" theme="warning" :message="optionsError" class="auto-options-error" />

      <t-form-item label="会话模式">
        <t-select
          v-model="form.sessionMode"
          class="auto-field"
          clearable
          :options="options.sessionModes"
          placeholder="留空 = 后端默认（每次运行新建会话）"
        />
      </t-form-item>

      <t-form-item label="错过触发时">
        <t-select
          v-model="form.misfirePolicy"
          class="auto-field"
          clearable
          :options="options.misfirePolicies"
          placeholder="留空 = 后端默认（跳过）"
        />
      </t-form-item>

      <t-form-item label="上一轮还没跑完时">
        <t-select
          v-model="form.overlapPolicy"
          class="auto-field"
          clearable
          :options="options.overlapPolicies"
          placeholder="留空 = 后端默认（跳过本次）"
        />
      </t-form-item>

      <t-form-item label="权限档位">
        <t-select
          v-model="form.accessLevel"
          class="auto-field"
          clearable
          :options="options.accessLevels"
          placeholder="留空 = 后端默认（只读）"
        />
        <p class="field-hint">
          选<strong>「需要确认」</strong>后，<strong>每一次运行都要单独放行</strong> ——
          建过一条授权也不会永久免审批。放行入口在「运行历史」里。
        </p>
      </t-form-item>
    </t-form>
  </t-dialog>
</template>

<script setup lang="ts">
/**
 * 自动化编辑器（新建 / 编辑）
 * ---------------------------------------------------------------
 * 端点：`POST /v1/automations/create`、`POST /v1/automations/update`、
 *      `POST /v1/automations/validate-trigger`、`GET /v1/automations/options`
 *
 * 🔴 **cron 一律 6 段（秒起）**：`秒 分 时 日 月 周`，例 `0 0 9 * * MON-FRI`。
 *    **`@daily` 这类 descriptor 不支持**（非法 → `20054`）—— 表单默认给 6 段模板。
 * ⚠️ `trigger.timezone` 是 **IANA 名**（如 `Asia/Shanghai`），空 = UTC。
 * ⚠️ 触发条件的 cron 字段叫 **`expr`**（不是 `cron`），类型字段叫 `type`。
 *
 * ✅ **四个枚举字段（`sessionMode` / `misfirePolicy` / `overlapPolicy` / `accessLevel`）
 *    的取值域由后端下发**（`GET /v1/automations/options`），前端不猜枚举。
 *    后端只在 create / update 时校验，已落库的行照常读 —— 所以取值域变了不影响存量数据。
 *
 * ⚠️ **编辑是局部更新**（没传的字段保持原值）。存量数据里可能有取值域之外的旧值，
 *    所以提交时**只发取值域内的值** —— 否则会被后端校验挡下，用户改不动别的字段。
 */
import { onMounted, ref, watch } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import {
  createAutomation,
  getAutomationOptions,
  updateAutomation,
  validateAutomationTrigger,
} from '@/api/automation'
import type { Automation, AutomationOptions, AutomationTrigger } from '@/types/automation'

/** 四个枚举字段在表单里的键名 —— 提交时按同一套规则过滤 */
const ENUM_FIELDS = ['sessionMode', 'misfirePolicy', 'overlapPolicy', 'accessLevel'] as const
type EnumField = (typeof ENUM_FIELDS)[number]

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
    sessionMode: '' as string,
    misfirePolicy: '' as string,
    overlapPolicy: '' as string,
    accessLevel: '' as string,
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

/**
 * 表单对象 —— **必须用 ref()**。
 *
 * ⚠️ TDesign 的 `<t-form :data>` + 字段 `v-model` 组合下，
 *    `reactive()` 会让 vue-tsc 报一个指向不到真正原因的 TS2339 假错。
 */
const form = ref(createDefaultForm())
const saving = ref(false)

/** 四个枚举字段的取值域（后端下发） */
const options = ref<AutomationOptions>({
  sessionModes: [],
  misfirePolicies: [],
  overlapPolicies: [],
  accessLevels: [],
})
/** 取值域加载失败时的提示 */
const optionsError = ref('')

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

/** 某个枚举字段当前的合法取值集合 */
function allowedValues(field: EnumField): Set<string> {
  const list =
    field === 'sessionMode'
      ? options.value.sessionModes
      : field === 'misfirePolicy'
        ? options.value.misfirePolicies
        : field === 'overlapPolicy'
          ? options.value.overlapPolicies
          : options.value.accessLevels
  return new Set(list.map((item) => item.value))
}

/** 打开时回填 / 重置 */
function hydrate(): void {
  form.value = createDefaultForm()
  validateError.value = ''
  nextRuns.value = []
  if (props.mode === 'edit' && props.automation) {
    const target = props.automation
    form.value.name = target.name ?? ''
    form.value.description = target.description ?? ''
    form.value.instruction = target.instruction ?? ''
    form.value.modelId = target.modelId ?? ''
    const trigger = target.trigger
    if (trigger) {
      form.value.triggerType = trigger.type === 'once' ? 'once' : 'cron'
      form.value.expr = trigger.expr ?? ''
      form.value.at = trigger.at ?? ''
      form.value.timezone = trigger.timezone ?? ''
    }
    form.value.maxDurationMinutes = target.limits?.maxDurationMinutes ?? null
    form.value.approvalTimeoutMinutes = target.approvalTimeoutMinutes ?? null
    form.value.notifyOnSuccess = target.notifyOnSuccess ?? true
    form.value.carryLastResult = target.carryLastResult ?? false
    form.value.sessionMode = target.sessionMode ?? ''
    form.value.misfirePolicy = target.misfirePolicy ?? ''
    form.value.overlapPolicy = target.overlapPolicy ?? ''
    form.value.accessLevel = target.accessLevel ?? ''
  }
}

/** 拉枚举取值域 */
async function loadOptions(): Promise<void> {
  optionsError.value = ''
  try {
    options.value = await getAutomationOptions()
  } catch (e) {
    optionsError.value = e instanceof Error && e.message ? e.message : '枚举取值域加载失败'
  }
}

/** 组装触发条件 —— `type=cron` 用 `expr`，`type=once` 用 `at` */
function buildTrigger(): AutomationTrigger {
  return {
    type: form.value.triggerType,
    ...(form.value.triggerType === 'cron'
      ? { expr: form.value.expr.trim() }
      : { at: form.value.at.trim() }),
    timezone: form.value.timezone.trim() || null,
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

/**
 * 组装四个枚举字段的提交体。
 *
 * ⚠️ **只发取值域内的值** —— 存量数据里可能有取值域之外的旧值，
 *    原样回传会被后端枚举校验挡下，用户就改不动别的字段了。
 */
function buildEnumPayload(): Partial<Record<EnumField, string>> {
  const payload: Partial<Record<EnumField, string>> = {}
  for (const field of ENUM_FIELDS) {
    const value = form.value[field]
    if (!value) continue
    if (!allowedValues(field).has(value)) continue
    payload[field] = value
  }
  return payload
}

/** 提交 */
async function handleSubmit(): Promise<void> {
  if (!form.value.name.trim()) {
    MessagePlugin.warning('请填写名称')
    return
  }
  if (!form.value.instruction.trim()) {
    MessagePlugin.warning('请填写指令')
    return
  }
  if (form.value.triggerType === 'cron' && !form.value.expr.trim()) {
    MessagePlugin.warning('请填写 cron 表达式')
    return
  }
  if (form.value.triggerType === 'once' && !form.value.at.trim()) {
    MessagePlugin.warning('请填写触发时间')
    return
  }

  saving.value = true
  try {
    const payload = {
      name: form.value.name.trim(),
      description: form.value.description.trim(),
      modelId: form.value.modelId.trim(),
      instruction: form.value.instruction.trim(),
      trigger: buildTrigger(),
      notifyOnSuccess: form.value.notifyOnSuccess,
      carryLastResult: form.value.carryLastResult,
      ...buildEnumPayload(),
      ...(form.value.approvalTimeoutMinutes !== null
        ? { approvalTimeoutMinutes: form.value.approvalTimeoutMinutes }
        : {}),
      ...(form.value.maxDurationMinutes !== null
        ? { limits: { maxDurationMinutes: form.value.maxDurationMinutes } }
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

onMounted(() => {
  void loadOptions()
})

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

.auto-field {
  width: 100%;
}

.auto-options-error {
  margin-bottom: var(--app-space-4);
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
