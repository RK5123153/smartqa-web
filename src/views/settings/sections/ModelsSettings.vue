<template>
  <div class="settings-section">
    <div class="section-header">
      <div class="section-header__top">
        <div>
          <h2>模型清单</h2>
          <p class="section-description">
            来自 <code>GET /api/v13/models</code> 的实时清单，只读。后端未提供模型增删改接口。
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
 * 模型清单 —— `GET /api/v13/models`
 * ---------------------------------------------------------------
 * 走 models store（5 分钟 TTL 缓存 + 错误态），「刷新」按钮强制重新拉取。
 */
import { computed, onMounted, ref } from 'vue'
import EmptyState from '@/components/EmptyState.vue'
import { useModelsStore } from '@/stores/models'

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
</style>
