<template>
  <section class="defaults-card">
    <div class="defaults-card__head">
      <div class="defaults-card__text">
        <h3>默认模型</h3>
        <p>
          服务端默认模型 —— 请求里没带 <code>?model=</code> 时用哪个。
          读 <code>GET /v1/models/defaults</code>，写 <code>POST /v1/models/defaults</code>。
        </p>
      </div>
      <t-button variant="outline" size="small" :loading="loading" @click="reload">
        <template #icon><t-icon name="refresh" size="16px" /></template>
        刷新
      </t-button>
    </div>

    <t-alert v-if="error" theme="error" :message="error" class="defaults-card__alert" />

    <t-loading :loading="loading" size="small">
      <!-- ============ 对话默认（真生效） ============ -->
      <div class="defaults-row">
        <div class="defaults-row__info">
          <label>对话默认</label>
          <p class="defaults-row__desc">
            生效中：<code>?model=</code> 为空时先查这里设的模型，模型不可用则回落 yml 默认。
          </p>
        </div>
        <div class="defaults-row__control">
          <t-select
            v-model="chatCode"
            class="defaults-row__select"
            filterable
            clearable
            :options="chatOptions"
            :loading="modelsLoading"
            placeholder="未设置（走 yml 默认）"
          />
          <t-button
            theme="primary"
            size="small"
            :loading="savingChat"
            :disabled="!chatDirty"
            @click="handleSaveChat"
          >
            保存
          </t-button>
          <t-button
            variant="text"
            size="small"
            :disabled="!defaults.chat || savingChat"
            @click="handleClearChat"
          >
            清除
          </t-button>
        </div>
      </div>
      <p class="defaults-tip">清除 = 不再指定服务端默认，回落后端 yml 里配置的默认模型。</p>
      <p class="defaults-tip">
        仅在调用方<strong>不传</strong> model 时生效。当前聊天界面会自动带上你选的模型（没选时用清单里的第一个），
        所以这里设的默认主要影响：知识库问答、重新生成历史轮次、以及直接调 API 不传 model 的调用方。
        另：选中智能体时，后端会用智能体配置的模型覆盖请求里的模型，聊天选择器显示的不一定就是实际生效的那个。
      </p>

      <!-- ============ 视觉默认（⚠️ 故意不做成可用控件） ============ -->
      <div class="defaults-row defaults-row--readonly">
        <div class="defaults-row__info">
          <label>
            视觉默认
            <t-tag theme="warning" variant="light" size="small">暂未生效</t-tag>
          </label>
          <p class="defaults-row__desc">
            视觉模型解析（<code>MultimodalModelResolver</code>）还没接 DB 托管行，
            这里设了也不会生效 —— 所以本版本不提供设置入口，只读展示。
          </p>
        </div>
        <div class="defaults-row__control">
          <span class="defaults-row__value">{{ defaults.vision || '未设置' }}</span>
        </div>
      </div>
    </t-loading>
  </section>
</template>

<script setup lang="ts">
/**
 * 服务端默认模型（按用途）
 * ---------------------------------------------------------------
 * 读 `GET /v1/models/defaults`，写 `POST /v1/models/defaults`。
 *
 * ⚠️ **只有「对话默认」是真生效的**：`DefaultModelStrategy` 在 `?model=` 为空时先查 DB 默认，
 *    查不到（或模型不可用）回落 yml。
 * ⚠️ **「视觉默认」故意不做成可用控件**：media 的 `MultimodalModelResolver` 还按 yml 的
 *    provider 配置校验密钥，没接 DB 托管行 —— 后端存得进、读得出，但**没有任何运行时效用**。
 *    给一个「能选能保存、选了没用」的控件比没有更糟，所以这里只读展示 + 标「暂未生效」。
 *    等需求方决定本期是否把 vision 接进 `MultimodalModelResolver` 之后，再做成正常下拉。
 * ⚠️ 「清除 = 回落 yml」这句说明**只对对话默认成立**，视觉默认本来就没生效，不写这句。
 *
 * 🔴 **文案里绝不能暗示「设了这里聊天就会用它」**（2026-12-13 只读核查结论）：
 *   聊天发消息时 `Input-field.vue` 一定会带模型 —— 本地选的 code，没选就回落**清单第一个**
 *   （`stores/models.ts` 的 `currentModel`），只有清单为空时才是 `''`。
 *   所以服务端默认**真正生效**的只有：知识库问答（`KbQaDrawer` 不传 model）、
 *   重新生成 model 为 null 的历史轮次、清单为空时的聊天、以及不传 model 的 API 调用方。
 *   卡片上那句「仅在调用方不传 model 时生效……」就是这个事实，**不要删**。
 * ⚠️ 想让主聊天真的用上 DB 默认（聊天选择器加「跟随服务端默认」选项）要动
 *   `src/stores/models.ts` / `settings.ts` 和选择器本身 —— 方案明确禁改那两个 store，
 *   属于需求方待决项，**不要自己加**。
 */
