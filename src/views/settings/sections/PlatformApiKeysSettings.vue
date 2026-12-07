<template>
  <div class="settings-section">
    <div class="section-header">
      <div class="section-header__top">
        <div>
          <h2>平台 API 密钥</h2>
          <p class="section-description">
            来自 <code>POST /v1/api-keys/list</code>。
            <strong>列表里的密钥永远是掩码</strong>（前 4 + 后 4）；服务端只存哈希，
            明文只在签发那一次返回——<strong>没存下来就永远拿不回来了</strong>。
            <br />
            <strong>只有空间管理员能查看和签发</strong>；不是管理员时后端会返回
            <strong>空列表</strong>（HTTP 200，前端无法区分「没有」和「没权限」），
            所以这里会是空的。
          </p>
        </div>
        <div class="apikey-header-actions">
          <t-button theme="primary" size="small" @click="openCreate">
            <template #icon><t-icon name="add" size="16px" /></template>
            签发密钥
          </t-button>
          <t-button variant="outline" size="small" :loading="loading" @click="reload">
            <template #icon><t-icon name="refresh" size="16px" /></template>
            刷新
          </t-button>
        </div>
      </div>
    </div>

    <div v-if="error" class="section-error">
      <t-alert theme="error" :message="error" />
    </div>

    <!-- 作用域过滤 -->
    <div class="apikey-toolbar">
      <t-radio-group v-model="scopeType" variant="default-filled" @change="reload">
        <t-radio-button value="tenant">空间级</t-radio-button>
        <t-radio-button value="platform">平台级</t-radio-button>
      </t-radio-group>
      <span class="apikey-toolbar__count">共 {{ keys.length }} 把</span>
    </div>

    <t-loading :loading="loading" size="small">
      <div v-if="keys.length === 0 && !error" class="section-empty">
        <EmptyState
          compact
          icon="secured"
          :title="`没有${scopeType === 'platform' ? '平台级' : '空间级'}密钥`"
          description="点右上角「签发密钥」创建一把。创建后明文只显示一次，请立刻复制保存。如果你是普通成员，这里会是空的 —— 只有空间管理员能查看和签发密钥。"
        />
      </div>

      <div v-else class="resource-list">
        <div v-for="key in keys" :key="key.id" class="resource-row">
          <div class="resource-row__main">
            <div class="resource-row__title">
              <span>{{ key.name }}</span>
              <t-tag
                :theme="key.scopeType === 'platform' ? 'warning' : 'default'"
                variant="light"
                size="small"
              >
                {{ key.scopeType === 'platform' ? '平台级' : '空间级' }}
              </t-tag>
              <t-tag v-if="key.fullAccess" theme="danger" variant="light" size="small">
                全量访问
              </t-tag>
              <t-tag v-if="isExpired(key.expiresAt)" theme="warning" variant="light" size="small">
                已过期
              </t-tag>
            </div>
            <p class="resource-row__desc">
              签发于 {{ key.createTime || '—' }}
              <template v-if="key.expiresAt"> · 到期 {{ key.expiresAt }}</template>
              <template v-else> · 永不过期</template>
              <template v-if="key.lastUsedAt"> · 最近使用 {{ key.lastUsedAt }}</template>
              <template v-else> · 从未使用</template>
              <template v-if="key.capabilities.length">
                <br />能力：{{ key.capabilities.join(' / ') }}
              </template>
              <template v-if="key.knowledgeBaseIds.length">
                <br />可见知识库：{{ key.knowledgeBaseIds.length }} 个
              </template>
            </p>
          </div>

          <div class="resource-row__meta" :title="`掩码，完整明文已不可恢复：${key.apiKey}`">
            {{ key.apiKey }}
          </div>

          <div class="resource-row__actions">
            <t-button
              variant="text"
              size="small"
              :disabled="rowBusy === key.id"
              @click="openEdit(key)"
            >
              <template #icon><t-icon name="edit" size="16px" /></template>
              编辑
            </t-button>
            <t-popconfirm
              theme="warning"
              attach="body"
              placement="top-right"
              :content="`确定吊销「${key.name}」吗？吊销后无法恢复，用它签名的调用会立刻失效。`"
              :confirm-btn="{ content: '吊销', theme: 'danger' }"
              :cancel-btn="{ content: '取消' }"
              @confirm="onRevoke(key)"
            >
              <t-button
                variant="text"
                theme="danger"
                size="small"
                :loading="rowBusy === key.id"
              >
                <template #icon><t-icon name="delete" size="16px" /></template>
                吊销
              </t-button>
            </t-popconfirm>
          </div>
        </div>
      </div>
    </t-loading>

    <!-- 签发对话框 -->
    <t-dialog
      v-model:visible="createVisible"
      header="签发 API 密钥"
      :width="520"
      :confirm-btn="{ content: '签发', theme: 'primary', loading: creating }"
      cancel-btn="取消"
      @confirm="onCreate"
    >
      <div class="apikey-form">
        <div class="apikey-form__field">
          <label for="apikey-name">密钥名称</label>
          <t-input
            id="apikey-name"
            v-model="createForm.name"
            placeholder="例如：CI 发布流水线"
            :maxlength="120"
            clearable
            @enter="onCreate"
          />
          <p class="apikey-form__hint">必填，最多 120 个字符（后端 `@NotBlank` + `@Size` 校验）。</p>
        </div>

        <div class="apikey-form__field">
          <label>作用域</label>
          <t-radio-group v-model="createForm.scopeType" variant="default-filled">
            <t-radio-button value="tenant">空间级</t-radio-button>
            <t-radio-button value="platform">平台级</t-radio-button>
          </t-radio-group>
          <p class="apikey-form__hint">
            {{
              createForm.scopeType === 'platform'
                ? '平台级密钥全局有效，权限最大，请谨慎签发。'
                : '空间级密钥只在当前空间内有效。'
            }}
          </p>
        </div>

        <div class="apikey-form__field">
          <label>有效期</label>
          <t-select v-model="createForm.expireDays" :options="expireOptions" />
          <p class="apikey-form__hint">选「永不过期」时不传 `expiresAtUnix`。</p>
        </div>

        <div class="apikey-form__field">
          <label>全量访问</label>
          <t-switch v-model="createForm.fullAccess" />
          <p class="apikey-form__hint">
            开启后这把密钥可以访问空间内的全部知识库；关闭则只能访问
            `knowledgeBaseIds` 里列出的知识库（本期列表接口不提供知识库清单，暂不支持逐个勾选）。
          </p>
        </div>

        <t-alert
          theme="warning"
          message="明文密钥只在签发成功的那一次显示，之后只剩掩码。请在下一步立刻复制保存。"
        />
        <t-alert v-if="createError" theme="error" :message="createError" />
      </div>
    </t-dialog>

    <!-- 编辑对话框 -->
    <t-dialog
      v-model:visible="editVisible"
      header="编辑密钥"
      :width="480"
      :confirm-btn="{ content: '保存', theme: 'primary', loading: updating }"
      cancel-btn="取消"
      @confirm="onUpdate"
    >
      <div class="apikey-form">
        <div class="apikey-form__field">
          <label for="apikey-edit-name">密钥名称</label>
          <t-input
            id="apikey-edit-name"
            v-model="editForm.name"
            :maxlength="120"
            clearable
            @enter="onUpdate"
          />
        </div>
        <div class="apikey-form__field">
          <label>全量访问</label>
          <t-switch v-model="editForm.fullAccess" />
        </div>
        <t-alert
          theme="info"
          message="更新接口改不了凭据本身——掩码和明文都不会变。想换一把新密钥请吊销后重新签发。"
        />
        <t-alert v-if="editError" theme="error" :message="editError" />
      </div>
    </t-dialog>

    <!-- 明文展示对话框（只在签发成功后出现一次） -->
    <t-dialog
      v-model:visible="tokenVisible"
      header="请立刻保存这把密钥"
      :width="560"
      :close-on-overlay-click="false"
      :close-on-esc-keydown="false"
      :close-btn="false"
      :confirm-btn="{ content: '我已保存', theme: 'primary' }"
      :cancel-btn="null"
      @confirm="closeTokenDialog"
    >
      <div class="apikey-token">
        <t-alert
          theme="warning"
          message="这是唯一一次能看到完整密钥。关闭这个对话框后，页面上只剩掩码，服务端也取不回明文——只能吊销重发。"
        />

        <div class="apikey-token__row">
          <code class="apikey-token__value">{{ createdKey?.token }}</code>
          <t-button theme="primary" variant="outline" size="small" @click="copyToken">
            <template #icon><t-icon name="copy" size="16px" /></template>
            复制
          </t-button>
        </div>

        <p class="apikey-token__meta">
          名称：{{ createdKey?.name }} · 掩码：{{ createdKey?.apiKey }}
          <template v-if="createdKey?.expiresAt"> · 到期 {{ createdKey.expiresAt }}</template>
          <template v-else> · 永不过期</template>
        </p>
      </div>
    </t-dialog>
  </div>
