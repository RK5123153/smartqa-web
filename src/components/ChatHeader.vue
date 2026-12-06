<template>
  <header class="chat-header">
    <!-- 双击标题改名 -->
    <form v-if="titleEditing" class="chat-header__edit" @submit.prevent="submitTitleEdit" @click.stop>
      <input
        ref="titleInputRef"
        v-model="titleDraft"
        class="chat-header__edit-input"
        :maxlength="SESSION_TITLE_MAX_LENGTH"
        :disabled="busyAction === 'rename'"
        placeholder="输入新的会话名称"
        @keydown.esc.prevent="cancelTitleEdit"
        @blur="submitTitleEdit"
      />
    </form>
    <h1 v-else class="chat-header__title" :title="displayTitle" @dblclick="startTitleEdit">
      <t-icon v-if="session?.isPinned" name="pin" size="12px" class="chat-header__pin" />
      <span class="chat-header__title-text">{{ displayTitle }}</span>
    </h1>

    <!-- 更多菜单 -->
    <t-popup
      v-model:visible="menuVisible"
      overlay-class-name="card-more chat-header-menu-popup"
      trigger="click"
      destroy-on-close
      placement="bottom-left"
      :disabled="!session || Boolean(busyAction)"
      @visible-change="onMenuVisibleChange"
    >
      <button
        type="button"
        class="chat-header__menu-btn"
        :class="{ 'is-loading': Boolean(busyAction) }"
        :disabled="!session || Boolean(busyAction)"
        aria-label="更多操作"
        :aria-expanded="menuVisible"
        @keydown.esc="dismissMenu"
        @click.stop
      >
        <t-icon v-if="busyAction" name="loading" size="14px" class="chat-header__menu-loading" />
        <t-icon v-else name="ellipsis" size="16px" />
      </button>
      <template #content>
        <div class="card-menu" @click.stop @keydown.esc="dismissMenu">
          <template v-if="menuMode === 'menu'">
            <button type="button" class="card-menu-item" @click="onMenuAction('rename')">
              <t-icon class="icon" name="edit-1" />
              <span>重命名</span>
            </button>
            <button type="button" class="card-menu-item" @click="onMenuAction('copyMarkdown')">
              <t-icon class="icon" name="file-copy" />
              <span>复制 Markdown</span>
            </button>
            <button type="button" class="card-menu-item danger" @click="enterConfirmMode('delete')">
              <t-icon class="icon" name="delete" />
              <span>删除会话</span>
            </button>
          </template>

          <div v-else class="chat-header-confirm">
            <div class="chat-header-confirm__title">删除该会话？</div>
            <div class="chat-header-confirm__body">删除后会话及其消息将一并移除，且无法恢复。</div>
            <div class="chat-header-confirm__footer">
              <button
                type="button"
                class="chat-header-confirm__btn"
                :disabled="Boolean(busyAction)"
                @click="backToMenu"
              >
                取消
              </button>
              <button
                type="button"
                class="chat-header-confirm__btn is-danger"
                :disabled="Boolean(busyAction)"
                @click="submitDeleteSession"
              >
                删除
              </button>
            </div>
          </div>
        </div>
      </template>
    </t-popup>
  </header>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import { deleteChat, getChatArchive, renameChat } from '@/api/chat'
import { copyToClipboard } from '@/utils/clipboard'

/** 会话标题最大长度（与后端摘要长度上限一致） */
const SESSION_TITLE_MAX_LENGTH = 100

export interface ChatHeaderSession {
  /** 会话数字 id —— 重命名接口要的是它，不是 uuid */
  id: string
  /** 会话 uuid = chatId */
  uuid: string
  title?: string
  isPinned?: boolean
}

type MenuMode = 'menu' | 'delete'

const props = defineProps<{
  session: ChatHeaderSession | null
}>()

const emit = defineEmits<{
  (event: 'renamed', payload: { id: string; title: string }): void
  (event: 'deleted', uuid: string): void
}>()

