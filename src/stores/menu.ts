/**
 * 菜单 store —— 菜单结构 + 历史会话列表（游标分页）+ 首条提问 / 预填
 * ---------------------------------------------------------------
 * 参照 WeKnora `src/stores/menu.ts` 改写（去掉 i18n 与权限过滤）。
 *
 * ⚠️ **历史会话列表在这里**，侧边栏和命令面板都从这里取数据：
 *    `sessions` / `loadSessions()` / `loadMoreSessions()` / `hasMore` / `nextCursor`。
 *    T2 自带的 `useSidebarSessions()` 是个临时数据源，可以整体换成本 store。
 */

import { defineStore } from 'pinia'
import { computed, reactive, ref } from 'vue'
import { deleteChat, getChatList, renameChat } from '@/api/chat'
import type { FindChatListItem } from '@/types/api'

export interface MenuItem {
  /** 菜单标题（中文） */
  title: string
  /** TDesign 图标名（见 public/tdesign-icons sprite） */
  icon: string
  /** 路由 path */
  path: string
  /** 是否折叠收起 */
  hidden?: boolean
  /** 子项（历史会话挂在「新对话」下面） */
  children?: MenuItem[]
}

/**
 * 侧边栏历史会话。
 *
 * ⚠️ **形状与 T2 的 `SidebarSession`（src/composables/useSidebarSessions.ts）刻意一致** ——
 *    foundation 把 `useSidebarSessions` 的内部实现换成本 store 时，
 *    `menu.vue` / `GlobalCommandPalette` / `views/platform/index.vue` 一行都不用改。
 */
export interface SessionItem {
  /** 会话 ID（后端是数字，这里统一成 string，对齐 SidebarSession） */
  id: string
  /** 会话 uuid = chatId；路由用 `/platform/chat/{uuid}` */
  uuid: string
  /** 会话标题（来自后端 summary） */
  title: string
  model?: string | null
  webSearch?: boolean | null
  messageCount?: number
  createTime?: string | null
  updateTime?: string | null
  isPinned?: boolean
}

const PAGE_SIZE = 20

function toSessionItem(raw: FindChatListItem): SessionItem {
  return {
    id: String(raw.id ?? ''),
    uuid: raw.uuid,
    title: raw.summary || '未命名会话',
    model: raw.model ?? null,
    webSearch: raw.webSearch ?? null,
    messageCount: raw.messageCount,
    createTime: raw.createTime ?? null,
    updateTime: raw.updateTime ?? null,
    isPinned: false,
  }
}

export const useMenuStore = defineStore('menu', () => {
  /* ---------------- 菜单结构 ---------------- */

  const menuArr = reactive<MenuItem[]>([
    { title: '新建对话', icon: 'add', path: 'creatChat' },
    { title: '知识库', icon: 'folder-open', path: 'knowledge-bases' },
    { title: '智能体', icon: 'usergroup', path: 'agents' },
    { title: '应用', icon: 'app', path: 'automations' },
    { title: '工具箱', icon: 'tools', path: 'toolbox' },
    { title: '设置', icon: 'setting', path: 'settings' },
  ])

  const visibleMenuArr = computed(() => menuArr.filter((item) => !item.hidden))

  /* ---------------- 历史会话（游标分页） ---------------- */

  const sessions = ref<SessionItem[]>([])
  const sessionsLoading = ref(false)
  const sessionsLoadingMore = ref(false)
  const sessionsHasMore = ref(false)
  const sessionsNextCursor = ref<string | null>(null)
  const sessionsError = ref<string | null>(null)

  async function fetchSessionPage(cursor: string | null, append: boolean): Promise<void> {
    if (append) sessionsLoadingMore.value = true
    else sessionsLoading.value = true
    sessionsError.value = null
    try {
      const meta = await getChatList(cursor ? { size: PAGE_SIZE, cursor } : { size: PAGE_SIZE })
      const list = Array.isArray(meta.data) ? meta.data : []
      const mapped = list.map(toSessionItem)
      if (append) {
        const seen = new Set(sessions.value.map((s) => s.uuid))
        sessions.value = [...sessions.value, ...mapped.filter((s) => !seen.has(s.uuid))]
      } else {
        sessions.value = mapped
      }
      sessionsHasMore.value = Boolean(meta.hasMore)
      sessionsNextCursor.value = meta.nextCursor ?? null
    } catch (err) {
      sessionsError.value = err instanceof Error ? err.message : '会话列表加载失败'
      if (!append) sessions.value = []
      sessionsHasMore.value = false
      sessionsNextCursor.value = null
    } finally {
      sessionsLoading.value = false
      sessionsLoadingMore.value = false
    }
  }

  /** 首次加载（重置列表） */
  function loadSessions(): Promise<void> {
    return fetchSessionPage(null, false)
  }

  /** 滚动到底部时翻页 */
  function loadMoreSessions(): Promise<void> {
    if (
      sessionsLoading.value ||
      sessionsLoadingMore.value ||
      !sessionsHasMore.value ||
      !sessionsNextCursor.value
    ) {
      return Promise.resolve()
    }
    return fetchSessionPage(sessionsNextCursor.value, true)
  }

  /** 重命名会话（成功后用后端返回的实际值刷新本地标题） */
  async function renameSession(id: string, summary: string): Promise<boolean> {
    try {
      const result = await renameChat({ id: Number(id), summary })
      const target = sessions.value.find((s) => s.id === id)
      if (target) target.title = result.summary || summary
      return true
    } catch (err) {
      sessionsError.value = err instanceof Error ? err.message : '重命名失败'
      return false
    }
  }

  /** 删除会话 */
  async function deleteSession(uuid: string): Promise<boolean> {
    try {
      await deleteChat({ uuid })
      sessions.value = sessions.value.filter((s) => s.uuid !== uuid)
      return true
    } catch (err) {
      sessionsError.value = err instanceof Error ? err.message : '删除失败'
      return false
    }
  }

  /** 新会话产生后插到列表最前 */
  function prependSession(item: SessionItem): void {
    sessions.value = [item, ...sessions.value.filter((s) => s.uuid !== item.uuid)]
  }

  /* ---------------- 首条提问 / 预填 ---------------- */

  const isFirstSession = ref(false)
  const firstQuery = ref('')
  const prefillQuery = ref('')

  function changeFirstQuery(payload: string): void {
    firstQuery.value = payload
  }

  function changeIsFirstSession(payload: boolean): void {
    isFirstSession.value = payload
  }

  function setPrefillQuery(q: string): void {
    prefillQuery.value = q
  }

  /** 取走预填内容（取走即清空，避免下次误用） */
  function consumePrefillQuery(): string {
    const q = prefillQuery.value
    prefillQuery.value = ''
    return q
  }

  /** 取走首条提问 */
  function consumeFirstQuery(): string {
    const q = firstQuery.value
    firstQuery.value = ''
    return q
  }

  return {
    // 菜单
    menuArr,
    visibleMenuArr,
    // 历史会话
    sessions,
    sessionsLoading,
    sessionsLoadingMore,
    sessionsHasMore,
    sessionsNextCursor,
    sessionsError,
    loadSessions,
    loadMoreSessions,
    /** 与 `useSidebarSessions().reload()` 同名别名 */
    reload: loadSessions,
    renameSession,
    deleteSession,
    prependSession,
    // 首条提问 / 预填
    isFirstSession,
    firstQuery,
    prefillQuery,
    changeFirstQuery,
    changeIsFirstSession,
    setPrefillQuery,
    consumePrefillQuery,
    consumeFirstQuery,
  }
})
