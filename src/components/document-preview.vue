<template>
  <t-drawer
    :visible="visible"
    :header="false"
    :footer="false"
    :width="drawerWidth"
    :close-btn="false"
    placement="right"
    attach="body"
    destroy-on-close
    class="document-preview-drawer"
    @close="emit('close')"
  >
    <div class="doc-preview">
      <header class="doc-preview-header">
        <div class="doc-preview-heading">
          <t-icon :name="fileIcon" size="18px" class="doc-preview-icon" />
          <div class="doc-preview-titles">
            <h3 class="doc-preview-title" :title="fileName">{{ fileName || '文档预览' }}</h3>
            <p v-if="metaLine" class="doc-preview-meta">{{ metaLine }}</p>
          </div>
        </div>
        <div class="doc-preview-actions">
          <t-button variant="text" shape="square" size="small" aria-label="刷新" :loading="loading" @click="reload">
            <template #icon><t-icon name="refresh" /></template>
          </t-button>
          <t-button variant="text" shape="square" size="small" aria-label="关闭" @click="emit('close')">
            <template #icon><t-icon name="close" /></template>
          </t-button>
        </div>
      </header>

      <div class="doc-preview-body" :class="{ 'doc-preview-body--pdf': fileType === 'pdf' }">
        <!-- 加载中 -->
        <div v-if="loading" class="doc-preview-loading">
          <t-skeleton animation="gradient" :row-col="[
            { width: '70%', height: '22px' },
            { width: '100%', height: '14px' },
            { width: '92%', height: '14px' },
            { width: '60%', height: '14px' },
          ]" />
        </div>

        <!-- 加载失败 -->
        <div v-else-if="errorText" class="doc-preview-empty">
          <EmptyState icon="error-circle" title="文档加载失败" :description="errorText">
            <t-button variant="outline" @click="reload">重试</t-button>
          </EmptyState>
        </div>

        <!-- PDF：拉字节流 → object URL → 内嵌阅读器 -->
        <div v-else-if="fileType === 'pdf'" class="doc-preview-pdf">
          <div v-if="pdfLoading" class="doc-preview-loading">
            <t-skeleton animation="gradient" :row-col="[
              { width: '100%', height: '22px' },
              { width: '100%', height: '14px' },
              { width: '92%', height: '14px' },
              { width: '60%', height: '14px' },
            ]" />
          </div>

          <div v-else-if="pdfError" class="doc-preview-empty">
            <EmptyState icon="file-pdf" title="PDF 预览失败" :description="pdfError">
              <t-button variant="outline" @click="reloadPdf">重试</t-button>
            </EmptyState>
          </div>

          <template v-else-if="pdfUrl">
            <div class="doc-preview-pdf__toolbar">
              <span class="doc-preview-pdf__hint">浏览器内置阅读器不支持时，可在新窗口打开或下载。</span>
              <a class="doc-preview-pdf__link" :href="pdfUrl" target="_blank" rel="noopener">新窗口打开</a>
              <a class="doc-preview-pdf__link" :href="pdfUrl" :download="resolvedName || fileName || 'document.pdf'">
                下载
              </a>
            </div>
            <iframe class="doc-preview-pdf__frame" :src="pdfUrl" :title="`${resolvedName || fileName} 预览`" />
          </template>
        </div>

        <!-- 纯文本 -->
        <pre v-else-if="fileType === 'text'" class="doc-preview-text">{{ content }}</pre>

        <!-- Markdown -->
        <!-- eslint-disable-next-line vue/no-v-html -->
        <div v-else class="doc-preview-markdown markdown-body" v-html="renderedHtml" />
      </div>
    </div>
  </t-drawer>
</template>

