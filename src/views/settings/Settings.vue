<template>
  <SettingsModalShell
    :visible="visible"
    title="设置"
    :model-value="currentSection"
    @update:model-value="onSectionChange"
    @close="handleClose"
  >
    <!-- 左侧导航：自定义渲染，好让「后端未接入」的分区能显示禁用态 + 徽标 -->
    <template #nav>
      <template v-for="group in navGroups" :key="group.key">
        <div class="nav-group-title">{{ group.label }}</div>
        <div
          v-for="item in group.items"
          :key="item.key"
          :class="['nav-item', { active: currentSection === item.key, 'is-disabled': item.disabled }]"
          :aria-disabled="item.disabled ? 'true' : undefined"
          :title="item.disabled ? item.reason : undefined"
          @click="onNavClick(item)"
        >
          <t-icon :name="item.icon" class="nav-icon" />
          <span class="nav-label">{{ item.label }}</span>
          <span v-if="item.disabled" class="nav-badge nav-badge-disabled">未接入</span>
        </div>
      </template>
    </template>

    <!-- 右侧内容 -->
    <div class="settings-content-body">
      <component :is="sectionComponent" v-if="sectionComponent" :key="currentSection" />
      <NotConnectedSection v-else :item="currentNavItem" />
    </div>
  </SettingsModalShell>
</template>

<script setup lang="ts">
/**
 * 设置中心
 * ---------------------------------------------------------------
 * 1:1 复刻 WeKnora `views/settings/Settings.vue` 的结构：
 * 全屏模态 + 左侧分组导航 + 右侧分区内容，靠 `?section=` 定位分区。
 *
 * - **有后端支撑的分区**（general / defaults / assistant / mymemory / tenant / members /
 *   models / tools / roles / voice / ollama / vectorstore / parser / storage / sandbox /
 *   websearch / system / runtime-queues / platform-api-keys / system-audit-log）
 *   真实拉取后端数据展示。
 * - **后端没有能力的分区**（发布集成）保留在导航里，但为**禁用态**并标注「未接入」，
 *   点击只提示原因，不打开坏功能。
 * - **没有后端持久化接口的偏好**一律存 localStorage（`smartqa.settings.*`），
 *   界面上标注「本地保存」。
 */
import { computed, ref, watch, type Component } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { MessagePlugin } from 'tdesign-vue-next'
import SettingsModalShell from '@/components/settings/SettingsModalShell.vue'
import { useSidebarLayout } from '@/composables/useSidebarLayout'
import {
  DEFAULT_SETTINGS_SECTION,
  SETTINGS_NAV_GROUPS,
  findSettingsNavItem,
  type SettingsNavItem,
} from './settingsConfig'
import GeneralSettings from './sections/GeneralSettings.vue'
import DefaultSettings from './sections/DefaultSettings.vue'
import AssistantSettings from './sections/AssistantSettings.vue'
import MyMemorySettings from './sections/MyMemorySettings.vue'
import TenantSettings from './sections/TenantSettings.vue'
import MembersSettings from './sections/MembersSettings.vue'
import ModelsSettings from './sections/ModelsSettings.vue'
import ToolsSettings from './sections/ToolsSettings.vue'
import RolesSettings from './sections/RolesSettings.vue'
import VoiceSettings from './sections/VoiceSettings.vue'
import OllamaSettings from './sections/OllamaSettings.vue'
import VectorStoreSettings from './sections/VectorStoreSettings.vue'
import ParserSettings from './sections/ParserSettings.vue'
import StorageSettings from './sections/StorageSettings.vue'
import SandboxSettings from './sections/SandboxSettings.vue'
import WebSearchSettings from './sections/WebSearchSettings.vue'
import SystemInfoSection from './sections/SystemInfoSection.vue'
import RuntimeQueuesSettings from './sections/RuntimeQueuesSettings.vue'
import PlatformApiKeysSettings from './sections/PlatformApiKeysSettings.vue'
import AuditLogSettings from './sections/AuditLogSettings.vue'
import NotConnectedSection from './sections/NotConnectedSection.vue'

const route = useRoute()
const router = useRouter()
const { settingsVisible, settingsSection, closeSettings } = useSidebarLayout()

const navGroups = SETTINGS_NAV_GROUPS

