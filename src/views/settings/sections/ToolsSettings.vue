<template>
  <div class="settings-section">
    <div class="section-header">
      <div class="section-header__top">
        <div>
          <h2>工具配置</h2>
          <p class="section-description">
            来自 <code>GET /api/v2/ai/tools</code> 的实时清单，只读。
            <code>available=false</code> 的工具会给出后端给出的不可用原因。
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
      <div v-if="tools.length === 0 && !error" class="section-empty">
        <EmptyState
          compact
          icon="tools"
          title="后端未返回任何工具"
          description="请确认 smartqa-service 网关已启动，并检查服务端的工具注册配置。"
        />
      </div>

      <div v-else class="resource-list">
        <div v-for="tool in tools" :key="tool.name" class="resource-row">
          <div class="resource-row__main">
            <div class="resource-row__title">
              <span>{{ tool.label || tool.name }}</span>
              <t-tag
                :theme="tool.available ? 'success' : 'warning'"
                variant="light"
                size="small"
              >
                {{ tool.available ? '可用' : '不可用' }}
              </t-tag>
              <t-tag v-if="tool.defaultEnabled" theme="default" variant="light" size="small">
                默认启用
              </t-tag>
            </div>
            <p class="resource-row__desc">
              {{ tool.description || '暂无说明' }}
              <template v-if="!tool.available && tool.unavailableReason">
                <br />
                <span class="resource-row__reason">不可用原因：{{ tool.unavailableReason }}</span>
              </template>
            </p>
          </div>
          <div class="resource-row__meta">{{ tool.name }}</div>
          <div class="resource-row__actions">
            <t-tooltip v-if="tool.impl" :content="`实现：${tool.impl}`" placement="top">
              <t-button variant="text" theme="default" size="small" disabled>
                <template #icon><t-icon name="file-paste" size="16px" /></template>
              </t-button>
            </t-tooltip>
          </div>
        </div>
      </div>
    </t-loading>
  </div>
</template>

<script setup lang="ts">
/**
 * 工具清单 —— `GET /api/v2/ai/tools`（**裸数组**，无信封）
 * ---------------------------------------------------------------
 * ⚠️ 工具的**启停**由后端在请求参数（`?tools=`）里决定，
 *    后端没有提供「持久化工具开关」的接口，所以这里只读展示。
 *    对话页的工具勾选在「默认对话设置」里，本地保存。
 */
import { onMounted, ref } from 'vue'
import EmptyState from '@/components/EmptyState.vue'
import { getToolList } from '@/api/catalog'
import type { ToolInfo } from '@/types/api'

const tools = ref<ToolInfo[]>([])
const loading = ref(false)
const error = ref('')

async function reload(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const list = await getToolList()
    tools.value = Array.isArray(list) ? list : []
  } catch (err) {
    tools.value = []
    error.value = err instanceof Error ? err.message : '工具清单加载失败'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void reload()
})
</script>

<style lang="less" scoped>
.resource-row__reason {
  color: var(--td-warning-color);
}
</style>
