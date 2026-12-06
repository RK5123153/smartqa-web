<template>
  <div class="knowledge-layout">
    <!-- 头部 -->
    <div class="document-header">
      <div class="document-header-title">
        <div class="document-title-row">
          <h2 class="document-breadcrumb">
            <button type="button" class="breadcrumb-link" @click="goToKbList">知识库</button>
            <t-icon name="chevron-right" class="breadcrumb-separator" />
            <KBSwitcherDropdown
              v-if="kbSwitcherList.length"
              :kb-list="kbSwitcherList"
              :current-kb-id="kbId"
              @select="handleSwitchKb"
            >
              <button type="button" class="breadcrumb-link dropdown" :disabled="!kbId">
                <template v-if="!kbInfo">
                  <t-skeleton animation="gradient" :row-col="[{ width: '120px', height: '20px' }]" />
                </template>
                <template v-else>
                  <span>{{ kbInfo.name }}</span>
                  <t-icon name="chevron-down" />
                </template>
              </button>
            </KBSwitcherDropdown>
            <button v-else type="button" class="breadcrumb-link" :disabled="!kbId">
              <template v-if="!kbInfo">
                <t-skeleton animation="gradient" :row-col="[{ width: '120px', height: '20px' }]" />
              </template>
              <template v-else>{{ kbInfo.name }}</template>
            </button>
          </h2>

          <div class="kb-title-actions">
            <KBInfoPopover
              v-if="kbInfo"
              :kb-info="kbInfo"
              :supported-file-types="SUPPORTED_EXTENSIONS"
            />
            <t-tooltip content="知识库设置" placement="top">
              <button
                type="button"
                class="kb-settings-button"
                aria-label="知识库设置"
                :disabled="!kbId"
                @click="openEditor"
              >
                <t-icon name="setting" size="16px" />
              </button>
            </t-tooltip>
          </div>
        </div>

        <p v-if="kbInfo?.description" class="document-subtitle">{{ kbInfo.description }}</p>
      </div>
    </div>

    <!-- 主体 -->
    <div class="knowledge-main">
      <!-- 文件夹树侧栏（路径串模型：根目录 = 空串，不是 /） -->
      <aside class="kb-folder-sidebar" aria-label="文件夹">
        <div class="kb-folder-sidebar__head">
          <span class="kb-folder-sidebar__title">文件夹</span>
          <t-tooltip content="刷新文件夹树" placement="right">
            <button
              type="button"
              class="kb-folder-refresh"
              aria-label="刷新文件夹树"
              :disabled="folderTreeLoading"
              @click="loadFolderTree"
            >
              <t-icon name="refresh" size="14px" />
            </button>
          </t-tooltip>
        </div>

        <div class="kb-folder-tree" role="tree" aria-label="文件夹树">
          <!-- 「全部文档」= 走原有的 /file/list（服务端搜索 / 状态筛选） -->
          <button
            type="button"
            class="kb-folder-node"
            :class="{ 'is-active': selectedFolderPath === null }"
            role="treeitem"
            :aria-selected="selectedFolderPath === null"
            @click="selectFolder(null)"
          >
            <t-icon name="folder" size="16px" class="kb-folder-node__icon" />
            <span class="kb-folder-node__name">全部文档</span>
            <span class="kb-folder-node__count">{{ folderTree?.totalDocumentCount ?? totalDocuments }}</span>
          </button>

          <!-- 根目录（path = ""）只在真的有文件夹时才单独列出来 -->
          <button
            v-if="folderTree && folderTree.folders.length"
            type="button"
            class="kb-folder-node"
            :class="{ 'is-active': selectedFolderPath === '' }"
            role="treeitem"
            :aria-selected="selectedFolderPath === ''"
            @click="selectFolder('')"
          >
            <t-icon name="folder-open" size="16px" class="kb-folder-node__icon" />
            <span class="kb-folder-node__name">根目录</span>
            <span class="kb-folder-node__count">{{ folderTree.rootDocumentCount }}</span>
          </button>

          <!-- 文件夹节点（先序拍平，用缩进表达层级） -->
          <div
            v-for="entry in flatFolders"
            :key="entry.node.path"
            class="kb-folder-row"
            :class="{ 'is-active': selectedFolderPath === entry.node.path }"
            :style="{ paddingLeft: `calc(var(--app-space-3) * ${entry.depth + 1})` }"
          >
            <button
              type="button"
              class="kb-folder-node kb-folder-node--nested"
              role="treeitem"
              :aria-selected="selectedFolderPath === entry.node.path"
              :title="entry.node.path"
              @click="selectFolder(entry.node.path)"
            >
              <t-icon name="folder" size="16px" class="kb-folder-node__icon" />
              <span class="kb-folder-node__name">{{ entry.node.name }}</span>
              <span class="kb-folder-node__count">{{ entry.node.totalCount }}</span>
            </button>
            <div class="kb-folder-row__actions">
              <t-tooltip content="重命名 / 换上级文件夹" placement="top">
                <button
                  type="button"
                  class="kb-folder-action"
                  aria-label="重命名文件夹"
                  @click="openFolderRename(entry.node)"
                >
                  <t-icon name="edit" size="14px" />
                </button>
              </t-tooltip>
              <t-tooltip content="删除文件夹（文件会移回根目录，不会被删除）" placement="top">
                <button
                  type="button"
                  class="kb-folder-action is-danger"
                  aria-label="删除文件夹"
                  @click="openFolderDelete(entry.node)"
                >
                  <t-icon name="delete" size="14px" />
                </button>
              </t-tooltip>
            </div>
          </div>

          <p v-if="!folderTreeLoading && folderTree && !folderTree.folders.length" class="kb-folder-hint">
            还没有文件夹。把文档移动到文件夹后，这里才会出现目录。
          </p>
        </div>
      </aside>

      <div class="tag-content">
        <div class="doc-card-area">
          <!-- 筛选栏 -->
          <div class="doc-filter-bar">
            <nav class="doc-folder-path" aria-label="文档路径">
              <span class="doc-folder-path__crumb" :title="kbInfo?.name">{{ kbInfo?.name || '知识库' }}</span>
              <template v-if="selectedFolderPath !== null">
                <t-icon name="chevron-right" class="doc-folder-path__sep" />
                <span class="doc-folder-path__crumb is-current" :title="selectedFolderPath || '根目录'">
                  {{ selectedFolderPath || '根目录' }}
                </span>
              </template>
              <span v-if="!docListLoading" class="doc-folder-path__count">
                {{ totalDocuments }} 个文档
                <template v-if="activeFilterCount">（已筛选 {{ filteredDocuments.length }}）</template>
              </span>
            </nav>

            <div class="doc-filter-bar__trailing">
              <t-input
                v-model.trim="docSearchKeyword"
                class="doc-search-input"
                placeholder="搜索文档"
                aria-label="搜索文档"
                clearable
                @clear="reloadDocs"
                @enter="reloadDocs"
              >
                <template #prefix-icon><t-icon name="search" size="16px" /></template>
              </t-input>

              <t-popup
                v-model:visible="filtersExpanded"
                trigger="click"
                placement="bottom-right"
                overlay-class-name="document-filter-popup"
                :overlay-inner-style="{ padding: 0 }"
              >
                <button
                  type="button"
                  class="doc-filter-toggle"
                  :class="{ active: filtersExpanded || activeFilterCount > 0 }"
                  :aria-expanded="filtersExpanded"
                  aria-controls="document-filters"
                >
                  <t-icon name="filter" size="16px" />
                  筛选
                  <span v-if="activeFilterCount" class="doc-filter-count">{{ activeFilterCount }}</span>
                </button>
                <template #content>
                  <section id="document-filters" class="doc-filter-panel" aria-label="文档筛选">
                    <header class="doc-filter-panel__header">
                      <strong>筛选</strong>
                      <button type="button" :disabled="!activeFilterCount" @click="clearDocumentFilters">
                        清空筛选
                      </button>
                    </header>
                    <div class="doc-filter-panel__fields">
                      <div class="doc-filter-field">
                        <span>处理状态</span>
                        <t-select
                          v-model="selectedStatus"
                          :options="statusOptions"
                          placeholder="全部状态"
                          clearable
                          @change="reloadDocs"
                        />
                      </div>
                      <div class="doc-filter-field">
                        <span>文件类型</span>
                        <t-select
                          v-model="selectedFileType"
                          :options="fileTypeOptions"
                          placeholder="全部类型"
                          clearable
                        />
                      </div>
                    </div>
                  </section>
                </template>
              </t-popup>

              <div class="doc-view-toggle" role="group" aria-label="视图切换">
                <t-tooltip content="网格视图" placement="top">
                  <button
                    type="button"
                    class="doc-view-toggle-btn"
                    :class="{ active: viewMode === 'grid' }"
                    aria-label="网格视图"
                    :aria-pressed="viewMode === 'grid'"
                    @click="setViewMode('grid')"
                  >
                    <t-icon name="view-module" size="16px" />
                  </button>
                </t-tooltip>
                <t-tooltip content="列表视图" placement="top">
                  <button
                    type="button"
                    class="doc-view-toggle-btn"
                    :class="{ active: viewMode === 'list' }"
                    aria-label="列表视图"
                    :aria-pressed="viewMode === 'list'"
                    @click="setViewMode('list')"
                  >
                    <t-icon name="view-list" size="16px" />
                  </button>
                </t-tooltip>
              </div>

              <t-button
                v-if="kbId !== null"
                theme="primary"
                size="small"
                class="doc-action-btn"
                @click="uploadModalVisible = true"
              >
                <template #icon><t-icon name="upload" size="16px" /></template>
                上传文档
              </t-button>

              <t-button
                v-if="kbId !== null"
                theme="default"
                variant="outline"
                size="small"
                class="doc-action-btn"
                :disabled="!filteredDocuments.length"
                @click="openMoveDialog"
              >
                <template #icon><t-icon name="folder-add" size="16px" /></template>
                移动到文件夹
              </t-button>

              <t-button
                v-if="kbId !== null"
                theme="default"
                variant="outline"
                size="small"
                class="doc-action-btn"
                @click="qaDrawerVisible = true"
              >
                <template #icon><t-icon name="chat-bubble" size="16px" /></template>
                对话问答
              </t-button>
            </div>
          </div>

          <!-- 列表主体 -->
          <div class="doc-scroll-container">
            <!-- 骨架屏 -->
            <div v-if="docListLoading && !documents.length" class="doc-card-list doc-card-list-animated">
              <div v-for="n in 8" :key="'doc-skel-' + n" class="knowledge-card knowledge-card-skeleton">
                <div class="card-content">
                  <div class="card-content-nav">
                    <t-skeleton animation="gradient" :row-col="[{ width: '70%', height: '18px' }]" />
                  </div>
                  <t-skeleton animation="gradient"
                    :row-col="[{ width: '100%', height: '14px' }, { width: '60%', height: '14px' }]" />
                </div>
                <div class="card-bottom">
                  <t-skeleton animation="gradient"
                    :row-col="[[{ width: '80px', height: '14px' }, { width: '40px', height: '18px', type: 'rect' }]]" />
                </div>
              </div>
            </div>

            <!-- 网格视图 -->
            <DocumentCardView
              v-else-if="filteredDocuments.length && viewMode === 'grid'"
              :items="filteredDocuments"
              @preview="openPreview"
              @remark="openRemarkEditor"
              @revectorize="handleReVectorize"
              @delete="confirmDeleteDoc"
            />

            <!-- 列表视图 -->
            <DocumentListView
              v-else-if="filteredDocuments.length && viewMode === 'list'"
              :items="filteredDocuments"
              @preview="openPreview"
              @remark="openRemarkEditor"
              @revectorize="handleReVectorize"
              @delete="confirmDeleteDoc"
            />

            <!-- 空状态 -->
            <div v-else-if="!docListLoading" class="doc-empty-state">
              <EmptyState
                v-if="docSearchKeyword.trim() || activeFilterCount"
                icon="search"
                title="没有匹配的文档"
                description="换个关键词或清空筛选条件试试。"
              >
                <t-button variant="outline" @click="clearDocumentFilters">清空筛选</t-button>
              </EmptyState>
              <EmptyState
                v-else
                icon="file"
                title="这个知识库还没有文档"
                description="上传 Markdown / PDF / Word / TXT 文档，切分并向量化后就能对它提问了。"
              >
                <t-button theme="primary" @click="uploadModalVisible = true">
                  <template #icon><t-icon name="upload" /></template>
                  上传文档
                </t-button>
              </EmptyState>
            </div>

            <!-- 分页 -->
            <div v-if="totalDocuments > pageSize" class="doc-pagination">
              <t-pagination
                v-model="currentPage"
                :total="totalDocuments"
                :page-size="pageSize"
                :show-jumper="true"
                @change="reloadDocs"
              />
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 上传弹窗 -->
    <KnowledgeFileUploadModal
      v-model:visible="uploadModalVisible"
      :kb-id="kbIdNumber"
      :kb-name="kbInfo?.name"
      @done="handleUploadDone"
    />

    <!-- 文档预览 -->
    <DocumentPreview
      :visible="previewVisible"
      :file-id="previewFileId"
      :file-name="previewFileName"
      @close="previewVisible = false"
    />

    <!-- 知识库问答 -->
    <KbQaDrawer
      :visible="qaDrawerVisible"
      :kb-id="kbIdNumber"
      :kb-name="kbInfo?.name"
      @close="qaDrawerVisible = false"
    />

    <!-- 知识库设置 -->
    <KnowledgeBaseEditorModal
      :visible="editorVisible"
      mode="edit"
      :kb-id="kbIdNumber"
      @update:visible="editorVisible = $event"
      @success="handleEditorSuccess"
    />

    <!-- 改备注 -->
    <t-dialog
      :visible="remarkDialogVisible"
      header="修改备注"
      :confirm-btn="{ content: '保存', loading: savingRemark }"
      cancel-btn="取消"
      @confirm="submitRemark"
      @close="remarkDialogVisible = false"
    >
      <t-textarea
        v-model="remarkText"
        placeholder="给这个文档写点备注，方便后续辨认"
        :maxlength="500"
        :autosize="{ minRows: 3, maxRows: 8 }"
      />
    </t-dialog>

    <!-- 删除确认 -->
    <t-dialog
      :visible="deleteDialogVisible"
      header="删除文档"
      :confirm-btn="{ content: '删除', theme: 'danger', loading: deleting }"
      cancel-btn="取消"
      :close-on-overlay-click="false"
      @confirm="submitDeleteDoc"
      @close="deleteDialogVisible = false"
    >
      确定要删除「{{ pendingDeleteDoc?.originalFileName }}」吗？删除后该文档的切片和向量也会一并移除。
    </t-dialog>

    <!-- 移动文档到文件夹 -->
    <t-dialog
      :visible="moveDialogVisible"
      header="移动到文件夹"
      :confirm-btn="{ content: '移动', loading: moving, disabled: !moveSelectedIds.length }"
      cancel-btn="取消"
      :close-on-overlay-click="false"
      @confirm="submitMove"
      @close="moveDialogVisible = false"
    >
      <div class="folder-dialog">
        <p class="folder-dialog__hint">
          勾选要移动的文档，再选目标文件夹。目标选「根目录」= 移出文件夹。
        </p>

        <div class="folder-dialog__field">
          <span>目标文件夹</span>
          <t-select v-model="moveTargetPath" placeholder="选择目标文件夹">
            <t-option value="" label="根目录" />
            <t-option
              v-for="opt in folderPathOptions"
              :key="opt.value"
              :value="opt.value"
              :label="opt.label"
            />
          </t-select>
        </div>

        <div class="folder-dialog__field">
          <span>文档（已选 {{ moveSelectedIds.length }} / {{ filteredDocuments.length }}）</span>
          <div class="folder-dialog__files">
            <label v-for="doc in filteredDocuments" :key="doc.id" class="folder-dialog__file">
              <t-checkbox
                :checked="moveSelectedIds.includes(doc.id)"
                @change="(checked: boolean) => toggleMoveDoc(doc.id, checked)"
              />
              <span class="folder-dialog__file-name" :title="doc.originalFileName">
                {{ doc.originalFileName }}
              </span>
            </label>
          </div>
        </div>
      </div>
    </t-dialog>

    <!-- 重命名文件夹 / 换上级文件夹 -->
    <t-dialog
      :visible="renameDialogVisible"
      header="重命名文件夹"
      :confirm-btn="{ content: '保存', loading: renamingFolder }"
      cancel-btn="取消"
      :close-on-overlay-click="false"
      @confirm="submitFolderRename"
      @close="renameDialogVisible = false"
    >
      <div class="folder-dialog">
        <p class="folder-dialog__hint">
          当前路径：<code>{{ renameTarget?.path }}</code>
        </p>

        <div class="folder-dialog__field">
          <span>新名称</span>
          <t-input
            v-model.trim="renameNewName"
            placeholder="只改末段名称"
            :maxlength="128"
            clearable
          />
        </div>

        <div class="folder-dialog__field">
          <span>上级文件夹</span>
          <t-select v-model="renameParentPath" placeholder="根目录">
            <t-option value="" label="根目录" />
            <t-option
              v-for="opt in renameParentOptions"
              :key="opt.value"
              :value="opt.value"
              :label="opt.label"
            />
          </t-select>
        </div>

        <p v-if="renameError" class="folder-dialog__error">{{ renameError }}</p>
        <p class="folder-dialog__note">
          没有「新建空文件夹」能力 —— 文件夹是从文档的路径串现算出来的，
          文件全被移走后文件夹会自动消失。
        </p>
      </div>
    </t-dialog>

    <!-- 删除文件夹 -->
    <t-dialog
      :visible="folderDeleteVisible"
      header="删除文件夹"
      :confirm-btn="{ content: '删除文件夹', theme: 'danger', loading: deletingFolder }"
      cancel-btn="取消"
      :close-on-overlay-click="false"
      @confirm="submitFolderDelete"
      @close="folderDeleteVisible = false"
    >
      <div class="folder-dialog">
        <p class="folder-dialog__warn">
          ⚠️ <b>删除文件夹不会删除文件。</b>
        </p>
        <p class="folder-dialog__hint">
          文件夹「<code>{{ folderDeleteTarget?.path }}</code>」（含子文件夹）里的
          <b>{{ folderDeleteTarget?.totalCount ?? 0 }}</b> 个文档会<b>全部挪到根目录</b>，
          文档本身、切片和向量都不受影响。
        </p>
      </div>
    </t-dialog>

    <!-- 全局上传进度面板 -->
    <UploadTasksPanel @open="handleUploadOpen" />
  </div>
