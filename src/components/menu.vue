<template>
  <div
    class="aside_box"
    :class="{ 'aside_box--collapsed': sidebarCollapsed, 'aside_box--resizing': sidebarResizing }"
  >
    <!-- 展开态：Logo + 搜索/折叠按钮同行（高 39px） -->
    <div v-if="!sidebarCollapsed" class="logo_row">
      <div class="logo_box" title="SmartQA 智能问答平台" @click="go('/platform/knowledge-bases')">
        <!-- SmartQA 自制标识：品牌绿圆角方块 + 对话气泡；字标用 HTML 渲染，便于跟随主题令牌 -->
        <svg class="logo-mark" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"
          xmlns="http://www.w3.org/2000/svg">
          <rect x="0.5" y="0.5" width="23" height="23" rx="6" fill="var(--td-brand-color)" />
          <path
            d="M6.3 12.2c0-2.3 1.8-4.1 3.6-4.1 1.3 0 2.2.7 2.5 1.7.3-1 1.3-1.7 2.5-1.7 1.8 0 3.6 1.8 3.6 4.1 0 2.6-2.2 4.6-6.1 5.9-3.9-1.3-6.1-3.3-6.1-5.9Z"
            fill="#fff"
          />
        </svg>
        <span class="logo-wordmark">SmartQA</span>
      </div>
      <div class="logo_actions">
        <t-tooltip placement="bottom">
          <template #content>
            <span class="cmdk-tip">
              <span class="cmdk-tip-label">搜索</span>
              <span class="cmdk-tip-keys">{{ cmdModKeyLabel }}K</span>
            </span>
          </template>
          <div class="header-icon-btn" aria-label="搜索" @click="openPalette('')">
            <t-icon name="search" />
          </div>
        </t-tooltip>
        <div class="sidebar-toggle" title="折叠侧边栏" @click="toggleSidebar">
          <svg viewBox="0 0 20 20" width="16" height="16" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="1.5" y="1.5" width="17" height="17" rx="3" stroke="currentColor" stroke-width="1.5" />
            <line x1="7.5" y1="1.5" x2="7.5" y2="18.5" stroke="currentColor" stroke-width="1.5" />
            <line x1="4" y1="7.5" x2="4" y2="12.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
          </svg>
        </div>
      </div>
    </div>

    <!-- 折叠态：展开按钮 -->
    <t-tooltip v-else content="展开侧边栏" placement="right">
      <div class="menu_item sidebar-toggle-item" @click="toggleSidebar">
        <div class="menu_item-box">
          <div class="menu_icon">
            <svg class="icon icon--toggle" viewBox="0 0 20 20" width="16" height="16" fill="none"
              xmlns="http://www.w3.org/2000/svg">
              <rect x="1.5" y="1.5" width="17" height="17" rx="3" stroke="currentColor" stroke-width="1.5" />
              <line x1="7.5" y1="1.5" x2="7.5" y2="18.5" stroke="currentColor" stroke-width="1.5" />
              <line x1="5" y1="10" x2="3" y2="8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
              <line x1="5" y1="10" x2="3" y2="12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
            </svg>
          </div>
        </div>
      </div>
    </t-tooltip>

    <!-- 侧栏边缘拖拽调宽，拖窄到阈值以下自动折叠 -->
    <PanelResizeHandle
      edge="right"
      label="调整侧边栏宽度"
      :value="sidebarDisplayWidth"
      :min="SIDEBAR_COLLAPSED_WIDTH"
      :max="SIDEBAR_MAX_WIDTH"
      @start="onResizeStart"
      @resize="onResize"
      @end="onResizeEnd"
    />

    <!-- 上半部分：主菜单项 + 历史会话（随滚动一起滚走） -->
    <div ref="scrollContainer" class="menu_top" @scroll="handleScroll">
      <!-- 折叠态保留搜索入口 -->
      <div v-if="sidebarCollapsed" class="menu_box menu_box--cmdk">
        <t-tooltip content="搜索" placement="right">
          <div class="menu_item menu_item--cmdk" @click="openPalette('')">
            <div class="menu_item-box">
              <div class="menu_icon">
                <t-icon name="search" />
              </div>
            </div>
          </div>
        </t-tooltip>
      </div>

      <div v-for="(item, index) in topMenuItems" :key="item.path" class="menu_box"
        :class="{ 'menu_box--sticky': index === 0 && !sidebarCollapsed }">
        <t-tooltip :content="item.title" placement="right" :disabled="!sidebarCollapsed">
          <div class="menu_item" :class="{ 'menu_item_active': isMenuActive(item) }"
            @click="handleMenuClick(item)">
            <div class="menu_item-box">
              <div class="menu_icon">
                <t-icon :name="item.icon" />
              </div>
              <template v-if="!sidebarCollapsed">
                <span class="menu_title" :title="item.title">{{ item.title }}</span>
                <span v-if="item.pending" class="menu-pending-badge menu-pending-badge--muted">未接入</span>
              </template>
            </div>
          </div>
        </t-tooltip>
      </div>

      <!-- 历史会话区 -->
      <div v-if="!sidebarCollapsed" class="submenu">
        <!-- 常驻筛选行：切到哪个页面都不会跳位 -->
        <div class="session-list-scope-header">
          <span class="session-list-scope-title">最近对话</span>
          <t-select v-model="groupMode" class="session-group-mode" size="small" :options="groupModeOptions"
            :popup-props="{ overlayClassName: 'wk-popover' }" />
        </div>

        <!-- 骨架屏：首屏加载中的 4 行占位 -->
        <template v-if="loading && !sessions.length">
          <div v-for="n in 4" :key="'skel-' + n" class="submenu_item_p session-chat-row">
            <div class="session-list-row session-list-row--flat">
              <t-skeleton animation="gradient" class="session-list-row__body"
                :row-col="[{ width: '100%', height: '14px' }]" />
            </div>
          </div>
        </template>

        <div v-else class="session-filtered-list">
          <template v-if="!groupedSessions.length">
            <div class="submenu_empty">暂无历史会话</div>
          </template>
          <template v-else>
            <template v-for="group in groupedSessions" :key="group.key">
              <div v-if="group.label" class="timeline_header session-list-row session-list-row--flat">
                <span class="session-list-row__body">
                  <span class="timeline_header-label">{{ group.label }}</span>
                </span>
              </div>
              <div v-for="sub in group.items" :key="sub.uuid"
                class="submenu_item_p session-chat-row"
                :class="{ 'session-chat-row--active': isChatActive(sub) }">
                <div class="session-list-row session-list-row--flat">
                  <div class="session-list-row__body">
                    <form v-if="renamingId === sub.uuid" class="session-title-edit" @submit.prevent="submitRename(sub)"
                      @click.stop>
                      <input :ref="setRenameInputEl" v-model="renameDraft" class="session-title-edit__input" maxlength="120"
                        @keydown.esc.prevent="cancelRename" @blur="submitRename(sub)" />
                    </form>
                    <div v-else class="submenu_item" @click="goChat(sub)">
                      <span class="submenu_title" :title="sub.title">
                        <t-icon v-if="sub.isPinned" name="pin" class="submenu_pin_icon" />
                        <span class="submenu_title-text">{{ sub.title }}</span>
                      </span>
                      <div class="session-row-menu-wrap" @click.stop>
                        <t-popup :visible="openMenuId === sub.uuid" trigger="click" placement="bottom-right"
                          overlay-class-name="card-more session-action-menu-popup" destroy-on-close
                          @visible-change="(visible: boolean) => onMenuVisibleChange(visible, sub)">
                          <button type="button" class="menu-more-wrap" aria-label="更多操作" aria-haspopup="menu">
                            <t-icon name="ellipsis" class="menu-more" />
                          </button>
                          <template #content>
                            <div class="card-menu" @click.stop>
                              <template v-if="menuMode === 'menu'">
                                <button type="button" class="card-menu-item" @click="startRename(sub)">
                                  <t-icon name="edit" class="icon" />
                                  <span>重命名</span>
                                </button>
                                <button type="button" class="card-menu-item danger" @click="menuMode = 'delete'">
                                  <t-icon name="delete" class="icon" />
                                  <span>删除</span>
                                </button>
                              </template>
                              <div v-else class="session-action-confirm">
                                <div class="session-action-confirm__title">删除该会话？</div>
                                <div class="session-action-confirm__body">删除后该会话的消息将无法恢复。</div>
                                <div class="session-action-confirm__footer">
                                  <button type="button" class="session-action-confirm__btn"
                                    @click="menuMode = 'menu'">取消</button>
                                  <button type="button" class="session-action-confirm__btn is-danger"
                                    @click="confirmDelete(sub)">删除</button>
                                </div>
                              </div>
                            </div>
                          </template>
                        </t-popup>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </template>
            <div v-if="loadingMore" class="session-list-loading session-list-row session-list-row--flat">
              <span class="session-list-row__body">
                <t-loading size="small" />
              </span>
            </div>
          </template>
        </div>
      </div>
    </div>

    <!-- 下半部分：用户菜单 -->
    <div class="menu_bottom">
      <div class="user-menu" :class="{ 'user-menu--collapsed': sidebarCollapsed }" ref="userMenuRef">
        <div class="user-bar">
          <div class="user-button" @click="toggleUserMenu">
            <div class="user-avatar">
              <span class="avatar-placeholder">{{ userInitial }}</span>
            </div>
            <div v-if="!sidebarCollapsed" class="user-info">
              <div class="user-name">{{ userDisplayName }}</div>
              <div class="user-email">{{ userSubtitle }}</div>
            </div>
          </div>
        </div>

        <Transition name="dropdown">
          <div v-if="userMenuVisible" class="user-dropdown" @click.stop>
            <div class="dropdown-theme-panel">
              <div class="dropdown-theme-label">主题</div>
              <div class="dropdown-theme-options">
                <button v-for="opt in themeOptions" :key="opt.value" type="button"
                  class="dropdown-theme-option" :class="{ 'is-active': themeMode === opt.value }"
                  @click="pickTheme(opt.value)">
                  <t-icon :name="opt.icon" />
                  <span>{{ opt.label }}</span>
                </button>
              </div>
            </div>
            <div class="menu-divider"></div>
            <div class="menu-item" @click="openSettings()">
              <t-icon name="setting" class="menu-icon" />
              <span>全部设置</span>
            </div>
            <div class="menu-divider"></div>
            <div class="menu-item danger" @click="handleLogout">
              <t-icon name="logout" class="menu-icon" />
              <span>退出</span>
            </div>
          </div>
        </Transition>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { MessagePlugin } from 'tdesign-vue-next'
