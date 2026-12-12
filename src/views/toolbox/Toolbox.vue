<template>
  <main class="toolbox-page">
    <!-- 页头标题行 -->
    <header class="toolbox-header">
      <div class="toolbox-title-row">
        <h2>
          <t-icon name="tools" size="24px" />
          <span>工具箱</span>
        </h2>
        <div class="toolbox-header-actions">
          <t-button variant="outline" size="small" :loading="badgeLoading" @click="refreshBadges">
            <template #icon><t-icon name="refresh" size="16px" /></template>
            刷新角标
          </t-button>
        </div>
      </div>
      <p class="toolbox-subtitle">
        管理技能（Skill）、MCP 服务、工具目录、模型与本地浏览器连接等扩展能力。
      </p>
    </header>

    <!-- 工具条：4 个 tab，角标分别接 技能目录 / MCP 列表 / 模型清单 / 浏览器状态 -->
    <div class="toolbox-toolbar">
      <div class="toolbox-tabs" role="tablist">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          role="tab"
          class="toolbox-tab"
          :class="{ 'is-active': activeTab === tab.key }"
          :aria-selected="activeTab === tab.key"
          @click="activeTab = tab.key"
        >
          <t-icon :name="tab.icon" size="16px" />
          <span>{{ tab.label }}</span>
          <span
            class="toolbox-tab__badge"
            :class="{ 'is-warning': tab.badgeTone === 'warning' }"
            :title="tab.badgeTitle"
          >
            {{ tab.badge }}
          </span>
        </button>
      </div>
    </div>

    <!-- 面板区 -->
    <div class="toolbox-main">
      <t-alert v-if="badgeError" theme="warning" :message="badgeError" class="toolbox-alert" />

      <SkillsPanel v-if="activeTab === 'skills'" @changed="refreshBadges" />
      <McpServicesPanel v-else-if="activeTab === 'mcp'" @changed="refreshBadges" />
      <ModelsPanel v-else-if="activeTab === 'models'" @changed="refreshBadges" />
      <ToolsModelsPanel v-else />
    </div>
  </main>
</template>

<script setup lang="ts">
/**
 * 工具箱
 * ---------------------------------------------------------------
 * 版式沿用占位页的骨架（页头标题行 + 工具条 + 面板区），
 * 但 4 个 tab 现在各自渲染**真实面板**，角标计数接后端：
 *
 * | tab | 角标来源 | 端点 |
 * |---|---|---|
 * | 技能 | 技能目录条数 | `POST /v1/skills/catalog/list` |
 * | MCP 服务 | MCP 服务条数 | `POST /v1/mcp-services/list` |
 * | 模型 | 模型清单条数（管理口径） | `GET /v1/models?scope=manage` |
 * | 工具与模型 | 浏览器是否连上 | `GET /v1/browsers/status` |
 *
 * ⚠️ **边界**：本页面只覆盖 `/v1/skills/**`、`/v1/mcp-services/**`、`/v1/tools/**`、
 * `/v1/browsers/status` 与 `/v1/models/**`。
 * `/v1/engines/**`（Ollama / 向量库 / 解析引擎 / 存储后端 / 沙箱 / 联网搜索）
 * 归设置中心的引擎分区，不在这里。
 *
 * ⚠️ 面板自己有各自的数据加载；这里只负责**角标**，
 * 面板增删改后 emit `changed` → 这里重新拉一次角标。
 */
import { computed, onMounted, ref } from 'vue'
import McpServicesPanel from './panels/McpServicesPanel.vue'
import ModelsPanel from './panels/ModelsPanel.vue'
import SkillsPanel from './panels/SkillsPanel.vue'
import ToolsModelsPanel from './panels/ToolsModelsPanel.vue'
import { getModelListByScope } from '@/api/catalog'
import { getBrowserStatus, listMcpServices, listSkillCatalog } from '@/api/toolbox'

/** tab key */
type ToolboxTabKey = 'skills' | 'mcp' | 'models' | 'tools'

const activeTab = ref<ToolboxTabKey>('skills')

/* ==================================================================
 * 角标
 * ================================================================== */

const skillCatalogCount = ref(0)
const mcpServiceCount = ref(0)
const modelCount = ref(0)
const browserConnected = ref(false)
const badgeLoading = ref(false)
const badgeError = ref('')

