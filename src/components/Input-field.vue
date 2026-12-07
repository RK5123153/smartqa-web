<template>
  <div class="answers-input" :class="{ 'is-compact': compact }" @drop="onDrop" @dragover="onDragOver">
    <!-- 图片选择的隐藏 input -->
    <input
      ref="imageInputRef"
      type="file"
      accept="image/jpeg,image/png,image/gif,image/webp"
      multiple
      style="display: none"
      @change="handleImageSelect"
    />

    <div class="rich-input-container" data-guide="chat-input">
      <!-- 图片预览条 -->
      <div v-if="uploadedImages.length > 0" class="image-preview-bar">
        <div v-for="img in uploadedImages" :key="img.id" class="image-preview-item">
          <img :src="img.url" :alt="img.name" class="image-preview-thumb" />
          <button
            type="button"
            class="image-preview-remove"
            :aria-label="`移除 ${img.name}`"
            @click="removeImage(img.id)"
          >
            <t-icon name="close" />
          </button>
        </div>
      </div>

      <!-- 选中的知识库 / 工具标签 -->
      <div v-if="selectedChips.length > 0" class="selected-tags-inline">
        <span v-for="chip in selectedChips" :key="chip.id" class="mention-chip" :class="chip.className">
          <span class="mention-chip__icon-wrap">
            <t-icon class="mention-chip__icon" :name="chip.icon" />
          </span>
          <span class="mention-chip__name">{{ chip.name }}</span>
          <button
            type="button"
            class="mention-chip__remove"
            :aria-label="`移除 ${chip.name}`"
            @click="chip.remove"
          >
            <t-icon name="close" />
          </button>
        </span>
      </div>

      <!-- 主输入框 -->
      <t-textarea
        ref="textareaRef"
        v-model="query"
        placeholder="输入你的问题，或描述一个任务…"
        name="description"
        :autosize="{ minRows: 2, maxRows: 6 }"
        @keydown="onKeydown"
        @compositionstart="onCompositionStart"
        @compositionend="onCompositionEnd"
      />

      <!-- 控制条 -->
      <div class="control-bar">
        <div class="control-left">
          <!-- 模型选择器 -->
          <t-dropdown
            :options="modelOptions"
            trigger="click"
            placement="bottom-left"
            @click="onModelSelect"
          >
            <button type="button" class="model-display">
              <span class="model-selector-trigger">
                <span class="model-selector-name">{{ currentModelName }}</span>
                <t-icon name="chevron-down" size="14px" class="model-dropdown-arrow" />
              </span>
            </button>
          </t-dropdown>

          <!-- 联网搜索开关 -->
          <t-tooltip
            :content="webSearchDisabledReason || '联网搜索（当前模型不支持时会忽略该选项）'"
            placement="top"
          >
            <button
              type="button"
              class="control-btn websearch-btn"
              :class="{ active: webSearchEnabled, disabled: webSearchDisabled }"
              :disabled="webSearchDisabled"
              @click="toggleWebSearch"
            >
              <t-icon name="search" class="control-icon" />
              <span class="control-btn__text">联网搜索</span>
            </button>
          </t-tooltip>

          <!-- 知识库选择器 -->
          <t-dropdown :options="kbOptions" trigger="click" placement="bottom-left" @click="onKbSelect">
            <button type="button" class="control-btn kb-btn" :class="{ active: !!selectedKbId }">
              <t-icon name="folder" class="control-icon" />
              <span class="control-btn__text">{{ selectedKbName }}</span>
            </button>
          </t-dropdown>

          <!-- 工具开关 -->
          <t-popup
            v-model:visible="toolsPopupVisible"
            trigger="click"
            placement="bottom-left"
            :show-arrow="false"
            overlay-class-name="input-tools-popup"
          >
            <button type="button" class="control-btn tools-btn" :class="{ active: selectedTools.length > 0 }">
              <t-icon name="tools" class="control-icon" />
              <span class="control-btn__text">工具</span>
              <span v-if="selectedTools.length > 0" class="tool-count">{{ selectedTools.length }}</span>
            </button>
            <template #content>
              <div class="tools-panel">
                <div class="tools-panel__header">
                  <span class="tools-panel__title">启用的工具</span>
                  <button type="button" class="tools-panel__clear" @click="clearTools">清空</button>
                </div>
                <div v-if="toolList.length === 0" class="tools-panel__empty">暂无可用工具</div>
                <label
                  v-for="tool in toolList"
                  :key="tool.name"
                  class="tools-panel__item"
                  :class="{ 'is-disabled': !tool.available }"
                >
                  <t-checkbox
                    :value="tool.name"
                    :disabled="!tool.available"
                    :checked="selectedTools.includes(tool.name)"
                    @change="(checked: boolean) => onToolToggle(tool, checked)"
                  />
                  <span class="tools-panel__name">{{ tool.label }}</span>
                  <span class="tools-panel__desc">{{ tool.description }}</span>
                </label>
              </div>
            </template>
          </t-popup>

          <!-- 图片上传 -->
          <t-tooltip content="上传图片" placement="top">
            <button type="button" class="control-btn image-upload-btn" @click="openImagePicker">
              <t-icon name="image-add" class="control-icon" />
              <span v-if="uploadedImages.length > 0" class="image-count">{{ uploadedImages.length }}</span>
            </button>
          </t-tooltip>
        </div>

        <div class="control-right">
          <!-- 停止 / 发送 -->
          <button
            v-if="isReplying && !query.trim()"
            type="button"
            class="control-btn stop-btn"
            aria-label="停止生成"
            @click="emit('stop-generation')"
          >
            <t-icon name="stop" />
          </button>
          <button
            v-else
            type="button"
            class="control-btn send-btn"
            :class="{ disabled: !canSend }"
            :disabled="!canSend"
            data-guide="chat-send"
            aria-label="发送"
            @click="handleSend"
          >
            <t-icon name="arrow-up" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import { getToolList } from '@/api/catalog'