import PanelResizeHandle from './PanelResizeHandle.vue'
import { logout } from '@/api/auth'
import { getAuthSession, type AuthUser } from '@/utils/auth'
import { useSidebarLayout } from '@/composables/useSidebarLayout'
import { useCommandPalette } from '@/composables/useCommandPalette'
import { useSidebarSessions, type SidebarSession } from '@/composables/useSidebarSessions'
import { useTheme, type ThemeMode } from '@/composables/useTheme'
import { groupSessionsByDate, groupSessionsFlat } from '@/utils/sessionGrouping'
import { SIDEBAR_COLLAPSED_WIDTH, SIDEBAR_MAX_WIDTH } from '@/utils/sidebarWidth'

interface MenuItem {
  title: string
  icon: string
  path: string
  /** 尚未接入后端的能力 */
  pending?: boolean
}

const route = useRoute()
const router = useRouter()

const {
  sidebarCollapsed,
  sidebarResizing,
  sidebarDisplayWidth,
  toggleSidebar,
  resizeSidebar,
  openSettings,
} = useSidebarLayout()

const { openPalette } = useCommandPalette()
const { themeMode, setTheme } = useTheme()

const { sessions, loading, loadingMore, load, loadMore, renameSession, deleteSession } =
  useSidebarSessions()

