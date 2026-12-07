<template>
  <div class="settings-section">
    <div class="section-header">
      <div class="section-header__top">
        <div>
          <h2>模型角色</h2>
          <p class="section-description">
            来自 <code>GET /v1/prompts/roles</code> 的实时清单，只读。
            说明后端在组装 prompt 时各角色（system / user / assistant / tool）的职责边界。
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
      <div v-if="roles.length === 0 && !error" class="section-empty">
        <EmptyState
          compact
          icon="bulletpoint"
          title="后端未返回任何角色说明"
          description="请确认 smartqa-service 网关已启动。"
        />
      </div>

      <div v-else class="resource-list">
        <div v-for="role in roles" :key="`${role.role}-${role.messageType}`" class="resource-row">
          <div class="resource-row__main">
            <div class="resource-row__title">
              <span>{{ role.name }}</span>
              <t-tag theme="default" variant="light" size="small">{{ role.role }}</t-tag>
              <t-tag theme="primary" variant="light" size="small">{{ role.messageType }}</t-tag>
            </div>
            <p class="resource-row__desc">{{ role.purpose || '暂无说明' }}</p>
          </div>
        </div>
      </div>
    </t-loading>
  </div>
</template>

<script setup lang="ts">
/**
 * 模型角色说明 —— `GET /v1/prompts/roles`（**裸数组**，无信封）
 */
import { onMounted, ref } from 'vue'
import EmptyState from '@/components/EmptyState.vue'
import { getRoleList } from '@/api/catalog'
import type { RoleDoc } from '@/types/api'

const roles = ref<RoleDoc[]>([])
const loading = ref(false)
const error = ref('')

async function reload(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const list = await getRoleList()
    roles.value = Array.isArray(list) ? list : []
  } catch (err) {
    roles.value = []
    error.value = err instanceof Error ? err.message : '角色清单加载失败'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void reload()
})
</script>
