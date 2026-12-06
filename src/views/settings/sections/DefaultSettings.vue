<template>
  <div class="settings-section">
    <div class="section-header">
      <h2>默认对话设置</h2>
      <p class="section-description">
        新建对话时使用的默认模型、联网搜索与工具。
        后端没有系统设置持久化接口，这些偏好保存在浏览器本地（localStorage）。
      </p>
    </div>

    <div class="settings-group">
      <!-- 默认模型 -->
      <div class="setting-row">
        <div class="setting-info">
          <label>默认模型</label>
          <p class="desc">
            对话时预选的模型。清单来自 <code>GET /api/v13/models</code>。
          </p>
        </div>
        <div class="setting-control">
          <t-select
            :value="currentModelCode"
            class="default-model-select"
            placeholder="选择模型"
            :loading="modelsLoading"
            @change="onModelChange"
          >
            <t-option
              v-for="model in models"
              :key="model.code"
              :value="model.code"
              :label="model.name"
            >
              <span class="default-model-option">
                {{ model.name }}
                <span class="default-model-option__provider">{{ model.provider }}</span>
              </span>
            </t-option>
          </t-select>
          <span class="local-badge">本地保存</span>
        </div>
      </div>

      <!-- 联网搜索 -->
      <div class="setting-row">
        <div class="setting-info">
          <label>联网搜索</label>
          <p class="desc">
            允许模型在回答时调用联网搜索。只有标注「支持联网搜索」的模型才可用。
          </p>
        </div>
        <div class="setting-control">
          <t-switch
            :value="webSearchEnabled"
            :disabled="!webSearchAvailable"
            @change="onWebSearchChange"
          />
          <span v-if="!webSearchAvailable" class="local-badge">当前模型不支持联网搜索</span>
          <span v-else class="local-badge">本地保存</span>
        </div>
      </div>

      <!-- 工具 -->
      <div class="setting-row">
        <div class="setting-info">
          <label>启用工具</label>
          <p class="desc">
            勾选后随请求传给后端（<code>?tools=</code>）。清单来自
            <code>GET /api/v2/ai/tools</code>，不可用的工具无法勾选。
          </p>
        </div>
        <div class="setting-control default-tools-control">
          <div v-if="tools.length === 0" class="default-tools-empty">
            {{ toolsLoading ? '加载中…' : '后端未返回可用工具' }}
          </div>
          <t-checkbox-group
            v-else
            :value="selectedTools"
            class="default-tools"
            @change="onToolsChange"
          >
            <t-checkbox
              v-for="tool in tools"
              :key="tool.name"
              :value="tool.name"
              :disabled="!tool.available"
            >
              {{ tool.label || tool.name }}
            </t-checkbox>
          </t-checkbox-group>
          <span class="local-badge">本地保存</span>
        </div>
      </div>

      <!-- 采样温度 -->
      <div class="setting-row">
        <div class="setting-info">
          <label>采样温度</label>
          <p class="desc">数值越高回答越发散，数值越低越稳定。范围 0 ~ 2。</p>
        </div>
        <div class="setting-control default-slider-control">
          <t-slider
            :value="temperature"
            class="default-slider"
            :min="0"
            :max="2"
            :step="0.1"
            :marks="{ 0: '0', 1: '1', 2: '2' }"
            @change="onTemperatureChange"
          />
          <span class="default-slider-value">{{ temperature.toFixed(1) }}</span>
          <span class="local-badge">本地保存</span>
        </div>
      </div>

      <!-- 检索 TopK -->
      <div class="setting-row">
        <div class="setting-info">
          <label>检索片段数（TopK）</label>
          <p class="desc">知识库检索时取回的相关片段数量，范围 1 ~ 20。</p>
        </div>
        <div class="setting-control default-slider-control">
          <t-slider
            :value="topK"
            class="default-slider"
            :min="1"
            :max="20"
            :step="1"
            :marks="{ 1: '1', 10: '10', 20: '20' }"
            @change="onTopKChange"
          />
          <span class="default-slider-value">{{ topK }}</span>
          <span class="local-badge">本地保存</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 默认对话设置
 * ---------------------------------------------------------------
 * 数据源：
 *   - 模型清单 `GET /api/v13/models`（models store，5 分钟 TTL）
 *   - 工具清单 `GET /api/v2/ai/tools`（裸数组）
 * 持久化：settings store → localStorage `smartqa.settings`（apistate 的命名空间）。
 */
import { computed, onMounted, ref } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import { useModelsStore } from '@/stores/models'
import { useSettingsStore } from '@/stores/settings'
import { getToolList } from '@/api/catalog'
import type { ToolInfo } from '@/types/api'

const settingsStore = useSettingsStore()
const modelsStore = useModelsStore()

const tools = ref<ToolInfo[]>([])
const toolsLoading = ref(false)

const models = computed(() => modelsStore.models)
const modelsLoading = computed(() => modelsStore.loading)

const currentModelCode = computed(() => settingsStore.currentModelCode())
const webSearchEnabled = computed(() => settingsStore.isWebSearchEnabled())
const selectedTools = computed(() => settingsStore.selectedTools())
const temperature = computed(() => settingsStore.settings.temperature)
const topK = computed(() => settingsStore.settings.topK)

/** 当前模型是否支持联网搜索 */
const webSearchAvailable = computed(() => {
  const code = currentModelCode.value
  if (!code) return true
  const hit = models.value.find((m) => m.code === code)
  return hit ? hit.webSearch : true
})

async function loadTools(): Promise<void> {
  toolsLoading.value = true
  try {
    const list = await getToolList()
    tools.value = Array.isArray(list) ? list : []
  } catch {
    tools.value = []
  } finally {
    toolsLoading.value = false
  }
}

function onModelChange(value: unknown): void {
  settingsStore.setCurrentModel(String(value ?? ''))
}

function onWebSearchChange(value: unknown): void {
  settingsStore.toggleWebSearch(value === true)
}

function onToolsChange(value: Array<string | number | boolean>): void {
  settingsStore.setTools(value.map((v) => String(v)))
}

function onTemperatureChange(value: number | number[]): void {
  const next = Array.isArray(value) ? value[0] : value
  if (typeof next !== 'number') return
  settingsStore.setTemperature(next)
}

function onTopKChange(value: number | number[]): void {
  const next = Array.isArray(value) ? value[0] : value
  if (typeof next !== 'number') return
  settingsStore.setTopK(next)
}

function resetAll(): void {
  settingsStore.resetSettings()
  MessagePlugin.success('已恢复默认设置')
}

onMounted(() => {
  void modelsStore.loadModels().catch(() => undefined)
  void loadTools()
})

// 暴露给父级的「恢复默认」入口（底栏按钮）
defineExpose({ resetAll })
</script>

<style lang="less" scoped>
.default-model-select {
  width: 300px;
}

.default-model-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);

  &__provider {
    color: var(--td-text-color-placeholder);
    font-size: var(--app-text-sm);
  }
}

.default-tools-control {
  flex-direction: column;
  align-items: flex-end;
  gap: var(--app-space-2);
}

.default-tools {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--app-space-2) var(--app-space-4);
  max-width: 560px;
}

.default-tools-empty {
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-md);
}

.default-slider-control {
  min-width: 320px;
}

.default-slider {
  width: 240px;
}

.default-slider-value {
  min-width: 32px;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-md);
  font-variant-numeric: tabular-nums;
  text-align: right;
}
</style>