const scrollContainer = ref<HTMLElement | null>(null)
const userMenuRef = ref<HTMLElement | null>(null)
const userMenuVisible = ref(false)

const openMenuId = ref<string | null>(null)
const menuMode = ref<'menu' | 'delete'>('menu')
const renamingId = ref<string | null>(null)
const renameDraft = ref('')
/** 行内重命名输入框：位于 v-for 内，用函数 ref 拿到具体元素（模板 ref 会变成数组） */
const renameInputEl = ref<HTMLInputElement | null>(null)
function setRenameInputEl(el: unknown) {
  renameInputEl.value = el instanceof HTMLInputElement ? el : null
}

/** 分组方式：按日期 / 不分组 */
const groupMode = ref<'date' | 'none'>('date')
const groupModeOptions = [
  { label: '按日期分组', value: 'date' },
  { label: '不分组', value: 'none' },
]

const themeOptions: Array<{ label: string; value: ThemeMode; icon: string }> = [
  { label: '浅色', value: 'light', icon: 'sunny' },
  { label: '深色', value: 'dark', icon: 'moon' },
  { label: '跟随系统', value: 'system', icon: 'contrast' },
]

const topMenuItems: MenuItem[] = [
  { title: '新建对话', icon: 'chat-add', path: '/platform/creatChat' },
  { title: '知识库', icon: 'folder', path: '/platform/knowledge-bases' },
  { title: 'Agent', icon: 'robot', path: '/platform/agents' },
  { title: '产物库', icon: 'file-paste', path: '/platform/artifacts' },
  { title: '自动化', icon: 'system-application', path: '/platform/automations' },
  { title: '工具箱', icon: 'tools', path: '/platform/toolbox' },
  { title: '组织', icon: 'usergroup', path: '/platform/organizations' },
]

