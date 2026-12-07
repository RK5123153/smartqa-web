<template>
  <div class="agent-list-container">
    <div class="agent-list-content">
      <!-- 头部 -->
      <div class="header">
        <div class="header-title">
          <div class="title-row">
            <h2>
              <ResourceIcon type="agent" :size="24" />
              Agent
            </h2>
            <div class="header-actions">
              <t-button
                variant="text"
                theme="default"
                size="small"
                class="header-action-btn"
                :loading="loading"
                @click="reload"
              >
                <template #icon><t-icon name="refresh" size="16px" /></template>
                刷新
              </t-button>
              <t-button
                variant="text"
                theme="default"
                size="small"
                class="header-action-btn"
                @click="openCreate"
              >
                <template #icon><t-icon name="add" size="18px" /></template>
                新建 Agent
              </t-button>
            </div>
          </div>
          <p class="header-subtitle">{{ subtitle }}</p>
        </div>
      </div>

      <!-- 工具条：4 个范围 tab + 搜索 -->
      <div class="agent-toolbar">
        <div class="category-tabs" role="group" aria-label="Agent 范围">
          <button
            v-for="tab in scopeTabs"
            :key="tab.value"
            type="button"
            :aria-pressed="scope === tab.value"
            @click="handleScopeChange(tab.value)"
          >
            {{ tab.label }}
          </button>
        </div>
        <t-input
          v-model="keyword"
          class="search-input"
          placeholder="搜索 Agent"
          aria-label="搜索 Agent"
          clearable
          @enter="handleSearchNow"
        >
          <template #prefix-icon><t-icon name="search" size="16px" /></template>
        </t-input>
      </div>

      <!-- 「最近使用」的口径说明：后端没有任何代码写 last_used_at -->
      <t-alert
        v-if="scope === 'recents'"
        class="scope-note"
        theme="info"
        message="后端目前没有任何代码写入 lastUsedAt（智能体实际运行在 chat 服务，catalog 收不到「用过」信号），所以这个列表会一直是空的。等 chat 侧接上写入才有数据。"
      />

      <!-- 归属过滤的口径说明 -->
      <t-alert
        v-else-if="scopeNote"
        class="scope-note"
        theme="info"
        :message="scopeNote"
      />

      <!-- 主体 -->
      <div class="agent-list-main">
        <!-- 搜索无结果 -->
        <EmptyState
          v-if="keyword.trim() && !loading && list.length === 0"
          icon="search"
          title="没有找到匹配的 Agent"
          description="换个关键词试试，或者清空搜索条件。"
        >
          <t-button variant="outline" @click="handleClearKeyword">清空搜索</t-button>
        </EmptyState>

        <!-- 加载失败 -->
        <EmptyState
          v-else-if="listError && !loading"
          icon="error-circle"
          title="Agent 列表加载失败"
          :description="listError"
        >
          <t-button variant="outline" @click="reload">重新加载</t-button>
        </EmptyState>

        <!-- 骨架屏 -->
        <div v-else-if="loading && list.length === 0" class="agent-card-wrap">
          <div v-for="n in 6" :key="'skel-' + n" class="agent-card is-skeleton">
            <div class="card-header">
              <t-skeleton animation="gradient" :row-col="[{ width: '60%', height: '20px' }]" />
            </div>
            <div class="card-content">
              <t-skeleton
                animation="gradient"
                :row-col="[{ width: '100%', height: '14px' }, { width: '80%', height: '14px' }]"
              />
            </div>
            <div class="card-bottom">
              <t-skeleton
                animation="gradient"
                :row-col="[[{ width: '28px', height: '22px', type: 'rect' }, { width: '28px', height: '22px', type: 'rect' }]]"
              />
            </div>
          </div>
        </div>

        <!-- 卡片网格 -->
        <div v-else-if="list.length" class="agent-card-wrap">
          <div
            v-for="agent in list"
            :key="agent.id"
            class="agent-card"
            :class="{ 'is-disabled': agent.disabledByMe }"
            role="button"
            tabindex="0"
            :aria-label="`编辑 ${agent.name}`"
            @click="openEdit(agent)"
            @keydown.enter.self.prevent="openEdit(agent)"
            @keydown.space.self.prevent="openEdit(agent)"
          >
            <!-- 收藏星标 -->
            <t-tooltip
              :content="isFavorite(agent.id) ? '取消收藏' : '收藏（只能收藏自己的和内置的智能体）'"
              placement="top"
            >
              <button
                type="button"
                class="agent-favorite-star"
                :class="{ 'is-favorited': isFavorite(agent.id) }"
                :aria-label="isFavorite(agent.id) ? '取消收藏' : '收藏'"
                :aria-pressed="isFavorite(agent.id)"
                @click.stop="handleToggleFavorite(agent)"
              >
                <t-icon :name="isFavorite(agent.id) ? 'star-filled' : 'star'" size="14px" />
              </button>
            </t-tooltip>

            <!-- 卡片头部 -->
            <div class="card-header">
              <ResourceCardAvatar kind="agent" :emoji="agent.avatar || undefined" />
              <span class="card-title" :title="agent.name">
                <span class="card-title-text">{{ agent.name }}</span>
              </span>
              <t-popup
                :visible="openMenuId === agent.id"
                trigger="click"
                destroy-on-close
                placement="bottom-right"
                overlay-class-name="card-more-popup"
                @visible-change="(visible: boolean) => (openMenuId = visible ? agent.id : null)"
              >
                <button
                  type="button"
                  aria-label="更多操作"
                  class="more-wrap"
                  :class="{ 'active-more': openMenuId === agent.id }"
                  :aria-expanded="openMenuId === agent.id"
                  aria-haspopup="true"
                  @click.stop
                >
                  <t-icon name="ellipsis" size="16px" aria-hidden="true" />
                </button>
                <template #content>
                  <div class="popup-menu" @click.stop>
                    <div class="popup-menu-item" @click.stop="openEdit(agent)">
                      <t-icon class="menu-icon" name="setting" />
                      <span>编辑</span>
                    </div>
                    <div class="popup-menu-item" @click.stop="handleCopy(agent)">
                      <t-icon class="menu-icon" name="file-copy" />
                      <span>复制</span>
                    </div>
                    <div class="popup-menu-item" @click.stop="handleToggleEnabled(agent)">
                      <t-icon class="menu-icon" :name="agent.disabledByMe ? 'play-circle' : 'pause-circle'" />
                      <span>{{ agent.disabledByMe ? '对我启用' : '对我停用' }}</span>
                    </div>
                    <div class="popup-menu-item" @click.stop="openSuggested(agent)">
                      <t-icon class="menu-icon" name="chat-bubble" />
                      <span>推荐问题</span>
                    </div>
                    <div
                      class="popup-menu-item delete"
                      :class="{ 'is-disabled': agent.isBuiltin }"
                      @click.stop="confirmDelete(agent)"
                    >
                      <t-icon class="menu-icon" name="delete" />
                      <span>删除</span>
                    </div>
                  </div>
                </template>
              </t-popup>
            </div>

            <!-- 卡片内容 -->
            <div class="card-content">
              <div
                class="card-description"
                :class="{ 'is-empty': !agent.description }"
                :title="agent.description || '暂无描述'"
              >
                {{ agent.description || '暂无描述' }}
              </div>
            </div>

            <!-- 卡片底部：能力徽章 + 来源 / 状态 -->
            <div class="card-bottom">
              <div class="bottom-left">
                <div class="feature-badges">
                  <t-tooltip :content="modeText(agent)" placement="top">
                    <div class="feature-badge mode-normal">
                      <t-icon :name="agent.agentMode === 'smart-reasoning' ? 'bulb' : 'chat'" size="15px" />
                    </div>
                  </t-tooltip>
                  <t-tooltip :content="kbText(agent)" placement="top">
                    <div class="feature-badge stat-kb" :class="{ 'is-off': agent.kbSelectionMode === 'none' }">
                      <t-icon name="book" size="15px" />
                      <span v-if="agent.kbSelectionMode === 'selected'" class="badge-count">
                        {{ agent.knowledgeBases?.length ?? 0 }}
                      </span>
                    </div>
                  </t-tooltip>
                  <t-tooltip :content="agent.webSearchEnabled ? '已开启联网搜索' : '未开启联网搜索'" placement="top">
                    <div class="feature-badge web-search" :class="{ 'is-off': !agent.webSearchEnabled }">
                      <t-icon name="internet" size="16px" />
                    </div>
                  </t-tooltip>
                  <t-tooltip :content="agent.multiTurnEnabled ? '多轮对话' : '单轮对话'" placement="top">
                    <div class="feature-badge" :class="{ 'is-off': !agent.multiTurnEnabled }">
                      <t-icon name="chat-bubble" size="14px" />
                    </div>
                  </t-tooltip>
                  <t-tooltip :content="mcpText(agent)" placement="top">
                    <div class="feature-badge mcp" :class="{ 'is-off': agent.mcpSelectionMode === 'none' }">
                      <t-icon name="server" size="15px" />
                      <span v-if="agent.mcpSelectionMode === 'selected'" class="badge-count">
                        {{ agent.mcpServices?.length ?? 0 }}
                      </span>
                    </div>
                  </t-tooltip>
                  <t-tooltip :content="skillText(agent)" placement="top">
                    <div class="feature-badge" :class="{ 'is-off': agent.skillsSelectionMode === 'none' }">
                      <t-icon name="tools" size="14px" />
                      <span v-if="agent.skillsSelectionMode === 'selected'" class="badge-count">
                        {{ agent.selectedSkills?.length ?? 0 }}
                      </span>
                    </div>
                  </t-tooltip>
                </div>
              </div>
              <div class="bottom-right">
                <span v-if="agent.isBuiltin" class="agent-tag is-builtin">内置</span>
                <span v-if="!agent.enabled" class="agent-tag is-warning">全局停用</span>
                <span v-if="agent.disabledByMe" class="agent-tag is-warning">对我停用</span>
                <span class="agent-tag is-origin" :title="`创建者：${agent.creatorName || '未记录'}`">
                  {{ agent.creatorName || '未记录' }}
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- 空状态 -->
        <EmptyState
          v-else-if="!loading"
          icon="robot"
          :title="emptyTitle"
          :description="emptyDescription"
        >
          <t-button v-if="scope === 'all'" theme="primary" @click="openCreate">
            <template #icon><t-icon name="add" /></template>
            新建 Agent
          </t-button>
        </EmptyState>

        <!-- 分页 -->
        <div v-if="total > pageSize" class="agent-pagination">
          <t-pagination
            :total="total"
            :current="current"
            :page-size="pageSize"
            :page-size-options="[12, 24, 48]"
            @change="handlePageChange"
          />
        </div>
      </div>
    </div>

    <!-- 编辑器弹窗（新建 / 编辑） -->
    <AgentEditorModal
      v-model:visible="editorVisible"
      :agent-id="editorAgentId"
      :builtin="editorBuiltin"
      @saved="handleSaved"
    />

    <!-- 删除二次确认 -->
    <t-dialog
      :visible="deleteDialogVisible"
      header="删除 Agent"
      :confirm-btn="{ content: '删除', theme: 'danger', loading: deleting }"
      cancel-btn="取消"
      :close-on-esc="true"
      :close-on-overlay-click="false"
      @confirm="handleDeleteConfirm"
      @close="deleteDialogVisible = false"
    >
      确定要删除 Agent「{{ pendingDelete?.name }}」吗？删除后不可恢复。
    </t-dialog>

    <!-- 推荐问题 -->
    <t-dialog
      :visible="suggestedVisible"
      :header="`推荐问题 · ${suggestedAgent?.name ?? ''}`"
      :footer="false"
      :close-on-esc="true"
      @close="suggestedVisible = false"
    >
      <t-loading :loading="suggestedLoading" size="small">
        <p class="suggested-tip">
          来自 <code>POST /v1/agents/suggested-questions</code>：智能体自己配的开场问题
          （后端够不着知识库，做不了「按知识库内容自动生成」）。
        </p>
        <p v-if="suggestedError" class="suggested-error">{{ suggestedError }}</p>
        <ul v-else-if="suggestedList.length" class="suggested-list">
          <li v-for="(item, index) in suggestedList" :key="`${index}-${item.question}`">
            <span class="suggested-question">{{ item.question }}</span>
            <t-tag size="small" variant="light">{{ item.source }}</t-tag>
          </li>
        </ul>
        <p v-else-if="!suggestedLoading" class="suggested-empty">
          这个 Agent 没有配置开场推荐问题。
        </p>
      </t-loading>
    </t-dialog>
  </div>
