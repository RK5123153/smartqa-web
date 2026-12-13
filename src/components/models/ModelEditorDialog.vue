<template>
  <t-dialog
    v-model:visible="dialogVisible"
    :header="dialogTitle"
    :close-on-esc="true"
    :close-on-overlay-click="false"
    width="680px"
  >
    <t-alert
      v-if="providerError"
      theme="warning"
      :message="providerError"
      class="editor-alert"
    />
    <t-alert
      v-if="keyError"
      theme="warning"
      :message="keyError"
      class="editor-alert"
    />

    <t-form :data="form" label-align="top">
      <!-- ============ 厂商 ============ -->
      <t-form-item label="厂商" required>
        <t-select
          v-model="form.provider"
          filterable
          clearable
          :loading="providersLoading"
          placeholder="选择厂商（可搜索）"
          @change="handleProviderChange"
        >
          <t-option
            v-for="provider in providerOptions"
            :key="provider.id"
            :value="provider.id"
            :label="provider.name"
          >
            <div class="provider-option">
              <img
                v-if="provider.icon"
                class="provider-option__icon"
                :src="provider.icon"
                alt=""
                aria-hidden="true"
              />
              <t-icon v-else name="cpu" size="16px" class="provider-option__icon-fallback" />
              <div class="provider-option__text">
                <span class="provider-option__name">{{ provider.name }}</span>
                <span class="provider-option__desc">{{ provider.description || provider.id }}</span>
              </div>
            </div>
          </t-option>
        </t-select>
        <p v-if="selectedProvider" class="field-tip">
          协议：{{ selectedProvider.protocol || '未知' }}
          <template v-if="(selectedProvider.capabilities ?? []).length > 0">
            · 该厂商支持：{{ (selectedProvider.capabilities ?? []).map(capabilityLabel).join('、') }}
          </template>
        </p>
      </t-form-item>

      <!-- ============ 模型 ID（联想 + 自由输入） ============ -->
      <t-form-item label="模型 ID（厂商认的真模型名）">
        <t-auto-complete
          v-model="form.modelName"
          :options="modelNameOptions"
          filterable
          clearable
          placeholder="从下拉里选，或直接输入；留空 = 与 code 相同"
        />
      </t-form-item>

      <!-- ============ code / 展示名 / 说明 ============ -->
      <t-form-item label="模型 code" required>
        <t-input
          v-model="form.code"
          :disabled="isPersisted"
          placeholder="调用时 ?model= 传它；落库后不可改"
        />
      </t-form-item>
      <t-form-item label="展示名" required>
        <t-input v-model="form.name" placeholder="例如：DeepSeek-V3" />
      </t-form-item>

      <!-- ============ Base URL ============ -->
      <t-form-item label="Base URL">
        <t-input v-model="form.baseUrl" placeholder="选中厂商后自动预填，可改" />
      </t-form-item>

      <t-form-item label="说明">
        <t-input v-model="form.description" placeholder="一句话说明这个模型" />
      </t-form-item>

      <!-- ============ 启用 / 停用 ============ -->
      <t-form-item label="启用">
        <t-switch v-model="form.enabled" />
        <p class="field-tip">
          停用后聊天选择器里选不到这个模型；管理面板里仍然能看到它，标「已停用」。
        </p>
      </t-form-item>

      <!-- ============ API Key 三态 ============ -->
      <t-form-item :label="credentialLabel">
        <t-loading :loading="keyLoading" size="small">
          <!-- ① 未配置 → 密码框 -->
          <div v-if="keyState === 'unset'" class="key-block">
            <t-input
              v-model="form.apiKey"
              type="password"
              placeholder="粘贴 API Key（保存后不可回读）"
            />
            <p class="field-tip">
              凭据只写不读：保存后后端只回「已配置」和掩码，明文永远拿不回来。
            </p>
          </div>

          <!-- ② 已配置 → 只显示掩码 + 替换 / 删除（⚠️ 不把掩码塞进输入框） -->
          <div v-else-if="keyState === 'configured'" class="key-block">
            <div class="key-configured">
              <t-tag theme="success" variant="light" size="small">已配置</t-tag>
              <span class="key-configured__masked">
                {{ keyMasked ? `掩码 ${keyMasked}` : '掩码不可用' }}
              </span>
              <t-button variant="text" size="small" @click="startReplace">替换</t-button>
              <t-button variant="text" theme="danger" size="small" @click="keyDeleteVisible = true">
                删除
              </t-button>
            </div>
          </div>

          <!-- ③ 编辑中 → 空密码框，保存后立刻清空 -->
          <div v-else class="key-block">
            <t-input
              v-model="form.apiKey"
              type="password"
              placeholder="粘贴新的 API Key"
            />
            <div class="key-block__actions">
              <t-button variant="text" size="small" @click="cancelReplace">取消替换</t-button>
            </div>
          </div>
        </t-loading>
        <p v-if="selectedProvider?.requiresCredential === false" class="field-tip">
          该厂商通常不需要 API Key（例如 Ollama），留空即可。
        </p>
      </t-form-item>

      <!-- ============ 高级参数（折叠） ============ -->
      <div class="advanced-toggle">
        <t-button variant="text" size="small" @click="advancedOpen = !advancedOpen">
          <template #icon>
            <t-icon :name="advancedOpen ? 'chevron-up' : 'chevron-down'" size="16px" />
          </template>
          高级参数
        </t-button>
      </div>

      <div v-if="advancedOpen" class="advanced-panel">
        <t-form-item label="采样温度（0 ~ 2）">
          <t-input-number
            v-model="form.temperature"
            :min="0"
            :max="2"
            :step="0.1"
            placeholder="不填 = 不修改"
          />
        </t-form-item>
        <t-form-item label="最大 token">
          <t-input-number
            v-model="form.maxTokens"
            :min="1"
            :step="1"
            placeholder="不填 = 不修改"
          />
        </t-form-item>
        <t-form-item label="超时（秒）">
          <t-input-number
            v-model="form.timeoutSeconds"
            :min="1"
            :step="1"
            placeholder="不填 = 不修改"
          />
        </t-form-item>
        <t-form-item label="思考预算 token（需小于最大 token）">
          <t-input-number
            v-model="form.thinkingBudgetTokens"
            :min="0"
            :step="1"
            placeholder="不填 = 不修改"
          />
        </t-form-item>
        <t-form-item label="联网搜索">
          <t-switch v-model="form.webSearch" />
        </t-form-item>
        <t-form-item label="能力">
          <t-checkbox-group v-model="form.capabilities">
            <t-checkbox
              v-for="capability in capabilityOptions"
              :key="capability.value"
              :value="capability.value"
            >
              {{ capability.label }}
            </t-checkbox>
          </t-checkbox-group>
        </t-form-item>
      </div>
    </t-form>

    <t-alert
      v-if="isPersisted"
      theme="info"
      message="留空的字段表示「不修改」—— 后端按「传了才改」处理，暂不支持把已填的值清空。"
      class="editor-alert editor-alert--footer"
    />

    <!-- ============ 测试连接结果（F-4） ============ -->
    <t-alert
      v-if="testError"
      theme="error"
      :message="`测试请求失败：${testError}`"
      class="editor-alert editor-alert--footer"
    />
    <t-alert
      v-else-if="testResult"
      :theme="testResult.success === true ? 'success' : 'warning'"
      :message="testSummary"
      class="editor-alert editor-alert--footer"
    />
    <!-- ⚠️ 单独一行说明「测的是哪把密钥」—— 不拼进后端 message 里，那段要原样展示 -->
    <p v-if="testResult || testError" class="field-tip">{{ testKeySourceLabel }}</p>

    <!-- 自定义页脚：删除在左，测试 / 关闭 / 保存在右 -->
    <template #footer>
      <div class="editor-footer">
        <t-button
          v-if="isPersisted"
          theme="danger"
          variant="outline"
          :loading="deleting"
          @click="openDeleteConfirm"
        >
          删除模型
        </t-button>
        <span class="editor-footer__spacer" />
        <t-button variant="outline" :loading="testing" @click="handleTest">测试连接</t-button>
        <t-button variant="outline" @click="close">关闭</t-button>
        <t-button theme="primary" :loading="saving" @click="handleSave">保存</t-button>
      </div>
    </template>

    <!-- 删除模型二次确认 -->
    <t-dialog
      v-model:visible="deleteVisible"
      header="删除模型"
      :confirm-btn="{ content: '删除', theme: 'danger', loading: deleting }"
      cancel-btn="取消"
      :close-on-esc="true"
      :close-on-overlay-click="false"
      @confirm="handleDelete"
    >
      确定要删除模型「{{ form.name }}」（code: {{ form.code }}）吗？删除后它的密钥一并清掉，不可恢复。
      <!-- ⚠️ 被引用（默认模型 / agent 引用）时后端会拒 —— 原样展示原因，不做假成功 -->
      <t-alert v-if="deleteError" theme="error" :message="deleteError" class="editor-alert" />
    </t-dialog>

    <!-- 删除密钥二次确认 -->
    <t-dialog
      v-model:visible="keyDeleteVisible"
      header="删除 API Key"
      :confirm-btn="{ content: '删除', theme: 'danger', loading: keyDeleting }"
      cancel-btn="取消"
      :close-on-esc="true"
      :close-on-overlay-click="false"
      @confirm="handleKeyDelete"
    >
      删除后这个模型将无法调用，而且明文拿不回来。确定删除吗？
    </t-dialog>
  </t-dialog>