const busyAction = ref('')
const menuVisible = ref(false)
const menuMode = ref<MenuMode>('menu')
const titleEditing = ref(false)
const titleDraft = ref('')
const titleInputRef = ref<HTMLInputElement | null>(null)

const displayTitle = computed(() => props.session?.title?.trim() || '新对话')

function dismissMenu(event: KeyboardEvent): void {
  if (!menuVisible.value) return
  event.preventDefault()
  event.stopPropagation()
  menuVisible.value = false
  menuMode.value = 'menu'
}

function onMenuVisibleChange(visible: boolean): void {
  if (!visible) menuMode.value = 'menu'
}

function enterConfirmMode(mode: 'delete'): void {
  menuMode.value = mode
}

function backToMenu(): void {
  if (busyAction.value) return
  menuMode.value = 'menu'
}

function onMenuAction(value: string): void {
  if (value === 'rename') {
    menuVisible.value = false
    startTitleEdit()
    return
  }
  menuVisible.value = false
  if (value === 'copyMarkdown') void copyMarkdown()
}

/* ---------------- 改名 ---------------- */

function startTitleEdit(): void {
  if (!props.session || busyAction.value) return
  menuVisible.value = false
  titleDraft.value = props.session.title || ''
  titleEditing.value = true
  nextTick(() => {
    titleInputRef.value?.focus()
    titleInputRef.value?.select()
  })
}

function cancelTitleEdit(): void {
  titleEditing.value = false
  titleDraft.value = ''
}

async function submitTitleEdit(): Promise<void> {
  // Enter 会先触发 form submit，随后 input blur 再进一次；必须同步退出编辑态防重入。
  if (!titleEditing.value || busyAction.value) return
  const session = props.session
  if (!session) {
    cancelTitleEdit()
    return
  }

  const title = titleDraft.value.trim()
  const currentTitle = (session.title || '').trim()
  titleEditing.value = false
  titleDraft.value = ''
  if (!title || title === currentTitle) return

  busyAction.value = 'rename'
  try {
    // ⚠️ body 的 `id` 是**数字 id**（会话列表接口返回的），不是 uuid
    const result = await renameChat({ id: Number(session.id), summary: title })
    emit('renamed', { id: session.id, title: result.summary || title })
    MessagePlugin.success('重命名成功')
  } catch (err) {
    MessagePlugin.error(err instanceof Error ? err.message : '重命名失败')
  } finally {
    busyAction.value = ''
  }
}

/* ---------------- 复制 Markdown ---------------- */

function buildSessionMarkdown(
  session: ChatHeaderSession,
  messages: Array<{ role: string; content: string; createTime: string }>,
): string {
  const lines: string[] = []
  lines.push(`# ${session.title?.trim() || '新对话'}`)
  lines.push('')
  lines.push(`- 会话 ID：${session.uuid}`)
  lines.push(`- 导出时间：${new Date().toLocaleString('zh-CN')}`)
  lines.push('')
  for (const msg of messages) {
    if (msg.role === 'user') {
      lines.push('## 问')
    } else if (msg.role === 'assistant') {
      lines.push('## 答')
    } else {
      continue
    }
    lines.push('')
    lines.push(msg.content || '')
    lines.push('')
  }
  return lines.join('\n')
}

async function copyMarkdown(): Promise<void> {
  const session = props.session
  if (!session || busyAction.value) return
  busyAction.value = 'markdown'
  try {
    const messages = await getChatArchive(session.uuid)
    const markdown = buildSessionMarkdown(session, messages ?? [])
    const ok = await copyToClipboard(markdown)
    if (!ok) throw new Error('剪贴板不可用')
    MessagePlugin.success('已复制 Markdown')
  } catch (err) {
    MessagePlugin.error(err instanceof Error ? err.message : '复制 Markdown 失败')
  } finally {
    busyAction.value = ''
  }
}

/* ---------------- 删除 ---------------- */