</template>

<script setup lang="ts">
/**
 * Agent 列表页
 * ---------------------------------------------------------------
 * 版式对齐 `views/knowledge/KnowledgeBaseList.vue`（同一套 `resource-card.less` mixin）。
 *
 * 用到的后端端点（`/v1/agents/**` 全部 13 条）：
 *   list / detail / create / update / delete / copy / toggle
 *   favorite/list / favorite/toggle / suggested-questions
 *   GET placeholders / type-presets / tools（编辑器弹窗里用）
 *
 * ⚠️ **四个必须记住的口径**：
 *   1. `disabledByMe` 是「对本人停用」，**≠ 全局 `enabled`** —— 卡片上的开关改的是前者。
 *   2. `lastUsedAt` 后端没有任何代码写入 → 「最近使用」tab 恒为空，**这里不造假数据**，
 *      只在界面上给一句说明。
 *   3. 内置智能体（`isBuiltin`）不可改（20033）、不可删（20032）—— 菜单项置灰。
 *   4. 🔴 **列表按归属过滤**：后端只返回「我创建的」+「内置的」，别人的智能体看不到。
 *      所以「全部」这个 tab 名不副实（这里改名成「我的与内置」），收藏也只对
 *      「我的 + 内置」有意义。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import ResourceIcon from '@/components/icons/ResourceIcon.vue'
import ResourceCardAvatar from '@/components/ResourceCardAvatar.vue'
import EmptyState from '@/components/EmptyState.vue'
import AgentEditorModal from '@/views/agents/AgentEditorModal.vue'
import {
  copyAgent,
  deleteAgent,
  getAgentList,
  getFavoriteAgentIds,
  getSuggestedQuestions,
  toggleAgent,
  toggleAgentFavorite,
} from '@/api/agent'
import type { AgentScope, AgentVO, SuggestedQuestion } from '@/types/agent'

/* ==================================================================
 * 状态
 * ================================================================== */