</template>

<script setup lang="ts">
/**
 * 模型编辑弹窗
 * ---------------------------------------------------------------
 * 覆盖 `/v1/models/create|update|delete` + `/v1/models/credential/{update,status}`
 * + `GET /v1/models/providers`。
 *
 * ⚠️ **五条必须记住的口径**：
 *   1. **API Key 三态**：`unset`（未配置 → 密码框）/ `configured`（已配置 → 只显示掩码 +
 *      「替换」「删除」）/ `editing`（编辑中 → 空密码框）。**绝不把掩码塞进输入框当 placeholder**
 *      —— 用户会以为那是真值，保存时又把掩码写回库（WeKnora `CredentialResource.vue` 记的反模式）。
 *   2. **保存后立刻清空密码框**，关闭弹窗时也清 —— 明文不留在输入框 / 内存里。
 *      写入时明文必然出现在**请求体**里（这是写入本身），但**任何响应里都不会有明文**。
 *   3. **密钥只在用户真填了才带上**：`create` / `update` 的 `apiKey` 为空时后端直接跳过
 *      （不会误删旧密钥）；「删除密钥」走独立的 `credential/update` + `apiKey: ""`。
 *   4. **留空 = 不修改**（后端 `updateByCode` 是 COALESCE 动态更新），所以清空一个已填的值
 *      做不到 —— 界面上如实说明，不假装清空成功。**不要自己发明清空口径**（比如传空串），
 *      那会把 base_url 变成空字符串而不是回落到厂商默认值。
 *   5. **启用 / 停用**：B4-1 之后 `scope=manage` 会返回停用的行，`ModelInfo` 也带 `enabled`，
 *      所以这里有开关；新建默认启用。
 *   6. **测试连接**（F-4）：已落库 → **只传 `code`**（服务端从凭据表回填密钥，绝不回填已保存的明文）；
 *      填了「还没保存的新 key」才带 `draft.apiKey`。**「连不上」是结论**（`data.success=false` +
 *      后端中文原因，原样展示）；只有 400（模型不存在 / 协议不合法）才按错误提示。
 *      **任何字段改动 → 上一次测试结果立刻失效。**
 *
 * ⚠️ 高级参数（温度 / 最大 token / 超时 / 思考预算）由 B4-1 补进清单行（只增），
 *    编辑时用它们**预填当前值**；留空仍然表示不修改（COALESCE 语义不变）。
 */
