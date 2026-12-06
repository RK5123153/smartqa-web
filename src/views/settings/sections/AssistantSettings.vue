<template>
  <div class="settings-section">
    <div class="section-header">
      <div class="section-header__top">
        <div>
          <h2>助手偏好</h2>
          <p class="section-description">
            来自 <code>GET /api/v13/settings/assistant</code>，保存走
            <code>POST /api/v13/settings/assistant/update</code>。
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
        <!-- 显示名 -->
        <div class="setting-row">
          <div class="setting-info">
            <label for="assistant-display-name">助手显示名</label>
            <p class="desc">
              对话界面里助手的称呼。
              <strong>后端要求非空</strong>—— 清空后保存会被拒绝（<code>10001</code>），
              想换回默认名请填一个具体的名字。
            </p>
          </div>
          <div class="setting-control">
            <t-input
              id="assistant-display-name"
              v-model="form.displayName"
              class="assistant-name-input"
              placeholder="例如：智能助手"
              :maxlength="60"
              clearable
              @enter="save"
            />
          </div>
        </div>

        <!-- 权限上限 -->
        <div class="setting-row">
          <div class="setting-info">
            <label>权限上限</label>
            <p class="desc">
              助手最多能做到哪一步。后端只接受
              <code>read_only</code> / <code>confirm</code> / <code>auto_write</code> 三档。
            </p>
          </div>
          <div class="setting-control">
            <t-radio-group
              v-model="form.maxAccessLevel"
              variant="default-filled"
              aria-label="权限上限"
            >
              <t-radio-button
                v-for="level in ASSISTANT_ACCESS_LEVELS"
                :key="level.value"
                :value="level.value"
              >
                {{ level.label }}
              </t-radio-button>
            </t-radio-group>
          </div>
        </div>

        <!-- 当前档位说明 -->
        <div class="setting-row">
          <div class="setting-info">
            <label>当前档位含义</label>
            <p class="desc">{{ currentLevelDesc }}</p>
          </div>
          <div class="setting-control">
            <t-tag theme="default" variant="light" size="small">
              {{ form.maxAccessLevel || '未知' }}
            </t-tag>
          </div>
        </div>
      </div>

      <div class="assistant-actions">
        <t-button theme="primary" :loading="saving" :disabled="!dirty" @click="save">
          保存
        </t-button>
        <t-button variant="outline" :disabled="!dirty || saving" @click="reset"> 还原 </t-button>
        <span v-if="dirty" class="assistant-actions__hint">有未保存的修改</span>
      </div>
    </t-loading>
  </div>
</template>

<script setup lang="ts">
/**
 * 助手偏好 —— `GET /v13/settings/assistant` + `POST /v13/settings/assistant/update`
 * ---------------------------------------------------------------
 * ⚠️ 后端入参 `displayName` 带 `@NotBlank`：**空串会被 `10001` 挡回来**。
 *    出参注释写着「空串 = 用默认名」，但校验不答应 —— 以实测为准，前端不做「清空」。
 * ⚠️ `maxAccessLevel` 有 `@Pattern`，只有 `read_only` / `confirm` / `auto_write` 三档。
 */
import { computed, onMounted, reactive, ref } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import { getAssistantSettings, updateAssistantSettings } from '@/api/systemSettings'
import {
  ASSISTANT_ACCESS_LEVELS,
  type AssistantAccessLevel,
  type AssistantSettings,
} from '@/types/systemSettings'

const loading = ref(false)
const saving = ref(false)
const error = ref('')

/** 表单（可编辑副本） */
const form = reactive<{ displayName: string; maxAccessLevel: AssistantAccessLevel }>({
  displayName: '',
  maxAccessLevel: 'confirm',
})

/** 后端最后一次返回的快照 —— 用来判断 dirty 和「还原」 */
const snapshot = ref<AssistantSettings | null>(null)

const dirty = computed(() => {
  const base = snapshot.value
  if (!base) return false
  return form.displayName !== base.displayName || form.maxAccessLevel !== base.maxAccessLevel
})

const currentLevelDesc = computed(
  () =>
    ASSISTANT_ACCESS_LEVELS.find((item) => item.value === form.maxAccessLevel)?.desc ??
    '后端返回了前端不认识的档位，请刷新后重试。',
)

/** 把后端返回值灌进表单（后端可能给出前端不认识的值，原样保留） */
function applyToForm(data: AssistantSettings): void {
  form.displayName = data.displayName ?? ''
  form.maxAccessLevel = (data.maxAccessLevel || 'confirm') as AssistantAccessLevel
  snapshot.value = { displayName: form.displayName, maxAccessLevel: form.maxAccessLevel }
}

async function reload(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    applyToForm(await getAssistantSettings())
  } catch (err) {
    error.value = err instanceof Error ? err.message : '助手偏好加载失败'
  } finally {
    loading.value = false
  }
}

/** 还原成后端最后一次返回的值（不是「清空」） */
function reset(): void {
  if (snapshot.value) applyToForm(snapshot.value)
}

async function save(): Promise<void> {
  const displayName = form.displayName.trim()
  if (!displayName) {
    MessagePlugin.warning('助手显示名不能为空')
    return
  }
  saving.value = true
  error.value = ''
  try {
    applyToForm(
      await updateAssistantSettings({ displayName, maxAccessLevel: form.maxAccessLevel }),
    )
    MessagePlugin.success('助手偏好已保存')
  } catch (err) {
    // ApiError.message 是后端的中文原文，可直接展示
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
.assistant-name-input {
  width: 260px;
}

.assistant-actions {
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