const list = ref<AgentVO[]>([])
const loading = ref(false)
const listError = ref('')

/** 范围 tab（对应后端 `scope`） */
const scope = ref<AgentScope>('all')
/** 搜索关键字（对应后端 `keyword`，搜名称 / 说明 / code） */
const keyword = ref('')
/** 页码（后端从 1 开始） */
const current = ref(1)
/** 每页条数（后端上限 100） */
const pageSize = ref(12)
const total = ref(0)

/** 我收藏的智能体 ID（`POST /v1/agents/favorite/list`） */
const favoriteIds = ref<number[]>([])

/** 展开的更多菜单 */
const openMenuId = ref<number | null>(null)

/** 编辑器弹窗 */
const editorVisible = ref(false)
const editorAgentId = ref<number | null>(null)
const editorBuiltin = ref(false)

/** 删除二次确认 */
const deleteDialogVisible = ref(false)
const deleting = ref(false)
const pendingDelete = ref<AgentVO | null>(null)

/** 推荐问题弹窗 */
const suggestedVisible = ref(false)
const suggestedLoading = ref(false)
const suggestedError = ref('')
const suggestedList = ref<SuggestedQuestion[]>([])
const suggestedAgent = ref<AgentVO | null>(null)

/** 4 个范围 tab —— 我的与内置 / 我创建的 / 收藏 / 最近使用 */
const scopeTabs: Array<{ value: AgentScope; label: string }> = [
  { value: 'all', label: '我的与内置' },
  { value: 'mine', label: '我创建的' },
  { value: 'favorites', label: '收藏' },
  { value: 'recents', label: '最近使用' },
]