</template>

<script setup lang="ts">
/**
 * 平台 API 密钥 —— `POST /v1/api-keys/{list,create,update,delete}`
 * ---------------------------------------------------------------
 * 🔴 **安全口径（整个后端最敏感的一块）**：
 *   - 列表里的 `apiKey` **永远是掩码**（前 4 + 后 4，如 `sk-6…adfc`），不是明文；
 *   - 服务端**只存 SHA-256 哈希**，明文只在 `create` 那一次响应里以 `token` 返回，
 *     之后**任何接口都拿不回来** —— 只能吊销重发；
 *   - 所以签发成功后必须立刻弹出明文 + 复制按钮，并且这个对话框**只有「我已保存」一个出口**：
 *     遮罩点击、Esc、**标题栏的 X** 三条关闭路径全部关掉
 *     （避免用户误触把唯一的明文弄丢）。
 *     ⚠️ `closeBtn` 默认是 `true`（会渲染 X），点它走的是 `emit('update:visible', false)`，
 *     **绕过 `closeTokenDialog()`** —— 明文会继续留在内存里、也不会弹「明文已关闭」的提醒，
 *     所以必须显式 `:close-btn="false"`。
 *     ⚠️ `cancelBtn` 只接受 `String | Object | Function | null`，**传 Boolean `false` 非法**
 *     （会报 3 条 Vue warn，且 footer 仍然渲染出一个点了没反应的「取消」按钮）—— 要用 `null`。
 * ⚠️ `update` **改不了凭据本身**（掩码和明文都不变），只能改名称 / 权限 / 有效期。
 * ⚠️ **非管理员看到的是空列表** —— 后端 `ApiKeyService.list()` 对「不是任何空间的
 *    active admin」直接返回 `[]`（HTTP 200，不报错），前端**无法区分**
 *    「没有密钥」和「没权限」。所以文案要写明「只有空间管理员能查看和签发」，
 *    别让用户以为密钥丢了。
 * ⚠️ **权限不足的错误码是 `20069`，HTTP 状态是 400（不是 403）** ——
 *    判断「要管理员权限」只能看 `errorCode`，按 status 判永远命中不了。
 */