/** 拉四个角标来源 —— 任何一个挂了都不影响另外三个 */
async function refreshBadges(): Promise<void> {
  badgeLoading.value = true
  badgeError.value = ''
  const failures: string[] = []
  const [skills, mcp, models, browser] = await Promise.allSettled([
    listSkillCatalog(),
    listMcpServices(),
    // ⚠️ 管理口径（含未配 key 的行）—— 和「模型」面板用同一个作用域，角标才对得上
    getModelListByScope('manage'),
    getBrowserStatus(),
  ])

  if (skills.status === 'fulfilled') {
    skillCatalogCount.value = Array.isArray(skills.value) ? skills.value.length : 0
  } else {
    failures.push('技能目录')
  }

  if (mcp.status === 'fulfilled') {
    mcpServiceCount.value = Array.isArray(mcp.value) ? mcp.value.length : 0
  } else {
    failures.push('MCP 列表')
  }

  if (models.status === 'fulfilled') {
    modelCount.value = Array.isArray(models.value) ? models.value.length : 0
  } else {
    failures.push('模型清单')
  }

  if (browser.status === 'fulfilled') {
    browserConnected.value = browser.value?.connected === true
  } else {
    failures.push('浏览器状态')
  }

  if (failures.length > 0) {
    badgeError.value = `角标刷新失败：${failures.join('、')}（面板里可以看到具体原因）`
  }
  badgeLoading.value = false
}

/** tab 定义 —— 角标文案 / 语气都从真实数据算出来 */
const tabs = computed<
  Array<{ key: ToolboxTabKey; label: string; icon: string; badge: string; badgeTone: 'normal' | 'warning'; badgeTitle: string }>
>(() => [
  {
    key: 'skills',
    label: '技能',
    icon: 'app',
    badge: String(skillCatalogCount.value),
    badgeTone: 'normal',
    badgeTitle: `技能目录里有 ${skillCatalogCount.value} 个技能包`,
  },
  {
    key: 'mcp',
    label: 'MCP 服务',
    icon: 'server',
    badge: String(mcpServiceCount.value),
    badgeTone: 'normal',
    badgeTitle: `已配置 ${mcpServiceCount.value} 个 MCP 服务`,
  },
  {
    key: 'models',
    label: '模型',
    icon: 'cpu',
    badge: String(modelCount.value),
    badgeTone: 'normal',
    badgeTitle: `清单里有 ${modelCount.value} 个模型`,
  },
  {
    key: 'tools',
    label: '工具与模型',
    icon: 'control-platform',
    badge: browserConnected.value ? '已连接' : '未连接',
    badgeTone: browserConnected.value ? 'normal' : 'warning',
    badgeTitle: browserConnected.value ? '浏览器已连接' : '浏览器未连接',
  },
])

onMounted(() => {
  void refreshBadges()
})
</script>

<style lang="less" scoped>
.toolbox-page {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: var(--app-space-5) var(--app-space-8) 0;
  background: var(--td-bg-color-page);
  color: var(--td-text-color-primary);
}

.toolbox-header {
  flex-shrink: 0;
  margin-bottom: var(--app-space-3);
}

.toolbox-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-4);

  h2 {
    display: flex;
    align-items: center;
    gap: var(--app-space-2);
    margin: 0;
    font-family: var(--app-font-family);
    font-size: var(--app-text-4xl);
    font-weight: 600;
    line-height: 32px;
  }
}

.toolbox-header-actions {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
}

.toolbox-subtitle {
  margin: var(--app-space-1) 0 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-base);
  line-height: 20px;
}

.toolbox-toolbar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  min-height: 44px;
  padding-bottom: var(--app-space-2);
  border-bottom: 1px solid var(--td-component-stroke);
}

.toolbox-tabs {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  overflow-x: auto;
  scrollbar-width: none;
}

.toolbox-tab {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  flex-shrink: 0;
  height: 32px;
  padding: 0 var(--app-space-3);
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--td-text-color-secondary);
  font: inherit;
  font-size: var(--app-text-base);
  cursor: pointer;

  &:hover {
    background: var(--td-bg-color-container-hover);
  }

  &.is-active {
    background: var(--td-bg-color-secondarycontainer);
    color: var(--td-text-color-brand);
    font-weight: 600;
  }

  &__badge {
    padding: 0 var(--app-space-2);
    border-radius: var(--app-radius-pill);
    background: var(--td-bg-color-component);
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-xs);
    font-weight: 400;
    line-height: 18px;
    white-space: nowrap;

    &.is-warning {
      background: var(--td-warning-color-light);
      color: var(--td-warning-color);
    }
  }
}

.toolbox-main {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
  padding: var(--app-space-4) 0 var(--app-space-6);
  overflow-y: auto;
}

.toolbox-alert {
  flex-shrink: 0;
}

@media (max-width: 720px) {
  .toolbox-page {
    padding: var(--app-space-4) var(--app-space-4) 0;
  }
}
</style>