// Mac 用 ⌘，其余平台用 Ctrl
const isMacLike =
  typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(navigator.platform || '')
const cmdModKeyLabel = isMacLike ? '⌘' : 'Ctrl'

const groupedSessions = computed(() =>
  groupMode.value === 'date'
    ? groupSessionsByDate(sessions.value)
    : groupSessionsFlat(sessions.value),
)

function go(path: string) {
  if (route.path !== path) router.push(path)
}

function handleMenuClick(item: MenuItem) {
  go(item.path)
}

function isMenuActive(item: MenuItem): boolean {
  if (item.pending) return false
  return route.path === item.path || route.path.startsWith(`${item.path}/`)
}

function isChatActive(session: SidebarSession): boolean {
  return String(route.params.chatId ?? '') === session.uuid
}

function goChat(session: SidebarSession) {
  go(`/platform/chat/${session.uuid}`)
}

/* ---------------- 侧栏宽度拖拽 ---------------- */

function onResizeStart() {
  sidebarResizing.value = true
}

function onResize(delta: number) {
  resizeSidebar(sidebarDisplayWidth.value + delta)
}

function onResizeEnd() {
  sidebarResizing.value = false
}

/* ---------------- 历史会话 ---------------- */

function handleScroll() {
  const el = scrollContainer.value
  if (!el) return
  const nearBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 40
  if (nearBottom) void loadMore()
}

function onMenuVisibleChange(visible: boolean, session: SidebarSession) {
  if (visible) {
    openMenuId.value = session.uuid
    menuMode.value = 'menu'
  } else if (openMenuId.value === session.uuid) {
    openMenuId.value = null
    menuMode.value = 'menu'
  }
}

function startRename(session: SidebarSession) {
  openMenuId.value = null
  renamingId.value = session.uuid
  renameDraft.value = session.title
  nextTick(() => {
    renameInputEl.value?.focus()
    renameInputEl.value?.select()
  })
}

function cancelRename() {
  renamingId.value = null
  renameDraft.value = ''
}

async function submitRename(session: SidebarSession) {
  if (renamingId.value !== session.uuid) return
  const next = renameDraft.value.trim()
  renamingId.value = null
  renameDraft.value = ''
  if (!next || next === session.title) return
  const ok = await renameSession(session.id, next)
  if (ok) {
    MessagePlugin.success('重命名成功')
  } else {
    MessagePlugin.error('重命名失败')
  }
}

async function confirmDelete(session: SidebarSession) {
  openMenuId.value = null
  menuMode.value = 'menu'
  const ok = await deleteSession(session.uuid)
  if (ok) {
    MessagePlugin.success('已删除该会话')
    if (isChatActive(session)) go('/platform/knowledge-bases')
  } else {
    MessagePlugin.error('删除失败')
  }
}

/* ---------------- 用户菜单 ---------------- */

/** 当前登录用户（登录态里带的 user 对象） */
const currentUser = ref<AuthUser | null>(null)

/** 侧边栏展示用的用户信息 */
const userDisplayName = computed(
  () => currentUser.value?.displayName || currentUser.value?.username || 'SmartQA',
)
const userSubtitle = computed(
  () => currentUser.value?.email || currentUser.value?.username || '智能问答平台',
)
/** 头像占位字母（取展示名首字符） */
const userInitial = computed(() => (userDisplayName.value || 'S').slice(0, 1).toUpperCase())

/** 从本地登录态里读当前用户 */
function loadCurrentUser(): void {
  currentUser.value = getAuthSession()?.user ?? null
}

function toggleUserMenu() {
  userMenuVisible.value = !userMenuVisible.value
}

function pickTheme(mode: ThemeMode) {
  setTheme(mode)
  userMenuVisible.value = false
}