/**
 * 归属过滤的说明文案（后端只返回「我创建的」+「内置的」）。
 *
 * ⚠️ `scope=mine` 后端会**把内置的也排除掉**（`creator_user_id = 我`），
 *    所以两个 tab 的口径不一样，得分别说清楚。
 */
const scopeNote = computed(() => {
  if (scope.value === 'all') {
    return '智能体按归属过滤：这里只显示「你创建的」和「内置的」，别人的智能体不会出现在列表里。'
  }
  if (scope.value === 'mine') {
    return '「我创建的」只包含你自己新建的智能体，不含内置智能体（内置在「我的与内置」里）。'
  }
  if (scope.value === 'favorites') {
    return '收藏只能针对「你自己的」和「内置的」智能体 —— 别人的智能体既看不到也收藏不了。'
  }
  return ''
})

/* ==================================================================
 * 展示文案
 * ================================================================== */

const subtitle = computed(() => {
  if (loading.value && list.value.length === 0) return '正在加载…'
  if (total.value === 0) return '把模型、知识库与工具组合成可复用的智能体。'
  return `共 ${total.value} 个 Agent`
})

const emptyTitle = computed(() => {
  if (scope.value === 'mine') return '还没有你创建的 Agent'
  if (scope.value === 'favorites') return '还没有收藏的 Agent'
  if (scope.value === 'recents') return '没有最近使用的 Agent'
  return '还没有 Agent'
})