</template>

<script setup lang="ts">
/**
 * 知识库详情页
 * ---------------------------------------------------------------
 * 照抄 WeKnora `src/views/knowledge/KnowledgeBase.vue` 的结构：
 *   `.knowledge-layout > (.document-header + .knowledge-main > (.kb-folder-sidebar + .tag-content > .doc-card-area))`
 *   筛选栏 = 面包屑 + 数量 | 搜索框 | 筛选弹层 | 视图切换 | 操作按钮
 *
 * ⚠️ **和 WeKnora 的差异（后端能力差异）**：
 *   1. **没有 Wiki / 图谱 / 画廊标签页**：后端没有对应数据。
 *   2. 文档操作只有「预览 / 改备注 / 重新切分 / 删除」+「移动到文件夹」
 *      （后端就这几个接口）。
 *
 * ⚠️ **文件夹是「路径串模型」，不是文件夹表**（后端 `db/30_knowledge_folder.sql`）：
 *   - 根目录 = **空串**（**不是 `/`**），`NULL` ≡ 根目录，路径**无前导斜杠**
 *   - 层级 ≤ 16 / 单段 ≤ 128 / 总长 ≤ 1024，超了后端抛 `20085`（**不截断**）
 *   - **没有「新建空文件夹」** —— 路径必须挂在至少一个文件上，所以侧栏**不放**那个按钮
 *   - `folder/delete` = 把文件夹（含子树）里的文件**全部挪到根目录**，**不删文件**
 *   - 文件夹里的文件全被移走后，该文件夹自动从树上消失
 *
 * ⚠️ **状态是异步的**：合并完成后还要切分 + 向量化（worker 进程跑），
 *    所以这里在**有「处理中」文件时**才轮询（3.5 秒一次），没有就不轮询。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { MessagePlugin } from 'tdesign-vue-next'
import KBSwitcherDropdown from '@/components/KBSwitcherDropdown.vue'
import KBInfoPopover from '@/components/KBInfoPopover.vue'
import DocumentPreview from '@/components/document-preview.vue'
import KnowledgeFileUploadModal from '@/components/KnowledgeFileUploadModal.vue'
import KbQaDrawer from '@/components/KbQaDrawer.vue'
import UploadTasksPanel from '@/components/upload-tasks/UploadTasksPanel.vue'
import KnowledgeBaseEditorModal from '@/views/knowledge/KnowledgeBaseEditorModal.vue'
import DocumentCardView from '@/views/knowledge/components/DocumentCardView.vue'
import DocumentListView from '@/views/knowledge/components/DocumentListView.vue'
import EmptyState from '@/components/EmptyState.vue'
import {
  deleteFile,
  deleteUpload,
  getFileList,
  getKnowledgeBaseDetail,
  reVectorize,
  updateFileRemark,
} from '@/api/knowledge'
import {
  deleteFolder,
  getFolderFileList,
  getFolderTree,
  moveFilesToFolder,
  renameFolder,
} from '@/api/knowledge/folder'
import { useKnowledgeStore } from '@/stores/knowledge'
import { useUploadTasksStore } from '@/stores/uploadTasks'
import { UPLOAD_EXTENSIONS, validateUploadFile } from '@/utils/uploadConstants'
import { FILE_STATUS, fileStatusText, isFileProcessing } from '@/utils/fileStatus'
import { formatFileSize } from '@/utils/fileFormat'
import {
  checkFolderPath,
  folderParentOf,
  joinFolderPath,
  type FolderFileItemVO,
  type FolderNodeVO,
  type FolderTreeVO,
} from '@/types/knowledgeExt'
import type { MdFileVO, KnowledgeBaseDetailVO, FileListStatus } from '@/types/api'

/** 支持的文件扩展名（与上传弹窗共用同一份白名单） */
const SUPPORTED_EXTENSIONS = UPLOAD_EXTENSIONS

