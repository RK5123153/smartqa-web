<template>
  <div
    class="main"
    ref="dropzone"
    :style="{ '--sidebar-width': `${sidebarDisplayWidth}px` }"
  >
    <!-- 左侧：WeKnora 风格侧边栏 -->
    <Menu />

    <!-- 右侧：路由出口 -->
    <div v-if="isRouterAlive" class="platform-route-outlet">
      <RouterView />
    </div>

    <!-- 全局拖拽上传遮罩 -->
    <div v-show="isMaskVisible" class="upload-mask">
      <UploadMask />
    </div>

    <!-- 全局设置模态（所有 platform 子路由共用） -->
    <Settings />

    <!-- 全局命令面板（⌘K / Ctrl+K） -->
    <GlobalCommandPalette :sessions="paletteSessions" />

    <!-- 全局上传进度面板 -->
    <UploadTasksPanel :tasks="uploadTasks" :visible="uploadTasks.length > 0" @close="uploadTasks = []" />

    <!-- 全局通知入口：浮动铃铛 + 面板（面板组件由 fe-artifacts 提供，只负责渲染，不碰路由） -->
    <div class="global-notification">
      <t-badge :count="unreadCount" :max-count="99" :offset="[-2, 2]">
        <t-button
          variant="outline"
          shape="square"
          size="small"
          class="global-notification__trigger"
          aria-label="通知"
          @click="notificationVisible = !notificationVisible"
        >
          <template #icon><t-icon name="notification" /></template>
        </t-button>
      </t-badge>

      <div v-if="notificationVisible" class="global-notification__panel">
        <NotificationPanel
          :visible="notificationVisible"
          @close="notificationVisible = false"
          @unread-change="unreadCount = $event"
          @navigate="handleNotificationNavigate"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, provide, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { MessagePlugin } from 'tdesign-vue-next'
import Menu from '@/components/menu.vue'
import UploadMask from '@/components/UploadMask.vue'
import UploadTasksPanel, { type UploadTask } from '@/components/UploadTasksPanel.vue'
import Settings from '@/views/settings/Settings.vue'
import NotificationPanel from '@/views/automation/NotificationPanel.vue'
import { GlobalCommandPalette } from '@/components/GlobalCommandPalette'
import { useSidebarLayout } from '@/composables/useSidebarLayout'
import { useSidebarSessions } from '@/composables/useSidebarSessions'

const route = useRoute()
const router = useRouter()

const { sidebarDisplayWidth } = useSidebarLayout()
const { sessions } = useSidebarSessions()

const isMaskVisible = ref(false)
/** 上传队列占位：等 T3 的 upload store 落地后改为从 store 读取 */
const uploadTasks = ref<UploadTask[]>([])

const isRouterAlive = ref(true)
const reloadApp = () => {
  isRouterAlive.value = false
  nextTick(() => {
    isRouterAlive.value = true
  })
}
provide('app:reload', reloadApp)

/* ---------------- 全局通知 ---------------- */

const notificationVisible = ref(false)
/** 顶栏角标 —— 由 NotificationPanel 的 unread-change 事件回填 */
const unreadCount = ref(0)

/**
 * 通知里的链接跳转：站内路径走路由，外链开新窗口。
 * NotificationPanel 只发 `navigate` 事件、不碰路由，跳转策略由这里定。
 *
 * ⚠️ 后端给的 link 形如 `/platform/automations/<id>`，但自动化**没有详情路由** ——
 * 直接 push 会落到兜底重定向（跳到知识库），比停在原页更糟。所以先探路由，
 * 命中不了就逐级砍掉末段，退到能解析的最近一级（通常是列表页）。
 */
function handleNotificationNavigate(link: string): void {
  if (/^https?:\/\//i.test(link)) {
    window.open(link, '_blank', 'noopener,noreferrer')
    return
  }

  let target = link
  const segments = link.split('/').filter(Boolean)
  // 从完整路径往回退，最多退到剩两段（/platform/xxx）
  for (let keep = segments.length; keep >= 2; keep -= 1) {
    const candidate = `/${segments.slice(0, keep).join('/')}`
    const resolved = router.resolve(candidate)
    // 命中兜底路由说明这一级没有真实页面
    if (resolved.name !== 'notFound') {
      target = candidate
      break
    }
  }

  notificationVisible.value = false
  void router.push(target)
}

/** 命令面板的数据源：本地已加载的会话 */
const paletteSessions = computed(() =>
  sessions.value.map((s) => ({
    uuid: s.uuid,
    title: s.title,
    model: s.model ?? null,
    updateTime: s.updateTime ?? null,
  })),
)

/* ---------------- 全局拖拽上传 ---------------- */

// 用计数器跟踪 dragenter / dragleave，避免子元素冒泡导致遮罩闪烁
let dragCounter = 0

