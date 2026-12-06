<template>
  <t-dialog
    :visible="paletteVisible"
    :footer="false"
    :header="false"
    :close-btn="false"
    width="640px"
    top="10vh"
    attach="body"
    destroy-on-close
    class="cmdk-dialog"
    @close="handleClose"
    @opened="onOpened"
  >
    <div class="cmdk" @keydown="onKeyDown">
      <!-- 输入行 -->
      <div class="cmdk__input-row">
        <t-icon name="search" class="cmdk__input-icon" />
        <input
          ref="inputRef"
          v-model="query"
          type="text"
          class="cmdk__input"
          placeholder="搜索页面或历史会话…"
          spellcheck="false"
          @keydown="onInputKeyDown"
        />
        <button type="button" class="cmdk__icon-btn" aria-label="关闭" @click="handleClose">
          <t-icon name="close" size="16px" />
        </button>
      </div>

      <!-- 结果区 -->
      <div ref="scrollRef" class="cmdk__results">
        <template v-if="!query.trim()">
          <div class="cmdk__group-title">快捷跳转</div>
          <ResultItem
            v-for="(cmd, i) in commands"
            :key="cmd.id"
            :title="cmd.label"
            :icon-name="cmd.icon"
            :selected="selectedIndex === i"
            @primary="runCommand(cmd)"
            @hover="selectedIndex = i"
          />
          <div v-if="recentSessions.length" class="cmdk__group-title">最近会话</div>
          <ResultItem
            v-for="(s, i) in recentSessions"
            :key="'recent-' + s.uuid"
            :title="s.title"
            :icon-name="'chat'"
            :selected="selectedIndex === commands.length + i"
            @primary="selectSession(s)"
            @hover="selectedIndex = commands.length + i"
          />
        </template>

        <template v-else>
          <div v-if="matchedCommands.length" class="cmdk__group-title">页面</div>
          <ResultItem
            v-for="(cmd, i) in matchedCommands"
            :key="cmd.id"
            :title="cmd.label"
            :icon-name="cmd.icon"
            :selected="selectedIndex === i"
            @primary="runCommand(cmd)"
            @hover="selectedIndex = i"
          />
          <div v-if="matchedSessions.length" class="cmdk__group-title">会话</div>
          <ResultItem
            v-for="(s, i) in matchedSessions"
            :key="'s-' + s.uuid"
            :title="s.title"
            :subtitle="s.model || ''"
            :icon-name="'chat'"
            :selected="selectedIndex === matchedCommands.length + i"
            @primary="selectSession(s)"
            @hover="selectedIndex = matchedCommands.length + i"
          />
          <div v-if="!matchedCommands.length && !matchedSessions.length" class="cmdk__empty">
            <p>没有找到与「{{ query }}」相关的结果</p>
          </div>
        </template>
      </div>

      <!-- 底部快捷键提示 -->
      <div class="cmdk__footer">
        <span class="cmdk__hotkey"><kbd>↑</kbd><kbd>↓</kbd> 选择</span>
        <span class="cmdk__hotkey"><kbd>Enter</kbd> 打开</span>
        <span class="cmdk__hotkey"><kbd>Esc</kbd> 关闭</span>
      </div>
    </div>
  </t-dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useCommandPalette } from '@/composables/useCommandPalette'
import ResultItem from './ResultItem.vue'

/**
 * 全局命令面板（⌘K / Ctrl+K）。
 *
 * 数据源接口（由上层注入，等 apistate 的会话 store 落地后直接替换 props 即可）：
 *   - sessions: 已加载到本地的会话列表，用于「搜索本地已加载会话」
 *   - commands: 可跳转的页面命令（不传则用内置的默认命令表）
 *
 * 事件：
 *   - select-session: 选中某个会话时抛出（组件内部同时自行跳转）
 *   - select-command: 选中某条命令时抛出
 *   - close: 面板关闭
 */

export interface PaletteSession {
  uuid: string
  title: string
  model?: string | null
  updateTime?: string | null
}

export interface PaletteCommand {
  id: string
  label: string
  icon: string
  path?: string
  run?: () => void
}

const props = withDefaults(
  defineProps<{
    sessions?: PaletteSession[]
    commands?: PaletteCommand[]
  }>(),
  { sessions: () => [], commands: () => [] },
)

const emit = defineEmits<{
  (e: 'select-session', session: PaletteSession): void
  (e: 'select-command', command: PaletteCommand): void
  (e: 'close'): void
}>()

const router = useRouter()
const { paletteVisible, paletteQuery, openPalette, closePalette } = useCommandPalette()

const query = ref('')
const selectedIndex = ref(0)
const inputRef = ref<HTMLInputElement | null>(null)
const scrollRef = ref<HTMLElement | null>(null)

const DEFAULT_COMMANDS: PaletteCommand[] = [
  { id: 'creatChat', label: '新建对话', icon: 'chat-add', path: '/platform/creatChat' },
  { id: 'knowledge-bases', label: '知识库', icon: 'folder', path: '/platform/knowledge-bases' },
  { id: 'agents', label: 'Agent', icon: 'robot', path: '/platform/agents' },
  { id: 'artifacts', label: '产物库', icon: 'file-paste', path: '/platform/artifacts' },
  { id: 'automations', label: '自动化', icon: 'system-application', path: '/platform/automations' },
  { id: 'toolbox', label: '工具箱', icon: 'tools', path: '/platform/toolbox' },
  { id: 'organizations', label: '组织', icon: 'usergroup', path: '/platform/organizations' },
]