/** 轮询间隔（毫秒） */
const POLL_INTERVAL_MS = 3500

/** 每页条数 */
const pageSize = 50

const route = useRoute()
const router = useRouter()
const kbStore = useKnowledgeStore()
const uploadStore = useUploadTasksStore()

/* ==================================================================
 * 路由 / 知识库信息
 * ================================================================== */

/** 当前知识库 id（string 形态） */
const kbId = computed(() => (route.params.kbId ? String(route.params.kbId) : ''))

/** 当前知识库 id（number 形态；发请求用） */
const kbIdNumber = computed<number | null>(() => {
  const parsed = Number(kbId.value)
  return kbId.value && Number.isFinite(parsed) ? parsed : null
})

/** 知识库详情 */
const kbInfo = ref<KnowledgeBaseDetailVO | null>(null)

/** 切换下拉框的数据 */
const kbSwitcherList = computed(() =>
  kbStore.knowledgeBases.map((kb) => ({ id: String(kb.id), name: kb.name, type: 'document' })),
)

/* ==================================================================
 * 文档列表
 * ================================================================== */

const documents = ref<MdFileVO[]>([])
const docListLoading = ref(false)
const totalDocuments = ref(0)
const currentPage = ref(1)

/** 搜索 / 筛选 */
const docSearchKeyword = ref('')
const selectedStatus = ref<number | null>(null)
const selectedFileType = ref<string | null>(null)
const filtersExpanded = ref(false)