/**
 * 退出登录 —— `POST /v1/auth/logout`。
 *
 * ⚠️ **服务端吊销失败也要清本地 token** —— `logout()` 内部已经 `finally` 清了，
 *    否则本地会留着一个必然失效的 token，用户会一直收到 401。
 */
async function handleLogout(): Promise<void> {
  userMenuVisible.value = false
  try {
    await logout()
    MessagePlugin.success('已退出登录')
  } catch (err) {
    // 服务端吊销失败不阻塞退出 —— 本地会话已经清掉了
    MessagePlugin.warning(err instanceof Error && err.message ? err.message : '退出登录失败')
  } finally {
    await router.replace({ path: '/login' }).catch(() => {})
  }
}

function onDocumentClick(event: MouseEvent) {
  if (!userMenuVisible.value) return
  const target = event.target as Node
  if (userMenuRef.value && !userMenuRef.value.contains(target)) {
    userMenuVisible.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', onDocumentClick)
  loadCurrentUser()
  void load()
})

onUnmounted(() => {
  document.removeEventListener('click', onDocumentClick)
})
</script>

<style lang="less" scoped>
.aside_box {
  // 侧栏水平栅格：图标列与文案列统一对齐（Logo / 菜单 / 会话分组 / 会话行）
  --sidebar-inset-x: 10px;
  --sidebar-icon-size: 18px;
  --sidebar-icon-gap: 8px;

  min-width: 0;
  width: var(--sidebar-width, 260px);
  flex-shrink: 0;
  padding: 8px 4px 6px;
  background: var(--td-bg-color-sidebar);
  box-sizing: border-box;
  height: 100%;
  overflow: visible;
  display: flex;
  flex-direction: column;
  border-right: 1px solid var(--td-component-stroke);
  box-shadow: 1px 0 0 rgba(0, 0, 0, 0.02);
  transition: width 0.25s ease, min-width 0.25s ease;
  position: relative;

  &--resizing {
    transition: none;
  }

  &.aside_box--collapsed {
    min-width: 48px;
    width: 48px;
    padding: 8px 0;
    overflow: visible;

    .menu_box {
      align-items: center;
    }

    .menu_item {
      justify-content: center;
      width: 32px;
      height: 32px;
      padding: 0;
      margin: 0 auto 6px;
      border-radius: var(--app-radius-sm);

      .menu_item-box {
        justify-content: center;
        width: auto;
      }

      .menu_icon {
        margin-right: 0;
        justify-content: center;
      }
    }

    .menu_item_active {
      border-radius: var(--app-radius-sm);
    }

    .menu_bottom {
      align-items: center;
    }

    .menu_top {
      margin-right: 0;
      padding-right: 0;
    }
  }

  .logo_row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 39px;
    margin: 0 0 4px;
    flex-shrink: 0;
    padding: 0 2px 0 var(--sidebar-inset-x);
  }

  .logo_box {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: 1;
    min-width: 0;
    overflow: hidden;
    cursor: pointer;

    .logo-mark {
      flex-shrink: 0;
      width: 22px;
      height: 22px;
      display: block;
    }

    .logo-wordmark {
      font-family: var(--app-font-family);
      font-size: var(--app-text-xl);
      font-weight: 600;
      letter-spacing: -0.01em;
      line-height: 1;
      color: var(--td-text-color-primary);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }

  .sidebar-toggle {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    flex-shrink: 0;
    cursor: pointer;
    color: var(--td-text-color-secondary);
    border-radius: var(--app-radius-xs);
    transition: background-color var(--app-motion-base) ease;
    box-sizing: border-box;

    &:hover {
      background: var(--td-bg-color-container-hover);
      color: var(--td-text-color-primary);
    }
  }

  .menu_top {
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow-y: auto;
    overflow-x: hidden;
    min-height: 0;
    // 抵消 .aside_box 的右内边距，让滚动条贴近面板右缘
    margin-right: -4px;
    padding-right: 4px;

    scrollbar-width: thin;
    scrollbar-color: transparent transparent;
    transition: scrollbar-color var(--app-motion-base) ease;

    &::-webkit-scrollbar {
      width: 6px;
    }

    &::-webkit-scrollbar-track {
      background: transparent;
    }

    &::-webkit-scrollbar-thumb {
      background-color: transparent;
      border-radius: var(--app-radius-sm);
      transition: background-color var(--app-motion-base) ease;
    }

    &:hover {
      scrollbar-color: var(--td-component-stroke) transparent;

      &::-webkit-scrollbar-thumb {
        background-color: var(--td-component-stroke);
      }
    }
  }

  .menu_bottom {
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
  }

  .menu_box {
    display: flex;
    flex-direction: column;
    position: relative;

    // 「新建对话」吸顶：滚动时钉在顶部，其余菜单与历史列表一起滚走
    &--sticky {
      position: sticky;
      top: 0;
      z-index: 2;
      background: var(--td-bg-color-sidebar);
    }
  }

  .menu_item_active {
    border-radius: var(--app-radius-xs);
    background: var(--td-bg-color-secondarycontainer) !important;

    .menu_icon,
    .menu_title {
      color: var(--td-brand-color) !important;
    }
  }

  .menu_item {
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 34px;
    padding: 6px 8px 6px var(--sidebar-inset-x);
    box-sizing: border-box;
    margin-bottom: 1px;
    border-radius: var(--app-radius-xs);
    transition: background-color var(--app-motion-base) ease;

    .menu_item-box {
      display: flex;
      align-items: center;
      min-width: 0;
    }

    &:hover {
      border-radius: var(--app-radius-xs);
      background: var(--td-bg-color-container-hover);

      .menu_icon,
      .menu_title {
        color: var(--td-text-color-primary);
      }
    }
  }

  .menu_icon {
    display: flex;
    align-items: center;
    justify-content: center;
    flex: 0 0 var(--sidebar-icon-size);
    width: var(--sidebar-icon-size);
    height: var(--sidebar-icon-size);
    margin-right: var(--sidebar-icon-gap);
    color: var(--td-text-color-secondary);
    font-size: 18px;

    .icon {
      width: 18px;
      height: 18px;
      overflow: hidden;
    }

    .icon.icon--toggle {
      width: 16px;
      height: 16px;
    }
  }

  .menu_title {
    color: var(--td-text-color-primary);
    text-overflow: ellipsis;
    font-family: var(--app-font-family);
    font-size: var(--app-text-base);
    font-style: normal;
    font-weight: 500;
    line-height: 20px;
    overflow: hidden;
    white-space: nowrap;
    max-width: 120px;
    flex: 1;
  }

  .submenu {
    position: relative;
    font-family: var(--app-font-family);
    font-size: var(--app-text-base);
    font-style: normal;
    min-width: 0;
    padding-top: 3px;
  }

  :deep(.submenu_pin_icon) {
    color: inherit;
    font-size: var(--app-text-sm);
    margin-right: 4px;
    vertical-align: middle;
    flex-shrink: 0;
  }

  // 列表行统一栅格：左缘 inset-x + 图标槽 18px + 间距 8px
  .session-list-row {
    display: flex;
    align-items: center;
    gap: var(--sidebar-icon-gap);
    padding: 0 8px 0 var(--sidebar-inset-x);
    min-width: 0;
    box-sizing: border-box;
  }

  .session-list-row__body {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
  }

  .session-list-row--flat {
    padding-left: var(--sidebar-inset-x);
    gap: 0;
  }

  .session-list-loading {
    display: flex;
    align-items: center;
    min-height: 26px;
    color: var(--td-text-color-placeholder);
  }

  .timeline_header {
    font-family: var(--app-font-family);
    font-size: var(--app-text-xs);
    font-weight: 600;
    color: var(--td-text-color-disabled);
    padding-top: 4px;
    padding-bottom: 1px;
    margin-top: 0;
    line-height: 16px;
    user-select: none;
  }

  .timeline_header-label {
    white-space: nowrap;
  }

  // 常驻筛选行：始终占位，切换页面/分组不会让右上角控件跳位
  .session-list-scope-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--app-space-2);
    padding: 4px 8px 4px var(--sidebar-inset-x);
    margin-bottom: 2px;
  }

  .session-list-scope-title {
    font-size: var(--app-text-xs);
    font-weight: 600;
    color: var(--td-text-color-disabled);
    line-height: 16px;
    user-select: none;
    white-space: nowrap;
  }

  .session-group-mode {
    width: 104px;
    flex-shrink: 0;
  }

  .submenu_item_p {
    padding: 0;
    box-sizing: border-box;
    min-width: 0;
    overflow: hidden;

    &.session-chat-row {
      margin-bottom: 1px;
    }

    &.session-chat-row .session-list-row {
      height: 34px;
      padding-right: 4px;
      border-radius: var(--app-radius-sm);
      transition: background var(--app-motion-fast) ease, color var(--app-motion-fast) ease;
    }

    &.session-chat-row:hover .session-list-row {
      background: var(--td-bg-color-container-hover);
    }

    &.session-chat-row--active .session-list-row {
      background: var(--td-bg-color-container-hover);

      :deep(.submenu_item) {
        color: var(--td-brand-color);
      }
    }
  }

  :deep(.submenu_item) {
    cursor: pointer;
    display: flex;
    align-items: center;
    color: var(--td-text-color-primary);
    font-weight: 400;
    font-size: var(--app-text-base);
    line-height: 20px;
    height: 100%;
    width: 100%;
    padding: 0;
    position: relative;
    min-width: 0;
    background: transparent;

    .submenu_title {
      display: flex;
      align-items: center;
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
    }

    .submenu_title-text {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    .menu-more-wrap {
      transition: opacity var(--app-motion-base) ease;
      flex-shrink: 0;
    }

    .menu-more {
      display: inline-block;
      font-weight: bold;
      color: var(--td-brand-color);
    }
  }

  .session-row-menu-wrap {
    position: relative;
    flex: 0 0 0;
    width: 0;
    min-width: 0;
    opacity: 0;
    pointer-events: none;
  }

  :deep(.submenu_item:hover) :deep(.session-row-menu-wrap),
  :deep(.submenu_item:focus-within) :deep(.session-row-menu-wrap) {
    flex-basis: 24px;
    width: 24px;
    opacity: 1;
    pointer-events: auto;
  }

  .session-title-edit {
    flex: 1 1 auto;
    min-width: 0;
  }

  .session-title-edit__input {
    width: 100%;
    height: 26px;
    padding: 0 8px;
    border: 1px solid var(--td-brand-color);
    border-radius: 5px;
    color: var(--td-text-color-primary);
    background: var(--td-bg-color-container);
    font-size: var(--app-text-base);
    line-height: 24px;
    outline: none;
    box-shadow: 0 0 0 2px var(--td-brand-color-light);
  }
}

