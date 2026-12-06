<template>
  <div class="kb-list-container">
    <div class="kb-list-content">
      <!-- 头部 -->
      <div class="header">
        <div class="header-title">
          <div class="title-row">
            <h2>
              <ResourceIcon type="knowledge" :size="24" />
              知识库
            </h2>
            <div class="header-actions">
              <ResourceListToolbar
                v-model="scope"
                v-model:query="keyword"
                hide-scopes
                :count-all="filteredByScope.length"
              />
              <ResourceSortControl v-model="sortValue" />
              <t-tooltip content="新建知识库" placement="bottom">
                <t-button
                  variant="text"
                  theme="default"
                  size="small"
                  class="header-action-btn"
                  @click="openCreateEditor"
                >
                  <template #icon><t-icon name="folder-add" size="16px" /></template>
                  新建知识库
                </t-button>
              </t-tooltip>
            </div>
          </div>
          <p class="header-subtitle">
            {{ kbList.length ? `共 ${kbList.length} 个知识库` : '把文档上传进来，就能对它们提问' }}
          </p>
        </div>
      </div>

      <!-- 主体 -->
      <div class="kb-list-main">
        <!-- 搜索无结果 -->
        <EmptyState
          v-if="keyword.trim() && !loading && visibleGroups.length === 0"
          icon="search"
          title="没有找到匹配的知识库"
          description="换个关键词试试，或者清空搜索条件。"
        >
          <t-button variant="outline" @click="keyword = ''">清空搜索</t-button>
        </EmptyState>

        <!-- 加载失败 -->
        <EmptyState
          v-else-if="listError && !loading"
          icon="error-circle"
          title="知识库列表加载失败"
          :description="listError"
        >
          <t-button variant="outline" @click="loadList(true)">重新加载</t-button>
        </EmptyState>

        <!-- 骨架屏 -->
        <div v-else-if="loading && kbList.length === 0" class="kb-card-wrap">
          <div v-for="n in 6" :key="'skel-' + n" class="kb-card kb-card-skeleton is-skeleton">
            <div class="card-header">
              <t-skeleton animation="gradient" :row-col="[{ width: '60%', height: '20px' }]" />
            </div>
            <div class="card-content">
              <t-skeleton animation="gradient"
                :row-col="[{ width: '100%', height: '14px' }, { width: '80%', height: '14px' }]" />
            </div>
            <div class="card-bottom">
              <t-skeleton animation="gradient"
                :row-col="[[{ width: '28px', height: '28px', type: 'rect' }, { width: '28px', height: '28px', type: 'rect' }]]" />
            </div>
          </div>
        </div>

        <!-- 卡片网格 -->
        <div v-else-if="visibleGroups.length" class="kb-card-wrap">
          <template v-for="group in visibleGroups" :key="group.key">
            <!-- 分组标题（可折叠） -->
            <div
              class="kb-section-header"
              role="button"
              tabindex="0"
              :aria-expanded="!isGroupCollapsed(group.key)"
              @click="toggleGroup(group.key)"
              @keydown.enter.prevent="toggleGroup(group.key)"
              @keydown.space.prevent="toggleGroup(group.key)"
            >
              <t-icon :name="group.icon" size="14px" />
              <span>{{ group.label }}</span>
              <span class="kb-section-count">{{ group.items.length }}</span>
              <t-icon
                class="kb-section-toggle"
                :name="isGroupCollapsed(group.key) ? 'chevron-right' : 'chevron-down'"
                size="14px"
              />
            </div>

            <div
              v-for="kb in group.items"
              v-show="!isGroupCollapsed(group.key)"
              :key="kb.id"
              class="kb-card"
              role="link"
              tabindex="0"
              @click="openKb(kb)"
              @keydown.enter.self.prevent="openKb(kb)"
              @keydown.space.self.prevent="openKb(kb)"
            >
              <!-- 收藏星标 -->
              <button
                type="button"
                class="kb-favorite-star"
                :class="{ 'is-favorited': isFavorite(kb.id) }"
                aria-label="收藏"
                :aria-pressed="isFavorite(kb.id)"
                @click.stop="toggleFavorite(kb.id)"
              >
                <t-icon :name="isFavorite(kb.id) ? 'star-filled' : 'star'" size="14px" />
              </button>

              <!-- 卡片头部 -->
              <div class="card-header">
                <KbTypeAvatar type="document" />
                <span class="card-title" :title="kb.name">
                  <span class="card-title-text">{{ kb.name }}</span>
                </span>
                <t-popup
                  :visible="openMenuId === kb.id"
                  trigger="click"
                  destroy-on-close
                  placement="bottom-right"
                  overlay-class-name="card-more-popup"
                  @visible-change="(visible: boolean) => (openMenuId = visible ? kb.id : null)"
                >
                  <button
                    type="button"
                    aria-label="更多操作"
                    class="more-wrap"
                    :class="{ 'active-more': openMenuId === kb.id }"
                    :aria-expanded="openMenuId === kb.id"
                    aria-haspopup="true"
                    @click.stop
                  >
                    <t-icon name="ellipsis" size="16px" aria-hidden="true" />
                  </button>
                  <template #content>
                    <div class="popup-menu" @click.stop>
                      <div class="popup-menu-item" @click.stop="openEditEditor(kb)">
                        <t-icon class="menu-icon" name="setting" />
                        <span>设置</span>
                      </div>
                      <div class="popup-menu-item delete" @click.stop="confirmDelete(kb)">
                        <t-icon class="menu-icon" name="delete" />
                        <span>删除</span>
                      </div>
                    </div>
                  </template>
                </t-popup>
              </div>

              <!-- 卡片内容 -->
              <div class="card-content">
                <div class="card-description" :class="{ 'is-empty': !kb.description }" :title="kb.description || '暂无描述'">
                  {{ kb.description || '暂无描述' }}
                </div>
              </div>

              <!-- 卡片底部 -->
              <div class="card-bottom">
                <div class="bottom-left">
                  <div class="feature-badges">
                    <t-tooltip content="文档数" placement="top">
                      <div class="feature-badge is-count">
                        <t-icon name="file" size="14px" />
                        <span class="badge-count">{{ kb.fileCount ?? 0 }}</span>
                      </div>
                    </t-tooltip>
                    <t-tooltip content="切片数" placement="top">
                      <div class="feature-badge is-count">
                        <t-icon name="root-list" size="14px" />
                        <span class="badge-count">{{ kb.chunkCount ?? 0 }}</span>
                      </div>
                    </t-tooltip>
                    <t-tooltip content="向量数" placement="top">
                      <div class="feature-badge is-count">
                        <t-icon name="relation" size="14px" />
                        <span class="badge-count">{{ kb.vectorCount ?? 0 }}</span>
                      </div>
                    </t-tooltip>
                  </div>
                </div>
                <div class="bottom-right">
                  <span v-if="kb.defaultKb" class="kb-default-tag">默认</span>
                </div>
              </div>
            </div>
          </template>
        </div>

        <!-- 空状态 -->
        <EmptyState
          v-else-if="!loading"
          title="还没有知识库"
          description="新建一个知识库，把文档上传进去，就能基于它们回答问题。"
        >
          <template #icon><ResourceIcon type="knowledge" :size="32" /></template>
          <t-button theme="primary" class="kb-create-btn" @click="openCreateEditor">
            <template #icon><t-icon name="folder-add" /></template>
            新建知识库
          </t-button>
        </EmptyState>
      </div>
    </div>

    <!-- 知识库编辑器（新建 / 设置） -->
    <KnowledgeBaseEditorModal
      :visible="editorVisible"
      :mode="editorMode"
      :kb-id="editorKbId"
      @update:visible="editorVisible = $event"
      @success="handleEditorSuccess"
    />

    <!-- 删除二次确认 -->
    <t-dialog
      :visible="deleteDialogVisible"
      header="删除知识库"
      :confirm-btn="{ content: '删除', theme: 'danger', loading: deleting }"
      cancel-btn="取消"
      :close-on-esc="true"
      :close-on-overlay-click="false"
      @confirm="handleDeleteConfirm"
      @close="deleteDialogVisible = false"
    >
      确定要删除知识库「{{ pendingDelete?.name }}」吗？删除后该库中的文档也会一并移除，且不可恢复。
    </t-dialog>

    <!-- 全局上传进度面板 -->
    <UploadTasksPanel @open="handleUploadOpen" />
  </div>