/** 视图模式 */
type ViewMode = 'grid' | 'list'
const VIEW_MODE_KEY = 'smartqa.kb.docs.viewMode'
const viewMode = ref<ViewMode>('grid')

/** 各类弹层 */
const uploadModalVisible = ref(false)
const previewVisible = ref(false)
const previewFileId = ref<number | null>(null)
const previewFileName = ref('')
const qaDrawerVisible = ref(false)
const editorVisible = ref(false)
const remarkDialogVisible = ref(false)
const remarkText = ref('')
const savingRemark = ref(false)
const remarkTarget = ref<MdFileVO | null>(null)
const deleteDialogVisible = ref(false)
const deleting = ref(false)
const pendingDeleteDoc = ref<MdFileVO | null>(null)

/* ==================================================================
 * 文件夹（路径串模型）
 * ================================================================== */

/**
 * 当前选中的文件夹路径。
 *
 * - `null`  = 「全部文档」→ 走原有的 `POST /file/list`（服务端搜索 / 状态筛选）
 * - `''`    = 根目录 → 走 `POST /folder/file/list`
 * - `'a/b'` = 该文件夹 → 走 `POST /folder/file/list`
 */
const selectedFolderPath = ref<string | null>(null)
const folderTree = ref<FolderTreeVO | null>(null)
const folderTreeLoading = ref(false)

/** 移动文档弹窗 */
const moveDialogVisible = ref(false)
const moveSelectedIds = ref<number[]>([])
const moveTargetPath = ref<string>('')
const moving = ref(false)

/** 重命名文件夹弹窗 */
const renameDialogVisible = ref(false)
const renameTarget = ref<FolderNodeVO | null>(null)
const renameNewName = ref('')
const renameParentPath = ref('')
const renameError = ref('')
const renamingFolder = ref(false)

/** 删除文件夹弹窗 */
const folderDeleteVisible = ref(false)
const folderDeleteTarget = ref<FolderNodeVO | null>(null)
const deletingFolder = ref(false)

/* ==================================================================
 * 计算属性
 * ================================================================== */

/** 状态筛选项 */
const statusOptions = computed(() => [
  { label: '上传中', value: FILE_STATUS.Uploading },
  { label: '待处理', value: FILE_STATUS.Pending },
  { label: '向量化中', value: FILE_STATUS.Vectorizing },
  { label: '已完成', value: FILE_STATUS.Completed },
  { label: '处理失败', value: FILE_STATUS.Failed },
])

/** 文件类型筛选项（按当前列表里实际出现的扩展名动态生成） */
const fileTypeOptions = computed(() => {
  const types = new Set<string>()
  documents.value.forEach((doc) => {
    const name = doc.originalFileName ?? ''
    const ext = name.includes('.') ? name.split('.').pop()?.toLowerCase() : ''
    if (ext) types.add(ext)
  })
  return Array.from(types)
    .sort()
    .map((ext) => ({ label: `.${ext}`, value: ext }))
})

/** 生效的筛选条件个数 */
const activeFilterCount = computed(
  () => (selectedStatus.value !== null ? 1 : 0) + (selectedFileType.value !== null ? 1 : 0),
)