import { onMounted, reactive, ref } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import EmptyState from '@/components/EmptyState.vue'
import { createApiKey, listApiKeys, revokeApiKey, updateApiKey } from '@/api/apikey'
import { copyToClipboard } from '@/utils/clipboard'
import type { ApiKey, ApiKeyCreated, ApiKeyScope } from '@/types/systemSettings'

const keys = ref<ApiKey[]>([])
const scopeType = ref<ApiKeyScope>('tenant')
const loading = ref(false)
const error = ref('')
/** 正在做行内操作的密钥 id */
const rowBusy = ref(0)

/* ---------------- 签发 ---------------- */

const createVisible = ref(false)
const creating = ref(false)
const createError = ref('')
const createForm = reactive<{
  name: string
  scopeType: ApiKeyScope
  expireDays: number
  fullAccess: boolean
}>({ name: '', scopeType: 'tenant', expireDays: 0, fullAccess: false })

/** 有效期预设（0 = 永不过期，不传 `expiresAtUnix`） */
const expireOptions = [
  { label: '永不过期', value: 0 },
  { label: '7 天', value: 7 },
  { label: '30 天', value: 30 },
  { label: '90 天', value: 90 },
  { label: '365 天', value: 365 },
]

/** 签发成功后展示的明文（关掉对话框就丢弃，不留在任何列表里） */
const tokenVisible = ref(false)
const createdKey = ref<ApiKeyCreated | null>(null)

function openCreate(): void {
  createForm.name = ''
  createForm.scopeType = scopeType.value
  createForm.expireDays = 0
  createForm.fullAccess = false
  createError.value = ''
  createVisible.value = true
}

/** 过期时间是否已经过去 —— 后端给的是 `yyyy-MM-dd HH:mm:ss` 本地时间串 */
function isExpired(expiresAt: string | null): boolean {
  if (!expiresAt) return false
  const ts = Date.parse(expiresAt.replace(' ', 'T'))
  return !Number.isNaN(ts) && ts < Date.now()
}

async function reload(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    keys.value = await listApiKeys({ scopeType: scopeType.value })
  } catch (err) {
    keys.value = []
    error.value = err instanceof Error ? err.message : '密钥列表加载失败'
  } finally {
    loading.value = false
  }
}

async function onCreate(): Promise<void> {
  const name = createForm.name.trim()
  if (!name) {
    createError.value = '密钥名称不能为空'
    return
  }
  creating.value = true
  createError.value = ''
  try {
    const created = await createApiKey({
      name,
      scopeType: createForm.scopeType,
      fullAccess: createForm.fullAccess,
      // 0 = 永不过期 → 不传这个字段
      expiresAtUnix:
        createForm.expireDays > 0
          ? Math.floor(Date.now() / 1000) + createForm.expireDays * 24 * 60 * 60
          : undefined,
    })
    createVisible.value = false
    // 🔴 明文只此一次 —— 立刻弹出来给用户复制
    createdKey.value = created
    tokenVisible.value = true
    scopeType.value = created.scopeType as ApiKeyScope
    await reload()
  } catch (err) {
    createError.value = describeApiKeyError(err, '签发失败')
  } finally {
    creating.value = false
  }
}