async function submitDeleteSession(): Promise<void> {
  const session = props.session
  if (!session || busyAction.value) return
  busyAction.value = 'delete'
  try {
    await deleteChat({ uuid: session.uuid })
    menuVisible.value = false
    menuMode.value = 'menu'
    emit('deleted', session.uuid)
    MessagePlugin.success('会话已删除')
  } catch (err) {
    MessagePlugin.error(err instanceof Error ? err.message : '删除会话失败')
  } finally {
    busyAction.value = ''
  }
}
</script>

<style scoped lang="less">
.chat-header {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  max-width: min(520px, calc(100% - 36px));
  min-width: 0;
  box-sizing: border-box;
}

.chat-header__edit {
  flex: 1 1 auto;
  min-width: 0;
  width: 240px;
  max-width: 100%;
}

.chat-header__edit-input {
  width: 100%;
  height: 28px;
  padding: 0 8px;
  border: 1px solid var(--td-brand-color);
  border-radius: 5px;
  color: var(--td-text-color-primary);
  background: var(--td-bg-color-container);
  font-size: var(--app-text-base);
  line-height: 26px;
  outline: none;
  box-sizing: border-box;
  box-shadow: 0 0 0 2px var(--td-brand-color-light);

  &:disabled {
    opacity: 0.7;
  }
}

.chat-header__title {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  margin: 0;
  padding: 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-base);
  font-weight: 500;
  line-height: 20px;
  cursor: default;
}

.chat-header__title-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chat-header__pin {
  flex: 0 0 auto;
  color: var(--td-text-color-placeholder);
}

.chat-header__menu-btn {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 5px;
  color: var(--td-text-color-placeholder);
  background: transparent;
  cursor: pointer;
  transition: background-color var(--app-motion-fast) ease, color var(--app-motion-fast) ease;

  &:hover:not(:disabled) {
    color: var(--td-text-color-primary);
    background: var(--td-bg-color-container-hover);
  }

  &:active:not(:disabled) {
    background: var(--td-bg-color-container-active);
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }

  &.is-loading {
    cursor: wait;
  }
}

.chat-header__menu-loading {
  animation: wk-spin 0.8s linear infinite;
}
</style>

<style lang="less">
.card-more.chat-header-menu-popup.is-confirm .t-popup__content {
  padding: 12px !important;
  width: 260px !important;
  min-width: 260px !important;
}

.card-menu {
  display: flex;
  flex-direction: column;
  min-width: 140px;
}

.card-menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 7px 10px;
  border: 0;
  background: transparent;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-base);
  text-align: left;
  cursor: pointer;

  .icon {
    font-size: 16px;
    width: 16px;
    height: 16px;
    color: var(--td-text-color-placeholder);
  }

  &:hover {
    background: var(--td-bg-color-container-hover);
  }

  &.danger {
    color: var(--td-error-color);

    .icon {
      color: var(--td-error-color);
    }
  }
}

.chat-header-confirm {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 236px;
}

.chat-header-confirm__title {
  margin: 0;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-base);
  font-weight: 600;
  line-height: 20px;
}

.chat-header-confirm__body {
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-base);
  line-height: 1.5;
  word-break: break-word;
}

.chat-header-confirm__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 2px;
}

.chat-header-confirm__btn {
  min-width: 60px;
  height: 30px;
  padding: 0 12px;
  border: 0.5px solid var(--td-component-stroke);
  border-radius: var(--app-radius-sm);
  color: var(--td-text-color-primary);
  background: var(--td-bg-color-container);
  font-size: var(--app-text-base);
  line-height: 28px;
  cursor: pointer;
  transition: background var(--app-motion-fast) ease, color var(--app-motion-fast) ease, border-color var(--app-motion-fast) ease;

  &:hover:not(:disabled) {
    background: var(--td-bg-color-container-hover);
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }

  &.is-danger {
    border-color: transparent;
    color: var(--td-text-color-anti);
    background: var(--td-error-color-6);

    &:hover:not(:disabled) {
      background: var(--td-error-color-5);
    }
  }
}
</style>
