<template>
  <div class="settings-section">
    <div class="section-header">
      <div class="section-header__top">
        <div>
          <h2>语音音色</h2>
          <p class="section-description">
            来自 <code>GET /api/v11/ai/voices</code> 的实时清单，只读。
          </p>
        </div>
        <t-button variant="outline" size="small" :loading="loading" @click="reload">
          <template #icon><t-icon name="refresh" size="16px" /></template>
          刷新
        </t-button>
      </div>
    </div>

    <div class="settings-group">
      <div class="setting-row">
        <div class="setting-info">
          <label>朗读方式</label>
          <p class="desc">
            朗读默认走浏览器内置 TTS（<code>speechSynthesis</code>），音色由浏览器提供；
            后端的语音合成接口 <code>POST /api/v2/ai/speech</code> 当前未启用（返回 501），
            试听时会自动回退到浏览器 TTS。
          </p>
        </div>
        <div class="setting-control">
          <span class="local-badge">浏览器内置 TTS</span>
        </div>
      </div>

      <div class="setting-row">
        <div class="setting-info">
          <label>试听文本</label>
          <p class="desc">点「试听」时朗读的内容，保存到浏览器本地。</p>
        </div>
        <div class="setting-control">
          <t-input
            :value="speechText"
            class="voice-text-input"
            placeholder="输入要朗读的文本"
            @change="onSpeechTextChange"
          />
          <span class="local-badge">本地保存</span>
        </div>
      </div>
    </div>

    <div v-if="error" class="section-error">
      <t-alert theme="error" :message="error" />
    </div>

    <t-loading :loading="loading" size="small">
      <div v-if="voices.length === 0 && !error" class="section-empty">
        <EmptyState
          compact
          icon="sound"
          title="后端未返回任何音色"
          description="请确认 smartqa-service 网关已启动。"
        />
      </div>

      <div v-else class="resource-list">
        <div v-for="voice in voices" :key="voice.id" class="resource-row">
          <div class="resource-row__main">
            <div class="resource-row__title">
              <span>{{ voice.name }}</span>
              <t-tag v-if="voice.id === selectedVoiceId" theme="success" variant="light" size="small">
                最近试听
              </t-tag>
            </div>
            <p class="resource-row__desc">{{ voice.desc || '暂无说明' }}</p>
          </div>
          <div class="resource-row__meta">{{ voice.id }}</div>
          <div class="resource-row__actions">
            <t-button
              variant="outline"
              theme="default"
              size="small"
              :loading="previewingId === voice.id"
              @click="preview(voice)"
            >
              <template #icon><t-icon name="sound" size="16px" /></template>
              试听
            </t-button>
          </div>
        </div>
      </div>
    </t-loading>
  </div>
</template>

<script setup lang="ts">
/**
 * 音色清单 —— `GET /api/v11/ai/voices`（**裸数组**，无信封）
 * ---------------------------------------------------------------
 * 后端 TTS 未启用时 `POST /api/v2/ai/speech` 返回 501，
 * 这时退回浏览器内置 `speechSynthesis` 朗读，并提示用户。
 */
import { onMounted, ref } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import EmptyState from '@/components/EmptyState.vue'
import { getVoiceList, textToSpeech } from '@/api/media'
import type { VoiceInfo } from '@/types/api'
import { readPref, SETTINGS_PREFS, writePref } from '../prefs'

const voices = ref<VoiceInfo[]>([])
const loading = ref(false)
const error = ref('')
const previewingId = ref('')

const speechText = ref(readPref<string>(SETTINGS_PREFS.speechText, '你好，这是智能问答平台的语音试听。'))
const selectedVoiceId = ref(readPref<string>(SETTINGS_PREFS.voiceId, ''))

async function reload(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const list = await getVoiceList()
    voices.value = Array.isArray(list) ? list : []
  } catch (err) {
    voices.value = []
    error.value = err instanceof Error ? err.message : '音色清单加载失败'
  } finally {
    loading.value = false
  }
}

function onSpeechTextChange(value: string | number): void {
  const next = String(value ?? '')
  speechText.value = next
  writePref(SETTINGS_PREFS.speechText, next)
}

/** 浏览器内置 TTS 兜底朗读 */
function speakWithBrowser(text: string): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false
  try {
    const synth = window.speechSynthesis
    synth.cancel()
    const utter = new SpeechSynthesisUtterance(text)
    utter.lang = 'zh-CN'
    synth.speak(utter)
    return true
  } catch {
    return false
  }
}

async function preview(voice: VoiceInfo): Promise<void> {
  const text = speechText.value.trim() || '你好，这是智能问答平台的语音试听。'
  previewingId.value = voice.id
  selectedVoiceId.value = voice.id
  writePref(SETTINGS_PREFS.voiceId, voice.id)

  try {
    const blob = await textToSpeech({ text, voice: voice.id })
    const url = URL.createObjectURL(blob)
    const audio = new Audio(url)
    audio.addEventListener('ended', () => URL.revokeObjectURL(url))
    await audio.play()
  } catch {
    // 后端 TTS 未启用（501）→ 退回浏览器内置 TTS
    if (speakWithBrowser(text)) {
      MessagePlugin.info('后端语音合成未启用，已改用浏览器内置 TTS 朗读。')
    } else {
      MessagePlugin.error('当前环境不支持语音朗读。')
    }
  } finally {
    previewingId.value = ''
  }
}

onMounted(() => {
  void reload()
})
</script>

<style lang="less" scoped>
.voice-text-input {
  width: 320px;
}
</style>