import { computed, onMounted, ref } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import { getModelList } from '@/api/catalog'
import { getModelDefaults, saveModelDefault } from '@/api/toolbox'
import type { ModelInfo } from '@/types/api'
import type { ModelDefaults } from '@/types/toolbox'

const emit = defineEmits<{
  /** 默认模型变了 → 面板重新拉清单（「默认」tag 要跟上） */
  (e: 'changed'): void
}>()

/* ==================================================================
 * 数据
 * ================================================================== */

const defaults = ref<ModelDefaults>({})
const models = ref<ModelInfo[]>([])
const loading = ref(false)
const modelsLoading = ref(false)
const error = ref('')

/** 下拉当前值（空串 = 未设置） */
const chatCode = ref('')
const savingChat = ref(false)

async function reload(): Promise<void> {
  loading.value = true
  error.value = ''
  modelsLoading.value = true
  // 清单只是下拉选项，挂了不挡着读默认值
  const [defaultsResult, listResult] = await Promise.allSettled([getModelDefaults(), getModelList()])

  if (defaultsResult.status === 'fulfilled') {
    defaults.value = defaultsResult.value ?? {}
    chatCode.value = defaults.value.chat ?? ''
  } else {
    defaults.value = {}
    chatCode.value = ''
    error.value =
      defaultsResult.reason instanceof Error
        ? defaultsResult.reason.message
        : '默认模型读取失败'
  }

  models.value = listResult.status === 'fulfilled' && Array.isArray(listResult.value)
    ? listResult.value
    : []
  modelsLoading.value = false
  loading.value = false
}

/** 下拉选项 —— 只列调得通的（默认 scope）；已设的默认若不在清单里也显示出来，不假装它可选 */
const chatOptions = computed(() => {
  const options = models.value.map((model) => ({
    label: `${model.name}（${model.code}）`,
    value: model.code,
  }))
  const current = defaults.value.chat
  if (current && !options.some((option) => option.value === current)) {
    return [{ label: `${current}（当前不可用）`, value: current }, ...options]
  }
  return options
})

/** 有改动才允许保存 */
const chatDirty = computed(() => chatCode.value !== (defaults.value.chat ?? ''))

/* ==================================================================
 * 写
 * ================================================================== */

async function handleSaveChat(): Promise<void> {
  savingChat.value = true
  try {
    // code 传空串等于「没选」——按清除处理，避免把空串写进库
    await saveModelDefault({ purpose: 'chat', code: chatCode.value || null })
    MessagePlugin.success('对话默认模型已保存')
    emit('changed')
    await reload()
  } catch (err) {
    MessagePlugin.error(err instanceof Error ? err.message : '保存默认模型失败')
  } finally {
    savingChat.value = false
  }
}

async function handleClearChat(): Promise<void> {
  savingChat.value = true
  try {
    await saveModelDefault({ purpose: 'chat', code: null })
    MessagePlugin.success('已清除对话默认模型，回落 yml 默认')
    emit('changed')
    await reload()
  } catch (err) {
    MessagePlugin.error(err instanceof Error ? err.message : '清除默认模型失败')
  } finally {
    savingChat.value = false
  }
}

onMounted(() => {
  void reload()
})
</script>

<style lang="less" scoped>
.defaults-card {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
  padding: var(--app-space-4);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-container);

  &__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--app-space-4);
    flex-wrap: wrap;
  }

  &__text {
    h3 {
      margin: 0;
      font-size: var(--app-text-lg);
      font-weight: 600;
      line-height: 24px;
    }

    p {
      margin: var(--app-space-1) 0 0;
      color: var(--td-text-color-secondary);
      font-size: var(--app-text-sm);
      line-height: 20px;
    }

    code {
      font-family: var(--app-font-family-mono);
      font-size: var(--app-text-xs);
    }
  }

  &__alert {
    margin-bottom: var(--app-space-2);
  }
}

.defaults-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-4);
  flex-wrap: wrap;

  &--readonly {
    opacity: 0.75;
  }

  &__info {
    flex: 1;
    min-width: 0;

    label {
      display: flex;
      align-items: center;
      gap: var(--app-space-2);
      color: var(--td-text-color-primary);
      font-size: var(--app-text-sm);
      font-weight: 600;
      line-height: 20px;
    }
  }

  &__desc {
    margin: var(--app-space-1) 0 0;
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-xs);
    line-height: 18px;

    code {
      font-family: var(--app-font-family-mono);
    }
  }

  &__control {
    display: flex;
    align-items: center;
    gap: var(--app-space-2);
    flex-shrink: 0;
    flex-wrap: wrap;
  }

  &__select {
    min-width: 220px;
  }

  &__value {
    color: var(--td-text-color-secondary);
    font-family: var(--app-font-family-mono);
    font-size: var(--app-text-sm);
  }
}

.defaults-tip {
  margin: 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 18px;
}
</style>