const commands = computed<PaletteCommand[]>(() =>
  props.commands.length ? props.commands : DEFAULT_COMMANDS,
)

const normalizedQuery = computed(() => query.value.trim().toLowerCase())

const matchedCommands = computed(() => {
  const q = normalizedQuery.value
  if (!q) return []
  return commands.value.filter((c) => c.label.toLowerCase().includes(q))
})

const matchedSessions = computed(() => {
  const q = normalizedQuery.value
  if (!q) return []
  return props.sessions.filter((s) => (s.title || '').toLowerCase().includes(q))
})

/** 空查询时展示最近 5 条会话 */
const recentSessions = computed(() => props.sessions.slice(0, 5))

const resultCount = computed(() =>
  normalizedQuery.value
    ? matchedCommands.value.length + matchedSessions.value.length
    : commands.value.length + recentSessions.value.length,
)

function runCommand(command: PaletteCommand) {
  emit('select-command', command)
  closePalette()
  if (command.run) {
    command.run()
    return
  }
  if (command.path) router.push(command.path)
}

function selectSession(session: PaletteSession) {
  emit('select-session', session)
  closePalette()
  router.push(`/platform/chat/${session.uuid}`)
}

function handleClose() {
  emit('close')
  closePalette()
}

function onOpened() {
  nextTick(() => inputRef.value?.focus())
}

function moveSelection(delta: number) {
  const total = resultCount.value
  if (!total) return
  selectedIndex.value = (selectedIndex.value + delta + total) % total
  scrollSelectedIntoView()
}

function scrollSelectedIntoView() {
  nextTick(() => {
    const container = scrollRef.value
    const active = container?.querySelector('.cmdk-result-item.is-selected') as HTMLElement | null
    active?.scrollIntoView({ block: 'nearest' })
  })
}

function onKeyDown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    moveSelection(1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    moveSelection(-1)
  }
}

function onInputKeyDown(event: KeyboardEvent) {
  if (event.key === 'Enter') {
    event.preventDefault()
    if (normalizedQuery.value) {
      if (matchedCommands.value.length) {
        runCommand(matchedCommands.value[0])
      } else if (matchedSessions.value.length) {
        selectSession(matchedSessions.value[0])
      }
      return
    }
    if (commands.value.length) runCommand(commands.value[0])
    return
  }
  if (event.key === 'Escape') {
    event.preventDefault()
    handleClose()
  }
}

watch([query, paletteVisible], () => {
  selectedIndex.value = 0
})

watch(paletteQuery, (value) => {
  if (paletteVisible.value) query.value = value
})

watch(paletteVisible, (visible) => {
  if (visible) {
    query.value = paletteQuery.value
    selectedIndex.value = 0
  }
})

/** ⌘K / Ctrl+K 全局唤起 */
function onGlobalKey(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    if (paletteVisible.value) {
      closePalette()
    } else {
      openPalette('')
    }
  }
}

onMounted(() => {
  window.addEventListener('keydown', onGlobalKey)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onGlobalKey)
})
</script>

<style lang="less" scoped>
.cmdk {
  display: flex;
  flex-direction: column;
  gap: 0;
  min-height: 320px;
  max-height: 60vh;
}

.cmdk__input-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--td-component-stroke);
}

.cmdk__input-icon {
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xl);
}

.cmdk__input {
  flex: 1;
  border: none;
  outline: none;
  background: transparent;
  font-size: var(--app-text-lg);
  color: var(--td-text-color-primary);
  font-family: inherit;

  &::placeholder {
    color: var(--td-text-color-placeholder);
  }
}

.cmdk__icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: none;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--td-text-color-secondary);
  cursor: pointer;
  transition: background 0.1s;

  &:hover,
  &.active {
    background: var(--td-bg-color-secondarycontainer);
    color: var(--td-text-color-primary);
  }
}

.cmdk__results {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 6px 4px;
}

.cmdk__group-title {
  padding: 8px 10px 4px;
  font-size: var(--app-text-xs);
  font-weight: 600;
  color: var(--td-text-color-disabled);
  user-select: none;
}

.cmdk__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 40px 20px 20px;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-md);

  p {
    margin: 0;
  }
}

.cmdk__footer {
  display: flex;
  gap: 16px;
  padding: 8px 14px;
  border-top: 1px solid var(--td-component-stroke);
  font-size: var(--app-text-xs);
  color: var(--td-text-color-placeholder);
  flex-wrap: wrap;
}

.cmdk__hotkey {
  display: inline-flex;
  align-items: center;
  gap: 4px;

  kbd {
    display: inline-block;
    padding: 1px 5px;
    min-width: 16px;
    font-size: var(--app-text-2xs);
    font-family: inherit;
    line-height: 14px;
    text-align: center;
    background: var(--td-bg-color-secondarycontainer);
    border: 1px solid var(--td-component-stroke);
    border-radius: 3px;
    color: var(--td-text-color-secondary);
  }
}
</style>

<style lang="less">
/* Unscoped overrides — dialog renders in teleport. */
.cmdk-dialog {
  .t-dialog__body {
    padding: 0;
  }

  .t-dialog {
    padding: 0;
    overflow: hidden;
    border-radius: var(--app-radius-xl);
    box-shadow: var(--td-shadow-3);
  }
}
</style>