/* 顶部 logo_row 右侧的图标按钮组（搜索 + 折叠） */
.logo_actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.header-icon-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  cursor: pointer;
  border-radius: var(--app-radius-sm);
  color: var(--td-text-color-secondary);
  transition: background-color var(--app-motion-base) ease;
  box-sizing: border-box;
  font-size: 18px;

  &:hover {
    background: var(--td-bg-color-container-hover);
    color: var(--td-text-color-primary);
  }
}

// 深色 tooltip 内容：标签 + 浅灰快捷键内联
.cmdk-tip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;

  .cmdk-tip-label {
    font-size: var(--app-text-md);
  }

  .cmdk-tip-keys {
    font-size: var(--app-text-md);
    opacity: 0.6;
    letter-spacing: 0.5px;
  }
}

.menu-pending-badge {
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  margin-left: 6px;
  border-radius: 9px;
  font-size: var(--app-text-xs);
  font-weight: 500;
  line-height: 18px;
  text-align: center;
  flex-shrink: 0;

  &--muted {
    background: var(--td-bg-color-component);
    color: var(--td-text-color-placeholder);
  }
}

/* Empty state when there are no sessions. */
.submenu_empty {
  padding: 24px 14px;
  text-align: center;
  font-size: var(--app-text-sm);
  color: var(--td-text-color-placeholder);
  user-select: none;
}
</style>