/** 客户端再过滤一次（文件类型后端不支持） */
const filteredDocuments = computed(() => {
  let list = documents.value
  // 文件夹范围走的是 /folder/file/list —— 那个端点**不支持**关键词 / 状态筛选，只能客户端过滤
  if (selectedFolderPath.value !== null) {
    const keyword = docSearchKeyword.value.trim().toLowerCase()
    if (keyword) {
      list = list.filter((doc) => (doc.originalFileName ?? '').toLowerCase().includes(keyword))
    }
    if (selectedStatus.value !== null) {
      list = list.filter((doc) => doc.status === selectedStatus.value)
    }
  }
  if (!selectedFileType.value) return list
  const ext = selectedFileType.value.toLowerCase()
  return list.filter((doc) => (doc.originalFileName ?? '').toLowerCase().endsWith(`.${ext}`))
})

/** 有没有「处理中」的文件（决定要不要轮询） */
const hasProcessingDocs = computed(() => documents.value.some((doc) => isFileProcessing(doc.status)))

/** 文件夹树先序拍平（用缩进表达层级，省掉递归组件） */
const flatFolders = computed(() => {
  const out: { node: FolderNodeVO; depth: number }[] = []
  const walk = (nodes: FolderNodeVO[], depth: number): void => {
    nodes.forEach((node) => {
      out.push({ node, depth })
      if (node.children?.length) walk(node.children, depth + 1)
    })
  }
  walk(folderTree.value?.folders ?? [], 0)
  return out
})

/** 移动目标下拉项（根目录由模板里单独一项给出） */
const folderPathOptions = computed(() =>
  flatFolders.value.map(({ node }) => ({ value: node.path, label: node.path })),
)

/**
 * 重命名弹窗的「上级文件夹」可选项。
 *
 * ⚠️ 不能选到自己或自己的子树 —— 路径串模型下那会把文件夹塞进自己里面。
 */
const renameParentOptions = computed(() => {
  const self = renameTarget.value?.path ?? ''
  return flatFolders.value
    .filter(({ node }) => node.path !== self && !node.path.startsWith(`${self}/`))
    .map(({ node }) => ({ value: node.path, label: node.path }))
})

/* ==================================================================
 * 数据加载
 * ================================================================== */

async function loadKbInfo(): Promise<void> {
  if (kbIdNumber.value === null) {
    kbInfo.value = null
    return
  }
  try {
    // ⚠️ `getKnowledgeBaseDetail` 运行时返回的是**已拆信封的明细对象**
    //    （api 层内部调了 unwrapEnvelope），但它的 TS 声明还写着信封类型
    //    `ApiResponse<KnowledgeBaseDetailVO>` —— 这里收窄成明细类型。
    kbInfo.value = (await getKnowledgeBaseDetail({ id: kbIdNumber.value })) as unknown as KnowledgeBaseDetailVO
    kbStore.selectKnowledgeBase(kbIdNumber.value)
  } catch (e) {
    kbInfo.value = null
    MessagePlugin.error(e instanceof Error ? e.message : '知识库信息加载失败')
  }
}

/** 拉文档列表（「全部文档」范围 —— 走原有 /file/list，服务端搜索 / 状态筛选） */
async function loadDocs(): Promise<void> {
  if (kbIdNumber.value === null) {
    documents.value = []
    totalDocuments.value = 0
    return
  }
  docListLoading.value = true
  try {
    const res = await getFileList({
      kbId: kbIdNumber.value,
      current: currentPage.value,
      size: pageSize,
      fileName: docSearchKeyword.value.trim() || undefined,
      status: selectedStatus.value ?? undefined,
    })
    documents.value = Array.isArray(res.data) ? res.data : []
    totalDocuments.value = res.total ?? documents.value.length
  } catch (e) {
    documents.value = []
    totalDocuments.value = 0
    MessagePlugin.error(e instanceof Error ? e.message : '文档列表加载失败')
  } finally {
    docListLoading.value = false
  }
}

/**
 * `FolderFileItemVO` → `MdFileVO`。
 *
 * ⚠️ 两个 VO 字段不一样：文件夹那份**没有** `recordType` / `fileSizeText` / `fileHash` /
 *    `uploadId`…，**多了** `folderPath`。这里补齐成列表组件能直接吃的形状
 *    （`recordType` 恒为 `'file'` —— `/folder/file/list` 只返回已入库文件）。
 */
function toMdFile(item: FolderFileItemVO): MdFileVO {
  return {
    recordType: 'file',
    id: item.id,
    originalFileName: item.originalFileName,
    newFileName: null,
    fileSize: item.fileSize,
    fileSizeText: formatFileSize(item.fileSize) || null,
    fileHash: null,
    fileMd5: null,
    status: item.status as FileListStatus,
    statusDesc: item.statusDesc,
    remark: item.remark,
    chunkCount: item.chunkCount,
    vectorCount: item.vectorCount,
    errorMsg: item.errorMsg,
    embeddingModel: null,
    kbId: kbIdNumber.value,
    uploadId: null,
    uploadedChunks: null,
    totalChunks: null,
    expireTime: null,
    createTime: item.createTime,
    updateTime: item.updateTime,
  }
}

/** 拉某个文件夹里的文件（走 /folder/file/list） */
async function loadFolderDocs(): Promise<void> {
  if (kbIdNumber.value === null || selectedFolderPath.value === null) {
    documents.value = []
    totalDocuments.value = 0
    return
  }
  docListLoading.value = true
  try {
    const res = await getFolderFileList({
      kbId: kbIdNumber.value,
      path: selectedFolderPath.value,
      current: currentPage.value,
      size: pageSize,
    })
    const rows = Array.isArray(res.data) ? res.data : []
    documents.value = rows.map(toMdFile)
    totalDocuments.value = res.total ?? documents.value.length
  } catch (e) {
    documents.value = []
    totalDocuments.value = 0
    MessagePlugin.error(e instanceof Error ? e.message : '文件夹里的文档加载失败')
  } finally {
    docListLoading.value = false
  }
}

/** 按当前范围拉文档（全部 / 根目录 / 某个文件夹） */
function loadCurrentDocs(): Promise<void> {
  return selectedFolderPath.value === null ? loadDocs() : loadFolderDocs()
}

/** 重新拉文档（筛选变化 / 搜索回车 / 上传完成） */
function reloadDocs(): void {
  currentPage.value = 1
  void loadCurrentDocs()
}

/* ==================================================================
 * 文件夹树
 * ================================================================== */

async function loadFolderTree(): Promise<void> {
  if (kbIdNumber.value === null) {
    folderTree.value = null
    return
  }
  folderTreeLoading.value = true
  try {
    folderTree.value = await getFolderTree(kbIdNumber.value)
  } catch (e) {
    folderTree.value = null
    MessagePlugin.error(e instanceof Error ? e.message : '文件夹树加载失败')
  } finally {
    folderTreeLoading.value = false
  }
}