<script setup lang="ts">
/**
 * 文档预览器
 * ---------------------------------------------------------------
 * 照抄 WeKnora `src/components/document-preview.vue` 的**交互骨架**
 * （抽屉 + 头部标题栏 + 正文区 + 空状态）。
 *
 * 走两个后端端点（`smartqa-service/docs/BACKFILL-API.md` §文档与PDF预览）：
 *   - `GET /customer-service/file/{id}/preview` → `{ id, originalFileName, fileType, content }`
 *       · `fileType = markdown` → marked 渲染 + DOMPurify 消毒
 *       · `fileType = text`     → 等宽纯文本
 *       · `fileType = pdf`      → **`content` 是 `null`（不是报错）**，正文另走下一个端点
 *   - `GET /customer-service/file/{id}/pdf` → **PDF 字节流**（`getBlob` 拿，
 *       转 object URL 后交给浏览器内置阅读器；非 PDF 文件打这个端点会抛 `20046`）
 *
 * ⚠️ **和 WeKnora 的差异**：WeKnora 的预览器支持 20+ 种格式（表格 / 课件 /
 *   思维导图 / mermaid …），依赖一整套前端解析器；本项目后端只给
 *   markdown / text / pdf 三种，其余格式（如 docx/xlsx/pptx/图片）后端回
 *   `20046`「暂不支持预览这种文件格式」，这里如实展示错误，不做假渲染。
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { marked } from 'marked'
import { getFilePdfBlob, getFilePreview } from '@/api/knowledge/preview'
import { getFileIcon } from '@/utils/fileFormat'
import { installMarkdownPurifyHooks, sanitizeMarkdownHtml } from '@/utils/markdownDomPurify'
import EmptyState from '@/components/EmptyState.vue'

const props = withDefaults(
  defineProps<{
    visible: boolean
    /** 知识库文件 id */
    fileId: number | string | null
    /** 文件名（外部已知时可直接显示，省一次等待） */
    fileName?: string
    /** 抽屉宽度 */
    width?: string
  }>(),
  { fileName: '', width: '720px' },
)

const emit = defineEmits<{ (e: 'close'): void }>()

const drawerWidth = computed(() => props.width)

const loading = ref(false)
const errorText = ref('')
const fileType = ref<string>('')
const content = ref<string>('')
const resolvedName = ref('')

/* ---------- PDF 字节流 ---------- */
const pdfUrl = ref('')
const pdfLoading = ref(false)
const pdfError = ref('')
/** 当前持有的 object URL —— 换文件 / 关闭 / 卸载时必须 revoke，否则泄漏内存 */
let pdfObjectUrl: string | null = null

/** 文件图标（按文件名推断） */
const fileIcon = computed(() => getFileIcon(resolvedName.value || props.fileName))

/** 头部副标题 */
const metaLine = computed(() => {
  const parts: string[] = []
  if (fileType.value) parts.push(fileType.value.toUpperCase())
  if (resolvedName.value) parts.push(resolvedName.value)
  return parts.join(' · ')
})

/** Markdown → HTML（消毒后） */
const renderedHtml = computed(() => {
  if (!content.value) return ''
  try {
    const raw = marked.parse(content.value, { breaks: true, gfm: true, async: false })
    return sanitizeMarkdownHtml(raw)
  } catch {
    // marked 解析失败时退化成纯文本，别让预览整个白屏
    return sanitizeMarkdownHtml(`<pre>${escapeHtml(content.value)}</pre>`)
  }
})

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** 释放上一个 object URL */
function revokePdfUrl(): void {
  if (pdfObjectUrl) {
    URL.revokeObjectURL(pdfObjectUrl)
    pdfObjectUrl = null
  }
  pdfUrl.value = ''
}

/** 拉 PDF 字节流 → object URL */
async function loadPdf(): Promise<void> {
  if (props.fileId === null || props.fileId === undefined || props.fileId === '') return
  revokePdfUrl()
  pdfLoading.value = true
  pdfError.value = ''
  try {
    const blob = await getFilePdfBlob(props.fileId)
    pdfObjectUrl = URL.createObjectURL(blob)
    pdfUrl.value = pdfObjectUrl
  } catch (e) {
    pdfError.value = e instanceof Error ? e.message : 'PDF 预览失败'
  } finally {
    pdfLoading.value = false
  }
}

function reloadPdf(): void {
  void loadPdf()
}

/** 拉取预览信息（+ PDF 时再拉字节流） */
async function load(): Promise<void> {
  if (props.fileId === null || props.fileId === undefined || props.fileId === '') return
  loading.value = true
  errorText.value = ''
  content.value = ''
  fileType.value = ''
  revokePdfUrl()
  pdfError.value = ''
  try {
    const data = await getFilePreview(props.fileId)
    fileType.value = data?.fileType || ''
    content.value = data?.content ?? ''
    resolvedName.value = data?.originalFileName || props.fileName
  } catch (e) {
    errorText.value = e instanceof Error ? e.message : '文档内容加载失败'
    return
  } finally {
    loading.value = false
  }
  // PDF 的 content 恒为 null —— 正文只能走字节流端点
  if (fileType.value === 'pdf') await loadPdf()
}

function reload(): void {
  void load()
}