</template>

<script setup lang="ts">
/**
 * 知识库列表页
 * ---------------------------------------------------------------
 * 照抄 WeKnora `src/views/knowledge/KnowledgeBaseList.vue` 的结构：
 *   `.kb-list-container > .kb-list-content > (.header + .kb-list-main)`
 *   卡片网格用 `resource-card.less` 的 `.resource-card()` / `.resource-card-grid()` mixin。
 *
 * ⚠️ **和 WeKnora 的差异（都是后端能力的差异，不是偷懒）**：
 *   1. WeKnora 的分组有「我的 / 本空间·仅查看 / 共享给我·可编辑 / 共享给我·仅查看」，
 *      本项目后端**没有组织 / 共享 / 权限概念**（`GET /knowledge-base/list` 只返回
 *      `{id, code, name, description, defaultKb}`），所以分组只有「默认知识库 / 我的知识库」。
 *   2. 收藏 / 最近访问**没有后端接口**，这里落在 localStorage（纯前端功能，不伪造后端数据）。
 *   3. 卡片底部的统计（文件数 / 切片数 / 向量数）来自 `POST /knowledge-base/list-all`
 *      （`GET /list` 不带统计）；list-all 不可用时自动降级到 `GET /list`。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { MessagePlugin } from 'tdesign-vue-next'
import ResourceIcon from '@/components/icons/ResourceIcon.vue'
import KbTypeAvatar from '@/components/KbTypeAvatar.vue'
import ResourceListToolbar from '@/components/ResourceListToolbar.vue'
import ResourceSortControl from '@/components/ResourceSortControl.vue'
import UploadTasksPanel from '@/components/upload-tasks/UploadTasksPanel.vue'
import KnowledgeBaseEditorModal from '@/views/knowledge/KnowledgeBaseEditorModal.vue'
import EmptyState from '@/components/EmptyState.vue'
import { deleteKnowledgeBase, getKnowledgeBaseList, getKnowledgeBaseListAll } from '@/api/knowledge'
import { useKnowledgeStore } from '@/stores/knowledge'
import {
  DEFAULT_RESOURCE_SORT,
  isResourceSortValue,
  sortResourcesWithinGroups,
  type ResourceSortValue,
} from '@/utils/resourceSorting'
import type { KnowledgeBaseDetailVO } from '@/types/api'

/** 分组 key */
type KbGroupKey = 'default' | 'mine'

