<template>
  <div class="settings-section">
    <div class="section-header">
      <div class="section-header__top">
        <div>
          <h2>系统信息</h2>
          <p class="section-description">前端版本与后端网关连通性（只读，实时探测）。</p>
        </div>
        <t-button variant="outline" size="small" :loading="checking" @click="check">
          <template #icon><t-icon name="refresh" size="16px" /></template>
          重新检测
        </t-button>
      </div>
    </div>

    <div class="settings-group">
      <div class="setting-row">
        <div class="setting-info">
          <label>前端版本</label>
          <p class="desc">构建时的应用版本号。</p>
        </div>
        <div class="setting-control">
          <span class="system-value">{{ appVersion }}</span>
        </div>
      </div>

      <div class="setting-row">
        <div class="setting-info">
          <label>后端网关</label>
          <p class="desc">
            开发期由 Vite 代理转发到 <code>http://127.0.0.1:8080</code>，
            生产由网关直接托管前端静态资源；代码里不写死后端地址。
          </p>
        </div>
        <div class="setting-control">
          <t-tag :theme="reachable ? 'success' : 'error'" variant="light" size="small">
            {{ reachable ? '连通' : '不通' }}
          </t-tag>
          <span v-if="latency > 0" class="system-value">{{ latency }} ms</span>
        </div>
      </div>

      <div class="setting-row">
        <div class="setting-info">
          <label>接口探活</label>
          <p class="desc">
            以 <code>GET /api/v13/models</code> 作为探活接口 —— 它返回模型清单，
            是后端最轻量的可用性信号。
          </p>
        </div>
        <div class="setting-control">
          <span class="system-value">
            {{ checking ? '检测中…' : lastCheckedAt ? `最近检测：${lastCheckedAt}` : '尚未检测' }}
          </span>
        </div>
      </div>

      <div class="setting-row">
        <div class="setting-info">
          <label>模型数量</label>
          <p class="desc">后端当前可用的模型总数。</p>
        </div>
        <div class="setting-control">
          <span class="system-value">{{ modelCount }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 系统信息
 * ---------------------------------------------------------------
 * 后端没有「系统信息」接口，这里用最轻量的 `GET /api/v13/models` 做连通性探测，
 * 顺带展示模型数量。前端版本从 package.json 读取。
 */
import { onMounted, ref } from 'vue'
import { getModelList } from '@/api/catalog'
import { APP_VERSION } from '@/version'

const appVersion = APP_VERSION

const checking = ref(false)
const reachable = ref(false)
const latency = ref(0)
const modelCount = ref(0)
const lastCheckedAt = ref('')

function formatNow(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

async function check(): Promise<void> {
  checking.value = true
  const startedAt = Date.now()
  try {
    const models = await getModelList()
    modelCount.value = Array.isArray(models) ? models.length : 0
    reachable.value = true
  } catch {
    reachable.value = false
    modelCount.value = 0
  } finally {
    latency.value = Date.now() - startedAt
    lastCheckedAt.value = formatNow()
    checking.value = false
  }
}

onMounted(() => {
  void check()
})
</script>

<style lang="less" scoped>
.system-value {
  color: var(--td-text-color-primary);
  font-size: var(--app-text-md);
  font-variant-numeric: tabular-nums;
}
</style>