import { computed, ref, watch } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import {
  createModel,
  deleteModel,
  getModelCredentialStatus,
  listModelProviders,
  testModel,
  updateModel,
  updateModelCredential,
} from '@/api/toolbox'
import type { ModelInfo } from '@/types/api'
import type {
  ModelSavePayload,
  ModelTestDraft,
  ModelTestPayload,
  ModelTestResult,
  ProviderInfo,
} from '@/types/toolbox'

const props = defineProps<{
  /** 弹窗是否可见（v-model:visible） */
  visible: boolean
  /** 编辑时传清单行（`scope=manage` 的那一行）；新建传 null */
  model: ModelInfo | null
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  /** 建 / 改 / 删 / 换密钥成功 → 面板重新拉清单 */
  (e: 'changed'): void
}>()

const dialogVisible = computed({
  get: () => props.visible,
  set: (value: boolean) => emit('update:visible', value),
})

/* ==================================================================
 * 表单
 * ================================================================== */

/**
 * 表单对象一律用 `ref()` 而不是 `reactive()`。
 *
 * ⚠️ 实测：`<t-form :data="X">` + `v-model="X.prop"` 这种组合下，
 * vue-tsc 会给绑定追加 `.value`（对 ref 正确，对 reactive 报
 * `Property 'value' does not exist`）。改用 ref 后类型检查通过。
 */