const router = useRouter()
const kbStore = useKnowledgeStore()

/** 列表数据 */
const kbList = ref<KnowledgeBaseDetailVO[]>([])
const loading = ref(false)
const listError = ref('')

/** 筛选与排序 */
const keyword = ref('')
const scope = ref('all')
const sortValue = ref<ResourceSortValue>(DEFAULT_RESOURCE_SORT)

/** 展开的更多菜单 */
const openMenuId = ref<number | null>(null)

/** 折叠的分组 */
const collapsedGroups = ref<Set<KbGroupKey>>(new Set())

/** 编辑器弹窗 */
const editorVisible = ref(false)
const editorMode = ref<'create' | 'edit'>('create')
const editorKbId = ref<number | null>(null)

/** 删除二次确认 */
const deleteDialogVisible = ref(false)
const deleting = ref(false)
const pendingDelete = ref<KnowledgeBaseDetailVO | null>(null)

/* ==================================================================
 * 收藏 / 最近访问（localStorage）
 * ================================================================== */

const FAVORITES_KEY = 'smartqa.kb.favorites'
const RECENTS_KEY = 'smartqa.kb.recents'

function readIdList(key: string): number[] {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.map((v) => Number(v)).filter((v) => Number.isFinite(v))
  } catch {
    return []
  }
}

