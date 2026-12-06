<template>
  <div class="settings-section">
    <div class="section-header">
      <div class="section-header__top">
        <div>
          <h2>我的记忆</h2>
          <p class="section-description">
            来自 <code>GET /api/v13/settings/memory</code>。
            <strong>本期只有配置，没有记忆条目的增删改查</strong>——
            <code>itemCount</code> 后端恒为 0。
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
      <div class="settings-group">
        <!-- 总开关 -->
        <div class="setting-row">
          <div class="setting-info">
            <label>启用记忆</label>
            <p class="desc">
              你的个人开关，走 <code>POST /v13/settings/memory/enabled</code>
              （增量合并，不会动其他配置）。
            </p>
          </div>
          <div class="setting-control">
            <t-switch :value="settings.userEnabled" :loading="toggling" @change="onToggle" />
            <t-tag :theme="settings.userEnabled ? 'success' : 'default'" variant="light" size="small">
              {{ settings.userEnabled ? '已开启' : '已关闭' }}
            </t-tag>
          </div>
        </div>

        <!-- 工作区级开关（只读） -->
        <div class="setting-row">
          <div class="setting-info">
            <label>工作区级开关</label>
            <p class="desc">
              由管理员在系统级配置里控制，<strong>前端只读</strong>。
              只有「工作区」和「个人」同时开启，记忆才真正生效。
            </p>
          </div>
          <div class="setting-control">
            <t-tag
              :theme="settings.workspaceEnabled ? 'success' : 'warning'"
              variant="light"
              size="small"
            >
              {{ settings.workspaceEnabled ? '已开启' : '已关闭' }}
            </t-tag>
          </div>
        </div>

        <!-- 实际生效 -->
        <div class="setting-row">
          <div class="setting-info">
            <label>实际生效状态</label>
            <p class="desc">
              后端算好的合成结果（工作区开关 ∧ 个人开关）。<strong>这里为「未生效」时，
              下面所有配置都不会起作用。</strong>
            </p>
          </div>
          <div class="setting-control">
            <t-tag :theme="settings.effective ? 'success' : 'warning'" variant="light" size="small">
              {{ settings.effective ? '已生效' : '未生效' }}
            </t-tag>
          </div>
        </div>

        <!-- 写入模式 -->
        <div class="setting-row">
          <div class="setting-info">
            <label>写入模式</label>
            <p class="desc">
              记忆什么时候被写进去。
              <strong>后端不校验这个字段</strong>（传什么都会落库），合法值由前端保证。
            </p>
          </div>
          <div class="setting-control">
            <t-radio-group
              v-model="form.writeMode"
              variant="default-filled"
              aria-label="写入模式"
            >
              <t-radio-button
                v-for="mode in MEMORY_WRITE_MODES"
                :key="mode.value"
                :value="mode.value"
              >
                {{ mode.label }}
              </t-radio-button>
            </t-radio-group>
          </div>
        </div>

        <!-- 最大条数 -->
        <div class="setting-row">
          <div class="setting-info">
            <label for="memory-max-items">最大条数</label>
            <p class="desc">记忆最多保留多少条，超出后按后端策略淘汰。留空则沿用后端默认值 100。</p>
          </div>
          <div class="setting-control">
            <t-input-number
              id="memory-max-items"
              v-model="form.maxItems"
              class="memory-max-input"
              :min="1"
              :max="10000"
              :step="10"
              placeholder="100"
            />
          </div>
        </div>

        <!-- 已产生条目（只读） -->
        <div class="setting-row">
          <div class="setting-info">
            <label>已产生的记忆条目</label>
            <p class="desc">
              <strong>本期没有记忆条目表，后端恒返回 0</strong>——条目的浏览与删除不在本轮范围内。
            </p>
          </div>
          <div class="setting-control">
            <t-tag theme="default" variant="light" size="small">{{ settings.itemCount }} 条</t-tag>
          </div>
        </div>
      </div>

      <div class="memory-actions">
        <t-button theme="primary" :loading="saving" :disabled="!dirty" @click="save">
          保存配置
        </t-button>
        <t-button variant="outline" :disabled="!dirty || saving" @click="reset"> 还原 </t-button>
        <span v-if="dirty" class="memory-actions__hint">有未保存的修改</span>
      </div>
    </t-loading>
  </div>
</template>

