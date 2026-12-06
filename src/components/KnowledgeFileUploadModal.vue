<template>
  <t-dialog
    :visible="visible"
    header="上传知识库文档"
    :footer="false"
    :width="640"
    :close-btn="true"
    :mask-closable="false"
    attach="body"
    destroy-on-close
    class="kb-upload-dialog"
    @close="handleClose"
    @confirm="() => {}"
  >
    <!-- 目标知识库 -->
    <div class="upload-kb-row">
      <span class="upload-kb-label">所属知识库</span>
      <t-select
        v-model="targetKbId"
        class="upload-kb-select"
        :options="kbOptions"
        :loading="kbStore.loading"
        :disabled="uploading"
        placeholder="选择知识库"
        aria-label="选择文件所属的知识库"
      />
    </div>

    <!-- 选文件区 -->
    <div
      class="upload-dropzone"
      :class="{ 'is-dragging': dragging, 'is-disabled': uploading }"
      @dragenter.prevent="dragging = true"
      @dragover.prevent="dragging = true"
      @dragleave.prevent="dragging = false"
      @drop.prevent="handleDrop"
    >
      <t-icon name="upload" size="28px" class="upload-dropzone-icon" />
      <p class="upload-dropzone-title">把文件拖到这里，或
        <button type="button" class="upload-dropzone-link" @click="openFilePicker">选择文件</button>
      </p>
      <p class="upload-dropzone-hint">
        支持 {{ ACCEPT_EXTENSIONS.join('、') }} 格式，单个文件不超过 {{ MAX_FILE_SIZE_MB }} MB
      </p>
      <input
        ref="fileInputRef"
        class="upload-file-input"
        type="file"
        multiple
        :accept="ACCEPT_EXTENSIONS.join(',')"
        @change="handleFileInputChange"
      />
    </div>

    <!-- 待上传清单 -->
    <div v-if="rows.length" class="upload-queue">
      <div class="upload-queue-header">
        <span>待上传文件</span>
        <span class="upload-queue-count">{{ rows.length }} 个 · {{ totalSizeText }}</span>
      </div>
      <div v-for="row in rows" :key="row.key" class="upload-row" :class="`is-${row.phase}`">
        <t-icon :name="getFileIcon(row.name)" size="18px" class="upload-row-icon" />
        <div class="upload-row-main">
          <div class="upload-row-name" :title="row.name">{{ row.name }}</div>
          <div class="upload-row-meta" :title="row.error || undefined">
            <template v-if="row.phase === 'invalid'">{{ row.error }}</template>
            <template v-else-if="row.phase === 'pending'">{{ formatFileSize(row.size) }} · 待上传</template>
            <template v-else-if="row.phase === 'uploading'">
              上传中 {{ row.uploadedChunks }}/{{ row.totalChunks }} 片 · {{ Math.round(row.progress * 100) }}%
            </template>
            <template v-else-if="row.phase === 'preparing'">{{ row.stageText }}</template>
            <template v-else-if="row.phase === 'done'">上传完成，正在切分并向量化</template>
            <template v-else-if="row.phase === 'duplicated'">秒传完成（内容已存在，未上传任何字节）</template>
            <template v-else-if="row.phase === 'failed'">{{ row.error || '上传失败' }}</template>
            <template v-else-if="row.phase === 'canceled'">已取消（后端保留了已传分片，下次可续传）</template>
          </div>
          <t-progress
            v-if="row.phase === 'uploading' || row.phase === 'preparing'"
            :percentage="Math.round(row.progress * 100)"
            :status="row.phase === 'uploading' ? 'active' : undefined"
            :label="false"
            size="small"
          />
        </div>
        <div class="upload-row-actions">
          <t-button
            v-if="row.phase === 'failed' || row.phase === 'canceled'"
            variant="text"
            shape="square"
            size="small"
            aria-label="重试"
            title="重试"
            @click="retryRow(row)"
          >
            <template #icon><t-icon name="refresh" /></template>
          </t-button>
          <t-button
            v-if="row.phase === 'pending' || row.phase === 'uploading' || row.phase === 'preparing'"
            variant="text"
            shape="square"
            size="small"
            aria-label="取消"
            title="取消"
            @click="cancelRow(row)"
          >
            <template #icon><t-icon name="close" /></template>
          </t-button>
          <t-button
            v-if="row.phase === 'invalid' || row.phase === 'pending'"
            variant="text"
            shape="square"
            size="small"
            aria-label="移除"
            title="移除"
            @click="removeRow(row)"
          >
            <template #icon><t-icon name="delete" /></template>
          </t-button>
        </div>
      </div>
    </div>

    <!-- 底部操作 -->
    <div class="upload-footer">
      <p class="upload-tip">
        传一样的文件时后端会直接跳过上传（秒传）；传一半断了，下次接着传剩下的那几片。
      </p>
      <div class="upload-footer-actions">
        <t-button variant="outline" @click="handleClose">关闭</t-button>
        <t-button
          theme="primary"
          :loading="starting"
          :disabled="!validRows.length || uploading"
          @click="startUpload"
        >
          <template #icon><t-icon name="upload" /></template>
          开始上传{{ validRows.length ? `（${validRows.length}）` : '' }}
        </t-button>
      </div>
    </div>
  </t-dialog>
