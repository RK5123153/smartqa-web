import { computed } from 'vue'
import { useMenuStore, type SessionItem } from '@/stores/menu'

/**
 * 侧边栏历史会话的数据源。
 *
 * 数据来自 T3（apistate）交付的 `useMenuStore`（`src/stores/menu.ts`），
 * 本文件只是把 store 的字段名收敛成侧边栏 / 命令面板习惯的形状，
 * 这样 `menu.vue` / `GlobalCommandPalette` / `views/platform/index.vue`
 * 三个消费方都不用关心 store 的细节。
 *
 * store 侧对应的接口（src/stores/menu.ts）：
 *   sessions: SessionItem[]            // 已加载的会话
 *   sessionsLoading / sessionsLoadingMore / sessionsHasMore / sessionsError
 *   loadSessions()                      // 首次加载（POST /api/chat/list {size,cursor}）
 *   loadMoreSessions()                  // 滚动到底翻页（用 nextCursor）
 *   reload = loadSessions
 *   renameSession(id: string, summary: string): Promise<boolean>
 *   deleteSession(uuid: string): Promise<boolean>
 */

/** 侧边栏用的会话形状（与 store 的 SessionItem 一致） */
export type SidebarSession = SessionItem

export function useSidebarSessions() {
  const store = useMenuStore()

  const sessions = computed(() => store.sessions)
  const loadedSessions = computed(() => store.sessions)

  return {
    sessions,
    loadedSessions,
    loading: computed(() => store.sessionsLoading),
    loadingMore: computed(() => store.sessionsLoadingMore),
    hasMore: computed(() => store.sessionsHasMore),
    error: computed(() => store.sessionsError),
    load: () => store.loadSessions(),
    loadMore: () => store.loadMoreSessions(),
    reload: () => store.reload(),
    renameSession: (id: string, summary: string) => store.renameSession(id, summary),
    deleteSession: (uuid: string) => store.deleteSession(uuid),
  }
}