<script setup lang="ts">
/**
 * 我的记忆 —— 配置部分（**条目 CRUD 本期不做**）
 * ---------------------------------------------------------------
 * 端点：`GET /v13/settings/memory`（读运行态 6 字段）、
 *      `POST /v13/settings/memory/update`（保存配置）、
 *      `POST /v13/settings/memory/enabled`（总开关）。
 *
 * 🔴 **两个写接口语义不一样，别混**：
 *   - `/memory/enabled` 是**增量合并**（先读现有配置再改 enabled）—— 开关走这个，安全；
 *   - `/memory/update` 是**整体覆盖**（后端直接 new Map 再 put 全部字段）——
 *     **没传的字段会被写成 null**。所以保存前必须先用 `getMemoryRawConfig()`
 *     把「读不到的高级字段」读出来，再原样回传，否则会静默丢配置。
 *
 * ⚠️ `GET /v13/settings/memory` 只回 6 个运行态字段（workspaceEnabled / userEnabled /
 *    effective / writeMode / itemCount / maxItems）—— 抽取模型、延迟、阈值这些
 *    高级字段**没有读接口**，所以这里不暴露它们的编辑入口（否则用户会以为自己在改一个
 *    实际上读不回来的值）。
 */
import { computed, onMounted, reactive, ref } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import {
  getMemoryRawConfig,
  getMemorySettings,
  setMemoryEnabled,
  updateMemorySettings,
} from '@/api/systemSettings'
import {
  MEMORY_WRITE_MODES,
  type MemoryRawConfig,
  type MemorySettings,
  type MemoryWriteMode,
} from '@/types/systemSettings'

/** 后端没数据时的占位（只在请求失败前短暂存在，不会当假数据展示） */
const settings = ref<MemorySettings>({
  workspaceEnabled: false,
  userEnabled: false,
  effective: false,
  writeMode: 'explicit_only',
  itemCount: 0,
  maxItems: 100,
})

/** 保存时必须原样回传的高级字段（整体覆盖语义，丢了就找不回） */
const rawConfig = ref<MemoryRawConfig>({})

const loading = ref(false)
const saving = ref(false)
const toggling = ref(false)
const error = ref('')

/** 表单（可编辑副本） */
const form = reactive<{ writeMode: MemoryWriteMode; maxItems: number | undefined }>({
  writeMode: 'explicit_only',
  maxItems: 100,
})

const dirty = computed(
  () =>
    form.writeMode !== settings.value.writeMode || form.maxItems !== settings.value.maxItems,
)

/** 把后端返回值灌进表单 */
function applyToForm(data: MemorySettings): void {
  settings.value = data
  form.writeMode = (data.writeMode || 'explicit_only') as MemoryWriteMode
  form.maxItems = data.maxItems ?? 100
}

async function reload(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    // 并行拉运行态 + 原始配置：后者用来在保存时保住高级字段
    const [runtime, raw] = await Promise.all([getMemorySettings(), getMemoryRawConfig()])
    rawConfig.value = raw
    applyToForm(runtime)
  } catch (err) {
    error.value = err instanceof Error ? err.message : '记忆设置加载失败'
  } finally {
    loading.value = false
  }
}

/** 还原成后端最后一次返回的值 */
function reset(): void {
  applyToForm(settings.value)
}

/** 总开关 —— 走增量合并接口，不会动其他配置 */
async function onToggle(value: unknown): Promise<void> {
  const enabled = value === true
  toggling.value = true
  error.value = ''
  try {
    applyToForm(await setMemoryEnabled(enabled))
    MessagePlugin.success(enabled ? '记忆已开启' : '记忆已关闭')
  } catch (err) {
    error.value = err instanceof Error ? err.message : '切换失败'
  } finally {
    toggling.value = false
  }
}

/** 保存配置 —— 必须带上原始高级字段，否则整体覆盖会把它们抹成 null */
async function save(): Promise<void> {
  saving.value = true
  error.value = ''
  try {
    const next = await updateMemorySettings({
      // 先铺原始配置，再覆盖用户能改的三个字段
      ...rawConfig.value,
      enabled: settings.value.userEnabled,
      writeMode: form.writeMode,
      maxItems: form.maxItems ?? null,
    })
    // 保存后重新读一次原始配置，保证下次保存的基线是最新的
    rawConfig.value = await getMemoryRawConfig()
    applyToForm(next)
    MessagePlugin.success('记忆配置已保存')
  } catch (err) {
    error.value = err instanceof Error ? err.message : '保存失败'
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  void reload()
})
</script>

<style lang="less" scoped>
.memory-max-input {
  width: 200px;
}

.memory-actions {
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