import { getKnowledgeBaseList } from '@/api/knowledge'
import { useModelsStore } from '@/stores/models'
import { useSettingsStore } from '@/stores/settings'
import type { KnowledgeBaseVO, ToolInfo } from '@/types/api'
import type { MentionItem, UploadedImage } from '@/composables/useChatStream'

/** 发送载荷 —— 组装成 `POST /v1/chat/completions` 的 body */
export interface InputSendPayload {
  message: string
  modelName: string
  networkSearch: boolean
  /** 逗号分隔的工具短名；空选传 'none' */
  tools: string
  temperature?: number
  images: UploadedImage[]
  mentionedItems: MentionItem[]
}

const props = defineProps<{
  /** 回复中（决定显示停止还是发送） */
  isReplying?: boolean
  /** 紧凑模式（新建对话页用） */
  compact?: boolean
  /** 预填文本 */
  initialText?: string
}>()

const emit = defineEmits<{
  (event: 'send-msg', payload: InputSendPayload): void
  (event: 'stop-generation'): void
}>()

const modelsStore = useModelsStore()
const settingsStore = useSettingsStore()

const query = ref('')
const isComposing = ref(false)
const textareaRef = ref<unknown>(null)
const imageInputRef = ref<HTMLInputElement | null>(null)
const uploadedImages = ref<UploadedImage[]>([])
const toolList = ref<ToolInfo[]>([])
const kbList = ref<KnowledgeBaseVO[]>([])
const toolsPopupVisible = ref(false)

/* ---------------- 模型 ---------------- */

const currentModel = computed(() => modelsStore.currentModel)
const currentModelName = computed(() => currentModel.value?.name || '选择模型')
const modelOptions = computed(() =>
  modelsStore.models.map((m) => ({
    content: m.name,
    value: m.code,
    disabled: false,
  })),
)

function onModelSelect(option: { value: string | number }): void {
  modelsStore.setCurrentModel(String(option.value))
}

