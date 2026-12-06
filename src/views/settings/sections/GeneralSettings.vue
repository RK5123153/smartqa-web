<template>
  <div class="settings-section">
    <div class="section-header">
      <h2>常规设置</h2>
      <p class="section-description">
        外观与语言偏好。偏好保存在浏览器本地（localStorage），不会上传到后端。
      </p>
    </div>

    <div class="settings-group">
      <!-- 主题 -->
      <div class="setting-row">
        <div class="setting-info">
          <label>主题</label>
          <p class="desc">浅色 / 深色 / 跟随系统。切换后立即生效，并记住你的选择。</p>
        </div>
        <div class="setting-control">
          <t-radio-group
            :value="themeMode"
            variant="default-filled"
            aria-label="主题"
            @change="onThemeChange"
          >
            <t-radio-button value="light">浅色</t-radio-button>
            <t-radio-button value="dark">深色</t-radio-button>
            <t-radio-button value="system">跟随系统</t-radio-button>
          </t-radio-group>
          <span class="local-badge">本地保存</span>
        </div>
      </div>

      <!-- 语言 -->
      <div class="setting-row">
        <div class="setting-info">
          <label>界面语言</label>
          <p class="desc">
            当前前后端文案均为简体中文，暂未提供多语言包，切换入口尚未开放。
          </p>
        </div>
        <div class="setting-control">
          <t-select
            :value="language"
            class="general-language-select"
            disabled
            placeholder="简体中文"
          >
            <t-option value="zh-CN" label="简体中文" />
          </t-select>
          <span class="local-badge">后端未接入多语言</span>
        </div>
      </div>

      <!-- 当前生效主题 -->
      <div class="setting-row">
        <div class="setting-info">
          <label>当前生效主题</label>
          <p class="desc">
            选择「跟随系统」时，这里显示的是浏览器/操作系统当前实际生效的深浅色。
          </p>
        </div>
        <div class="setting-control">
          <t-tag :theme="effectiveTheme === 'dark' ? 'default' : 'default'" variant="light" size="small">
            <template #icon>
              <t-icon :name="effectiveTheme === 'dark' ? 'moon' : 'sunny'" />
            </template>
            {{ effectiveTheme === 'dark' ? '深色' : '浅色' }}
          </t-tag>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 常规设置 —— 主题 / 语言
 * ---------------------------------------------------------------
 * 主题直接接 `useTheme()`（三态 light | dark | system，写 localStorage `smartqa.theme`）。
 * 语言当前只有简体中文，后端没有多语言能力，入口置灰并说明原因。
 */
import { computed } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import { useTheme, type ThemeMode } from '@/composables/useTheme'
import { readPref, SETTINGS_PREFS } from '../prefs'

const { themeMode, effectiveTheme, setTheme } = useTheme()

const language = computed(() => readPref<string>(SETTINGS_PREFS.language, 'zh-CN'))

function onThemeChange(value: unknown): void {
  const mode = value as ThemeMode
  if (!setTheme(mode)) {
    MessagePlugin.error('主题切换失败')
    return
  }
}
</script>

<style lang="less" scoped>
.general-language-select {
  width: 200px;
}
</style>