// 只有操作系统文件拖拽才触发全局遮罩；应用内元素拖拽（text/*）不处理
const isFileDrag = (event: DragEvent): boolean => {
  const types = event.dataTransfer?.types
  if (!types) return false
  return Array.from(types).includes('Files')
}

// 需要接收拖拽文件的路由：对话页 / 新建对话页 / 知识库详情页
const DROP_ROUTE_NAMES = new Set(['chat', 'globalCreatChat', 'kbCreatChat'])

const isDropEnabledRoute = (): boolean => {
  if (DROP_ROUTE_NAMES.has(String(route.name || ''))) return true
  return route.name === 'knowledgeBaseDetail'
}

const shouldHandleGlobalFileDrag = (event: DragEvent): boolean => {
  if (!isFileDrag(event)) return false
  // 阻止浏览器直接打开被拖入的文件
  event.preventDefault()
  const enabled = isDropEnabledRoute()
  if (!enabled) {
    dragCounter = 0
    isMaskVisible.value = false
  }
  return enabled
}

const handleGlobalDragEnter = (event: DragEvent) => {
  if (!shouldHandleGlobalFileDrag(event)) return
  dragCounter++
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'all'
  }
  isMaskVisible.value = true
}

const handleGlobalDragOver = (event: DragEvent) => {
  if (!shouldHandleGlobalFileDrag(event)) return
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'copy'
  }
}

const handleGlobalDragLeave = (event: DragEvent) => {
  if (!shouldHandleGlobalFileDrag(event)) return
  dragCounter--
  if (dragCounter <= 0) {
    dragCounter = 0
    isMaskVisible.value = false
  }
}

const collectDroppedFiles = (event: DragEvent): File[] => {
  const dt = event.dataTransfer
  if (!dt) return []
  if (dt.items && dt.items.length) {
    return Array.from(dt.items)
      .filter((item) => item.kind === 'file')
      .map((item) => item.getAsFile())
      .filter((file): file is File => !!file)
  }
  return dt.files ? Array.from(dt.files) : []
}

const handleGlobalDrop = async (event: DragEvent) => {
  if (!shouldHandleGlobalFileDrag(event)) return
  dragCounter = 0
  isMaskVisible.value = false

  const files = collectDroppedFiles(event)
  if (!files.length) {
    MessagePlugin.warning('拖入的内容不是文件，无法上传。')
    return
  }

  event.stopPropagation()
  // 交给具体页面处理（对话页 / 知识库页各自监听）
  window.dispatchEvent(
    new CustomEvent('smartqa:file-drop', {
      detail: { files, kbId: route.params.kbId ?? null },
    }),
  )
}

onMounted(() => {
  document.addEventListener('dragenter', handleGlobalDragEnter, true)
  document.addEventListener('dragover', handleGlobalDragOver, true)
  document.addEventListener('dragleave', handleGlobalDragLeave, true)
  document.addEventListener('drop', handleGlobalDrop, true)
})

onUnmounted(() => {
  document.removeEventListener('dragenter', handleGlobalDragEnter, true)
  document.removeEventListener('dragover', handleGlobalDragOver, true)
  document.removeEventListener('dragleave', handleGlobalDragLeave, true)
  document.removeEventListener('drop', handleGlobalDrop, true)
  dragCounter = 0
})
</script>

<style lang="less">
.main {
  display: flex;
  align-items: stretch;
  width: 100%;
  height: 100%;
  min-width: 600px;
  min-height: 0;
  /* 统一整页背景，让左侧菜单与右侧内容区视觉连贯 */
  background: var(--td-bg-color-container);
}

/* 右侧路由区：占满剩余宽度与整列高度，并把 min-height:0 传给子页面以便内部 flex 滚动 */
.platform-route-outlet {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.upload-mask {
  background-color: rgba(255, 255, 255, 0.8);
  position: fixed;
  width: 100%;
  height: 100%;
  z-index: 999;
  display: flex;
  justify-content: center;
  align-items: center;
}

:root[theme-mode='dark'] .upload-mask {
  background-color: rgba(24, 24, 24, 0.8);
}

.settings-placeholder {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: var(--td-bg-color-container);
}

/* 全局通知：浮动铃铛固定在右上角，面板在其正下方展开 */
.global-notification {
  position: fixed;
  top: var(--app-space-4);
  right: var(--app-space-4);
  z-index: var(--z-popover);
}

.global-notification__trigger {
  background: var(--td-bg-color-container);
}

.global-notification__panel {
  position: absolute;
  top: calc(100% + var(--app-space-2));
  right: 0;
  width: 420px;
  max-width: calc(100vw - var(--app-space-8));
  box-shadow: var(--td-shadow-3);
  border-radius: var(--app-radius-lg);
  background: var(--td-bg-color-container);
}

img {
  -webkit-user-drag: none;
  -khtml-user-drag: none;
  -moz-user-drag: none;
  -o-user-drag: none;
  user-drag: none;
}
</style>
