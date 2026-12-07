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
    class="artifact-preview-drawer"
    @close="emit('close')"
  >
    <div class="artifact-preview">
      <header class="artifact-preview__header">
        <div class="artifact-preview__heading">
          <t-icon :name="fileIcon" size="18px" class="artifact-preview__icon" />
          <div class="artifact-preview__titles">
            <h3 class="artifact-preview__title" :title="resolvedName">
              {{ resolvedName || '产物预览' }}
            </h3>
            <p v-if="metaLine" class="artifact-preview__meta">{{ metaLine }}</p>
          </div>
        </div>
        <div class="artifact-preview__actions">
          <t-button
            variant="text"
            shape="square"
            size="small"
            aria-label="下载"
            :loading="downloading"
            @click="handleDownload"
          >
            <template #icon><t-icon name="download" /></template>
          </t-button>
          <t-button
            variant="text"
            shape="square"
            size="small"
            aria-label="刷新"
            :loading="loading"
            @click="reload"
          >
            <template #icon><t-icon name="refresh" /></template>
          </t-button>
          <t-button
            variant="text"
            shape="square"
            size="small"
            aria-label="关闭"
            @click="emit('close')"
          >
            <template #icon><t-icon name="close" /></template>
          </t-button>
        </div>
      </header>

      <div class="artifact-preview__body">
        <!-- 加载中 -->
        <div v-if="loading" class="artifact-preview__loading">
          <t-skeleton
            animation="gradient"
            :row-col="[
              { width: '70%', height: '22px' },
              { width: '100%', height: '14px' },
              { width: '92%', height: '14px' },
              { width: '60%', height: '14px' },
            ]"
          />
        </div>

        <!-- 该格式不支持在线预览（20046：docx / xlsx / pptx / 图片） -->
        <div v-else-if="notPreviewable" class="artifact-preview__empty">
          <EmptyState
            icon="file-unknown"
            title="该格式不支持在线预览"
            :description="`「${resolvedName}」这类文件后端不提供在线预览（错误码 20046），但可以下载原文件后查看。`"
          >
            <t-button theme="primary" :loading="downloading" @click="handleDownload">
              <template #icon><t-icon name="download" /></template>
              下载原文件
            </t-button>
          </EmptyState>
        </div>

        <!-- 其它加载失败 -->
        <div v-else-if="errorText" class="artifact-preview__empty">
          <EmptyState icon="error-circle" title="产物内容加载失败" :description="errorText">
            <t-button variant="outline" @click="reload">重试</t-button>
          </EmptyState>
        </div>

        <!-- PDF：content 是 null，不是报错 —— 引导下载 -->
        <div v-else-if="previewType === 'pdf'" class="artifact-preview__empty">
          <EmptyState
            icon="file-pdf"
            title="PDF 暂不支持在线预览"
            :description="`「${resolvedName}」是 PDF 文件，后端的 content 为 null（这不是报错）。可下载原文件后查看。`"
          >
            <t-button theme="primary" :loading="downloading" @click="handleDownload">
              <template #icon><t-icon name="download" /></template>
              下载原文件
            </t-button>
          </EmptyState>
        </div>

        <!-- 纯文本 -->
        <pre v-else-if="previewType === 'text'" class="artifact-preview__text">{{ content }}</pre>

        <!-- Markdown（以及后端没给预览类型时的兜底） -->
        <!-- eslint-disable-next-line vue/no-v-html -->
        <div v-else class="artifact-preview__markdown markdown-body" v-html="renderedHtml" />
      </div>
    </div>
  </t-drawer>
</template>

<script setup lang="ts">
/**
 * 产物预览抽屉
 * ---------------------------------------------------------------
 * 数据源：`GET /v1/artifacts/content`（产物库 5 条之一）。
 *
 * 🔴 **口径：`ArtifactContentVO.fileType` 是「预览类型」，不是扩展名**
 *    - `markdown` → marked 渲染 + DOMPurify 消毒
 *    - `text`     → 等宽纯文本
 *    - `pdf`      → 后端 `content` 为 `null`（**不是报错**），引导下载
 *
 * ⚠️ `docx` / `xlsx` / `pptx` / 图片 → 错误码 `20046`（能下载，不能在线看）。
 */
import { computed, ref, watch } from 'vue'
import { marked } from 'marked'
import { MessagePlugin } from 'tdesign-vue-next'
import EmptyState from '@/components/EmptyState.vue'
import { downloadArtifact, getArtifactContent } from '@/api/artifact'
import { ApiError } from '@/utils/request'
import { getFileIcon } from '@/utils/fileFormat'
import { installMarkdownPurifyHooks, sanitizeMarkdownHtml } from '@/utils/markdownDomPurify'
import type { Artifact } from '@/types/artifact'

const props = withDefaults(
  defineProps<{
    /** 抽屉是否可见 */
    visible: boolean
    /** 待预览的产物；`null` 时不加载 */
    artifact: Artifact | null
    /** 抽屉宽度 */
    width?: string
  }>(),
  { width: '720px' },
)

const emit = defineEmits<{ (e: 'close'): void }>()

const drawerWidth = computed(() => props.width)