const form = ref({
  code: '',
  name: '',
  provider: '',
  /** 协议 —— 由厂商决定，不给用户改 */
  protocol: '',
  modelName: '',
  baseUrl: '',
  description: '',
  /** 🔒 只在用户输入时才有值；保存 / 关闭后立刻清空 */
  apiKey: '',
  webSearch: false,
  /** 启用 / 停用（新建默认启用） */
  enabled: true,
  temperature: null as number | null,
  maxTokens: null as number | null,
  timeoutSeconds: null as number | null,
  thinkingBudgetTokens: null as number | null,
  capabilities: [] as string[],
})

/** 已经落库的 code；null = 还在新建（第一次保存走 create，之后走 update） */
const persistedCode = ref<string | null>(null)
const isPersisted = computed(() => persistedCode.value !== null)

const dialogTitle = computed(() =>
  isPersisted.value ? `编辑模型 · ${persistedCode.value}` : '新建模型',
)

/* ==================================================================
 * 厂商目录
 * ================================================================== */

const providers = ref<ProviderInfo[]>([])
const providersLoading = ref(false)
const providerError = ref('')

async function loadProviders(): Promise<void> {
  providersLoading.value = true
  providerError.value = ''
  try {
    const list = await listModelProviders()
    providers.value = Array.isArray(list) ? list : []
  } catch (err) {
    providers.value = []
    providerError.value = `厂商目录加载失败：${
      err instanceof Error ? err.message : '未知原因'
    }`
  } finally {
    providersLoading.value = false
  }
}

/** 下拉选项 —— 目录里没有当前厂商（老数据）时也把它显示出来，保存时由后端校验 */
const providerOptions = computed<ProviderInfo[]>(() => {
  const list = [...providers.value].sort((a, b) => (a.order ?? 9999) - (b.order ?? 9999))
  const current = form.value.provider
  if (current && !list.some((provider) => provider.id === current)) {
    return [{ id: current, name: `${current}（不在厂商目录里）` }, ...list]
  }
  return list
})

const selectedProvider = computed(
  () => providers.value.find((provider) => provider.id === form.value.provider) ?? null,
)

/** 模型 ID 联想 —— `text` 是选中后填进输入框的值，`label` 是下拉里显示的 */
const modelNameOptions = computed(() =>
  (selectedProvider.value?.models ?? []).map((option) => ({
    text: option.modelName,
    label: option.label || option.modelName,
  })),
)

const credentialLabel = computed(() => selectedProvider.value?.credentialLabel || 'API Key')

/** 用户换厂商 → 协议跟着厂商走，base_url 用 defaultBaseUrl 预填（可改） */
function handleProviderChange(value: unknown): void {
  const provider = providers.value.find((item) => item.id === String(value ?? ''))
  if (!provider) return
  form.value.protocol = provider.protocol ?? ''
  form.value.baseUrl = provider.defaultBaseUrl ?? ''
}

/* ==================================================================
 * 能力
 * ================================================================== */

const capabilityOptions = [
  { value: 'CHAT', label: '对话' },
  { value: 'VISION', label: '视觉' },
  { value: 'WEB_SEARCH', label: '联网搜索' },
  { value: 'IMAGE', label: '文生图' },
  { value: 'VIDEO', label: '视频' },
  { value: 'TTS', label: '语音' },
  { value: 'EMBEDDING', label: '向量' },
  { value: 'RERANK', label: '重排' },
]

/** 能力的中文名；后端加新能力时原样展示，不假装认识 */
function capabilityLabel(value: string): string {
  return capabilityOptions.find((option) => option.value === value)?.label ?? value
}

/* ==================================================================
 * API Key 三态
 * ================================================================== */

