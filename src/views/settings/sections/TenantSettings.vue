<template>
  <div class="settings-section">
    <div class="section-header">
      <div class="section-header__top">
        <div>
          <h2>空间信息</h2>
          <p class="section-description">
            来自 <code>GET /api/v13/tenant/info</code>，保存走
            <code>POST /api/v13/tenant/update</code>。
            <strong>后端只开放「名称 + 描述」两个可编辑字段。</strong>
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
      <div v-if="!info && !error" class="section-empty">
        <EmptyState
          compact
          icon="user-circle"
          title="读不到空间信息"
          description="请确认 smartqa-service 网关已启动，且当前操作者能解析到一个空间。"
        />
      </div>

      <!-- 用 v-else-if="info" 而不是 v-else：让 vue-tsc 把 info 收窄成非空，模板里才能直接取字段 -->
      <template v-else-if="info">
        <div class="settings-group">
          <!-- 空间名 -->
          <div class="setting-row">
            <div class="setting-info">
              <label for="tenant-name">空间名称</label>
              <p class="desc">最多 120 个字符（后端 <code>@Size</code> 校验）。</p>
            </div>
            <div class="setting-control">
              <t-input
                id="tenant-name"
                v-model="form.name"
                class="tenant-input"
                placeholder="空间名称"
                :maxlength="120"
                clearable
                @enter="save"
              />
            </div>
          </div>

          <!-- 空间描述 -->
          <div class="setting-row">
            <div class="setting-info">
              <label for="tenant-desc">空间描述</label>
              <p class="desc">最多 512 个字符（后端 <code>@Size</code> 校验）。</p>
            </div>
            <div class="setting-control">
              <t-textarea
                id="tenant-desc"
                v-model="form.description"
                class="tenant-textarea"
                placeholder="这个空间是做什么的"
                :maxlength="512"
                :autosize="{ minRows: 2, maxRows: 5 }"
              />
            </div>
          </div>

          <!-- 空间 ID（只读） -->
          <div class="setting-row">
            <div class="setting-info">
              <label>空间 ID</label>
              <p class="desc">后端主键，不可修改。</p>
            </div>
            <div class="setting-control">
              <span class="tenant-mono">{{ info.id }}</span>
            </div>
          </div>

          <!-- 状态（只读） -->
          <div class="setting-row">
            <div class="setting-info">
              <label>状态</label>
              <p class="desc">由后端维护，前端不可改。</p>
            </div>
            <div class="setting-control">
              <t-tag :theme="info.status === 'active' ? 'success' : 'default'" variant="light" size="small">
                {{ info.status || '未知' }}
              </t-tag>
            </div>
          </div>

          <!-- 业务线（只读） -->
          <div class="setting-row">
            <div class="setting-info">
              <label>业务线</label>
              <p class="desc">后端字段，更新接口没有开放修改。</p>
            </div>
            <div class="setting-control">
              <span class="tenant-mono">{{ info.business || '未配置' }}</span>
            </div>
          </div>

          <!-- 存储（只读） -->
          <div class="setting-row">
            <div class="setting-info">
              <label>存储用量</label>
              <p class="desc">
                后端字段，更新接口没有开放修改。
                <strong>后端目前对这两个字段返回 null</strong>——不是前端没取到。
              </p>
            </div>
            <div class="setting-control">
              <span class="tenant-mono">
                {{ formatBytes(info.storageUsed) }} / {{ formatBytes(info.storageQuota) }}
              </span>
            </div>
          </div>

          <!-- 时间（只读） -->
          <div class="setting-row">
            <div class="setting-info">
              <label>创建 / 最近更新</label>
              <p class="desc">后端时间戳，格式 <code>yyyy-MM-dd HH:mm:ss</code>。</p>
            </div>
            <div class="setting-control">
              <span class="tenant-mono">
                {{ info.createTime || '—' }} / {{ info.updateTime || '—' }}
              </span>
            </div>
          </div>
        </div>

        <div class="tenant-actions">
          <t-button theme="primary" :loading="saving" :disabled="!dirty" @click="save">
            保存
          </t-button>
          <t-button variant="outline" :disabled="!dirty || saving" @click="reset"> 还原 </t-button>
          <span v-if="dirty" class="tenant-actions__hint">有未保存的修改</span>
        </div>
      </template>
    </t-loading>
  </div>
</template>

<script setup lang="ts">
/**
 * 空间信息（租户） —— `GET /v13/tenant/info` + `POST /v13/tenant/update`
 * ---------------------------------------------------------------
 * ⚠️ 更新接口**只开放「名称 + 描述」**（和 WeKnora 一致）；`status` / `business` /
 *    `storageQuota` / `storageUsed` 后端会返回但改不了，这里如实只读展示。
 * ⚠️ `storageQuota` / `storageUsed` **后端目前返回 null** —— 展示成「未配置」，
 *    不编造数字。
 * ⚠️ `tenantId` 不传时后端按 `operatorUserId` 解析「当前空间」。
 */
import { computed, onMounted, reactive, ref } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import EmptyState from '@/components/EmptyState.vue'
import { getTenantInfo, updateTenantInfo } from '@/api/systemSettings'
import type { TenantInfo } from '@/types/systemSettings'

const info = ref<TenantInfo | null>(null)
const loading = ref(false)
const saving = ref(false)
const error = ref('')

const form = reactive<{ name: string; description: string }>({ name: '', description: '' })

const dirty = computed(() => {
  const base = info.value
  if (!base) return false
  return form.name !== (base.name ?? '') || form.description !== (base.description ?? '')
})

/** 把后端返回值灌进表单 */
function applyToForm(data: TenantInfo): void {
  info.value = data
  form.name = data.name ?? ''
  form.description = data.description ?? ''
}

async function reload(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    applyToForm(await getTenantInfo())
  } catch (err) {
    info.value = null
    error.value = err instanceof Error ? err.message : '空间信息加载失败'
  } finally {
    loading.value = false
  }
}

/** 还原成后端最后一次返回的值 */
function reset(): void {
  if (info.value) applyToForm(info.value)
}

async function save(): Promise<void> {
  const name = form.name.trim()
  if (!name) {
    MessagePlugin.warning('空间名称不能为空')
    return
  }
  saving.value = true
  error.value = ''
  try {
    applyToForm(
      await updateTenantInfo({
        tenantId: info.value?.id,
        name,
        description: form.description.trim(),
      }),
    )
    MessagePlugin.success('空间信息已保存')
  } catch (err) {
    error.value = err instanceof Error ? err.message : '保存失败'
  } finally {
    saving.value = false
  }
}

/** 字节数 → 可读串；后端给 null 时如实显示「未配置」 */
function formatBytes(value: number | null): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return '未配置'
  if (value === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const exponent = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1)
  const scaled = value / 1024 ** exponent
  return `${exponent === 0 ? scaled : scaled.toFixed(1)} ${units[exponent]}`
}

onMounted(() => {
  void reload()
})
</script>

<style lang="less" scoped>
.tenant-input {
  width: 260px;
}

.tenant-textarea {
  width: 320px;
}

.tenant-mono {
  color: var(--td-text-color-secondary);
  font-family: var(--td-font-family-mono);
  font-size: var(--app-text-sm);
  word-break: break-all;
}

.tenant-actions {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  padding-top: var(--app-space-5);

  &__hint {
    color: var(--td-text-color-placeholder);
    font-size: var(--app-text-sm);
  }
}
</style>