watch(
  () => [props.visible, props.fileId] as const,
  ([visible]) => {
    if (visible) {
      installMarkdownPurifyHooks()
      void load()
    } else {
      // 关抽屉就释放 blob，别让大 PDF 一直挂在内存里
      revokePdfUrl()
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  revokePdfUrl()
})
</script>

<style lang="less">
.document-preview-drawer {
  .t-drawer__body {
    padding: 0;
  }
}
</style>

<style scoped lang="less">
.doc-preview {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.doc-preview-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-shrink: 0;
  padding: 12px 12px 12px 16px;
  border-bottom: 1px solid var(--td-component-stroke);
}

.doc-preview-heading {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.doc-preview-icon {
  flex-shrink: 0;
  color: var(--td-text-color-secondary);
}

.doc-preview-titles {
  min-width: 0;
}

.doc-preview-title {
  margin: 0;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-lg);
  font-weight: 600;
  line-height: 24px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.doc-preview-meta {
  margin: 2px 0 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 16px;
}

.doc-preview-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.doc-preview-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 20px 24px 32px;

  /* PDF 要撑满抽屉，正文不留白边 */
  &.doc-preview-body--pdf {
    display: flex;
    flex-direction: column;
    padding: 0;
  }
}

.doc-preview-pdf {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;

  &__toolbar {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: var(--app-space-3);
    flex-shrink: 0;
    padding: var(--app-space-2) var(--app-space-4);
    border-bottom: 1px solid var(--td-component-stroke);
    background: var(--td-bg-color-secondarycontainer);
  }

  &__hint {
    margin-right: auto;
    color: var(--td-text-color-placeholder);
    font-size: var(--app-text-xs);
  }

  &__link {
    color: var(--td-brand-color);
    font-size: var(--app-text-sm);
    text-decoration: none;

    &:hover { text-decoration: underline; }
  }

  &__frame {
    flex: 1;
    min-height: 0;
    width: 100%;
    border: 0;
    background: var(--td-bg-color-container);
  }
}

.doc-preview-loading {
  padding: 8px 0;
}

.doc-preview-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 240px;
}

.doc-preview-text {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--td-text-color-primary);
  font-family: var(--app-font-family-mono);
  font-size: var(--app-text-md);
  line-height: 1.7;
}

.doc-preview-markdown {
  color: var(--td-text-color-primary);
  font-size: var(--app-text-md);
  line-height: 1.75;

  :deep(h1),
  :deep(h2),
  :deep(h3),
  :deep(h4) {
    margin: 20px 0 10px;
    color: var(--td-text-color-primary);
    font-weight: 600;
    line-height: 1.4;
  }
  :deep(h1) { font-size: var(--app-text-xl); }
  :deep(h2) { font-size: var(--app-text-lg); }
  :deep(h3) { font-size: var(--app-text-lg); }
  :deep(p) { margin: 0 0 12px; }
  :deep(ul),
  :deep(ol) { margin: 0 0 12px; padding-left: 22px; }
  :deep(li) { margin-bottom: 4px; }
  :deep(a) { color: var(--td-brand-color); text-decoration: none; }
  :deep(a:hover) { text-decoration: underline; }
  :deep(code) {
    padding: 1px 5px;
    border-radius: var(--app-radius-xs);
    background: var(--td-bg-color-secondarycontainer);
    font-family: var(--app-font-family-mono);
    font-size: 0.9em;
  }
  :deep(pre) {
    margin: 0 0 12px;
    padding: 12px 14px;
    border-radius: var(--app-radius-md);
    background: var(--td-bg-color-secondarycontainer);
    overflow-x: auto;
  }
  :deep(pre code) { padding: 0; background: transparent; }
  :deep(blockquote) {
    margin: 0 0 12px;
    padding: 4px 0 4px 12px;
    border-left: 3px solid var(--td-component-stroke);
    color: var(--td-text-color-secondary);
  }
  :deep(table) {
    width: 100%;
    margin-bottom: 12px;
    border-collapse: collapse;
    font-size: var(--app-text-sm);
  }
  :deep(th),
  :deep(td) {
    padding: 6px 10px;
    border: 1px solid var(--td-component-stroke);
    text-align: left;
  }
  :deep(th) { background: var(--td-bg-color-secondarycontainer); font-weight: 600; }
  :deep(img) { max-width: 100%; }
  :deep(hr) { margin: 20px 0; border: 0; border-top: 1px solid var(--td-component-stroke); }
}
</style>