<style lang="less">
// 会话操作菜单（t-popup 内容被 teleport 到 body，样式不能 scoped）
.card-more.session-action-menu-popup {
  z-index: 3000 !important;

  &.is-confirm .t-popup__content {
    padding: 12px !important;
    width: 260px !important;
    min-width: 260px !important;
  }
}

.session-action-confirm {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 236px;
}

.session-action-confirm__title {
  margin: 0;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-base);
  font-weight: 600;
  line-height: 20px;
}

.session-action-confirm__body {
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-base);
  line-height: 1.5;
  word-break: break-word;
}

.session-action-confirm__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 2px;
}

.session-action-confirm__btn {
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
  transition: background-color var(--app-motion-fast) ease, color var(--app-motion-fast) ease,
    border-color var(--app-motion-fast) ease;

  &:hover:not(:disabled) {
    background: var(--td-bg-color-container-hover);
  }

  &.is-danger {
    border-color: transparent;
    color: #fff;
    background: var(--td-error-color-6);

    &:hover:not(:disabled) {
      background: var(--td-error-color-5);
    }
  }
}

/* ============ 用户菜单 ============ */
.user-menu {
  position: relative;
  width: 100%;

  &--collapsed {
    display: flex;
    flex-direction: column-reverse;
    align-items: center;
    gap: 4px;

    .user-bar {
      width: auto;
      justify-content: center;
    }

    .user-button {
      flex: none;
      justify-content: center;
      width: 32px;
      height: 32px;
      margin: 0 auto;
      padding: 0;
      gap: 0;
      border-radius: var(--app-radius-sm);
    }

    .user-dropdown {
      left: calc(100% + 8px);
      bottom: 0;
      right: auto;
      min-width: 260px;
    }
  }
}