</template>

<script setup lang="ts">
/**
 * 知识库文档上传弹窗（分片上传）
 * ---------------------------------------------------------------
 * 上传流程语义（与后端 `POST /customer-service/file/*` 三个接口一一对应）：
 *
 *   ① 前端分片算文件 MD5        —— 浏览器 WebCrypto 不支持 MD5，后端秒传认的是 MD5
 *   ② `POST /file/check`        —— needUpload=false → 秒传；uploadedChunks 非空 → 断点续传
 *   ③ `POST /file/upload-chunk` —— 逐片上传，**chunkNumber 从 0 开始**
 *   ④ `POST /file/merge-chunk`  —— 幂等合并
 *
 * ⚠️ **为什么这一步由 `useUploadTasksStore()` 执行，而不是在弹窗里重写一遍**：
 *   T3 已经把上面四步实现成了一个**限并发 2 / 可取消 / 可重试 / 切页不中断**的队列，
 *   而且 MD5 算法已与 `node:crypto` 对齐验证过。在弹窗里再写一份会有两份实现漂移
 *   （分片大小、chunkNumber 起点、秒传判定三处最容易对不上）。
 *   所以本弹窗负责：**前置校验（扩展名 / 大小）+ 选库 + 展示每个文件的分片级进度 + 重试**，
 *   执行交给 store —— store 的 stage 恰好就是上面四步，弹窗按 stage 渲染中文文案。
 *
 * ⚠️ **上传上限 10MB、扩展名白名单**是硬约束，写在常量里。
 */
import { computed, ref, watch } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import { useKnowledgeStore } from '@/stores/knowledge'
import { useUploadTasksStore, type UploadTaskItem } from '@/stores/uploadTasks'
import { formatFileSize, getFileIcon } from '@/utils/fileFormat'
import {
  UPLOAD_ACCEPT_EXTENSIONS,
  UPLOAD_MAX_FILE_SIZE_MB,
  validateUploadFile,
} from '@/utils/uploadConstants'

const ACCEPT_EXTENSIONS = UPLOAD_ACCEPT_EXTENSIONS as unknown as string[]
const MAX_FILE_SIZE_MB = UPLOAD_MAX_FILE_SIZE_MB

const props = defineProps<{
  visible: boolean
  /** 目标知识库 id（null = 后端默认库） */
  kbId?: number | null
  /** 目标知识库名（展示用） */
  kbName?: string
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'done'): void
}>()

const kbStore = useKnowledgeStore()
const uploadStore = useUploadTasksStore()

/** 选中的目标知识库（string 形态，null = 默认库） */
const targetKbId = ref<string | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)
const dragging = ref(false)
const starting = ref(false)

/** 弹窗内的待上传条目 */
interface UploadRow {
  key: string
  file: File | null
  name: string
  size: number
  /** 校验失败原因（非空即为 invalid） */
  error: string
  /** 对应的 store 任务 id */
  taskId: string | null
  phase: 'invalid' | 'pending' | 'preparing' | 'uploading' | 'done' | 'duplicated' | 'failed' | 'canceled'
  progress: number
  uploadedChunks: number
  totalChunks: number
  stageText: string
}