type KeyState = 'unset' | 'configured' | 'editing'

const keyState = ref<KeyState>('unset')
const keyMasked = ref<string | null>(null)
const keyLoading = ref(false)
const keyError = ref('')

async function loadKeyStatus(code: string): Promise<void> {
  keyLoading.value = true
  keyError.value = ''
  try {
    const status = await getModelCredentialStatus(code)
    const field = status?.apiKey
    keyState.value = field?.configured === true ? 'configured' : 'unset'
    keyMasked.value = field?.masked ?? null
  } catch (err) {
    // 状态查不到就按清单行上的 credentialConfigured 兜底（没有掩码）
    keyState.value = props.model?.credentialConfigured === true ? 'configured' : 'unset'
    keyMasked.value = null
    keyError.value = `凭据状态读取失败：${err instanceof Error ? err.message : '未知原因'}`
  } finally {
    keyLoading.value = false
  }
}

function startReplace(): void {
  form.value.apiKey = ''
  keyState.value = 'editing'
}

function cancelReplace(): void {
  form.value.apiKey = ''
  keyState.value = 'configured'
}

/* ==================================================================
 * 测试连接（F-4）
 * ================================================================== */

const testing = ref(false)
const testResult = ref<ModelTestResult | null>(null)
/** 400 这类「请求本身有问题」的错误 —— 后端中文 message 原样展示 */
const testError = ref('')

/**
 * 结果摘要。
 *
 * ⚠️ 失败时**原样展示后端的 `data.message`**，不翻译、不改写；
 *    成功时补上耗时与模型回显。
 */
const testSummary = computed(() => {
  const result = testResult.value
  if (!result) return ''
  if (result.success !== true) return result.message || '连不上（后端没给原因）'
  const parts = [result.message || '连通正常']
  if (typeof result.latencyMs === 'number') parts.push(`${result.latencyMs} ms`)
  if (result.modelEcho) parts.push(`模型回显 ${result.modelEcho}`)
  return parts.join(' · ')
})

/**
 * 上一次测试用的是哪把密钥 —— 结果区单独一行标出来。
 *
 * 🔴 目的：把「用户以为测了刚填的新 key，其实测的是已保存的旧 key」这类误解彻底关掉。
 *    ⚠️ 这一行是**独立元素**，不拼进后端 `message` 里（那段必须原样展示）。
 */
const testKeySource = ref<'draft' | 'saved' | 'none'>('saved')

const testKeySourceLabel = computed(() => {
  if (testKeySource.value === 'draft') return '本次测的是：你刚填的密钥（还没保存）'
  if (testKeySource.value === 'saved') return '本次测的是：已保存的密钥（服务端从凭据表回填）'
  return '本次没带密钥（模型还没保存，服务端没有可回填的）'
})

/**
 * 已落库的连接参数（打开时从清单行取，保存成功后更新）。
 *
 * ⚠️ 用来判断「这个字段是不是还没保存的改动」—— **只有没保存的改动才进 `draft`**，
 *    这样「没改过」的已保存模型测起来就是**只传 `code`**（服务端回填密钥与参数）。
 */
const savedSnapshot = ref({ protocol: '', modelName: '', baseUrl: '' })

/**
 * 保存成功后刷新「已落库的值」。
 *
 * ⚠️ 留空的字段后端保持原值（COALESCE），所以留空时沿用旧快照，不当成「被清空」。
 */
function markSavedSnapshot(): void {
  const draft = form.value
  const prev = savedSnapshot.value
  savedSnapshot.value = {
    protocol: draft.protocol.trim() || prev.protocol,
    modelName: draft.modelName.trim() || prev.modelName,
    baseUrl: draft.baseUrl.trim() || prev.baseUrl,
  }
}