/** 选文件夹（`null` = 全部文档） */
function selectFolder(path: string | null): void {
  if (selectedFolderPath.value === path) return
  selectedFolderPath.value = path
  currentPage.value = 1
  documents.value = []
  void loadCurrentDocs()
}

/* ==================================================================
 * 移动文档到文件夹
 * ================================================================== */

function openMoveDialog(): void {
  // 只让「已入库文件」参与移动 —— 上传会话还没合并，没有 folder_path
  moveSelectedIds.value = filteredDocuments.value
    .filter((doc) => doc.recordType === 'file')
    .map((doc) => doc.id)
  moveTargetPath.value = selectedFolderPath.value ?? ''
  moveDialogVisible.value = true
}

function toggleMoveDoc(id: number, checked: boolean): void {
  if (checked) {
    if (!moveSelectedIds.value.includes(id)) moveSelectedIds.value = [...moveSelectedIds.value, id]
    return
  }
  moveSelectedIds.value = moveSelectedIds.value.filter((item) => item !== id)
}

async function submitMove(): Promise<void> {
  if (kbIdNumber.value === null || !moveSelectedIds.value.length) return
  const check = checkFolderPath(moveTargetPath.value)
  if (!check.ok) {
    MessagePlugin.warning(check.reason ?? '目标路径不合法')
    return
  }
  moving.value = true
  try {
    const res = await moveFilesToFolder({
      kbId: kbIdNumber.value,
      ids: moveSelectedIds.value,
      targetPath: moveTargetPath.value,
    })
    MessagePlugin.success(`已移动 ${res.moved} 个文档`)
    moveDialogVisible.value = false
    void loadFolderTree()
    void loadCurrentDocs()
  } catch (e) {
    MessagePlugin.error(e instanceof Error ? e.message : '移动失败')
  } finally {
    moving.value = false
  }
}

/* ==================================================================
 * 重命名文件夹（可同时换上级）
 * ================================================================== */

function openFolderRename(node: FolderNodeVO): void {
  renameTarget.value = node
  renameNewName.value = node.name
  renameParentPath.value = folderParentOf(node.path)
  renameError.value = ''
  renameDialogVisible.value = true
}

async function submitFolderRename(): Promise<void> {
  const target = renameTarget.value
  if (!target || kbIdNumber.value === null) return

  const newName = renameNewName.value.trim()
  if (!newName) {
    renameError.value = '文件夹名不能为空'
    return
  }
  if (newName.includes('/')) {
    renameError.value = '文件夹名不能包含 /（换上级请用下面的「上级文件夹」）'
    return
  }
  const currentParent = folderParentOf(target.path)
  const targetPath = joinFolderPath(renameParentPath.value, newName)
  if (targetPath === target.path) {
    renameError.value = '新路径和当前路径一样，不用改'
    return
  }
  const check = checkFolderPath(targetPath)
  if (!check.ok) {
    renameError.value = check.reason ?? '目标路径不合法'
    return
  }

  renamingFolder.value = true
  try {
    // ⚠️ 只带 path + newName = 原地改末段；带 newPath = newPath 是**完整新路径**（newName 被忽略）
    const res =
      renameParentPath.value === currentParent
        ? await renameFolder({ kbId: kbIdNumber.value, path: target.path, newName })
        : await renameFolder({ kbId: kbIdNumber.value, path: target.path, newPath: targetPath })
    MessagePlugin.success(`已改名为「${res.path}」`)
    renameDialogVisible.value = false
    // 当前选中的文件夹被改名 / 挪走了 → 跟着切过去，免得列表突然对不上
    if (selectedFolderPath.value === target.path) selectedFolderPath.value = res.path
    void loadFolderTree()
    void loadCurrentDocs()
  } catch (e) {
    renameError.value = e instanceof Error ? e.message : '重命名失败'
  } finally {
    renamingFolder.value = false
  }
}

/* ==================================================================
 * 删除文件夹（文件挪回根目录，不删文件）
 * ================================================================== */

function openFolderDelete(node: FolderNodeVO): void {
  folderDeleteTarget.value = node
  folderDeleteVisible.value = true
}

async function submitFolderDelete(): Promise<void> {
  const target = folderDeleteTarget.value
  if (!target || kbIdNumber.value === null) return
  deletingFolder.value = true
  try {
    const res = await deleteFolder({ kbId: kbIdNumber.value, path: target.path })
    MessagePlugin.success(`文件夹已删除，${res.movedToRoot} 个文档已挪到根目录`)
    folderDeleteVisible.value = false
    folderDeleteTarget.value = null
    // 选中的文件夹没了 → 回到「全部文档」
    if (selectedFolderPath.value === target.path || selectedFolderPath.value?.startsWith(`${target.path}/`)) {
      selectedFolderPath.value = null
    }
    void loadFolderTree()
    void loadCurrentDocs()
  } catch (e) {
    MessagePlugin.error(e instanceof Error ? e.message : '删除文件夹失败')
  } finally {
    deletingFolder.value = false
  }
}

/* ==================================================================
 * 轮询（只在有「处理中」文件时）
 * ================================================================== */

let pollTimer: number | null = null

function stopPolling(): void {
  if (pollTimer !== null) {
    window.clearTimeout(pollTimer)
    pollTimer = null
  }
}

function schedulePoll(): void {
  stopPolling()
  if (!hasProcessingDocs.value) return
  pollTimer = window.setTimeout(() => {
    void loadCurrentDocs().then(() => {
      if (hasProcessingDocs.value) schedulePoll()
    })
  }, POLL_INTERVAL_MS)
}

watch(hasProcessingDocs, (value) => {
  if (value) schedulePoll()
  else stopPolling()
})

/* ==================================================================
 * 交互
 * ================================================================== */

/** 回列表页 */
function goToKbList(): void {
  void router.push({ name: 'knowledgeBaseList' })
}

/** 切换知识库 */
function handleSwitchKb(id: string): void {
  void router.push({ name: 'knowledgeBaseDetail', params: { kbId: id } })
}

/** 打开设置 */
function openEditor(): void {
  editorVisible.value = true
}

/** 设置保存成功 → 刷新详情 */
function handleEditorSuccess(): void {
  void loadKbInfo()
}

/** 预览文档 */
function openPreview(item: MdFileVO): void {
  // 上传会话还没合并进库，没有内容可预览
  if (item.recordType === 'upload') {
    MessagePlugin.warning('这个文件还没完成上传，合并之后才能预览')
    return
  }
  previewFileId.value = item.id
  previewFileName.value = item.originalFileName
  previewVisible.value = true
}

/** 改备注 */
function openRemarkEditor(item: MdFileVO): void {
  remarkTarget.value = item
  remarkText.value = item.remark ?? ''
  remarkDialogVisible.value = true
}