const emptyDescription = computed(() => {
  if (scope.value === 'mine') return '新建一个 Agent，它会出现在这里。'
  if (scope.value === 'favorites') return '在卡片右上角点星标即可收藏。'
  if (scope.value === 'recents') {
    return '后端目前没有写入 lastUsedAt，所以这个列表会是空的 —— 这是后端现状，不是页面出错了。'
  }
  return '新建一个 Agent，把模型、知识库与工具组合起来。'
})

function modeText(agent: AgentVO): string {
  return agent.agentMode === 'smart-reasoning' ? 'ReAct 调工具' : 'RAG 直答'
}

function kbText(agent: AgentVO): string {
  if (agent.kbSelectionMode === 'all') return '知识库：全部'
  if (agent.kbSelectionMode === 'selected') return `知识库：指定 ${agent.knowledgeBases?.length ?? 0} 个`
  return '知识库：不用'
}

function mcpText(agent: AgentVO): string {
  if (agent.mcpSelectionMode === 'all') return 'MCP：全部'
  if (agent.mcpSelectionMode === 'selected') return `MCP：指定 ${agent.mcpServices?.length ?? 0} 个`
  return 'MCP：不用'
}

function skillText(agent: AgentVO): string {
  if (agent.skillsSelectionMode === 'all') return '技能：全部'
  if (agent.skillsSelectionMode === 'selected') return `技能：指定 ${agent.selectedSkills?.length ?? 0} 个`
  return '技能：不用'
}

function isFavorite(id: number): boolean {
  return favoriteIds.value.includes(id)
}

/* ==================================================================
 * 错误文案
 * ------------------------------------------------------------------
 * ⚠️ **`20029` 同时表示「不存在」和「不是你的」**（后端刻意不区分，
 *    免得泄露「这个 ID 确实存在」）。所以前端**不要**把后端原文
 *    「智能体不存在」直接甩给用户 —— 换成中性表述。
 * ================================================================== */

const AGENT_ERROR_TEXT: Record<string, string> = {
  /** 不存在 / 不是你的（后端统一用这一个码） */
  '20029': '该智能体已不存在或已被移除',
  /** 越权：不是你自己创建的 */
  '20097': '只能操作自己创建的智能体',
  /** 内置智能体不可删 */
  '20032': '内置智能体不允许删除',
  /** 内置智能体不可改 */
  '20033': '内置智能体不允许修改',
}