/**
 * 错误 → 用户可读文案。
 *
 * ⚠️ **`20069`（组织域无权限）的 HTTP 状态是 400，不是 403** ——
 *    按 `status === 403` 判断「要管理员权限」**永远命中不了**，只能看 errorCode。
 */
const APIKEY_ERROR_TEXT: Record<string, string> = {
  /** 组织域权限不够：不是空间 admin */
  '20069': '需要空间管理员权限才能签发密钥，请联系管理员',
  /** 空间不存在 */
  '20060': '空间不存在或已停用',
  /** scopeType 非法 */
  '20068': '密钥作用域不合法',
}

function describeApiKeyError(err: unknown, fallback: string): string {
  const code = (err as { errorCode?: string | null } | null)?.errorCode ?? null
  if (typeof code === 'string' && APIKEY_ERROR_TEXT[code]) return APIKEY_ERROR_TEXT[code]
  return err instanceof Error && err.message ? err.message : fallback
}

async function copyToken(): Promise<void> {
  const token = createdKey.value?.token
  if (!token) return
  const ok = await copyToClipboard(token)
  if (ok) MessagePlugin.success('密钥已复制到剪贴板，请立刻粘贴保存')
  else MessagePlugin.error('复制失败，请手动选中复制')
}

/** 用户确认已保存 —— 丢掉明文，避免它继续留在内存里 */
function closeTokenDialog(): void {
  tokenVisible.value = false
  createdKey.value = null
  MessagePlugin.warning('明文已关闭，页面上只剩掩码。如果没保存下来，请吊销后重新签发。')
}

/* ---------------- 编辑 ---------------- */

const editVisible = ref(false)
const updating = ref(false)
const editError = ref('')
const editForm = reactive<{ id: number; name: string; fullAccess: boolean }>({
  id: 0,
  name: '',
  fullAccess: false,
})

function openEdit(key: ApiKey): void {
  editForm.id = key.id
  editForm.name = key.name
  editForm.fullAccess = key.fullAccess
  editError.value = ''
  editVisible.value = true
}

async function onUpdate(): Promise<void> {
  const name = editForm.name.trim()
  if (!name) {
    editError.value = '密钥名称不能为空'
    return
  }
  updating.value = true
  editError.value = ''
  try {
    await updateApiKey({ id: editForm.id, name, fullAccess: editForm.fullAccess })
    MessagePlugin.success('密钥已更新')
    editVisible.value = false
    await reload()
  } catch (err) {
    editError.value = describeApiKeyError(err, '更新失败')
  } finally {
    updating.value = false
  }
}

/* ---------------- 吊销 ---------------- */

async function onRevoke(key: ApiKey): Promise<void> {
  rowBusy.value = key.id
  error.value = ''
  try {
    await revokeApiKey({ id: key.id })
    MessagePlugin.success(`已吊销「${key.name}」`)
    await reload()
  } catch (err) {
    error.value = describeApiKeyError(err, '吊销失败')
  } finally {
    rowBusy.value = 0
  }
}

onMounted(() => {
  void reload()
})
</script>

<style lang="less" scoped>
.apikey-header-actions {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  gap: var(--app-space-2);
}

.apikey-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-4);

  &__count {
    flex-shrink: 0;
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-sm);
  }
}

.apikey-form {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-5);

  &__field {
    display: flex;
    flex-direction: column;
    gap: var(--app-space-2);

    label {
      color: var(--td-text-color-primary);
      font-size: var(--app-text-base);
      font-weight: 500;
    }
  }

  &__hint {
    margin: 0;
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-sm);
    line-height: 1.5;
  }
}

.apikey-token {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);

  &__row {
    display: flex;
    align-items: center;
    gap: var(--app-space-3);
  }

  &__value {
    flex: 1;
    min-width: 0;
    padding: var(--app-space-3);
    border: 1px solid var(--td-component-stroke);
    border-radius: var(--app-radius-sm);
    background: var(--td-bg-color-secondarycontainer);
    color: var(--td-text-color-primary);
    font-family: var(--td-font-family-mono);
    font-size: var(--app-text-sm);
    word-break: break-all;
  }

  &__meta {
    margin: 0;
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-sm);
  }
}
</style>