/* ---------------- 联网搜索 ---------------- */

const webSearchDisabled = computed(() => {
  if (!currentModel.value) return false
  return currentModel.value.webSearch !== true
})

const webSearchDisabledReason = computed(() => {
  if (!webSearchDisabled.value) return ''
  return `当前模型「${currentModelName.value}」不支持联网搜索`
})

const webSearchEnabled = computed(() => settingsStore.isWebSearchEnabled())

function toggleWebSearch(): void {
  if (webSearchDisabled.value) {
    MessagePlugin.warning(webSearchDisabledReason.value)
    return
  }
  settingsStore.toggleWebSearch(!webSearchEnabled.value)
}

/* ---------------- 知识库 ---------------- */

const selectedKbId = computed(() => settingsStore.selectedKbId())
const selectedKbName = computed(() => {
  if (!selectedKbId.value) return '知识库'
  const hit = kbList.value.find((kb) => String(kb.id) === String(selectedKbId.value))
  return hit?.name || '知识库'
})

const kbOptions = computed(() => [
  { content: '全部知识库', value: '' },
  ...kbList.value.map((kb) => ({ content: kb.name, value: String(kb.id) })),
])

function onKbSelect(option: { value: string | number }): void {
  const value = String(option.value ?? '')
  settingsStore.selectKnowledgeBase(value || null)
}

/* ---------------- 工具 ---------------- */

const selectedTools = computed(() => settingsStore.selectedTools())

function onToolToggle(tool: ToolInfo, checked: boolean): void {
  if (checked) {
    if (!selectedTools.value.includes(tool.name)) settingsStore.setTools([...selectedTools.value, tool.name])
  } else {
    settingsStore.setTools(selectedTools.value.filter((name) => name !== tool.name))
  }
}

function clearTools(): void {
  settingsStore.setTools([])
}

/* ---------------- 选中的标签（知识库 + 工具） ---------------- */

const selectedChips = computed(() => {
  const chips: Array<{
    id: string
    name: string
    icon: string
    className: string
    remove: () => void
  }> = []

  if (selectedKbId.value) {
    const hit = kbList.value.find((kb) => String(kb.id) === String(selectedKbId.value))
    chips.push({
      id: `kb-${selectedKbId.value}`,
      name: hit?.name || '知识库',
      icon: 'folder',
      className: 'mention-chip--kb',
      remove: () => settingsStore.selectKnowledgeBase(null),
    })
  }

  selectedTools.value.forEach((name) => {
    const tool = toolList.value.find((t) => t.name === name)
    chips.push({
      id: `tool-${name}`,
      name: tool?.label || name,
      icon: 'tools',
      className: 'mention-chip--tool',
      remove: () => onToolToggle(tool ?? ({ name } as ToolInfo), false),
    })
  })

  return chips
})

/* ---------------- 图片 ---------------- */

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error('图片读取失败'))
    reader.readAsDataURL(file)
  })
}

async function addImages(files: File[]): Promise<void> {
  const images = files.filter((f) => f.type.startsWith('image/'))
  if (!images.length) return
  const next: UploadedImage[] = []
  for (const file of images) {
    try {
      const url = await readFileAsDataUrl(file)
      next.push({ id: `img-${Date.now()}-${next.length}`, name: file.name, url, file })
    } catch {
      MessagePlugin.error(`读取图片「${file.name}」失败`)
    }
  }
  uploadedImages.value = [...uploadedImages.value, ...next]
}

function openImagePicker(): void {
  imageInputRef.value?.click()
}

async function handleImageSelect(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  await addImages(files)
  input.value = ''
}

function removeImage(id: string): void {
  uploadedImages.value = uploadedImages.value.filter((img) => img.id !== id)
}

/* ---------------- 拖拽上传（主布局派发的全局事件） ---------------- */

function onDragOver(event: DragEvent): void {
  event.preventDefault()
}

