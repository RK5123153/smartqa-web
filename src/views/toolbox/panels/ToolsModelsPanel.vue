<template>
  <section class="toolbox-panel">
    <!-- ============ 浏览器连接 ============ -->
    <div class="panel-head">
      <div class="panel-head__text">
        <h3>浏览器连接</h3>
        <p>来自 <code>GET /v1/browsers/status</code>。</p>
      </div>
      <div class="panel-head__actions">
        <t-button variant="outline" size="small" :loading="browserLoading" @click="loadBrowser">
          <template #icon><t-icon name="refresh" size="16px" /></template>
          刷新
        </t-button>
      </div>
    </div>

    <t-alert v-if="browserError" theme="error" :message="browserError" class="panel-alert" />

    <div class="status-cards">
      <div class="status-card">
        <span class="status-card__label">能力开关</span>
        <t-tag :theme="browser?.enabled ? 'success' : 'default'" variant="light" size="small">
          {{ browser?.enabled ? '已开启' : '未开启' }}
        </t-tag>
      </div>
      <div class="status-card">
        <span class="status-card__label">连接状态</span>
        <t-tag :theme="browser?.connected ? 'success' : 'warning'" variant="light" size="small">
          {{ browser?.connected ? '已连接' : '未连接' }}
        </t-tag>
      </div>
      <div class="status-card">
        <span class="status-card__label">浏览器扩展</span>
        <t-tag
          :theme="browser?.extensionAvailable ? 'success' : 'default'"
          variant="light"
          size="small"
        >
          {{ browser?.extensionAvailable ? '可用' : '不可用' }}
        </t-tag>
      </div>
    </div>

    <t-divider />

    <!-- ============ 工具目录 ============ -->
    <div class="panel-head">
      <div class="panel-head__text">
        <h3>工具目录</h3>
        <p>
          来自 <code>GET /v1/tools/catalog</code>，选择存到
          <code>POST /v1/tools/selection</code>。
          只有「开关托管」的工具能勾选。
        </p>
      </div>
      <div class="panel-head__actions">
        <t-button variant="outline" size="small" :loading="toolsLoading" @click="loadTools">
          <template #icon><t-icon name="refresh" size="16px" /></template>
          刷新
        </t-button>
        <t-button
          theme="primary"
          size="small"
          :loading="savingSelection"
          :disabled="!selectionDirty"
          @click="handleSaveSelection"
        >
          保存选择
        </t-button>
      </div>
    </div>

    <t-alert v-if="toolsError" theme="error" :message="toolsError" class="panel-alert" />
    <t-alert
      v-if="selectionSavedNote"
      theme="success"
      :message="selectionSavedNote"
      class="panel-alert"
    />

    <t-loading :loading="toolsLoading" size="small">
      <EmptyState
        v-if="toolGroups.length === 0 && !toolsError"
        compact
        icon="tools"
        title="后端没有返回任何工具"
        description="请确认网关已启动，并检查服务端的工具注册配置。"
      />
      <div v-else class="tool-groups">
        <div v-for="group in toolGroups" :key="group.key" class="tool-group">
          <h4 class="tool-group__title">{{ group.label }}</h4>
          <div class="tool-group__body">
            <div v-for="tool in group.items" :key="tool.name" class="tool-row">
              <t-checkbox
                :checked="selectedTools.includes(tool.name)"
                :disabled="!isSwitchManaged(tool.name) || tool.available === false"
                @change="(checked: boolean) => toggleTool(tool.name, checked)"
              />
              <div class="tool-row__main">
                <div class="tool-row__title">
                  <span class="tool-row__label">{{ tool.label || tool.name }}</span>
                  <span class="tool-row__name">{{ tool.name }}</span>
                  <t-tag v-if="tool.danger" theme="danger" variant="light" size="small">
                    破坏性
                  </t-tag>
                  <t-tag
                    :theme="tool.available === false ? 'warning' : 'success'"
                    variant="light"
                    size="small"
                  >
                    {{ tool.available === false ? '不可用' : '可用' }}
                  </t-tag>
                  <t-tag v-if="tool.defaultEnabled" theme="default" variant="light" size="small">
                    默认开启
                  </t-tag>
                  <t-tag v-if="!isSwitchManaged(tool.name)" theme="default" variant="light" size="small">
                    不可勾选
                  </t-tag>
                </div>
                <p class="tool-row__desc">{{ tool.description || '暂无说明' }}</p>
                <p v-if="tool.available === false && tool.unavailableReason" class="tool-row__reason">
                  不可用原因：{{ tool.unavailableReason }}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </t-loading>

    <t-divider />

    <!-- ============ 模型管理（已移到「模型」tab） ============ -->
    <div class="panel-head">
      <div class="panel-head__text">
        <h3>模型管理</h3>
        <p>
          模型清单、厂商、API Key 与高级参数都在工具箱的<strong>「模型」</strong>tab 里配置，
          这里不再提供模型管理入口。
        </p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 工具面板（浏览器连接 + 工具目录）
 * ---------------------------------------------------------------
 * 两块内容：
 *   1. 浏览器连接状态 —— `GET /v1/browsers/status`
 *   2. 工具目录 + 保存选择 —— `GET tools/catalog`、`GET/POST tools/selection`
 *
 * ⚠️ **模型管理已移到工具箱的「模型」tab**（F-2 / F-3）—— 这里只剩一行引导，
 *    不再提供清单 / 增删改 / 凭据入口（同一页两套模型管理入口本身就是缺陷）。
 * ⚠️ 文件名仍是 `ToolsModelsPanel.vue`（历史遗留）—— 改名要 `git mv` + 改
 *    `Toolbox.vue` 的 import，属于仓库结构变更，等需求方决定，**不要擅自改**。
 *
 * ⚠️ **两个必须记住的口径**：
 *   1. **`POST tools/selection` 不能传空串**（后端 `@NotBlank` → `10001`），
 *      「全关」要传 `none`；全开传 `all`。
 *   2. **`GET tools/selection` 没存过时返回 `null`**（不是空串）—— 当成「走默认值」。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import EmptyState from '@/components/EmptyState.vue'