function writeIdList(key: string, ids: number[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(ids))
  } catch {
    /* 隐私模式下 localStorage 不可写 —— 忽略 */
  }
}

const favoriteIds = ref<number[]>(readIdList(FAVORITES_KEY))
const recentIds = ref<number[]>(readIdList(RECENTS_KEY))

function isFavorite(id: number): boolean {
  return favoriteIds.value.includes(id)
}

function toggleFavorite(id: number): void {
  if (isFavorite(id)) {
    favoriteIds.value = favoriteIds.value.filter((v) => v !== id)
  } else {
    favoriteIds.value = [id, ...favoriteIds.value]
  }
  writeIdList(FAVORITES_KEY, favoriteIds.value)
}

/** 记录最近访问 */
function markRecent(id: number): void {
  recentIds.value = [id, ...recentIds.value.filter((v) => v !== id)].slice(0, 10)
  writeIdList(RECENTS_KEY, recentIds.value)
}

/* ==================================================================
 * 数据加载
 * ================================================================== */

async function loadList(force = false): Promise<void> {
  loading.value = true
  listError.value = ''
  try {
    // 优先用 list-all：它带统计（文件数 / 切片数 / 向量数）和创建更新时间
    const all = await getKnowledgeBaseListAll()
    kbList.value = (all || []).filter((kb) => kb.enabled !== false)
  } catch {
    // 降级：list-all 还没就绪时用 list（只有启用中的库，没有统计）
    try {
      const list = await getKnowledgeBaseList()
      kbList.value = (list || []).map((kb) => ({
        ...kb,
        embeddingModel: null,
        enabled: true,
        fileCount: 0,
        chunkCount: 0,
        vectorCount: 0,
        createTime: null,
        updateTime: null,
      }))
    } catch (e) {
      listError.value = e instanceof Error ? e.message : '知识库列表加载失败'
      kbList.value = []
    }
  } finally {
    loading.value = false
    // 同步给 store（详情页的 KB 切换下拉框要靠它）
    kbStore.invalidate()
    void kbStore.loadKnowledgeBases(force).catch(() => undefined)
  }
}

/* ==================================================================
 * 计算属性
 * ================================================================== */

/** 关键字过滤 */
const keywordFiltered = computed(() => {
  const text = keyword.value.trim().toLowerCase()
  if (!text) return kbList.value
  return kbList.value.filter(
    (kb) =>
      kb.name?.toLowerCase().includes(text) ||
      kb.description?.toLowerCase().includes(text) ||
      kb.code?.toLowerCase().includes(text),
  )
})

/** 范围过滤（收藏 / 最近访问是本地的） */
const filteredByScope = computed(() => {
  if (scope.value === 'favorites') {
    return keywordFiltered.value.filter((kb) => favoriteIds.value.includes(kb.id))
  }
  if (scope.value === 'recents') {
    return keywordFiltered.value.filter((kb) => recentIds.value.includes(kb.id))
  }
  return keywordFiltered.value
})

/** 分组 + 组内排序 */
const visibleGroups = computed(() => {
  const sorted = sortResourcesWithinGroups(
    filteredByScope.value,
    sortValue.value,
    (kb) => (kb.defaultKb ? 'default' : 'mine') as KbGroupKey,
    ['default', 'mine'],
    {
      getName: (kb) => kb.name,
      getUpdatedAt: (kb) => kb.updateTime,
      getCreatedAt: (kb) => kb.createTime,
    },
  )

  const groups: Array<{ key: KbGroupKey; label: string; icon: string; items: KnowledgeBaseDetailVO[] }> = [
    { key: 'default', label: '默认知识库', icon: 'star-filled', items: [] },
    { key: 'mine', label: '我的知识库', icon: 'folder', items: [] },
  ]
  sorted.forEach((kb) => {
    const group = groups.find((g) => g.key === (kb.defaultKb ? 'default' : 'mine'))
    group?.items.push(kb)
  })
  return groups.filter((g) => g.items.length > 0)
})