const loading = ref(false)
const downloading = ref(false)
const errorText = ref('')
/** 该格式不支持在线预览（20046） */
const notPreviewable = ref(false)
/** 预览类型：markdown / pdf / text —— **不是扩展名** */
const previewType = ref('')
const content = ref('')
const resolvedName = ref('')

/** 文件图标（按文件名推断） */
const fileIcon = computed(() => getFileIcon(resolvedName.value || props.artifact?.fileName || ''))

/** 头部副标题：预览类型 + 扩展名 */
const metaLine = computed(() => {
  const parts: string[] = []
  if (previewType.value) parts.push(previewType.value.toUpperCase())
  const ext = props.artifact?.fileType
  if (ext && ext.toLowerCase() !== previewType.value.toLowerCase()) parts.push(ext.toUpperCase())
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

/** 拉取产物内容 */
async function load(): Promise<void> {
  const target = props.artifact
  if (!target) return
  loading.value = true
  errorText.value = ''
  notPreviewable.value = false
  content.value = ''
  previewType.value = ''
  resolvedName.value = target.fileName || ''
  try {
    const data = await getArtifactContent({ id: target.id })
    // ⚠️ 这里的 fileType 是「预览类型」，和列表项的「扩展名」同名不同义
    previewType.value = data?.fileType || ''
    content.value = data?.content ?? ''
    resolvedName.value = data?.fileName || target.fileName || ''
  } catch (e) {
    // 20046 = 该格式不能在线看（能下载）
    if (e instanceof ApiError && e.errorCode === '20046') {
      notPreviewable.value = true
    } else {
      errorText.value = e instanceof Error ? e.message : '产物内容加载失败'
    }
  } finally {
    loading.value = false
  }
}

function reload(): void {
  void load()
}

/** 下载原文件 —— 走独立端点（列表不返 URL） */
async function handleDownload(): Promise<void> {
  const target = props.artifact
  if (!target || downloading.value) return
  downloading.value = true
  try {
    const blob = await downloadArtifact({ id: target.id })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = resolvedName.value || target.fileName || `artifact-${target.id}`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  } catch (e) {
    MessagePlugin.error(e instanceof Error ? e.message : '下载失败')
  } finally {
    downloading.value = false
  }
}

watch(
  () => [props.visible, props.artifact?.id] as const,
  ([visible]) => {
    if (visible) {
      installMarkdownPurifyHooks()
      void load()
    }
  },
  { immediate: true },
)
</script>

<style lang="less">
.artifact-preview-drawer {
  .t-drawer__body {
    padding: 0;
  }
}
</style>

<style scoped lang="less">
.artifact-preview {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.artifact-preview__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  flex-shrink: 0;
  padding: var(--app-space-3) var(--app-space-3) var(--app-space-3) var(--app-space-4);
  border-bottom: 1px solid var(--td-component-stroke);
}

.artifact-preview__heading {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  min-width: 0;
}

.artifact-preview__icon {
  flex-shrink: 0;
  color: var(--td-text-color-secondary);
}

.artifact-preview__titles {
  min-width: 0;
}

.artifact-preview__title {
  margin: 0;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-lg);
  font-weight: 600;
  line-height: 24px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.artifact-preview__meta {
  margin: 2px 0 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 16px;
}

.artifact-preview__actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.artifact-preview__body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: var(--app-space-5) var(--app-space-6) var(--app-space-8);
}

.artifact-preview__loading {
  padding: var(--app-space-2) 0;
}

.artifact-preview__empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 240px;
}

.artifact-preview__text {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--td-text-color-primary);
  font-family: var(--app-font-family-mono);
  font-size: var(--app-text-md);
  line-height: 1.7;
}

.artifact-preview__markdown {
  color: var(--td-text-color-primary);
  font-size: var(--app-text-md);
  line-height: 1.75;

  :deep(h1),
  :deep(h2),
  :deep(h3),
  :deep(h4) {
    margin: var(--app-space-5) 0 var(--app-space-2);
    color: var(--td-text-color-primary);
    font-weight: 600;
    line-height: 1.4;
  }
  :deep(h1) { font-size: var(--app-text-xl); }
  :deep(h2) { font-size: var(--app-text-lg); }
  :deep(h3) { font-size: var(--app-text-lg); }
  :deep(p) { margin: 0 0 var(--app-space-3); }
  :deep(ul),
  :deep(ol) { margin: 0 0 var(--app-space-3); padding-left: 22px; }
  :deep(li) { margin-bottom: var(--app-space-1); }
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
    margin: 0 0 var(--app-space-3);
    padding: var(--app-space-3);
    border-radius: var(--app-radius-md);
    background: var(--td-bg-color-secondarycontainer);
    overflow-x: auto;
  }
  :deep(pre code) { padding: 0; background: transparent; }
  :deep(blockquote) {
    margin: 0 0 var(--app-space-3);
    padding: var(--app-space-1) 0 var(--app-space-1) var(--app-space-3);
    border-left: 3px solid var(--td-component-stroke);
    color: var(--td-text-color-secondary);
  }
  :deep(table) {
    width: 100%;
    margin-bottom: var(--app-space-3);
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
  :deep(hr) {
    margin: var(--app-space-5) 0;
    border: 0;
    border-top: 1px solid var(--td-component-stroke);
  }
}
</style>
