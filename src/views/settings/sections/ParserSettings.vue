<template>
  <div class="settings-section">
    <div class="section-header">
      <div class="section-header__top">
        <div>
          <h2>解析引擎</h2>
          <p class="section-description">
            引擎清单来自 <code>GET /api/v13/engine/parser/list</code>，连接配置来自
            <code>GET /api/v13/engine/parser/config</code>。
            <strong>密钥不下发</strong>（出参里压根没有密钥字段），可用性由后端带超时探测后给出。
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
              <code>POST /api/v13/engine/parser/reconnect</code>，地址必填（空会抛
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
              <code>POST /api/v13/engine/parser/config/update</code>（单例：改和建走同一个入口）。
              <strong>只有下面这些字段会真正落库</strong>——后端不搬运布尔开关与密钥，
              所以这里不渲染它们，免得看起来保存成功了其实没有。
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
    </t-loading>
  </div>
</template>

<script setup lang="ts">
/**
 * 解析引擎分区 —— `/v13/engine/parser/**`
 * ---------------------------------------------------------------
 * 端点：
 *   GET  /v13/engine/parser/list            引擎清单 + docreader 连接状态
 *   GET  /v13/engine/parser/config          连接配置（密钥不下发）
 *   POST /v13/engine/parser/config/update   保存配置（单例）
 *   POST /v13/engine/parser/check           用草稿参数重算可用性（不落库）
 *   POST /v13/engine/parser/reconnect       重连 docreader（地址必填）
 *
 * ⚠️ 关键口径：`parser/config/update` **只搬运 13 个字符串字段**，
 *    `ParserEngineConfigVO` 里的布尔开关与三个密钥字段后端既不读也不写。
 *    所以这里只渲染真正会落库的字段 —— 渲染了也保存不上，是骗人。
 */
import { computed, onMounted, reactive, ref } from 'vue'
import {
  checkParserEngines,
  getParserConfig,
  listParserEngines,
  reconnectParser,
  updateParserConfig,
} from '@/api/engine'
import type { ParserEngineConfig, ParserEngineListResult } from '@/types/engine'

/** 真正会落库的字段（顺序即展示顺序） */
const CONFIG_FIELDS: Array<{
  key: keyof ParserEngineConfig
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
  {
    key: 'mineruCloudModel',
    label: 'MinerU 云端模型',
    hint: '后端原样存取。',
    placeholder: '选填',
  },
  {
    key: 'mineruCloudLanguage',
    label: 'MinerU 云端语言',
    hint: '后端原样存取。',
    placeholder: '选填',
  },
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
const form = reactive<Record<keyof ParserEngineConfig, string>>({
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

/** 把后端配置灌进表单（null → 空串） */
function fillForm(config: ParserEngineConfig | null): void {
  const source = config ?? emptyConfig()
  for (const field of CONFIG_FIELDS) {
    const value = source[field.key]
    form[field.key] = typeof value === 'string' ? value : ''
  }
}

/** 表单 → 请求体（空串转 null，后端 `putIfPresent` 会跳过） */
function buildPayload(): ParserEngineConfig {
  const payload = emptyConfig()
  for (const field of CONFIG_FIELDS) {
    const value = form[field.key].trim()
    payload[field.key] = value ? value : null
  }
  return payload
}

function onFieldChange(key: keyof ParserEngineConfig, value: unknown): void {
  form[key] = typeof value === 'string' ? value : value === null || value === undefined ? '' : String(value)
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

.parser-msg {
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-md);
  text-align: right;
  word-break: break-all;
}
</style>
