<template>
  <section class="toolbox-panel">
    <!-- 面板头 -->
    <div class="panel-head">
      <div class="panel-head__text">
        <h3>模型</h3>
        <p>
          清单来自 <code>GET /v1/models?scope=manage</code>（含未配 key 的行），厂商目录来自
          <code>GET /v1/models/providers</code>。
          API Key 只回「已配置 / 未配置」，明文永不回下发。
        </p>
      </div>
      <div class="panel-head__actions">
        <t-button variant="outline" size="small" :loading="loading" @click="reload">
          <template #icon><t-icon name="refresh" size="16px" /></template>
          刷新
        </t-button>
        <t-button theme="primary" size="small" @click="openEditor(null)">
          <template #icon><t-icon name="add" size="16px" /></template>
          新建模型
        </t-button>
      </div>
    </div>

    <t-alert v-if="error" theme="error" :message="error" class="panel-alert" />
    <t-alert v-if="providerError" theme="warning" :message="providerError" class="panel-alert" />

    <t-loading :loading="loading" size="small">
      <EmptyState
        v-if="models.length === 0 && !error"
        compact
        icon="cpu"
        title="清单里没有模型"
        description="GET /v1/models?scope=manage 没有返回任何模型。"
      />

      <div v-else class="resource-list">
        <article v-for="model in models" :key="model.code" class="resource-row">
          <div class="resource-row__main">
            <div class="resource-row__title">
              <img
                v-if="providerOf(model.provider)?.icon"
                class="resource-row__icon"
                :src="providerOf(model.provider)?.icon ?? ''"
                alt=""
                aria-hidden="true"
              />
              <t-icon v-else name="cpu" size="18px" class="resource-row__icon-fallback" />
              <span class="resource-row__name">{{ model.name }}</span>
              <span class="resource-row__code">{{ model.code }}</span>
              <t-tag v-if="model.isDefault" theme="primary" variant="light" size="small">默认</t-tag>
              <!-- ⚠️ manage 口径会返回停用的行 —— 停用的模型聊天里选不到，必须标出来 -->
              <t-tag v-if="model.enabled === false" theme="default" variant="light" size="small">
                已停用
              </t-tag>
              <t-tag v-if="model.protocol" theme="default" variant="light" size="small">
                {{ model.protocol }}
              </t-tag>
              <!-- ⚠️ 没配 key 必须显示「未配置 Key」，不能留空 -->
              <t-tag
                :theme="model.credentialConfigured === true ? 'success' : 'warning'"
                variant="light"
                size="small"
              >
                {{ model.credentialConfigured === true ? '已配置 Key' : '未配置 Key' }}
              </t-tag>
              <t-tag v-if="model.webSearch" theme="success" variant="light" size="small">
                联网搜索
              </t-tag>
              <t-tag
                v-for="capability in model.capabilities ?? []"
                :key="capability"
                theme="default"
                variant="light"
                size="small"
              >
                {{ capabilityLabel(capability) }}
              </t-tag>
            </div>
            <p class="resource-row__desc">{{ model.description || '暂无说明' }}</p>
            <p class="resource-row__meta">
              <span>厂商：{{ providerName(model.provider) }}</span>
              <span v-if="model.modelName">模型 ID：{{ model.modelName }}</span>
              <span v-if="model.baseUrl">Base URL：{{ model.baseUrl }}</span>
              <span v-if="model.managed === false">来源：yml 兜底</span>
            </p>
          </div>

          <div class="resource-row__actions">
            <t-button variant="text" size="small" @click="openEditor(model)">编辑</t-button>
          </div>
        </article>
      </div>
    </t-loading>

    <!-- 服务端默认模型（F-5）—— 只有「对话默认」可设，「视觉默认」只读 -->
    <ModelDefaultsCard @changed="handleChanged" />

    <!-- 新建 / 编辑 / 删除都走这个弹窗（F-3） -->
    <ModelEditorDialog
      v-model:visible="editorVisible"
      :model="editingModel"
      @changed="handleChanged"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * 模型面板
 * ---------------------------------------------------------------
 * 清单读走 `src/api/catalog` 的 `getModelListByScope('manage')`
 * （**不改 `getModelList()` 本身**），厂商图标 / 名称走 `GET /v1/models/providers`。
 * 增删改与 API Key 全部在 `ModelEditorDialog` 里做（F-3），
 * 服务端默认模型在 `ModelDefaultsCard` 里做（F-5）。
 *
 * ⚠️ **四个必须记住的口径**：
 *   1. **必须用 `scope=manage`** —— 默认的 `usable` 口径只列 enabled 且调得通的，
 *      「没配 key 的 DB 托管行」和「停用的行」都会被整个过滤掉，
 *      界面上就永远显示不出「未配置 Key」和「已停用」。
 *   2. **API Key 只写不读** —— 出参只有「配没配」（`credentialConfigured`），
 *      明文永不回下发，界面不显示也不回填密钥。
 *   3. **B4-1 新增的字段一律可选** —— 老后端 / 写接口出参不带它们，
 *      界面必须能降级（没 protocol 就不显示协议 tag，而不是显示 undefined）。
 *   4. **厂商目录只是装饰** —— 它挂了只影响图标与厂商中文名，
 *      不能让模型清单跟着挂（`Promise.allSettled`）。
 *
 * 结构与交互对齐 `McpServicesPanel.vue`（加载态 / 错误态 / 空态 / `changed` 事件）。
 */