const rows = ref<UploadRow[]>([])

/** 知识库下拉选项 */
const kbOptions = computed(() => kbStore.options)

/** 当前目标库 id（number 形态；null = 默认库） */
const targetKbIdNumber = computed<number | null>(() => {
  if (targetKbId.value === null || targetKbId.value === '') return null
  const parsed = Number(targetKbId.value)
  return Number.isFinite(parsed) ? parsed : null
})

/**
 * 有没有任务**正在跑**。
 *
 * ⚠️ **不能把 `pending` 算进来**：`pending` 的语义是「文件已就位，等用户点开始上传」——
 *    如果把它算成「正在上传」，`开始上传` 按钮会永远 disabled（自锁），
 *    拖放区也会被误禁用。真正的「在跑」是 `preparing`（已入队）和 `uploading`（传片中）。
 */
const uploading = computed(() =>
  rows.value.some((r) => r.phase === 'uploading' || r.phase === 'preparing'),
)

/** 可以上传的条目（校验通过） */
const validRows = computed(() => rows.value.filter((r) => !r.error && r.file))

const totalSizeText = computed(() => {
  const bytes = rows.value.reduce((sum, r) => sum + r.size, 0)
  return formatFileSize(bytes) || '0 B'
})

/** 把 store 任务状态映射到弹窗行 */
function syncRowFromTask(row: UploadRow, task: UploadTaskItem): void {
  row.progress = task.progress
  row.uploadedChunks = task.uploadedChunks
  row.totalChunks = task.totalChunks
  switch (task.stage) {
    case 'hashing':
      row.phase = 'preparing'
      row.stageText = '正在计算文件校验值…'
      break
    case 'checking':
      row.phase = 'preparing'
      row.stageText = '正在检查文件是否已存在…'
      break
    case 'merging':
      row.phase = 'preparing'
      row.stageText = '正在合并分片…'
      break
    case 'uploading':
      row.phase = 'uploading'
      row.stageText = '上传中'
      break
    case 'done':
      row.phase = task.duplicated ? 'duplicated' : 'done'
      row.stageText = '上传完成'
      row.progress = 1
      break
    case 'failed':
      row.phase = 'failed'
      row.stageText = '上传失败'
      row.error = task.error || '上传失败'
      break
    case 'canceled':
      row.phase = 'canceled'
      row.stageText = '已取消'
      break
    case 'queued':
    default:
      row.phase = row.error ? 'invalid' : 'pending'
      row.stageText = '排队中'
      break
  }
}

/** 监听 store 任务变化，同步到弹窗行 */
watch(
  () => uploadStore.tasks.map((t) => `${t.id}:${t.stage}:${t.progress}:${t.uploadedChunks}:${t.error ?? ''}`).join('|'),
  () => {
    rows.value.forEach((row) => {
      if (!row.taskId) return
      const task = uploadStore.getTask(row.taskId)
      if (!task) return
      syncRowFromTask(row, task)
    })
    // 全部完成 → 通知外部刷新
    if (
      rows.value.length > 0 &&
      rows.value.every((r) => r.phase === 'done' || r.phase === 'duplicated')
    ) {
      emit('done')
    }
  },
)

/** 打开文件选择器 */
function openFilePicker(): void {
  fileInputRef.value?.click()
}

/** 校验单个文件 */
function validateFile(file: File): string {
  return validateUploadFile(file.name, file.size)
}

/** 追加文件 */
function addFiles(files: File[]): void {
  const next: UploadRow[] = []
  files.forEach((file, index) => {
    const error = validateFile(file)
    next.push({
      key: `${Date.now()}-${index}-${file.name}`,
      file,
      name: file.name,
      size: file.size,
      error,
      taskId: null,
      phase: error ? 'invalid' : 'pending',
      progress: 0,
      uploadedChunks: 0,
      totalChunks: 0,
      stageText: '',
    })
  })
  rows.value = [...rows.value, ...next]
  const invalidCount = next.filter((r) => r.error).length
  if (invalidCount > 0) {
    MessagePlugin.warning(`有 ${invalidCount} 个文件不符合要求，已在列表中标注`)
  }
}

