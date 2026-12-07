<template>
  <div class="settings-section">
    <div class="section-header">
      <div class="section-header__top">
        <div>
          <h2>解析引擎</h2>
          <p class="section-description">
            引擎清单来自 <code>GET /v1/engines/parser/list</code>，连接配置来自
            <code>GET /v1/engines/parser/config</code>。
            <strong>密钥不下发明文</strong>（出参里给的是掩码），可用性由后端带超时探测后给出。
          </p>
        </div>
        <t-button variant="outline" size="small" :loading="loading" @click="reload">
          <template #icon><t-icon name="refresh" size="16px" /></template>
          刷新
        </t-button>
      </div>
    </div>

    <div v-if="error" class="section-error">
      <t-alert theme="error" :message="error" />
    </div>

    <t-loading :loading="loading" size="small">
      <!-- ============ 引擎清单 ============ -->
      <div class="settings-group">
        <div class="setting-row">
          <div class="setting-info">
            <span class="setting-label">
              解析引擎清单
              <t-tag v-if="checkResult" theme="primary" variant="light" size="small">
                按草稿参数重算
              </t-tag>
            </span>
            <p class="setting-desc">
              <code>available</code> 与不可用原因都是后端原文，前端不自己判断。
            </p>
          </div>
          <div class="setting-control">
            <span class="parser-conn">
              docreader：{{ displayed.connected ? '已连上' : '连不上' }}
            </span>
          </div>
        </div>

        <div class="resource-list parser-engines">
          <div v-for="engine in displayed.engines" :key="engine.name" class="resource-row">
            <div class="resource-row__main">
              <div class="resource-row__title">
                <span>{{ engine.name }}</span>
                <t-tag :theme="engine.available ? 'success' : 'warning'" variant="light" size="small">
                  {{ engine.available ? '可用' : '不可用' }}
                </t-tag>
              </div>
              <p class="resource-row__desc">
                {{ engine.description || '暂无说明' }}
                <template v-if="!engine.available && engine.unavailableReason">
                  <br />
                  <span class="parser-reason">不可用原因：{{ engine.unavailableReason }}</span>
                </template>
              </p>
            </div>
            <div class="resource-row__meta">
              {{ engine.fileTypes.length > 0 ? engine.fileTypes.join(' / ') : '—' }}
            </div>
          </div>
        </div>
      </div>

      <!-- ============ docreader 重连 ============ -->
      <div class="settings-group">
        <div class="setting-row">
          <div class="setting-info">
            <span class="setting-label">重连 docreader</span>
            <p class="setting-desc">
              <code>POST /v1/engines/parser/reconnect</code>，地址必填（空会抛
              <code>10001</code>）。结果文案由后端给出，原样展示。
            </p>
          </div>
          <div class="setting-control parser-inline">
            <t-input
              v-model="reconnectAddr"
              class="parser-inline__input"
              placeholder="docreader 地址，例如 127.0.0.1:8081"
              clearable
              aria-label="docreader 地址"
              @enter="onReconnect"
            />
            <t-button
              theme="primary"
              size="small"
              :loading="reconnecting"
              :disabled="!reconnectAddr.trim()"
              @click="onReconnect"
            >
              重连
            </t-button>
          </div>
        </div>

        <div v-if="reconnectMsg" class="setting-row">
          <div class="setting-info">
            <span class="setting-label">重连结果</span>
            <p class="setting-desc">后端原文。</p>
          </div>
          <div class="setting-control">
            <span class="parser-msg">{{ reconnectMsg }}</span>
          </div>
        </div>
      </div>

      <!-- ============ 连接配置 ============ -->
      <div class="settings-group">
        <div class="setting-row">
          <div class="setting-info">
            <span class="setting-label">连接配置</span>
            <p class="setting-desc">
              <code>POST /v1/engines/parser/config/update</code>（单例：改和建走同一个入口）。
              <strong>下面三组字段都会真正落库</strong>：连接地址、功能开关、密钥。
            </p>
          </div>
          <div class="setting-control parser-actions">
            <t-button variant="outline" size="small" :loading="checking" @click="onCheck">
              用草稿检查可用性
            </t-button>
            <t-button theme="primary" size="small" :loading="saving" @click="onSave">
              保存配置
            </t-button>
          </div>
        </div>

        <!-- 连接地址（13 个字符串字段） -->
        <div v-for="field in CONFIG_FIELDS" :key="field.key" class="setting-row">
          <div class="setting-info">
            <span class="setting-label">{{ field.label }}</span>
            <p class="setting-desc">{{ field.hint }}</p>
          </div>
          <div class="setting-control">
            <t-input
              :value="form[field.key]"
              class="parser-field"
              :placeholder="field.placeholder"
              clearable
              :aria-label="field.label"
              @change="(value: unknown) => onFieldChange(field.key, value)"
            />
          </div>
        </div>
      </div>

      <!-- ============ 功能开关（10 个布尔字段） ============ -->
      <div class="settings-group">
        <div class="setting-row">
          <div class="setting-info">
            <span class="setting-label">功能开关</span>
            <p class="setting-desc">
              三态：<strong>未配置</strong>（走后端默认）/ <strong>开</strong> /
              <strong>关</strong>。后端区分「从没配过」和「显式关掉」，
              所以「关」是能被真正记下来的。
            </p>
          </div>
        </div>

        <div v-for="field in BOOL_FIELDS" :key="field.key" class="setting-row">
          <div class="setting-info">
            <span class="setting-label">{{ field.label }}</span>
            <p class="setting-desc">{{ field.hint }}</p>
          </div>
          <div class="setting-control parser-switch">
            <t-switch
              :value="boolForm[field.key] === true"
              :aria-label="field.label"
              @change="(value: boolean) => onBoolChange(field.key, value)"
            />
            <t-tag v-if="boolForm[field.key] === null" theme="default" variant="light" size="small">
              未配置
            </t-tag>
            <t-button
              v-else
              variant="text"
              size="small"
              theme="primary"
              @click="onBoolChange(field.key, null)"
            >
              不修改
            </t-button>
          </div>
        </div>
      </div>

      <!-- ============ 密钥（3 个） ============ -->
      <div class="settings-group">
        <div class="setting-row">
          <div class="setting-info">
            <span class="setting-label">密钥</span>
            <p class="setting-desc">
              读回来的是<strong>掩码</strong>（形如 <code>sk-a****yz</code>），不是明文。
              <strong>留空 = 不修改</strong>；填了新值才会下发。
            </p>
          </div>
        </div>

        <div v-for="field in SECRET_FIELDS" :key="field.key" class="setting-row">
          <div class="setting-info">
            <span class="setting-label">{{ field.label }}</span>
            <p class="setting-desc">{{ field.hint }}</p>
          </div>
          <div class="setting-control">
            <t-input
              :value="secretForm[field.key]"
              class="parser-field"
              type="password"
              :placeholder="secretPlaceholder(field.key)"
              clearable
              :aria-label="field.label"
              @change="(value: unknown) => onSecretChange(field.key, value)"
            />
          </div>
        </div>
      </div>
    </t-loading>
  </div>