import { computed, onMounted, ref } from 'vue'
import EmptyState from '@/components/EmptyState.vue'
import ModelDefaultsCard from '@/components/models/ModelDefaultsCard.vue'
import ModelEditorDialog from '@/components/models/ModelEditorDialog.vue'
import { getModelListByScope } from '@/api/catalog'
import { listModelProviders } from '@/api/toolbox'
import { useModelsStore } from '@/stores/models'
import type { ModelInfo } from '@/types/api'
import type { ProviderInfo } from '@/types/toolbox'

const emit = defineEmits<{
  /** 列表有增删改 → 让外层刷新角标 */
  (e: 'changed'): void
}>()

/**
 * 聊天侧的模型清单 store（5 分钟 TTL 缓存）—— **只调 `invalidate()`，不改它**。
 *
 * ⚠️ 这里必须失效它：面板里新建 / 停用 / 删掉模型后，聊天选择器用的还是
 *    `stores/models.ts` 里那份缓存，不失效的话要等 TTL 过期才看得到变化。
 */
const modelsStore = useModelsStore()

/* ==================================================================
 * 列表
 * ================================================================== */

const models = ref<ModelInfo[]>([])
const providers = ref<ProviderInfo[]>([])
const loading = ref(false)
const error = ref('')
/** 厂商目录加载失败（只降级图标，不影响清单） */
const providerError = ref('')

async function reload(): Promise<void> {
  loading.value = true
  error.value = ''
  providerError.value = ''
  // 任何一个挂了都不影响另一个 —— 清单是主体，厂商目录只是装饰
  const [listResult, providerResult] = await Promise.allSettled([
    getModelListByScope('manage'),
    listModelProviders(),
  ])

  if (listResult.status === 'fulfilled') {
    models.value = Array.isArray(listResult.value) ? listResult.value : []
  } else {
    models.value = []
    error.value =
      listResult.reason instanceof Error ? listResult.reason.message : '模型清单加载失败'
  }

  if (providerResult.status === 'fulfilled') {
    providers.value = Array.isArray(providerResult.value) ? providerResult.value : []
  } else {
    providers.value = []
    providerError.value = `厂商目录加载失败（图标与厂商名暂不可用）：${
      providerResult.reason instanceof Error ? providerResult.reason.message : '未知原因'
    }`
  }

  loading.value = false
}

/* ==================================================================
 * 厂商目录
 * ================================================================== */

/** 厂商 id → 目录项 */
const providerMap = computed(() => {
  const map = new Map<string, ProviderInfo>()
  providers.value.forEach((provider) => {
    if (provider?.id) map.set(provider.id, provider)
  })
  return map
})

function providerOf(providerId: string | null | undefined): ProviderInfo | undefined {
  if (!providerId) return undefined
  return providerMap.value.get(providerId)
}

/** 厂商展示名 —— 目录里没有就原样显示 id，再没有就「未知」 */
function providerName(providerId: string | null | undefined): string {
  if (!providerId) return '未知'
  return providerOf(providerId)?.name || providerId
}

/* ==================================================================
 * 能力
 * ================================================================== */

/** 能力的中文名；后端加新能力时原样展示，不假装认识 */
const CAPABILITY_LABELS: Record<string, string> = {
  CHAT: '对话',
  VISION: '视觉',
  WEB_SEARCH: '联网搜索',
  IMAGE: '文生图',
  VIDEO: '视频',
  TTS: '语音',
  EMBEDDING: '向量',
  RERANK: '重排',
}

function capabilityLabel(capability: string): string {
  return CAPABILITY_LABELS[capability] ?? capability
}

/* ==================================================================
 * 新建 / 编辑
 * ================================================================== */

const editorVisible = ref(false)
/** null = 新建；非 null = 编辑这一行 */
const editingModel = ref<ModelInfo | null>(null)

function openEditor(model: ModelInfo | null): void {
  editingModel.value = model
  editorVisible.value = true
}

/** 弹窗（建 / 改 / 删 / 换密钥）或默认模型卡片变了 → 重新拉清单 + 让外层刷新角标 */
async function handleChanged(): Promise<void> {
  // 🔴 先让聊天侧的模型清单缓存失效 —— 否则切回聊天要等 5 分钟 TTL 才看得到新模型
  modelsStore.invalidate()
  await reload()
  emit('changed')
}

onMounted(() => {
  void reload()
})
</script>

<style lang="less" scoped>
.toolbox-panel {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
}

.panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-4);
  flex-wrap: wrap;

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

  &__actions {
    display: flex;
    align-items: center;
    gap: var(--app-space-2);
  }
}

.panel-alert {
  margin-bottom: var(--app-space-3);
}

.resource-list {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
}

.resource-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-4);
  padding: var(--app-space-4);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-container);
  flex-wrap: wrap;

  &__main {
    flex: 1;
    min-width: 0;
  }

  &__title {
    display: flex;
    align-items: center;
    gap: var(--app-space-2);
    flex-wrap: wrap;
  }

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

  &__name {
    font-size: var(--app-text-md);
    font-weight: 600;
    color: var(--td-text-color-primary);
  }

  &__code {
    font-family: var(--app-font-family-mono);
    font-size: var(--app-text-xs);
    color: var(--td-text-color-placeholder);
  }

  &__desc {
    margin: var(--app-space-2) 0 0;
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-sm);
    line-height: 20px;
  }

  &__meta {
    display: flex;
    gap: var(--app-space-4);
    flex-wrap: wrap;
    margin: var(--app-space-2) 0 0;
    color: var(--td-text-color-placeholder);
    font-size: var(--app-text-xs);
    line-height: 18px;
  }

  &__actions {
    display: flex;
    align-items: center;
    gap: var(--app-space-1);
    flex-shrink: 0;
    flex-wrap: wrap;
  }
}
</style>