async function onDrop(event: DragEvent): Promise<void> {
  event.preventDefault()
  const files = Array.from(event.dataTransfer?.files ?? [])
  if (files.length) await addImages(files)
}

function handleGlobalFileDrop(event: Event): void {
  const detail = (event as CustomEvent<{ files?: File[] }>).detail
  if (detail?.files?.length) void addImages(detail.files)
}

/* ---------------- 发送 ---------------- */

const canSend = computed(() => query.value.trim().length > 0 || uploadedImages.value.length > 0)

/** 提交给后端的 `tools` 值：空选传 'none'（= 全关），别传空串 */
function buildToolsParam(): string {
  const tools = selectedTools.value.filter((name) => name && name !== 'none')
  return tools.length ? tools.join(',') : 'none'
}

function handleSend(): void {
  if (!canSend.value) return
  const message = query.value.trim()
  emit('send-msg', {
    message,
    modelName: modelsStore.currentModelCode || currentModel.value?.code || '',
    networkSearch: webSearchEnabled.value && !webSearchDisabled.value,
    tools: buildToolsParam(),
    temperature: settingsStore.settings.temperature,
    images: uploadedImages.value,
    mentionedItems: buildMentions(),
  })
  clearvalue()
}

/** @提及的资源（知识库 + 工具）—— 会挂在用户消息顶部 */
function buildMentions(): MentionItem[] {
  const items: MentionItem[] = []
  if (selectedKbId.value) {
    const hit = kbList.value.find((kb) => String(kb.id) === String(selectedKbId.value))
    items.push({
      id: `kb-${selectedKbId.value}`,
      name: hit?.name || '知识库',
      type: 'kb',
      kb_type: hit?.code?.includes('faq') ? 'faq' : 'kb',
    })
  }
  selectedTools.value.forEach((name) => {
    const tool = toolList.value.find((t) => t.name === name)
    items.push({ id: `tool-${name}`, name: tool?.label || name, type: 'tool' })
  })
  return items
}

/* ---------------- 键盘 ---------------- */

function getTextareaEl(): HTMLTextAreaElement | null {
  const ref = textareaRef.value as { $el?: HTMLElement } | HTMLElement | null
  if (!ref) return null
  const el = (ref as { $el?: HTMLElement }).$el ?? (ref as HTMLElement)
  if (!el) return null
  if (el.tagName === 'TEXTAREA') return el as HTMLTextAreaElement
  return el.querySelector('textarea')
}

function onCompositionStart(): void {
  isComposing.value = true
}

function onCompositionEnd(): void {
  isComposing.value = false
}