</template>

<script setup lang="ts">
/**
 * 解析引擎分区 —— `/v1/engines/parser/**`
 * ---------------------------------------------------------------
 * 端点：
 *   GET  /v1/engines/parser/list            引擎清单 + docreader 连接状态
 *   GET  /v1/engines/parser/config          连接配置（密钥给的是掩码）
 *   POST /v1/engines/parser/config/update   保存配置（单例）
 *   POST /v1/engines/parser/check           用草稿参数重算可用性（不落库）
 *   POST /v1/engines/parser/reconnect       重连 docreader（地址必填）
 *
 * ✅ 后端读写两侧都补齐了：**26 个字段全搬运**（13 字符串 + 10 布尔 + 3 密钥）。
 *    布尔开关显式 `false` 也会落库；密钥明文进凭据表、config 里只留掩码。
 *
 * ⚠️ **三态语义**：布尔字段是 `boolean | null` —— null = 从没配过（走后端默认），
 *    false = 显式关掉。后端靠这个区分「显式 false 也落库」和「null 不下发」。
 *
 * ⚠️ **密钥绝不回传掩码**：后端 `extractSecrets` 会把含 `****` 的值跳过
 *    （不当明文再存一遍），但更稳妥的做法是**没改就不下发**。
 */
import { computed, onMounted, reactive, ref } from 'vue'
import {
  checkParserEngines,
  getParserConfig,
  listParserEngines,
  reconnectParser,
  updateParserConfig,
} from '@/api/engine'
import type {
  ParserEngineConfig,
  ParserEngineConfigBoolKey,
  ParserEngineConfigSecretKey,
  ParserEngineConfigStringKey,
  ParserEngineListResult,
} from '@/types/engine'