/** 分区 → 内容组件（未列出的分区走「未接入」说明页） */
const SECTION_COMPONENTS: Record<string, Component> = {
  general: GeneralSettings,
  defaults: DefaultSettings,
  assistant: AssistantSettings,
  mymemory: MyMemorySettings,
  tenant: TenantSettings,
  members: MembersSettings,
  models: ModelsSettings,
  tools: ToolsSettings,
  roles: RolesSettings,
  voice: VoiceSettings,
  ollama: OllamaSettings,
  vectorstore: VectorStoreSettings,
  parser: ParserSettings,
  storage: StorageSettings,
  sandbox: SandboxSettings,
  websearch: WebSearchSettings,
  system: SystemInfoSection,
  'runtime-queues': RuntimeQueuesSettings,
  'platform-api-keys': PlatformApiKeysSettings,
  'system-audit-log': AuditLogSettings,
}

/**
 * 解析当前分区：URL query 优先，其次是显式 openSettings(section)，最后回落默认。
 *
 * 组件 setup 时就要算一次 —— 深链直接打开 `/platform/settings?section=models` 时，
 * `visible` 一上来就是 true，`watch` 不会触发（没有「变化」），只能靠初始化拿到。
 */
function resolveSection(): string {
  const fromQuery = typeof route.query.section === 'string' ? route.query.section : ''
  if (fromQuery && findSettingsNavItem(fromQuery)) return fromQuery
  const fromState = settingsSection.value
  if (fromState && findSettingsNavItem(fromState)) return fromState
  return DEFAULT_SETTINGS_SECTION
}

const currentSection = ref<string>(resolveSection())

/** 模态可见：显式打开，或路由停在 /platform/settings（深链进来） */
const visible = computed(() => settingsVisible.value || route.path === '/platform/settings')

const sectionComponent = computed<Component | null>(
  () => SECTION_COMPONENTS[currentSection.value] ?? null,
)

const currentNavItem = computed<SettingsNavItem | undefined>(
  () => findSettingsNavItem(currentSection.value),
)

/** 把分区写回 URL（replace，不堆历史记录） */
function syncSectionToUrl(section: string): void {
  if (!route.path.startsWith('/platform')) return
  if (route.query.section === section) return
  void router.replace({ path: route.path, query: { ...route.query, section } })
}

/** 导航点击 */
function onNavClick(item: SettingsNavItem): void {
  if (item.disabled) {
    MessagePlugin.info(`${item.label}：${item.reason ?? '后端未接入该能力。'}`)
    return
  }
  onSectionChange(item.key)
}

/** 分区切换 */
function onSectionChange(key: string): void {
  const item = findSettingsNavItem(key)
  if (!item || item.disabled) return
  currentSection.value = key
  settingsSection.value = key
  syncSectionToUrl(key)
}

/** 关闭 */
function handleClose(): void {
  closeSettings()

  if (route.path === '/platform/settings') {
    // 深链进来的：退回上一个平台页面
    const back = router.options.history.state.back
    if (typeof back === 'string' && back.startsWith('/platform')) {
      void router.back()
    } else {
      void router.replace('/platform/knowledge-bases')
    }
    return
  }

  // 普通页面打开的：把 ?section= 摘掉，保持地址栏干净
  if (route.query.section) {
    const query = { ...route.query }
    delete query.section
    void router.replace({ path: route.path, query })
  }
}

/* ---------------- 状态同步 ---------------- */

// 打开时按 URL / 显式指定解析分区（immediate：深链进来时 visible 一开始就是 true）
watch(
  visible,
  (isVisible) => {
    if (!isVisible) return
    currentSection.value = resolveSection()
    syncSectionToUrl(currentSection.value)
  },
  { immediate: true },
)

// URL 变化（前进 / 后退 / 外部改写）→ 跟随
watch(
  () => route.query.section,
  () => {
    if (!visible.value) return
    const resolved = resolveSection()
    if (resolved !== currentSection.value) currentSection.value = resolved
  },
)

// openSettings(section) 在模态已打开时被再次调用
watch(
  () => settingsSection.value,
  (value) => {
    if (!value || !visible.value) return
    if (typeof route.query.section === 'string' && route.query.section) return
    if (value !== currentSection.value) currentSection.value = value
  },
)
</script>

<style lang="less" src="./settings-sections.less"></style>

<style lang="less" scoped>
.settings-content-body {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

/* 禁用态：后端未接入的分区 */
.nav-item.is-disabled {
  color: var(--td-text-color-placeholder);
  cursor: not-allowed;

  .nav-icon {
    color: var(--td-text-color-disabled);
  }

  &:hover {
    background-color: transparent;
    color: var(--td-text-color-placeholder);
  }
}

.nav-badge-disabled {
  background: transparent;
  color: var(--td-text-color-disabled);
  border: 1px solid var(--td-component-stroke);
  font-size: var(--app-text-2xs);
  line-height: 14px;
  padding: 0 4px;
}
</style>