function onKeydown(_value: string, context: { e: KeyboardEvent }): void {
  const e = context.e
  // ⚠️ 中文输入法组字期间不能发 —— keyCode 229 是各浏览器的「正在输入」标记
  if (isComposing.value || e.isComposing || e.keyCode === 229) return
  if (e.key !== 'Enter' && e.keyCode !== 13) return
  // Shift+Enter / Ctrl+Enter = 换行
  if (e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return
  e.preventDefault()
  handleSend()
}

function clearvalue(): void {
  // 守卫：DOM 已经卸载时 TDesign 的 autosize 会对非 Element 调 getComputedStyle
  if (!getTextareaEl()) return
  query.value = ''
  uploadedImages.value = []
}

async function focusInput(): Promise<void> {
  await nextTick()
  const textarea = getTextareaEl()
  if (textarea?.isConnected) textarea.focus({ preventScroll: true })
}

/** 预填文本（推荐问题点击、追问建议等） */
function prefill(text: string): void {
  query.value = text
  void focusInput()
}

/** 直接以指定文本发送（推荐问题卡片点击走这条） */
async function triggerSend(text: string): Promise<void> {
  prefill(text)
  await nextTick()
  handleSend()
}

defineExpose({ prefill, focusInput, triggerSend })

/* ---------------- 初始化 ---------------- */

onMounted(async () => {
  window.addEventListener('smartqa:file-drop', handleGlobalFileDrop as EventListener)
  if (props.initialText) {
    query.value = props.initialText
  }
  // 拉模型清单 + 工具清单 + 知识库清单（失败不阻塞输入）
  try {
    await modelsStore.loadModels()
  } catch {
    /* 模型清单拿不到时输入区仍可用 */
  }
  try {
    const tools = await getToolList()
    toolList.value = Array.isArray(tools) ? tools : []
  } catch {
    toolList.value = []
  }
  try {
    const kbs = await getKnowledgeBaseList()
    kbList.value = Array.isArray(kbs) ? kbs : []
  } catch {
    kbList.value = []
  }
  if (props.initialText) await focusInput()
})

onBeforeUnmount(() => {
  window.removeEventListener('smartqa:file-drop', handleGlobalFileDrop as EventListener)
})

watch(
  () => props.initialText,
  (value) => {
    if (value) query.value = value
  },
)
</script>

<style scoped lang="less">
.answers-input {
  position: relative;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;

  &.is-compact {
    --composer-input-min-height: 56px;
  }
}

.rich-input-container {
  position: relative;
  width: 100%;
  max-width: 960px;
  background: var(--td-bg-color-container);
  border-radius: var(--app-radius-xl);
  border: 1px solid var(--td-component-stroke);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04), 0 8px 16px -4px rgba(0, 0, 0, 0.06);

  &:focus-within {
    border-color: var(--td-brand-color);
  }

  :deep(.t-textarea__inner) {
    width: 100%;
    max-height: 152px !important;
    min-height: var(--composer-input-min-height, 72px) !important;
    resize: none;
    color: var(--td-text-color-primary);
    font-size: var(--app-text-xl);
    font-weight: 400;
    line-height: 24px;
    font-family: var(--app-font-family);
    padding: 12px 16px;
    border-radius: 0 0 12px 12px;
    border: none;
    box-sizing: border-box;
    background: transparent;
    box-shadow: none;

    &:focus {
      border: none;
      box-shadow: none;
    }

    &::placeholder {
      color: var(--td-text-color-placeholder);
      font-family: var(--app-font-family);
      font-size: var(--app-text-xl);
      font-weight: 400;
      line-height: 24px;
    }
  }

  &:not(:has(.selected-tags-inline)) :deep(.t-textarea__inner) {
    border-radius: var(--app-radius-xl);
    padding-top: 16px;
  }

  &:has(.selected-tags-inline) :deep(.t-textarea__inner) {
    padding-top: 8px;
  }
}

.image-preview-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 10px 12px 0;
}

.image-preview-item {
  position: relative;
  width: 64px;
  height: 64px;
  border-radius: var(--app-radius-sm);
  overflow: hidden;
  border: 1px solid var(--td-component-stroke);
}

.image-preview-thumb {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.image-preview-remove {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 18px;
  height: 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  border-radius: var(--app-radius-pill);
  background: var(--td-bg-color-container);
  color: var(--td-text-color-secondary);
  cursor: pointer;

  &:hover {
    color: var(--td-error-color);
  }
}

.selected-tags-inline {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 10px 12px 0;
}

.mention-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 26px;
  max-width: 220px;
  padding: 3px 8px;
  border-radius: var(--td-radius-medium);
  background: var(--td-bg-color-secondarycontainer);
  border: 1px solid var(--td-component-stroke);
  color: var(--td-text-color-primary);
  font-size: var(--app-text-sm);
  font-weight: 500;
  line-height: 18px;
}

.mention-chip__icon-wrap {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  font-size: var(--app-text-base);
}

.mention-chip--kb .mention-chip__icon-wrap {
  color: var(--td-brand-color);
}

.mention-chip--tool .mention-chip__icon-wrap {
  color: var(--td-warning-color);
}

.mention-chip__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mention-chip__remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  padding: 0;
  border: 0;
  border-radius: var(--app-radius-xs);
  background: transparent;
  color: var(--td-text-color-placeholder);
  cursor: pointer;

  &:hover {
    color: var(--td-error-color);
    background: var(--td-bg-color-container-hover);
  }
}

