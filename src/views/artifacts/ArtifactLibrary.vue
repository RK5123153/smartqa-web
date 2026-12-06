<template>
  <main class="artifact-page">
    <!-- 页头标题行 -->
    <header class="artifact-header">
      <div class="artifact-title-row">
        <h2>
          <t-icon name="file-paste" size="24px" />
          <span>产物库</span>
        </h2>
        <div class="artifact-header-actions">
          <div class="artifact-search">
            <t-input
              v-model="keyword"
              placeholder="搜索产物"
              aria-label="搜索产物"
              clearable
              @enter="handleSearch"
              @clear="handleSearch"
            >
              <template #prefix-icon><t-icon name="search" size="16px" /></template>
            </t-input>
          </div>
          <t-button
            variant="text"
            theme="default"
            size="small"
            class="artifact-action-btn"
            :loading="loading"
            @click="reload"
          >
            <template #icon><t-icon name="refresh" size="16px" /></template>
            刷新
          </t-button>
        </div>
      </div>
      <p class="artifact-subtitle">{{ subtitle }}</p>
    </header>

    <!-- 工具条：分类 tab -->
    <div class="artifact-toolbar">
      <div class="artifact-filter-tabs" role="tablist" aria-label="产物分类">
        <button
          v-for="category in ARTIFACT_CATEGORIES"
          :key="category.key"
          type="button"
          role="tab"
          class="artifact-filter-tab"
          :class="{ 'is-active': activeCategory === category.key }"
          :aria-selected="activeCategory === category.key"
          @click="selectCategory(category.key)"
        >
          <t-icon :name="category.icon" size="14px" />
          <span>{{ category.label }}</span>
        </button>
      </div>
    </div>

    <!-- 内容区 -->
    <div class="artifact-main">
      <!-- 加载失败 -->
      <EmptyState
        v-if="listError && !loading"
        icon="error-circle"
        title="产物列表加载失败"
        :description="listError"
      >
        <t-button variant="outline" @click="reload">重新加载</t-button>
      </EmptyState>

      <!-- 骨架屏 -->
      <div v-else-if="loading && artifacts.length === 0" class="artifact-row-wrap">
        <div v-for="n in 6" :key="'skel-' + n" class="artifact-row is-skeleton">
          <t-skeleton animation="gradient" :row-col="[{ width: '40%', height: '18px' }]" />
          <t-skeleton animation="gradient" :row-col="[{ width: '100%', height: '12px' }]" />
        </div>
      </div>

      <!-- 列表 -->
      <div v-else-if="artifacts.length" class="artifact-row-wrap">
        <div
          v-for="item in artifacts"
          :key="item.id"
          class="artifact-row"
          role="button"
          tabindex="0"
          @click="openPreview(item)"
          @keydown.enter.prevent="openPreview(item)"
          @keydown.space.prevent="openPreview(item)"
        >
          <t-icon :name="iconOf(item)" size="20px" class="artifact-row__icon" />
          <div class="artifact-row__main">
            <div class="artifact-row__title">
              <span class="artifact-row__name" :title="item.fileName || ''">
                {{ item.fileName || '未命名产物' }}
              </span>
              <t-tag v-if="item.fileType" theme="default" variant="light" size="small">
                {{ item.fileType.toUpperCase() }}
              </t-tag>
              <t-tag v-if="(item.versionCount ?? 0) > 1" theme="default" variant="light" size="small">
                {{ item.versionCount }} 个版本
              </t-tag>
            </div>
            <p class="artifact-row__meta">
              <span v-if="item.sessionTitle">来自会话「{{ item.sessionTitle }}」</span>
              <span v-if="item.fileSize !== null && item.fileSize !== undefined">
                {{ formatSize(item.fileSize) }}
              </span>
              <span v-if="item.createTime">{{ formatTime(item.createTime) }}</span>
            </p>
          </div>
          <div class="artifact-row__actions" @click.stop>
            <t-tooltip content="预览" placement="top">
              <t-button
                variant="text"
                shape="square"
                size="small"
                aria-label="预览"
                @click="openPreview(item)"
              >
                <template #icon><t-icon name="browse" size="16px" /></template>
              </t-button>
            </t-tooltip>
            <t-tooltip content="下载" placement="top">
              <t-button
                variant="text"
                shape="square"
                size="small"
                aria-label="下载"
                :loading="downloadingId === item.id"
                @click="handleDownload(item)"
              >
                <template #icon><t-icon name="download" size="16px" /></template>
              </t-button>
            </t-tooltip>
            <t-tooltip content="删除" placement="top">
              <t-button
                variant="text"
                shape="square"
                size="small"
                aria-label="删除"
                theme="danger"
                @click="confirmDelete(item)"
              >
                <template #icon><t-icon name="delete" size="16px" /></template>
              </t-button>
            </t-tooltip>
          </div>
        </div>

        <!-- 分页 -->
        <div v-if="total > pageSize" class="artifact-pagination">
          <t-pagination
            v-model="currentPage"
            :total="total"
            :page-size="pageSize"
            :show-jumper="true"
            @change="loadList"
          />
        </div>
      </div>

      <!-- 搜索 / 分类无结果 -->
      <EmptyState
        v-else-if="!loading && hasFilter"
        icon="search"
        title="没有找到匹配的产物"
        description="换个关键词或分类试试，或者清空筛选条件。"
      >
        <t-button variant="outline" @click="resetFilters">清空筛选</t-button>
      </EmptyState>

      <!-- 空状态 -->
      <EmptyState
        v-else-if="!loading"
        icon="file-paste"
        title="还没有产物"
        description="对话中生成与解析出来的文档、图片与表格会出现在这里。"
      />
    </div>

    <!-- 预览抽屉 -->
    <ArtifactPreviewDrawer
      :visible="previewVisible"
      :artifact="previewTarget"
      @close="previewVisible = false"
    />

    <!-- 删除二次确认 -->
    <t-dialog
      :visible="deleteDialogVisible"
      header="删除产物"
      :confirm-btn="{ content: '删除', theme: 'danger', loading: deleting }"
      cancel-btn="取消"
      :close-on-esc="true"
      :close-on-overlay-click="false"
      @confirm="handleDeleteConfirm"
      @close="deleteDialogVisible = false"
    >
      确定要删除产物「{{ pendingDelete?.fileName || '未命名产物' }}」吗？删除后该源文件的全部版本都会被移除，且不可恢复。
    </t-dialog>
  </main>