/** 提交备注 */
async function submitRemark(): Promise<void> {
  const target = remarkTarget.value
  if (!target) return
  savingRemark.value = true
  try {
    await updateFileRemark({ id: target.id, remark: remarkText.value.trim() })
    MessagePlugin.success('备注已保存')
    remarkDialogVisible.value = false
    void loadCurrentDocs()
  } catch (e) {
    MessagePlugin.error(e instanceof Error ? e.message : '备注保存失败')
  } finally {
    savingRemark.value = false
  }
}

/** 重新切分 + 向量化 */
async function handleReVectorize(item: MdFileVO): Promise<void> {
  try {
    await reVectorize({ id: item.id })
    MessagePlugin.success('已重新提交切分任务，稍后会刷新状态')
    void loadCurrentDocs()
  } catch (e) {
    MessagePlugin.error(e instanceof Error ? e.message : '重新切分失败')
  }
}

/** 删除确认 */
function confirmDeleteDoc(item: MdFileVO): void {
  pendingDeleteDoc.value = item
  deleteDialogVisible.value = true
}

/** 执行删除 */
async function submitDeleteDoc(): Promise<void> {
  const target = pendingDeleteDoc.value
  if (!target) return
  deleting.value = true
  try {
    if (target.recordType === 'upload') {
      // 未合并完的上传会话走 delete-upload（按 uploadId 删）
      if (!target.uploadId) throw new Error('上传会话缺少 uploadId，无法删除')
      await deleteUpload({ uploadId: target.uploadId })
    } else {
      await deleteFile({ id: target.id })
    }
    MessagePlugin.success('已删除')
    deleteDialogVisible.value = false
    pendingDeleteDoc.value = null
    void loadCurrentDocs()
    void loadKbInfo()
    void loadFolderTree()
  } catch (e) {
    MessagePlugin.error(e instanceof Error ? e.message : '删除失败')
  } finally {
    deleting.value = false
  }
}

/** 清空筛选 */
function clearDocumentFilters(): void {
  selectedStatus.value = null
  selectedFileType.value = null
  docSearchKeyword.value = ''
  reloadDocs()
}

/** 切换视图 */
function setViewMode(mode: ViewMode): void {
  viewMode.value = mode
  try {
    localStorage.setItem(VIEW_MODE_KEY, mode)
  } catch {
    /* 忽略 */
  }
}

/** 上传完成 → 刷新列表 */
function handleUploadDone(): void {
  void loadCurrentDocs()
  void loadKbInfo()
  void loadFolderTree()
}

/** 上传面板点「打开文档」 */
function handleUploadOpen(item: { kbId: number | null }): void {
  if (item.kbId === null) return
  void router.push({ name: 'knowledgeBaseDetail', params: { kbId: String(item.kbId) } })
}

/* ==================================================================
 * 拖拽上传（主布局派发的全局事件）
 * ================================================================== */

function handleFileDrop(event: Event): void {
  const detail = (event as CustomEvent<{ files?: File[]; kbId?: string | null }>).detail
  if (!detail?.files?.length) return
  // 只处理当前库的拖拽
  const dropKbId = detail.kbId ? String(detail.kbId) : null
  if (dropKbId && dropKbId !== kbId.value) return
  const accepted = detail.files.filter((file) => !validateUploadFile(file.name, file.size))
  if (!accepted.length) {
    MessagePlugin.warning(`只支持 ${SUPPORTED_EXTENSIONS.map((e) => `.${e}`).join('、')} 格式，且单个文件不超过 10 MB`)
    return
  }
  accepted.forEach((file) => uploadStore.enqueueFile(file, kbIdNumber.value))
  MessagePlugin.success(`已加入上传队列（${accepted.length} 个文件）`)
}

/* ==================================================================
 * 生命周期
 * ================================================================== */

onMounted(() => {
  // 恢复视图模式
  try {
    const raw = localStorage.getItem(VIEW_MODE_KEY)
    if (raw === 'grid' || raw === 'list') viewMode.value = raw
  } catch {
    /* 忽略 */
  }
  void loadKbInfo()
  void loadCurrentDocs()
  void loadFolderTree()
  if (kbStore.knowledgeBases.length === 0) void kbStore.loadKnowledgeBases()
  window.addEventListener('smartqa:file-drop', handleFileDrop)
})

onBeforeUnmount(() => {
  stopPolling()
  window.removeEventListener('smartqa:file-drop', handleFileDrop)
})

// 切换知识库 → 重新加载
watch(
  kbIdNumber,
  () => {
    currentPage.value = 1
    documents.value = []
    // 换库了，文件夹选中态不能带过去
    selectedFolderPath.value = null
    folderTree.value = null
    void loadKbInfo()
    void loadCurrentDocs()
    void loadFolderTree()
  },
)
</script>

<style scoped lang="less">
.knowledge-layout {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

/* ---------- 头部 ---------- */

.document-header {
  flex-shrink: 0;
  padding: 16px 24px 12px;
  border-bottom: 1px solid var(--td-component-stroke);
}

.document-header-title {
  min-width: 0;
}

.document-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-width: 0;
}

.document-breadcrumb {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  margin: 0;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-xl);
  font-weight: 600;
  line-height: 30px;
}

.breadcrumb-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 320px;
  padding: 2px 6px;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--td-text-color-primary);
  font-family: var(--app-font-family);
  font-size: inherit;
  font-weight: inherit;
  cursor: pointer;

  &:hover:not(:disabled) {
    background: var(--td-bg-color-container-hover);
    color: var(--td-brand-color);
  }

  &:disabled { color: var(--td-text-color-placeholder); cursor: default; }

  span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.breadcrumb-separator {
  flex-shrink: 0;
  color: var(--td-text-color-placeholder);
}

.kb-title-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.kb-settings-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid var(--td-component-stroke);
  border-radius: 50%;
  background: var(--td-bg-color-container);
  color: var(--td-text-color-secondary);
  cursor: pointer;
  transition: background-color var(--app-motion-fast) ease, color var(--app-motion-fast) ease;

  &:hover:not(:disabled) {
    background: var(--td-bg-color-container-hover);
    color: var(--td-text-color-primary);
  }
  &:disabled { cursor: default; opacity: 0.5; }
  &:focus-visible { outline: 2px solid var(--td-brand-color); outline-offset: 1px; }
}

.document-subtitle {
  margin: 4px 0 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-md);
  line-height: 20px;
}

/* ---------- 主体 ---------- */

.knowledge-main {
  flex: 1;
  min-height: 0;
  display: flex;
}

/* ---------- 文件夹侧栏 ---------- */

.kb-folder-sidebar {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  width: 232px;
  min-height: 0;
  border-right: 1px solid var(--td-component-stroke);
  background: var(--td-bg-color-container);
}

.kb-folder-sidebar__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-2);
  flex-shrink: 0;
  padding: var(--app-space-3) var(--app-space-3) var(--app-space-2);
}