/** 13 个连接字段（字符串） */
type ParserStringKey = ParserEngineConfigStringKey
/** 10 个功能开关（布尔，三态） */
type ParserBoolKey = ParserEngineConfigBoolKey
/** 3 个密钥 */
type ParserSecretKey = ParserEngineConfigSecretKey

/** 真正会落库的连接字段（顺序即展示顺序） */
const CONFIG_FIELDS: Array<{
  key: ParserStringKey
  label: string
  hint: string
  placeholder: string
}> = [
  {
    key: 'docreaderAddr',
    label: 'docreader 地址',
    hint: '内置文档解析服务的地址；不填就是「未配置地址」。',
    placeholder: '例如 127.0.0.1:8081',
  },
  {
    key: 'docreaderTransport',
    label: 'docreader 传输方式',
    hint: '后端原样存取，具体取值由服务端决定。',
    placeholder: '选填',
  },
  {
    key: 'mineruEndpoint',
    label: 'MinerU 地址',
    hint: 'MinerU 文档解析服务的地址。',
    placeholder: '选填',
  },
  { key: 'mineruTier', label: 'MinerU 档位', hint: '后端原样存取。', placeholder: '选填' },
  { key: 'mineruModel', label: 'MinerU 模型', hint: '后端原样存取。', placeholder: '选填' },
  { key: 'mineruEffort', label: 'MinerU effort', hint: '后端原样存取。', placeholder: '选填' },
  {
    key: 'mineruVlmServerUrl',
    label: 'MinerU VLM 服务地址',
    hint: '后端原样存取。',
    placeholder: '选填',
  },
  {
    key: 'mineruParseMethod',
    label: 'MinerU 解析方式',
    hint: '后端原样存取。',
    placeholder: '选填',
  },
  { key: 'mineruLanguage', label: 'MinerU 语言', hint: '后端原样存取。', placeholder: '选填' },
  { key: 'mineruCloudModel', label: 'MinerU 云端模型', hint: '后端原样存取。', placeholder: '选填' },
  { key: 'mineruCloudLanguage', label: 'MinerU 云端语言', hint: '后端原样存取。', placeholder: '选填' },
  {
    key: 'paddleocrVlEndpoint',
    label: 'PaddleOCR-VL 地址',
    hint: 'PaddleOCR-VL 版面解析服务的地址。',
    placeholder: '选填',
  },
  {
    key: 'paddleocrVlCloudModel',
    label: 'PaddleOCR-VL 云端模型',
    hint: '后端原样存取。',
    placeholder: '选填',
  },
]

/** 功能开关（10 个布尔字段） */
const BOOL_FIELDS: Array<{ key: ParserBoolKey; label: string; hint: string }> = [
  { key: 'mineruEnableFormula', label: 'MinerU 公式识别', hint: '关闭后 MinerU 不做公式识别。' },
  { key: 'mineruEnableTable', label: 'MinerU 表格识别', hint: '关闭后 MinerU 不做表格识别。' },
  { key: 'mineruEnableOcr', label: 'MinerU OCR 识别', hint: '关闭后 MinerU 不做 OCR。' },
  {
    key: 'mineruCloudEnableFormula',
    label: 'MinerU 云端公式识别',
    hint: '关闭后 MinerU 云端不做公式识别。',
  },
  {
    key: 'mineruCloudEnableTable',
    label: 'MinerU 云端表格识别',
    hint: '关闭后 MinerU 云端不做表格识别。',
  },
  { key: 'mineruCloudEnableOcr', label: 'MinerU 云端 OCR 识别', hint: '关闭后 MinerU 云端不做 OCR。' },
  {
    key: 'paddleocrVlUseSealRecognition',
    label: 'PaddleOCR-VL 印章识别',
    hint: '关闭后 PaddleOCR-VL 不做印章识别。',
  },
  {
    key: 'paddleocrVlUseChartRecognition',
    label: 'PaddleOCR-VL 图表识别',
    hint: '关闭后 PaddleOCR-VL 不做图表识别。',
  },
  {
    key: 'paddleocrVlCloudUseSealRecognition',
    label: 'PaddleOCR-VL 云端印章识别',
    hint: '关闭后 PaddleOCR-VL 云端不做印章识别。',
  },
  {
    key: 'paddleocrVlCloudUseChartRecognition',
    label: 'PaddleOCR-VL 云端图表识别',
    hint: '关闭后 PaddleOCR-VL 云端不做图表识别。',
  },
]