</template>

<script setup lang="ts">
/**
 * 产物库
 * ---------------------------------------------------------------
 * 接入 `smartqa-service` §产物库（5 条，模块 smartqa-chat）：
 *   `POST /v13/artifact/list`、`POST /v13/artifact/delete`、
 *   `GET /v13/artifact/download`、`GET /v13/artifact/content`、`GET /v13/artifact/categories`
 *
 * 🔴 **口径**：
 *   - 分类 tab → **扩展名白名单数组** `fileTypes`（后端按扩展名过滤，前端照抄）；
 *     「全部」不传 `fileTypes`。
 *   - 搜索 → `keyword`。
 *   - `ArtifactVO.fileType` = **扩展名**（`pdf` / `docx` / `png` …）；
 *     `ArtifactContentVO.fileType` = **预览类型**（`markdown` / `pdf` / `text`）—— 同名不同义。
 *   - **列表不返 URL**：`sourcePath` 是存储相对路径，下载走独立端点。
 *   - `index` 是对外协议名（数据库列叫 `artifact_idx`），前端只用 `index`。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import EmptyState from '@/components/EmptyState.vue'
import ArtifactPreviewDrawer from '@/views/artifacts/ArtifactPreviewDrawer.vue'
import {
  ARTIFACT_CATEGORIES,
  deleteArtifact,
  downloadArtifact,
  findArtifactCategory,
  listArtifacts,
  type ArtifactCategoryKey,
} from '@/api/artifact'
import { getFileIcon } from '@/utils/fileFormat'
import type { Artifact } from '@/types/artifact'

/** 每页条数（后端 `BasePageQuery` 默认 10，上限 100） */
const PAGE_SIZE = 10

/** 列表数据 */
const artifacts = ref<Artifact[]>([])
const loading = ref(false)
const listError = ref('')
const total = ref(0)
const currentPage = ref(1)
const pageSize = PAGE_SIZE