.kb-folder-sidebar__title {
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
  font-weight: 600;
}

.kb-folder-refresh {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--td-text-color-secondary);
  cursor: pointer;

  &:hover:not(:disabled) {
    background: var(--td-bg-color-container-hover);
    color: var(--td-text-color-primary);
  }
  &:disabled { cursor: default; opacity: 0.5; }
}

.kb-folder-tree {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 var(--app-space-2) var(--app-space-3);
}

.kb-folder-row {
  display: flex;
  align-items: center;
  gap: var(--app-space-1);
  border-radius: var(--app-radius-sm);

  &.is-active { background: var(--td-bg-color-secondarycontainer); }

  &:hover .kb-folder-row__actions { opacity: 1; }
}

.kb-folder-row__actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
  padding-right: var(--app-space-1);
  opacity: 0;
  transition: opacity var(--app-motion-fast) ease;
}

.kb-folder-action {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: var(--app-radius-xs);
  background: transparent;
  color: var(--td-text-color-secondary);
  cursor: pointer;

  &:hover { background: var(--td-bg-color-container-hover); color: var(--td-text-color-primary); }
  &.is-danger:hover { color: var(--td-error-color); }
  &:focus-visible { outline: 2px solid var(--td-brand-color); outline-offset: 1px; }
}

.kb-folder-node {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  flex: 1;
  min-width: 0;
  padding: var(--app-space-2) var(--app-space-2);
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--td-text-color-primary);
  font-family: var(--app-font-family);
  font-size: var(--app-text-md);
  text-align: left;
  cursor: pointer;

  &:hover { background: var(--td-bg-color-container-hover); }
  &.is-active { background: var(--td-bg-color-secondarycontainer); color: var(--td-brand-color); }
  &:focus-visible { outline: 2px solid var(--td-brand-color); outline-offset: 1px; }

  &--nested { padding: var(--app-space-1) var(--app-space-2); }
}

.kb-folder-node__icon {
  flex-shrink: 0;
  color: var(--td-text-color-secondary);
}

.kb-folder-node__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.kb-folder-node__count {
  flex-shrink: 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  font-variant-numeric: tabular-nums;
}

.kb-folder-hint {
  margin: var(--app-space-3) var(--app-space-2) 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 1.6;
}

/* ---------- 文件夹弹窗 ---------- */

.folder-dialog {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);

  &__hint,
  &__note {
    margin: 0;
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-md);
    line-height: 1.6;

    code {
      padding: 1px 5px;
      border-radius: var(--app-radius-xs);
      background: var(--td-bg-color-secondarycontainer);
      font-family: var(--app-font-family-mono);
      font-size: var(--app-text-sm);
    }
  }

  &__note {
    color: var(--td-text-color-placeholder);
    font-size: var(--app-text-xs);
  }

  &__warn {
    margin: 0;
    color: var(--td-warning-color);
    font-size: var(--app-text-base);
  }

  &__error {
    margin: 0;
    color: var(--td-error-color);
    font-size: var(--app-text-sm);
  }

  &__field {
    display: flex;
    flex-direction: column;
    gap: var(--app-space-1);

    > span {
      color: var(--td-text-color-secondary);
      font-size: var(--app-text-sm);
    }
  }

  &__files {
    display: flex;
    flex-direction: column;
    gap: var(--app-space-1);
    max-height: 240px;
    padding: var(--app-space-2);
    border: 1px solid var(--td-component-stroke);
    border-radius: var(--app-radius-sm);
    overflow-y: auto;
  }

  &__file {
    display: flex;
    align-items: center;
    gap: var(--app-space-2);
    cursor: pointer;
  }

  &__file-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--td-text-color-primary);
    font-size: var(--app-text-md);
  }
}

.tag-content {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.doc-card-area {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

/* ---------- 筛选栏 ---------- */

.doc-filter-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-shrink: 0;
  flex-wrap: wrap;
  padding: 12px 24px;
}

.doc-folder-path {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.doc-folder-path__crumb {
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-base);
  font-weight: 600;

  &.is-current { color: var(--td-text-color-primary); }
}

.doc-folder-path__sep {
  flex-shrink: 0;
  color: var(--td-text-color-placeholder);
}

.doc-folder-path__count {
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-sm);
}

.doc-filter-bar__trailing {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-left: auto;
}

.doc-search-input {
  width: 220px;
  max-width: 100%;

  :deep(.t-input) { border-radius: var(--app-radius-sm); }
}

.doc-filter-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-sm);
  background: var(--td-bg-color-container);
  color: var(--td-text-color-secondary);
  font-family: var(--app-font-family);
  font-size: var(--app-text-md);
  cursor: pointer;

  &:hover, &.active {
    color: var(--td-text-color-primary);
    background: var(--td-bg-color-container-hover);
  }
}

.doc-filter-count {
  display: inline-grid;
  place-items: center;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 8px;
  background: var(--td-brand-color);
  color: #fff;
  font-size: var(--app-text-xs);
  line-height: 16px;
}

.doc-filter-panel {
  width: 280px;
  padding: 12px;
}

.doc-filter-panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-base);

  button {
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--td-brand-color);
    font-family: var(--app-font-family);
    font-size: var(--app-text-sm);
    cursor: pointer;

    &:disabled { color: var(--td-text-color-disabled); cursor: default; }
  }
}

.doc-filter-panel__fields {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.doc-filter-field {
  display: flex;
  flex-direction: column;
  gap: 4px;

  > span {
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-sm);
  }
}

.doc-view-toggle {
  display: inline-flex;
  gap: 2px;
  padding: 2px;
  border-radius: var(--app-radius-sm);
  background: var(--td-bg-color-secondarycontainer);
}

.doc-view-toggle-btn {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: var(--app-radius-xs);
  background: transparent;
  color: var(--td-text-color-secondary);
  cursor: pointer;

  &.active {
    background: var(--td-bg-color-container);
    color: var(--td-brand-color);
  }

  &:focus-visible { outline: 2px solid var(--td-brand-color); outline-offset: 1px; }
}

.doc-action-btn {
  min-height: 32px;
}

/* ---------- 列表 ---------- */

.doc-scroll-container {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 24px 24px;
}

.doc-card-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
  gap: 10px;
  align-items: stretch;
}

.knowledge-card {
  position: relative;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  min-width: 0;
  min-height: 132px;
  padding: 12px;
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-container);

  &.knowledge-card-skeleton { cursor: default; }

  .card-content {
    flex: 1;
    min-width: 0;
    margin-bottom: 8px;
  }

  .card-content-nav {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
  }

  .card-bottom {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-top: 6px;
    border-top: 1px solid color-mix(in srgb, var(--td-component-stroke) 60%, transparent);
  }
}

.doc-empty-state {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 320px;
}

.doc-pagination {
  display: flex;
  justify-content: center;
  padding: 20px 0 4px;
}
</style>