.control-bar {
  position: relative;
  margin: 0 12px 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  z-index: 10;
  pointer-events: auto;
  padding-top: 8px;
}

.control-left {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 1;
  flex-wrap: wrap;
  min-width: 0;
}

.control-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.control-btn {
  border: 0;
  font: inherit;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 6px 10px;
  border-radius: var(--app-radius-sm);
  color: var(--td-text-color-secondary);
  background: transparent;
  cursor: pointer;
  transition: background var(--app-motion-instant), color var(--app-motion-instant);
  user-select: none;
  flex-shrink: 0;

  &:hover:not(:disabled) {
    background: var(--td-bg-color-container-hover);
    color: var(--td-text-color-primary);
  }

  &.active {
    color: var(--td-brand-color);
    background: var(--td-brand-color-light);
  }

  &.disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.control-btn__text {
  font-size: var(--app-text-sm);
  white-space: nowrap;
}

.control-icon {
  width: 16px;
  height: 16px;
  font-size: 16px;
}

.image-count,
.tool-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: var(--app-radius-pill);
  background: var(--td-brand-color);
  color: var(--td-text-color-anti);
  font-size: var(--app-text-2xs);
  font-weight: 600;
  line-height: 1;
}

.model-display {
  border: 0;
  font: inherit;
  background: transparent;
  padding: 6px 8px;
  border-radius: var(--app-radius-sm);
  cursor: pointer;
  color: var(--td-text-color-secondary);
  max-width: 220px;

  &:hover {
    background: var(--td-bg-color-container-hover);
    color: var(--td-text-color-primary);
  }
}

.model-selector-trigger {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.model-selector-name {
  font-size: var(--app-text-sm);
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.send-btn {
  width: 32px;
  height: 32px;
  padding: 0;
  border-radius: var(--app-radius-pill);
  background: var(--td-brand-color);
  color: var(--td-text-color-anti);

  &:hover:not(:disabled) {
    background: var(--td-brand-color-hover);
    color: var(--td-text-color-anti);
  }

  &.disabled {
    background: var(--td-bg-color-component);
    color: var(--td-text-color-disabled);
    cursor: not-allowed;
  }
}

.stop-btn {
  width: 32px;
  height: 32px;
  padding: 0;
  border-radius: var(--app-radius-pill);
  background: var(--td-bg-color-secondarycontainer);
  color: var(--td-text-color-primary);
  border: 1px solid var(--td-component-stroke);
}

.answers-input.is-compact {
  .rich-input-container :deep(.t-textarea__inner) {
    padding: 12px 14px;
  }
  .control-bar {
    margin: 0 12px 8px;
    padding-top: 4px;
  }
  .control-icon {
    width: 16px;
    height: 16px;
  }
}
</style>

<style lang="less">
.input-tools-popup {
  .t-popup__content {
    padding: 0;
  }
}

.tools-panel {
  width: 280px;
  padding: 10px 12px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tools-panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.tools-panel__title {
  font-size: var(--app-text-md);
  font-weight: 600;
  color: var(--td-text-color-primary);
}

.tools-panel__clear {
  border: 0;
  background: transparent;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-sm);
  cursor: pointer;

  &:hover {
    color: var(--td-brand-color);
  }
}

.tools-panel__empty {
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-sm);
  padding: 6px 0;
}

.tools-panel__item {
  display: grid;
  grid-template-columns: auto 1fr;
  grid-template-rows: auto auto;
  column-gap: 8px;
  row-gap: 0;
  align-items: center;
  cursor: pointer;

  &.is-disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }
}

.tools-panel__name {
  font-size: var(--app-text-base);
  color: var(--td-text-color-primary);
}

.tools-panel__desc {
  grid-column: 2;
  font-size: var(--app-text-xs);
  color: var(--td-text-color-placeholder);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