/** 密钥（3 个） */
const SECRET_FIELDS: Array<{ key: ParserSecretKey; label: string; hint: string }> = [
  { key: 'mineruApiKey', label: 'MinerU API Key', hint: '调用 MinerU 云端服务用的密钥。' },
  {
    key: 'mineruServerApiKey',
    label: 'MinerU 服务端 API Key',
    hint: '自建 MinerU 服务的鉴权密钥。',
  },
  {
    key: 'paddleocrVlCloudToken',
    label: 'PaddleOCR-VL 云端 Token',
    hint: '调用 PaddleOCR-VL 云端服务用的令牌。',
  },
]

/** 空配置：所有字段都是 null */
function emptyConfig(): ParserEngineConfig {
  return {
    docreaderAddr: null,
    docreaderTransport: null,
    mineruEndpoint: null,
    mineruTier: null,
    mineruModel: null,
    mineruEffort: null,
    mineruVlmServerUrl: null,
    mineruParseMethod: null,
    mineruLanguage: null,
    mineruCloudModel: null,
    mineruCloudLanguage: null,
    paddleocrVlEndpoint: null,
    paddleocrVlCloudModel: null,
    mineruEnableFormula: null,
    mineruEnableTable: null,
    mineruEnableOcr: null,
    mineruCloudEnableFormula: null,
    mineruCloudEnableTable: null,
    mineruCloudEnableOcr: null,
    paddleocrVlUseSealRecognition: null,
    paddleocrVlUseChartRecognition: null,
    paddleocrVlCloudUseSealRecognition: null,
    paddleocrVlCloudUseChartRecognition: null,
    mineruApiKey: null,
    mineruServerApiKey: null,
    paddleocrVlCloudToken: null,
  }
}

const listResult = ref<ParserEngineListResult | null>(null)
/** `parser/check` 的结果；非 null 时优先展示（按草稿参数算的可用性） */
const checkResult = ref<ParserEngineListResult | null>(null)

const loading = ref(false)
const saving = ref(false)
const checking = ref(false)
const reconnecting = ref(false)
const error = ref('')

const reconnectAddr = ref('')
const reconnectMsg = ref('')

/** 表单值统一用字符串（后端字段都是 String），提交时空串转 null */
const form = reactive<Record<ParserStringKey, string>>({
  docreaderAddr: '',
  docreaderTransport: '',
  mineruEndpoint: '',
  mineruTier: '',
  mineruModel: '',
  mineruEffort: '',
  mineruVlmServerUrl: '',
  mineruParseMethod: '',
  mineruLanguage: '',
  mineruCloudModel: '',
  mineruCloudLanguage: '',
  paddleocrVlEndpoint: '',
  paddleocrVlCloudModel: '',
})

/** 开关当前值（true / false / null=未配置） */
const boolForm = reactive<Record<ParserBoolKey, boolean | null>>({
  mineruEnableFormula: null,
  mineruEnableTable: null,
  mineruEnableOcr: null,
  mineruCloudEnableFormula: null,
  mineruCloudEnableTable: null,
  mineruCloudEnableOcr: null,
  paddleocrVlUseSealRecognition: null,
  paddleocrVlUseChartRecognition: null,
  paddleocrVlCloudUseSealRecognition: null,
  paddleocrVlCloudUseChartRecognition: null,
})

/** 密钥输入框的值 —— 空 = 不修改 */
const secretForm = reactive<Record<ParserSecretKey, string>>({
  mineruApiKey: '',
  mineruServerApiKey: '',
  paddleocrVlCloudToken: '',
})

/** 服务端已配置的密钥掩码（只用于展示，不回传） */
const maskedSecrets = reactive<Record<ParserSecretKey, string | null>>({
  mineruApiKey: null,
  mineruServerApiKey: null,
  paddleocrVlCloudToken: null,
})

/** 清单区展示哪一份：有草稿检查结果就用它，否则用落库的那份 */
const displayed = computed<ParserEngineListResult>(
  () =>
    checkResult.value ??
    listResult.value ?? {
      engines: [],
      docreaderAddr: null,
      docreaderTransport: null,
      connected: false,
    },
)

function toMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback
}