/** 拖拽落文件 */
function handleDrop(event: DragEvent): void {
  dragging.value = false
  if (uploading.value) return
  const files = Array.from(event.dataTransfer?.files ?? [])
  if (files.length) addFiles(files)
}

/** 文件选择器回调 */
function handleFileInputChange(event: Event): void {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  if (files.length) addFiles(files)
  // 清空 value，否则同一个文件再选一次不会触发 change
  input.value = ''
}

/** 移除一行（还没开始的） */
function removeRow(row: UploadRow): void {
  if (row.taskId) uploadStore.remove(row.taskId)
  rows.value = rows.value.filter((r) => r.key !== row.key)
}

/** 取消一行 */
function cancelRow(row: UploadRow): void {
  if (row.taskId) uploadStore.cancel(row.taskId)
}

/** 重试一行 */
function retryRow(row: UploadRow): void {
  if (!row.taskId) return
  uploadStore.retry(row.taskId)
}

/** 开始上传：把校验通过的文件交给 store 队列 */
function startUpload(): void {
  if (!validRows.value.length) return
  starting.value = true
  try {
    validRows.value.forEach((row) => {
      if (!row.file || row.taskId) return
      const taskId = uploadStore.enqueueFile(row.file, targetKbIdNumber.value)
      row.taskId = taskId
      row.phase = 'preparing'
      row.stageText = '排队中'
    })
  } finally {
    starting.value = false
  }
}

/** 关闭弹窗 */
function handleClose(): void {
  emit('update:visible', false)
}

watch(
  () => props.visible,
  (visible) => {
    if (visible) {
      rows.value = []
      targetKbId.value = props.kbId !== null && props.kbId !== undefined ? String(props.kbId) : null
      if (kbStore.knowledgeBases.length === 0) void kbStore.loadKnowledgeBases()
    }
  },
)
</script>

<style scoped lang="less">
.upload-kb-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
}

.upload-kb-label {
  flex-shrink: 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-md);
}

.upload-kb-select {
  flex: 1;
  min-width: 0;
}

.upload-dropzone {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 26px 16px;
  border: 1px dashed var(--td-component-stroke);
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-secondarycontainer);
  text-align: center;
  transition: border-color var(--app-motion-fast) ease, background-color var(--app-motion-fast) ease;

  &.is-dragging {
    border-color: var(--td-brand-color);
    background: var(--td-brand-color-light);
  }

  &.is-disabled {
    opacity: 0.6;
    pointer-events: none;
  }
}

.upload-dropzone-icon {
  color: var(--td-text-color-placeholder);
}

.upload-dropzone-title {
  margin: 0;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-md);
  line-height: 22px;
}

.upload-dropzone-link {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--td-brand-color);
  font-family: var(--app-font-family);
  font-size: inherit;
  cursor: pointer;

  &:hover { text-decoration: underline; }
}

.upload-dropzone-hint {
  margin: 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 18px;
}

.upload-file-input {
  display: none;
}

.upload-queue {
  margin-top: 14px;
}

.upload-queue-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 6px;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
}

.upload-queue-count {
  color: var(--td-text-color-placeholder);
  font-variant-numeric: tabular-nums;
}

.upload-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 8px 8px;
  border-radius: var(--app-radius-md);

  & + & { margin-top: 2px; }
  &:hover { background: var(--td-bg-color-container-hover); }

  &.is-failed .upload-row-meta { color: var(--td-error-color); }
  &.is-invalid .upload-row-meta { color: var(--td-error-color); }
  &.is-duplicated .upload-row-meta { color: var(--td-warning-color); }
  &.is-done .upload-row-meta { color: var(--td-success-color); }
}

.upload-row-icon {
  flex-shrink: 0;
  margin-top: 2px;
  color: var(--td-text-color-secondary);
}

.upload-row-main {
  flex: 1;
  min-width: 0;
}

.upload-row-name {
  color: var(--td-text-color-primary);
  font-size: var(--app-text-md);
  line-height: 20px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.upload-row-meta {
  margin-top: 2px;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-sm);
  line-height: 18px;
}

.upload-row-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.upload-footer {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid var(--td-component-stroke);
}

.upload-tip {
  margin: 0 0 12px;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 18px;
}

.upload-footer-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