async function handleTest(): Promise<void> {
  testing.value = true
  testError.value = ''
  testResult.value = null
  try {
    const payload: ModelTestPayload = {}
    // 已落库 → 带 code：服务端从凭据表回填密钥，留空的字段回落到库里的值
    if (isPersisted.value) payload.code = persistedCode.value
    // 草稿只带「还没保存的改动」：新填的 key、或与已落库值不同的连接参数。
    // ⚠️ 留空 = 不修改，所以空串绝不能进 draft（那会被当成「清空」）。
    const draft: ModelTestDraft = {}
    const plainKey = form.value.apiKey.trim()
    if (plainKey) draft.apiKey = plainKey
    const snapshot = savedSnapshot.value
    const protocol = form.value.protocol.trim()
    if (protocol && protocol !== snapshot.protocol) draft.protocol = protocol
    const modelName = form.value.modelName.trim()
    if (modelName && modelName !== snapshot.modelName) draft.modelName = modelName
    const baseUrl = form.value.baseUrl.trim()
    if (baseUrl && baseUrl !== snapshot.baseUrl) draft.baseUrl = baseUrl
    if (Object.keys(draft).length > 0) payload.draft = draft

    // 🔴 记下这次测的是哪把密钥 —— 结果区要如实标出来
    //    draft.apiKey 只能是用户本次亲手输入的值；没有新 key 时由服务端回填已保存的那把
    testKeySource.value = draft.apiKey ? 'draft' : isPersisted.value ? 'saved' : 'none'

    testResult.value = await testModel(payload)
  } catch (err) {
    // 模型不存在 / 协议不合法 → 400，原样展示后端中文
    testError.value = err instanceof Error ? err.message : '测试连接失败'
  } finally {
    testing.value = false
  }
}

/** 任何字段改动（或密钥三态切换）→ 上一次测试结果失效 */
function invalidateTestResult(): void {
  testResult.value = null
  testError.value = ''
}

watch(form, invalidateTestResult, { deep: true })
watch(keyState, invalidateTestResult)

/* ==================================================================
 * 打开 / 关闭
 * ================================================================== */

const advancedOpen = ref(false)
const saving = ref(false)
const deleting = ref(false)
const deleteVisible = ref(false)
const deleteError = ref('')
const keyDeleteVisible = ref(false)
const keyDeleting = ref(false)

async function open(): Promise<void> {
  const model = props.model
  persistedCode.value = model?.code ?? null
  savedSnapshot.value = {
    protocol: model?.protocol ?? '',
    modelName: model?.modelName ?? '',
    baseUrl: model?.baseUrl ?? '',
  }
  form.value = {
    code: model?.code ?? '',
    name: model?.name ?? '',
    provider: model?.provider ?? '',
    protocol: model?.protocol ?? '',
    modelName: model?.modelName ?? '',
    baseUrl: model?.baseUrl ?? '',
    description: model?.description ?? '',
    apiKey: '',
    webSearch: model?.webSearch === true,
    enabled: model?.enabled !== false,
    temperature: model?.temperature ?? null,
    maxTokens: model?.maxTokens ?? null,
    timeoutSeconds: model?.timeoutSeconds ?? null,
    thinkingBudgetTokens: model?.thinkingBudgetTokens ?? null,
    capabilities: [...(model?.capabilities ?? [])],
  }
  keyState.value = 'unset'
  keyMasked.value = null
  keyError.value = ''
  advancedOpen.value = false
  deleteError.value = ''
  deleteVisible.value = false
  keyDeleteVisible.value = false

  await Promise.all([loadProviders(), model ? loadKeyStatus(model.code) : Promise.resolve()])
}

function close(): void {
  dialogVisible.value = false
}

watch(
  () => props.visible,
  (visible) => {
    if (visible) {
      void open()
    } else {
      // 关掉就清掉明文 —— 不让密钥留在表单状态里
      form.value.apiKey = ''
    }
  },
  { immediate: true },
)

/* ==================================================================
 * 保存
 * ================================================================== */