/** 取后端业务错误码 */
function errorCodeOf(err: unknown): string | null {
  const code = (err as { errorCode?: string | null } | null)?.errorCode ?? null
  return typeof code === 'string' ? code : null
}

/** 错误 → 用户可读文案 */
function describeAgentError(err: unknown, fallback: string): string {
  const code = errorCodeOf(err)
  if (code && AGENT_ERROR_TEXT[code]) return AGENT_ERROR_TEXT[code]
  return err instanceof Error && err.message ? err.message : fallback
}

/* ==================================================================
 * 数据加载
 * ================================================================== */

async function loadList(): Promise<void> {
  loading.value = true
  listError.value = ''
  try {
    const meta = await getAgentList({
      scope: scope.value,
      keyword: keyword.value.trim() || undefined,
      current: current.value,
      size: pageSize.value,
    })
    list.value = Array.isArray(meta.data) ? meta.data : []
    total.value = typeof meta.total === 'number' ? meta.total : list.value.length
  } catch (err) {
    listError.value = err instanceof Error ? err.message : 'Agent 列表加载失败'
    list.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

async function loadFavorites(): Promise<void> {
  try {
    favoriteIds.value = await getFavoriteAgentIds()
  } catch {
    // 收藏列表失败不影响主列表 —— 星标退化成「未收藏」
    favoriteIds.value = []
  }
}

function reload(): void {
  void loadList()
  void loadFavorites()
}

onMounted(() => {
  reload()
})

/* ==================================================================
 * 筛选 / 分页
 * ================================================================== */

function handleScopeChange(value: AgentScope): void {
  if (scope.value === value) return
  scope.value = value
  current.value = 1
  void loadList()
}

/** 关键字防抖：停手 300ms 才打后端 */
let keywordTimer: ReturnType<typeof setTimeout> | null = null

watch(keyword, () => {
  if (keywordTimer) clearTimeout(keywordTimer)
  keywordTimer = setTimeout(() => {
    current.value = 1
    void loadList()
  }, 300)
})

function handleSearchNow(): void {
  if (keywordTimer) clearTimeout(keywordTimer)
  current.value = 1
  void loadList()
}

function handleClearKeyword(): void {
  keyword.value = ''
  handleSearchNow()
}

function handlePageChange(pageInfo: { current: number; pageSize: number }): void {
  current.value = pageInfo.current
  pageSize.value = pageInfo.pageSize
  void loadList()
}

/* ==================================================================
 * 新建 / 编辑
 * ================================================================== */

function openCreate(): void {
  editorAgentId.value = null
  editorBuiltin.value = false
  editorVisible.value = true
}

function openEdit(agent: AgentVO): void {
  openMenuId.value = null
  editorAgentId.value = agent.id
  editorBuiltin.value = agent.isBuiltin === true
  editorVisible.value = true
}

/** 保存成功 → 刷新列表 + 收藏态 */
function handleSaved(): void {
  reload()
}

/* ==================================================================
 * 复制 / 启停 / 收藏 / 删除
 * ================================================================== */

async function handleCopy(agent: AgentVO): Promise<void> {
  openMenuId.value = null
  try {
    const detail = await copyAgent({ id: agent.id })
    MessagePlugin.success(`已复制为「${detail.name}」`)
    reload()
  } catch (err) {
    MessagePlugin.error(describeAgentError(err, '复制失败'))
  }
}

/**
 * 启用 / 停用 —— 改的是 `disabledByMe`（**对本人停用**），不是全局 `enabled`。
 */
async function handleToggleEnabled(agent: AgentVO): Promise<void> {
  openMenuId.value = null
  const disabled = !agent.disabledByMe
  try {
    const updated = await toggleAgent({ id: agent.id, disabled })
    list.value = list.value.map((item) => (item.id === agent.id ? { ...item, ...updated } : item))
    MessagePlugin.success(disabled ? `已对本人停用「${agent.name}」` : `已重新启用「${agent.name}」`)
  } catch (err) {
    MessagePlugin.error(describeAgentError(err, '操作失败'))
  }
}

async function handleToggleFavorite(agent: AgentVO): Promise<void> {
  const favorite = !isFavorite(agent.id)
  try {
    // 后端返回的是**收藏后的状态**
    const state = await toggleAgentFavorite({ id: agent.id, favorite })
    if (state) {
      favoriteIds.value = [...favoriteIds.value, agent.id]
    } else {
      favoriteIds.value = favoriteIds.value.filter((id) => id !== agent.id)
    }
    MessagePlugin.success(state ? '已收藏' : '已取消收藏')
    // 收藏 tab 下取消收藏 → 该卡片应该消失，重新拉一次
    if (scope.value === 'favorites' && !state) void loadList()
  } catch (err) {
    // ⚠️ `20029` = 这条收藏对应的智能体已经看不到了（多半是别人的智能体）。
    //    语义上等于「已经取消了」，静默清掉本地记录即可 —— 弹错误会让用户莫名其妙。
    if (errorCodeOf(err) === '20029') {
      favoriteIds.value = favoriteIds.value.filter((id) => id !== agent.id)
      if (scope.value === 'favorites') void loadList()
      return
    }
    MessagePlugin.error(describeAgentError(err, '收藏失败'))
  }
}

function confirmDelete(agent: AgentVO): void {
  openMenuId.value = null
  if (agent.isBuiltin) {
    MessagePlugin.warning('内置 Agent 不允许删除')
    return
  }
  pendingDelete.value = agent
  deleteDialogVisible.value = true
}

async function handleDeleteConfirm(): Promise<void> {
  const agent = pendingDelete.value
  if (!agent) return
  deleting.value = true
  try {
    await deleteAgent({ id: agent.id })
    MessagePlugin.success(`Agent「${agent.name}」已删除`)
    deleteDialogVisible.value = false
    pendingDelete.value = null
    reload()
  } catch (err) {
    // 后端的中文 message 直接展示（内置智能体 → 20032）
    MessagePlugin.error(describeAgentError(err, '删除失败'))
  } finally {
    deleting.value = false
  }
}

/* ==================================================================
 * 推荐问题
 * ================================================================== */

async function openSuggested(agent: AgentVO): Promise<void> {
  openMenuId.value = null
  suggestedAgent.value = agent
  suggestedVisible.value = true
  suggestedLoading.value = true
  suggestedError.value = ''
  suggestedList.value = []
  try {
    suggestedList.value = await getSuggestedQuestions({ id: agent.id, limit: 10 })
  } catch (err) {
    suggestedError.value = err instanceof Error ? err.message : '推荐问题加载失败'
  } finally {
    suggestedLoading.value = false
  }
}
</script>

<style scoped lang="less">
@import (reference) '@/components/css/resource-card.less';

.agent-list-container {
  flex: 1;
  display: flex;
  min-width: 0;
  min-height: 0;
}

.agent-list-content {
  .resource-list-content();
}

.header {
  .resource-list-header();
}

.title-row {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  flex-wrap: wrap;

  h2 {
    display: flex;
    align-items: center;
    gap: var(--app-space-2);
    margin: 0;
    color: var(--td-text-color-primary);
    font-size: var(--app-text-4xl);
    font-weight: 600;
    line-height: 32px;
  }
}

.header-actions {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  margin-left: auto;
  flex-wrap: wrap;
}

.header-subtitle {
  margin: var(--app-space-1) 0 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-base);
  line-height: 20px;
}

/* ---------------- 工具条 ---------------- */
.agent-toolbar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--app-space-3);
  padding-bottom: var(--app-space-3);
  border-bottom: 1px solid var(--td-component-stroke);
}