.user-bar {
  display: flex;
  align-items: center;
  gap: 2px;
  width: 100%;
  min-width: 0;
}

.user-button {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 8px 6px;
  border-radius: var(--app-radius-md);
  cursor: pointer;
  transition: background-color var(--app-motion-base);
  background: transparent;

  &:hover {
    background: var(--td-bg-color-container-hover);
  }

  &:active {
    transform: scale(0.98);
  }
}

.user-avatar {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  overflow: hidden;
  flex-shrink: 0;
  background: linear-gradient(135deg, var(--td-brand-color) 0%, var(--td-brand-color-active) 100%);
  display: flex;
  align-items: center;
  justify-content: center;

  .avatar-placeholder {
    color: var(--td-text-color-anti);
    font-size: var(--app-text-sm);
    font-weight: 600;
    line-height: 1;
  }
}

.user-info {
  flex: 1;
  min-width: 0;
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 2px;
  justify-content: center;

  .user-name {
    font-size: var(--app-text-base);
    font-weight: 500;
    color: var(--td-text-color-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .user-email {
    font-size: var(--app-text-sm);
    color: var(--td-text-color-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}

.user-dropdown {
  position: absolute;
  bottom: 100%;
  left: -4px;
  right: -5px;
  margin-bottom: 6px;
  background: var(--td-bg-color-container);
  border-radius: var(--app-radius-md);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.12);
  border: 1px solid var(--td-component-stroke);
  overflow: hidden;
  z-index: 1000;
}

.dropdown-theme-panel {
  padding: 9px 12px 10px;
}

.dropdown-theme-label {
  font-size: var(--app-text-sm);
  color: var(--td-text-color-secondary);
  margin-bottom: 8px;
}

.dropdown-theme-options {
  display: flex;
  gap: 6px;
}

.dropdown-theme-option {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 8px 4px;
  border: 0.5px solid var(--td-component-stroke);
  border-radius: var(--app-radius-sm);
  background: var(--td-bg-color-container);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-xs);
  cursor: pointer;
  transition: background-color var(--app-motion-fast) ease, color var(--app-motion-fast) ease,
    border-color var(--app-motion-fast) ease;

  &:hover {
    background: var(--td-bg-color-container-hover);
    color: var(--td-text-color-primary);
  }

  &.is-active {
    border-color: var(--td-brand-color);
    color: var(--td-brand-color);
    background: var(--td-brand-color-light);
  }
}

.menu-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  cursor: pointer;
  transition: all var(--app-motion-base);
  font-size: var(--app-text-base);
  color: var(--td-text-color-primary);

  &:hover {
    background: var(--td-bg-color-container-hover);
  }

  &.danger {
    color: var(--td-error-color);

    &:hover {
      background: var(--td-error-color-light);
    }

    .menu-icon {
      color: var(--td-error-color);
    }
  }

  .menu-icon {
    font-size: var(--app-text-xl);
    color: var(--td-text-color-secondary);
    flex-shrink: 0;
  }
}

.menu-divider {
  height: 1px;
  background: var(--td-component-stroke);
  margin: 3px 0;
}

/* 下拉动画 */
.dropdown-enter-active,
.dropdown-leave-active {
  transition: all var(--app-motion-base) cubic-bezier(0.4, 0, 0.2, 1);
}

.dropdown-enter-from,
.dropdown-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

.dropdown-enter-to,
.dropdown-leave-from {
  opacity: 1;
  transform: translateY(0);
}
</style>