async function handleSave(): Promise<void> {
  const draft = form.value
  const code = draft.code.trim()
  if (!code) {
    MessagePlugin.warning('模型 code 不能为空')
    return
  }
  if (!draft.name.trim()) {
    MessagePlugin.warning('展示名不能为空')
    return
  }
  if (!draft.provider.trim()) {
    MessagePlugin.warning('请选择厂商')
    return
  }

  const payload: ModelSavePayload = {
    code,
    name: draft.name.trim(),
    provider: draft.provider.trim(),
    modelName: draft.modelName.trim() || null,
    protocol: draft.protocol.trim() || null,
    baseUrl: draft.baseUrl.trim() || null,
    description: draft.description.trim() || null,
    webSearch: draft.webSearch,
    enabled: draft.enabled,
    temperature: draft.temperature,
    maxTokens: draft.maxTokens,
    timeoutSeconds: draft.timeoutSeconds,
    thinkingBudgetTokens: draft.thinkingBudgetTokens,
    capabilities: [...draft.capabilities],
  }
  // 🔒 只在用户真填了新密钥时才带 apiKey —— 空值后端会跳过，不会误删旧密钥
  const plainKey = draft.apiKey.trim()
  if (plainKey) payload.apiKey = plainKey

  saving.value = true
  try {
    if (isPersisted.value) {
      await updateModel(payload)
      MessagePlugin.success(`模型「${payload.name}」已更新`)
    } else {
      await createModel(payload)
      persistedCode.value = code
      MessagePlugin.success(`模型「${payload.name}」已创建`)
    }
    // 保存后立刻清空密码框，再重新读一次「已配置 + 掩码」
    form.value.apiKey = ''
    // 这些值已经落库了 —— 之后测试连接不再把它们当「未保存的改动」
    markSavedSnapshot()
    emit('changed')
    await loadKeyStatus(code)
  } catch (err) {
    // 重名 / 厂商不合法 / 参数错 —— 后端的中文原因原样展示
    MessagePlugin.error(err instanceof Error ? err.message : '保存模型失败')
  } finally {
    saving.value = false
  }
}

/* ==================================================================
 * 删除密钥
 * ================================================================== */

async function handleKeyDelete(): Promise<void> {
  const code = persistedCode.value
  if (!code) return
  keyDeleting.value = true
  try {
    // 空值 = 软删（后端 upsert 已支持）
    await updateModelCredential({ code, body: { apiKey: '' } })
    MessagePlugin.success('API Key 已删除')
    keyDeleteVisible.value = false
    form.value.apiKey = ''
    emit('changed')
    await loadKeyStatus(code)
  } catch (err) {
    MessagePlugin.error(err instanceof Error ? err.message : '删除密钥失败')
  } finally {
    keyDeleting.value = false
  }
}

/* ==================================================================
 * 删除模型
 * ================================================================== */

function openDeleteConfirm(): void {
  deleteError.value = ''
  deleteVisible.value = true
}

async function handleDelete(): Promise<void> {
  const code = persistedCode.value
  if (!code) return
  deleting.value = true
  deleteError.value = ''
  try {
    await deleteModel(code)
    MessagePlugin.success(`模型「${form.value.name}」已删除`)
    deleteVisible.value = false
    emit('changed')
    close()
  } catch (err) {
    // ⚠️ 被引用（是默认模型 / 被 agent 引用）时后端会拒 —— 原样展示原因，**不做假成功**
    deleteError.value = err instanceof Error ? err.message : '删除模型失败'
  } finally {
    deleting.value = false
  }
}
</script>

<style lang="less" scoped>
.editor-alert {
  margin-bottom: var(--app-space-3);

  &--footer {
    margin: var(--app-space-3) 0 0;
  }
}

.field-tip {
  margin: var(--app-space-1) 0 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 18px;
}

.provider-option {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  min-width: 0;
  padding: var(--app-space-1) 0;

  &__icon {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
    object-fit: contain;
  }

  &__icon-fallback {
    flex-shrink: 0;
    color: var(--td-text-color-placeholder);
  }

  &__text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  &__name {
    color: var(--td-text-color-primary);
    font-size: var(--app-text-sm);
    line-height: 20px;
  }

  &__desc {
    color: var(--td-text-color-placeholder);
    font-size: var(--app-text-xs);
    line-height: 16px;
  }
}

.key-block {
  width: 100%;

  &__actions {
    display: flex;
    justify-content: flex-end;
    margin-top: var(--app-space-1);
  }
}

.key-configured {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  flex-wrap: wrap;

  &__masked {
    color: var(--td-text-color-secondary);
    font-family: var(--app-font-family-mono);
    font-size: var(--app-text-xs);
  }
}

.advanced-toggle {
  display: flex;
  align-items: center;
  margin: var(--app-space-2) 0 var(--app-space-1);
}

.advanced-panel {
  padding: var(--app-space-3);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-sm);
  background: var(--td-bg-color-secondarycontainer);
}

.editor-footer {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  width: 100%;

  &__spacer {
    flex: 1;
  }
}
</style>