import {
  getBrowserStatus,
  getToolCatalog,
  getToolSelection,
  saveToolSelection,
} from '@/api/toolbox'
import type { AvailableTool, BrowserStatus, ToolCatalog } from '@/types/toolbox'

/* ==================================================================
 * 浏览器
 * ================================================================== */

const browser = ref<BrowserStatus | null>(null)
const browserLoading = ref(false)
const browserError = ref('')

async function loadBrowser(): Promise<void> {
  browserLoading.value = true
  browserError.value = ''
  try {
    browser.value = await getBrowserStatus()
  } catch (err) {
    browser.value = null
    browserError.value = err instanceof Error ? err.message : '浏览器状态读取失败'
  } finally {
    browserLoading.value = false
  }
}

/* ==================================================================
 * 工具目录
 * ================================================================== */

const catalog = ref<ToolCatalog | null>(null)
const toolsLoading = ref(false)
const toolsError = ref('')
const selectedTools = ref<string[]>([])
const savedTools = ref<string[]>([])
const savingSelection = ref(false)
const selectionSavedNote = ref('')

/** 工具分组的中文名（分组值来自后端，未知值原样展示） */
const GROUP_LABELS: Record<string, string> = {
  base: '基础',
  rag: '知识库检索',
  wiki_read: '页面读取',
  wiki_edit: '页面编辑',
  wiki_issue: '问题单',
  data: '数据',
}

/** 按 group 分组展示 */
const toolGroups = computed(() => {
  const tools = catalog.value?.tools ?? []
  const buckets = new Map<string, AvailableTool[]>()
  tools.forEach((tool) => {
    const key = tool.group || 'other'
    const list = buckets.get(key) ?? []
    list.push(tool)
    buckets.set(key, list)
  })
  return Array.from(buckets.entries()).map(([key, items]) => ({
    key,
    label: GROUP_LABELS[key] ?? key,
    items,
  }))
})

/** 这个工具能不能被用户勾选 */
function isSwitchManaged(name: string): boolean {
  return (catalog.value?.switchManagedTools ?? []).includes(name)
}

/** 有改动才允许保存 */
const selectionDirty = computed(() => {
  const a = [...selectedTools.value].sort().join(',')
  const b = [...savedTools.value].sort().join(',')
  return a !== b
})

function toggleTool(name: string, checked: boolean): void {
  if (checked) {
    if (!selectedTools.value.includes(name)) selectedTools.value = [...selectedTools.value, name]
  } else {
    selectedTools.value = selectedTools.value.filter((v) => v !== name)
  }
}

/**
 * 后端存的选择串 → 勾选状态。
 *
 * `null` = 从没存过 → 用 `defaultTools`（∩ 开关托管）；
 * `all` / `none` / 逗号列表 → 各自展开。
 */