/** 把后端配置灌进表单（null → 空串；布尔保留三态；密钥只记掩码） */
function fillForm(config: ParserEngineConfig | null): void {
  const source = config ?? emptyConfig()
  for (const field of CONFIG_FIELDS) {
    const value = source[field.key]
    form[field.key] = typeof value === 'string' ? value : ''
  }
  for (const field of BOOL_FIELDS) {
    boolForm[field.key] = typeof source[field.key] === 'boolean' ? source[field.key] : null
  }
  for (const field of SECRET_FIELDS) {
    maskedSecrets[field.key] = source[field.key] ?? null
    secretForm[field.key] = ''
  }
}

/**
 * 表单 → 请求体。
 *
 * ⚠️ **空串 / null = 不下发该字段**（后端 `putIfPresent` 会跳过，后端保留原值）：
 *   - 字符串空串 → null；
 *   - 布尔 null → 不下发（「未配置」）；
 *   - 密钥留空 → null（**绝不能把掩码回传回去**）。
 */
function buildPayload(): ParserEngineConfig {
  const payload = emptyConfig()
  for (const field of CONFIG_FIELDS) {
    const value = form[field.key].trim()
    payload[field.key] = value ? value : null
  }
  for (const field of BOOL_FIELDS) {
    payload[field.key] = boolForm[field.key]
  }
  for (const field of SECRET_FIELDS) {
    const value = secretForm[field.key].trim()
    payload[field.key] = value ? value : null
  }
  return payload
}

/** 密钥输入框的占位文案 —— 展示当前掩码，明确「留空 = 不修改」 */
function secretPlaceholder(key: ParserSecretKey): string {
  const masked = maskedSecrets[key]
  return masked ? `已配置（${masked}）· 留空不修改` : '未配置'
}

function onFieldChange(key: ParserStringKey, value: unknown): void {
  form[key] = typeof value === 'string' ? value : value === null || value === undefined ? '' : String(value)
}

function onBoolChange(key: ParserBoolKey, value: boolean | null): void {
  boolForm[key] = value
}

function onSecretChange(key: ParserSecretKey, value: unknown): void {
  secretForm[key] = typeof value === 'string' ? value : value === null || value === undefined ? '' : String(value)
}

async function reload(): Promise<void> {
  loading.value = true
  error.value = ''
  checkResult.value = null
  try {
    const [list, config] = await Promise.all([listParserEngines(), getParserConfig()])
    listResult.value = list
    fillForm(config)
    reconnectAddr.value = list.docreaderAddr ?? ''
  } catch (err) {
    listResult.value = null
    error.value = toMessage(err, '解析引擎加载失败')
  } finally {
    loading.value = false
  }
}

async function onSave(): Promise<void> {
  saving.value = true
  error.value = ''
  try {
    const saved = await updateParserConfig(buildPayload())
    fillForm(saved)
    checkResult.value = null
    // 保存后重新拉清单，让可用性反映落库后的配置
    listResult.value = await listParserEngines()
  } catch (err) {
    error.value = toMessage(err, '保存解析引擎配置失败')
  } finally {
    saving.value = false
  }
}

/** 用草稿参数重算可用性（不落库） */
async function onCheck(): Promise<void> {
  checking.value = true
  error.value = ''
  try {
    checkResult.value = await checkParserEngines(buildPayload())
  } catch (err) {
    checkResult.value = null
    error.value = toMessage(err, '解析引擎检查失败')
  } finally {
    checking.value = false
  }
}

async function onReconnect(): Promise<void> {
  const addr = reconnectAddr.value.trim()
  if (!addr) return
  reconnecting.value = true
  error.value = ''
  try {
    const result = await reconnectParser(addr)
    reconnectMsg.value = typeof result.msg === 'string' ? result.msg : JSON.stringify(result)
  } catch (err) {
    reconnectMsg.value = ''
    error.value = toMessage(err, '重连 docreader 失败')
  } finally {
    reconnecting.value = false
  }
}

onMounted(() => {
  void reload()
})
</script>

<style lang="less" scoped>
.parser-engines {
  margin-bottom: var(--app-space-4);
}

.parser-reason {
  color: var(--td-warning-color);
}

.parser-conn {
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-md);
}

.parser-inline {
  &__input {
    min-width: 240px;
  }
}

.parser-actions {
  gap: var(--app-space-2);
}

.parser-field {
  min-width: 260px;
}

.parser-switch {
  gap: var(--app-space-2);
}

.parser-msg {
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-md);
  text-align: right;
  word-break: break-all;
}
</style>
