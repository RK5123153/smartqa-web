<template>
  <div class="settings-section">
    <div class="section-header">
      <div class="section-header__top">
        <div>
          <h2>模型概览</h2>
          <p class="section-description">
            来自 <code>GET /v1/models</code> 的实时清单 —— 只展示聊天能选到的模型。
            新增 / 修改模型厂商与 API Key 请到「工具箱 → 模型」。
          </p>
        </div>
        <t-button variant="outline" size="small" :loading="loading" @click="reload">
          <template #icon><t-icon name="refresh" size="16px" /></template>
          刷新
        </t-button>
      </div>
    </div>

    <!-- 去工具箱配置 -->
    <div class="section-guide">
      <t-alert
        theme="info"
        message="模型厂商、API Key 与高级参数都在「工具箱 → 模型」里配置；这里只做概览，不能增删改。"
      />
      <t-button theme="primary" variant="outline" size="small" @click="goToolbox">
        <template #icon><t-icon name="tools" size="16px" /></template>
        去工具箱配置
      </t-button>
    </div>

    <div v-if="error" class="section-error">
      <t-alert theme="error" :message="error" />
    </div>

    <t-loading :loading="loading" size="small">
      <div v-if="models.length === 0 && !error" class="section-empty">
        <EmptyState
          compact
          icon="control-platform"
          title="后端未返回任何模型"
          description="请确认 smartqa-service 网关已启动，并在服务端配置了可用模型。"
        />
      </div>

      <div v-else class="resource-grid">
        <div v-for="model in models" :key="model.code" class="resource-card">
          <div class="resource-card__header">
            <span class="resource-card__badge">
              <t-icon name="control-platform" size="16px" />
            </span>
            <h3 class="resource-card__title" :title="model.name">{{ model.name }}</h3>
            <t-tag v-if="model.webSearch" theme="success" variant="light" size="small">
              支持联网搜索
            </t-tag>
          </div>
          <div class="resource-card__code">{{ model.code }}</div>
          <p class="resource-card__desc">{{ model.description || '暂无说明' }}</p>
          <div class="resource-card__footer">
            <span>提供方：{{ model.provider || '未知' }}</span>
            <span>联网搜索：{{ model.webSearch ? '支持' : '不支持' }}</span>
          </div>
        </div>
      </div>
    </t-loading>
  </div>
</template>

<script setup lang="ts">
/**
 * 模型概览 —— `GET /v1/models`
 * ---------------------------------------------------------------
 * 走 models store（5 分钟 TTL 缓存 + 错误态），「刷新」按钮强制重新拉取。
 *
 * ⚠️ **这里只做概览，不做增删改** —— 模型厂商 / API Key / 高级参数都在
 *    「工具箱 → 模型」里配（F-2 / F-3）。本页只负责把用户引导过去。
 * ⚠️ **不许动 `src/stores/models.ts`** —— 聊天选择器也在用它。
 */
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import EmptyState from '@/components/EmptyState.vue'
import { useModelsStore } from '@/stores/models'

const router = useRouter()
const modelsStore = useModelsStore()

const models = computed(() => modelsStore.models)
const loading = computed(() => modelsStore.loading)

const loadError = ref('')
/** 优先展示本次拉取的错误，其次用 store 里的错误 */
const error = computed(() => loadError.value || modelsStore.error)

async function reload(): Promise<void> {
  loadError.value = ''
  try {
    await modelsStore.loadModels(true)
  } catch (err) {
    // store 内部已经把 message 写进 error，这里兜底防止静默失败
    loadError.value = err instanceof Error ? err.message : '模型清单加载失败'
  }
}

/** 去工具箱（模型配置在「模型」tab 里） */
function goToolbox(): void {
  void router.push({ name: 'toolbox' })
}

onMounted(() => {
  void reload()
})
</script>

<style lang="less" scoped>
.section-error {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
}

.section-guide {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  margin-bottom: var(--app-space-4);
  flex-wrap: wrap;
}
</style>