function resolveSelection(raw: string | null): string[] {
  const managed = catalog.value?.switchManagedTools ?? []
  if (raw === null || raw === undefined || raw === '') {
    return (catalog.value?.defaultTools ?? []).filter((name) => managed.includes(name))
  }
  const text = raw.trim()
  if (text === 'all') return [...managed]
  if (text === 'none') return []
  return text
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)
}

async function loadTools(): Promise<void> {
  toolsLoading.value = true
  toolsError.value = ''
  selectionSavedNote.value = ''
  try {
    const [toolCatalog, selection] = await Promise.all([getToolCatalog(), getToolSelection()])
    catalog.value = toolCatalog
    const resolved = resolveSelection(selection)
    selectedTools.value = resolved
    savedTools.value = [...resolved]
  } catch (err) {
    catalog.value = null
    toolsError.value = err instanceof Error ? err.message : '工具目录加载失败'
  } finally {
    toolsLoading.value = false
  }
}

async function handleSaveSelection(): Promise<void> {
  const managed = catalog.value?.switchManagedTools ?? []
  const picked = selectedTools.value.filter((name) => managed.includes(name))
  // ⚠️ 不能传空串 —— 全关传 none，全开传 all
  let value: string
  if (picked.length === 0) {
    value = 'none'
  } else if (picked.length === managed.length && managed.length > 0) {
    value = 'all'
  } else {
    value = picked.join(',')
  }
  savingSelection.value = true
  try {
    const saved = await saveToolSelection(value)
    const resolved = resolveSelection(saved)
    selectedTools.value = resolved
    savedTools.value = [...resolved]
    selectionSavedNote.value = `工具选择已保存（后端存的值：${saved}）`
    MessagePlugin.success('工具选择已保存')
  } catch (err) {
    MessagePlugin.error(err instanceof Error ? err.message : '保存工具选择失败')
  } finally {
    savingSelection.value = false
  }
}

/* ==================================================================
 * 生命周期
 * ================================================================== */

onMounted(() => {
  void loadBrowser()
  void loadTools()
})

// 清单变了（刷新）→ 重新按当前选择串解析勾选
watch(catalog, () => {
  const managed = catalog.value?.switchManagedTools ?? []
  selectedTools.value = selectedTools.value.filter((name) => managed.includes(name))
  savedTools.value = savedTools.value.filter((name) => managed.includes(name))
})
</script>

<style lang="less" scoped>
.toolbox-panel {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
}

.panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-4);
  flex-wrap: wrap;

  &__text {
    h3 {
      margin: 0;
      font-size: var(--app-text-lg);
      font-weight: 600;
      line-height: 24px;
    }

    p {
      margin: var(--app-space-1) 0 0;
      color: var(--td-text-color-secondary);
      font-size: var(--app-text-sm);
      line-height: 20px;
    }

    code {
      font-family: var(--app-font-family-mono);
      font-size: var(--app-text-xs);
    }
  }

  &__actions {
    display: flex;
    align-items: center;
    gap: var(--app-space-2);
  }
}

.panel-alert {
  margin-bottom: var(--app-space-3);
}

.status-cards {
  display: flex;
  gap: var(--app-space-3);
  flex-wrap: wrap;
}

.status-card {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  padding: var(--app-space-3) var(--app-space-4);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-container);

  &__label {
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-sm);
  }
}

.tool-groups {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
}

.tool-group {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-2);

  &__title {
    margin: 0;
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-sm);
    font-weight: 600;
    line-height: 20px;
  }

  &__body {
    display: flex;
    flex-direction: column;
    gap: var(--app-space-2);
  }
}

.tool-row {
  display: flex;
  align-items: flex-start;
  gap: var(--app-space-3);
  padding: var(--app-space-3);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-sm);
  background: var(--td-bg-color-container);

  &__main {
    flex: 1;
    min-width: 0;
  }

  &__title {
    display: flex;
    align-items: center;
    gap: var(--app-space-2);
    flex-wrap: wrap;
  }

  &__label {
    font-size: var(--app-text-sm);
    font-weight: 600;
    color: var(--td-text-color-primary);
  }

  &__name {
    font-family: var(--app-font-family-mono);
    font-size: var(--app-text-xs);
    color: var(--td-text-color-placeholder);
  }

  &__desc {
    margin: var(--app-space-1) 0 0;
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-xs);
    line-height: 18px;
  }

  &__reason {
    margin: var(--app-space-1) 0 0;
    color: var(--td-warning-color);
    font-size: var(--app-text-xs);
    line-height: 18px;
  }
}

</style>