// 分段切换：与右侧 32px 的搜索框同高
.category-tabs {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border-radius: var(--app-radius-sm);
  background: var(--td-bg-color-secondarycontainer);

  button {
    display: inline-flex;
    align-items: center;
    height: 26px;
    padding: 0 var(--app-space-3);
    border: 0;
    border-radius: var(--app-radius-xs);
    background: transparent;
    color: var(--td-text-color-secondary);
    font-family: var(--app-font-family);
    font-size: var(--app-text-md);
    cursor: pointer;
    transition:
      background-color var(--app-motion-fast) ease,
      color var(--app-motion-fast) ease;

    &[aria-pressed='true'] {
      background: var(--td-bg-color-container);
      color: var(--td-text-color-primary);
      font-weight: 500;
    }

    &:focus-visible {
      outline: 2px solid var(--td-brand-color);
      outline-offset: 1px;
    }
  }
}

.search-input {
  width: 260px;
  max-width: 100%;
  margin-left: auto;

  :deep(.t-input) {
    border-radius: var(--app-radius-sm);
  }
}

.scope-note {
  margin-top: var(--app-space-3);
}

/* ---------------- 列表区 ---------------- */
.agent-list-main {
  .resource-list-main();
}

.agent-card-wrap {
  .resource-card-grid();
}