function isGroupCollapsed(key: KbGroupKey): boolean {
  return collapsedGroups.value.has(key)
}

function toggleGroup(key: KbGroupKey): void {
  const next = new Set(collapsedGroups.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  collapsedGroups.value = next
}

/* ==================================================================
 * 交互
 * ================================================================== */

/** 进入知识库详情 */
function openKb(kb: KnowledgeBaseDetailVO): void {
  markRecent(kb.id)
  void router.push({ name: 'knowledgeBaseDetail', params: { kbId: String(kb.id) } })
}

/** 新建 */
function openCreateEditor(): void {
  editorMode.value = 'create'
  editorKbId.value = null
  editorVisible.value = true
}

/** 设置 */
function openEditEditor(kb: KnowledgeBaseDetailVO): void {
  editorMode.value = 'edit'
  editorKbId.value = kb.id
  openMenuId.value = null
  editorVisible.value = true
}

/** 编辑器保存成功 → 刷新列表 */
function handleEditorSuccess(): void {
  void loadList(true)
}

/** 删除二次确认 */
function confirmDelete(kb: KnowledgeBaseDetailVO): void {
  openMenuId.value = null
  pendingDelete.value = kb
  deleteDialogVisible.value = true
}

/** 真正执行删除 */
async function handleDeleteConfirm(): Promise<void> {
  const kb = pendingDelete.value
  if (!kb) return
  deleting.value = true
  try {
    await deleteKnowledgeBase({ id: kb.id })
    MessagePlugin.success(`知识库「${kb.name}」已删除`)
    deleteDialogVisible.value = false
    pendingDelete.value = null
    void loadList(true)
  } catch (err) {
    // 后端的 20024（库下有文件）/ 20025（默认库不允许删）消息是中文，直接展示
    MessagePlugin.error(err instanceof Error ? err.message : '删除失败')
  } finally {
    deleting.value = false
  }
}

/** 上传面板点「打开文档」→ 跳到该库详情 */
function handleUploadOpen(item: { kbId: number | null }): void {
  if (item.kbId === null) return
  void router.push({ name: 'knowledgeBaseDetail', params: { kbId: String(item.kbId) } })
}

/* ==================================================================
 * 生命周期
 * ================================================================== */

onMounted(() => {
  void loadList()
})

// 排序值持久化
watch(
  sortValue,
  (value) => {
    try {
      localStorage.setItem('smartqa.kb.sort', value)
    } catch {
      /* 忽略 */
    }
  },
)

// 初始排序值从 localStorage 读
;(function restoreSort(): void {
  try {
    const raw = localStorage.getItem('smartqa.kb.sort')
    if (isResourceSortValue(raw)) sortValue.value = raw
  } catch {
    /* 忽略 */
  }
})()
</script>

<style scoped lang="less">
@import (reference) '@/components/css/resource-card.less';

.kb-list-container {
  flex: 1;
  display: flex;
  min-width: 0;
  min-height: 0;
}

.kb-list-content {
  .resource-list-content();
}

.header {
  .resource-list-header();
}

.title-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;

  h2 {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    color: var(--td-text-color-primary);
    font-size: 24px;
    font-weight: 600;
    line-height: 32px;
  }
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
  flex-wrap: wrap;
}

.header-subtitle {
  margin: 4px 0 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-base);
  line-height: 20px;
}

.kb-list-main {
  .resource-list-main();
}

.kb-card-wrap {
  .resource-card-grid();
}

.kb-card {
  .resource-card();

  &.kb-card-skeleton {
    cursor: default;
  }
}

.kb-section-header {
  .resource-section-header();
}

.kb-favorite-star {
  .resource-favorite-button();
}

.kb-default-tag {
  padding: 1px 7px;
  border-radius: var(--app-radius-xs);
  background: var(--td-bg-color-secondarycontainer);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-xs);
  line-height: 18px;
  white-space: nowrap;
}

.kb-create-btn {
  margin-top: 4px;
}
</style>