/** 筛选 */
const keyword = ref('')
const activeCategory = ref<ArtifactCategoryKey>('all')

/** 预览 */
const previewVisible = ref(false)
const previewTarget = ref<Artifact | null>(null)

/** 删除 */
const deleteDialogVisible = ref(false)
const deleting = ref(false)
const pendingDelete = ref<Artifact | null>(null)

/** 正在下载的行 */
const downloadingId = ref<number | null>(null)

/** 是否带了筛选条件（区分「没有产物」和「没搜到」） */
const hasFilter = computed(
  () => keyword.value.trim() !== '' || activeCategory.value !== 'all',
)

/** 副标题 */
const subtitle = computed(() =>
  total.value > 0
    ? `共 ${total.value} 个产物`
    : '集中查看对话中生成与解析出来的文档、图片与表格。',
)

/** 文件图标（按文件名推断） */
function iconOf(item: Artifact): string {
  return getFileIcon({ fileName: item.fileName ?? undefined, fileType: item.fileType })
}

/** 字节数 → 可读文案 */
function formatSize(size: number): string {
  if (!Number.isFinite(size) || size < 0) return '-'
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  if (size < 1024 * 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`
  return `${(size / 1024 / 1024 / 1024).toFixed(1)} GB`
}

/** ISO-8601 → 本地时间 */
function formatTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('zh-CN', { hour12: false })
}

/* ==================================================================
 * 数据加载
 * ================================================================== */

async function loadList(): Promise<void> {
  loading.value = true
  listError.value = ''
  try {
    const category = findArtifactCategory(activeCategory.value)
    const text = keyword.value.trim()
    const meta = await listArtifacts({
      current: currentPage.value,
      size: pageSize,
      // 「全部」不传 fileTypes —— 传空数组会被后端当成「什么都不过滤」以外的口径
      ...(category.fileTypes.length ? { fileTypes: category.fileTypes } : {}),
      ...(text ? { keyword: text } : {}),
    })
    artifacts.value = meta.data
    total.value = meta.total ?? meta.data.length
  } catch (e) {
    listError.value = e instanceof Error ? e.message : '产物列表加载失败'
    artifacts.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

function reload(): void {
  void loadList()
}

/** 搜索（回车 / 清空时触发） */
function handleSearch(): void {
  currentPage.value = 1
  void loadList()
}

/** 切分类 tab */
function selectCategory(key: ArtifactCategoryKey): void {
  if (activeCategory.value === key) return
  activeCategory.value = key
  currentPage.value = 1
  void loadList()
}

/** 清空筛选 */
function resetFilters(): void {
  keyword.value = ''
  activeCategory.value = 'all'
  currentPage.value = 1
  void loadList()
}

/* ==================================================================
 * 交互
 * ================================================================== */

/** 打开预览抽屉 */
function openPreview(item: Artifact): void {
  previewTarget.value = item
  previewVisible.value = true
}

/**
 * 下载 —— 走独立端点 `GET /v13/artifact/download`。
 *
 * ⚠️ 列表**不返 URL**，`sourcePath` 是存储相对路径不是可访问 URL，
 *    所以这里必须自己拉字节再起 objectURL。
 */
async function handleDownload(item: Artifact): Promise<void> {
  if (downloadingId.value !== null) return
  downloadingId.value = item.id
  try {
    const blob = await downloadArtifact({ id: item.id })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = item.fileName || `artifact-${item.id}`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  } catch (e) {
    MessagePlugin.error(e instanceof Error ? e.message : '下载失败')
  } finally {
    downloadingId.value = null
  }
}

/** 删除二次确认 */
function confirmDelete(item: Artifact): void {
  pendingDelete.value = item
  deleteDialogVisible.value = true
}

/** 真正执行删除（墓碑软删，删的是这份源文件的全部版本） */
async function handleDeleteConfirm(): Promise<void> {
  const target = pendingDelete.value
  if (!target) return
  deleting.value = true
  try {
    const result = await deleteArtifact({ id: target.id })
    MessagePlugin.success(
      `产物「${result?.fileName || target.fileName || '未命名产物'}」已删除（${result?.deleted ?? 1} 个版本）`,
    )
    deleteDialogVisible.value = false
    pendingDelete.value = null
    if (previewTarget.value?.id === target.id) {
      previewVisible.value = false
      previewTarget.value = null
    }
    // 删掉当前页最后一条时回退一页
    if (artifacts.value.length === 1 && currentPage.value > 1) currentPage.value -= 1
    void loadList()
  } catch (e) {
    // 后端的中文 message 直接展示（20040 产物不存在 / 20043 / 20044）
    MessagePlugin.error(e instanceof Error ? e.message : '删除失败')
  } finally {
    deleting.value = false
  }
}

/* ==================================================================
 * 生命周期
 * ================================================================== */

onMounted(() => {
  void loadList()
})

// 预览抽屉关掉时清掉目标，避免下次打开闪一下旧内容
watch(previewVisible, (visible) => {
  if (!visible) previewTarget.value = null
})
</script>

<style scoped lang="less">
.artifact-page {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: var(--app-space-5) var(--app-space-8) 0;
  background: var(--td-bg-color-page);
  color: var(--td-text-color-primary);
}

.artifact-header {
  flex-shrink: 0;
  margin-bottom: var(--app-space-3);
}

.artifact-title-row {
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

.artifact-header-actions {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
}

.artifact-search {
  flex-shrink: 0;
  width: 260px;

  :deep(.t-input) {
    border-radius: var(--app-radius-sm);
  }
}

.artifact-action-btn {
  width: auto;
  min-height: 32px;
  padding: 0 var(--app-space-3);
  gap: var(--app-space-2);
  font-size: var(--app-text-md);
  color: var(--td-text-color-primary);
  background: var(--td-bg-color-container);
  box-shadow: none;

  &:hover:not(:disabled) {
    background: var(--td-bg-color-container-hover);
  }
}

.artifact-subtitle {
  margin: var(--app-space-1) 0 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-base);
  line-height: 20px;
}

.artifact-toolbar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  min-height: 44px;
  padding-bottom: var(--app-space-2);
  border-bottom: 1px solid var(--td-component-stroke);
}

.artifact-filter-tabs {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  overflow-x: auto;
  scrollbar-width: none;
}

.artifact-filter-tab {
  position: relative;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: var(--app-space-1);
  height: 32px;
  padding: 0 var(--app-space-3);
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--td-text-color-secondary);
  font: inherit;
  font-size: var(--app-text-base);
  cursor: pointer;
  transition: background var(--app-motion-fast) ease, color var(--app-motion-fast) ease;

  &:hover {
    background: var(--td-bg-color-container-hover);
    color: var(--td-text-color-primary);
  }

  &.is-active {
    background: var(--td-bg-color-secondarycontainer);
    color: var(--td-brand-color);
    font-weight: 600;
  }
}

.artifact-main {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
}

.artifact-row-wrap {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-2);
  padding: var(--app-space-3) 0 var(--app-space-6);
}

.artifact-row {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  padding: var(--app-space-3) var(--app-space-4);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-container);
  cursor: pointer;
  transition: border-color var(--app-motion-fast) ease, background var(--app-motion-fast) ease;

  &:hover {
    border-color: var(--td-brand-color);
    background: var(--td-bg-color-container-hover);
  }

  &.is-skeleton {
    flex-direction: column;
    align-items: stretch;
    gap: var(--app-space-2);
    cursor: default;

    &:hover {
      border-color: var(--td-component-stroke);
      background: var(--td-bg-color-container);
    }
  }
}

.artifact-row__icon {
  flex-shrink: 0;
  color: var(--td-text-color-secondary);
}

.artifact-row__main {
  flex: 1;
  min-width: 0;
}

.artifact-row__title {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  min-width: 0;
}

.artifact-row__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-base);
  font-weight: 500;
  line-height: 22px;
}

.artifact-row__meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--app-space-3);
  margin: var(--app-space-1) 0 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 16px;
}

.artifact-row__actions {
  display: flex;
  align-items: center;
  gap: var(--app-space-1);
  flex-shrink: 0;
}

.artifact-pagination {
  display: flex;
  justify-content: flex-end;
  padding-top: var(--app-space-3);
}

@media (max-width: 720px) {
  .artifact-page {
    padding: var(--app-space-4) var(--app-space-4) 0;
  }

  .artifact-search {
    width: 180px;
  }
}
</style>