.agent-card {
  .resource-card();
  .resource-card-footer();

  &.is-skeleton {
    cursor: default;
  }

  &.is-disabled .card-title-text {
    color: var(--td-text-color-secondary);
  }
}

.agent-favorite-star {
  .resource-favorite-button();
}

.agent-tag {
  padding: 1px 7px;
  border-radius: var(--app-radius-xs);
  background: var(--td-bg-color-secondarycontainer);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-xs);
  line-height: 18px;
  white-space: nowrap;

  &.is-builtin {
    color: var(--td-brand-color);
  }

  &.is-warning {
    color: var(--td-warning-color);
  }

  &.is-origin {
    max-width: 96px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}

.bottom-right {
  display: flex;
  align-items: center;
  gap: var(--app-space-1);
  flex-wrap: wrap;
  justify-content: flex-end;
}

// 关掉的能力徽章弱化显示
.feature-badge.is-off {
  opacity: 0.4;
}

.agent-pagination {
  display: flex;
  justify-content: center;
  padding: var(--app-space-4) 0 var(--app-space-2);
}

/* ---------------- 推荐问题弹窗 ---------------- */
.suggested-tip {
  margin: 0 0 var(--app-space-3);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
  line-height: 18px;

  code {
    font-size: var(--app-text-xs);
  }
}

.suggested-list {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-2);
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--app-space-2);
    padding: var(--app-space-2) var(--app-space-3);
    border-radius: var(--app-radius-sm);
    background: var(--td-bg-color-secondarycontainer);
  }
}

.suggested-question {
  color: var(--td-text-color-primary);
  font-size: var(--app-text-md);
}

.suggested-error {
  margin: 0;
  color: var(--td-error-color);
  font-size: var(--app-text-sm);
}

.suggested-empty {
  margin: 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-sm);
}

@media (max-width: 720px) {
  .search-input {
    width: 100%;
  }
}
</style>

<!--
  卡片「更多操作」弹层的内容在 t-popup 的 overlay 里渲染，拿不到本组件的 scoped 样式，
  所以这份菜单外观走全局样式（与知识库列表页同一做法）。
-->
<style lang="less">
.card-more-popup .popup-menu {
  display: flex;
  flex-direction: column;
  min-width: 132px;
  padding: var(--app-space-1);
}

.card-more-popup .popup-menu-item {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  padding: var(--app-space-2) var(--app-space-3);
  border-radius: var(--app-radius-sm);
  color: var(--td-text-color-primary);
  font-size: var(--app-text-md);
  cursor: pointer;

  &:hover {
    background: var(--td-bg-color-secondarycontainer);
  }

  &.delete {
    color: var(--td-error-color);
  }

  &.is-disabled {
    color: var(--td-text-color-placeholder);
    cursor: not-allowed;
  }

  .menu-icon {
    font-size: 16px;
  }
}
</style>
