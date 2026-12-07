import { createRouter, createWebHistory } from 'vue-router'
import { defineComponent, type Component } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import PlaceholderPage from '@/components/PlaceholderPage.vue'
import { isAuthenticated, mustChangePassword, onAuthFailure } from '@/utils/auth'

/**
 * 页面组件按「views/ 相对路径」登记，未实现的模块自动降级为统一占位页。
 *
 * 使用 import.meta.glob 而不是静态 import()，是为了让「尚未存在的页面文件」
 * 不构成 TypeScript 的编译错误；对应文件一旦落地（由各模块负责人补齐），
 * 路由会自动切换到真实组件，无需再改本文件。
 */
const viewModules = import.meta.glob('../views/**/*.vue')

type ViewLoader = () => Promise<{ default: Component }>

function resolveView(relativePath: string): ViewLoader | null {
  const target = relativePath.replace(/^\/+/, '')
  for (const [key, loader] of Object.entries(viewModules)) {
    const normalized = key.replace(/^\.\.\/views\//, '').replace(/^\/+/, '')
    if (normalized === target) return loader as ViewLoader
  }
  return null
}

/** 懒加载页面；文件不存在或加载失败时降级到占位页。 */
function lazyView(relativePath: string): () => Promise<Component> {
  return () => {
    const loader = resolveView(relativePath)
    if (!loader) return Promise.resolve(PlaceholderPage)
    return loader()
      .then((mod) => mod.default)
      .catch(() => PlaceholderPage)
  }
}

/**
 * 设置页由 views/platform/index.vue 内的设置模态承载，
 * 该路由只负责占用 URL，不渲染第二份组件。
 */
const SettingsRouteOutlet = defineComponent({ name: 'SettingsRouteOutlet', render: () => null })

/** 路由名（守卫里按名字判断，避免到处写路径字面量） */
const LOGIN_ROUTE = 'login'
const FORCE_PASSWORD_ROUTE = 'forcePasswordChange'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/login',
      name: LOGIN_ROUTE,
      component: () => import('@/views/login/LoginView.vue'),
      meta: { title: '登录', public: true },
    },
    {
      path: '/force-password-change',
      name: FORCE_PASSWORD_ROUTE,
      component: () => import('@/views/login/ForcePasswordChange.vue'),
      meta: { title: '修改初始密码' },
    },
    {
      path: '/',
      redirect: '/platform/knowledge-bases',
    },
    {
      path: '/platform',
      name: 'Platform',
      redirect: '/platform/knowledge-bases',
      component: () => import('@/views/platform/index.vue'),
      children: [
        {
          path: 'knowledge-bases',
          name: 'knowledgeBaseList',
          component: lazyView('knowledge/KnowledgeBaseList.vue'),
          meta: { title: '知识库' },
        },
        {
          path: 'knowledge-bases/:kbId',
          name: 'knowledgeBaseDetail',
          component: lazyView('knowledge/KnowledgeBase.vue'),
          meta: { title: '知识库详情' },
        },
        {
          path: 'chat/:chatId',
          name: 'chat',
          component: lazyView('chat/index.vue'),
          meta: { title: '对话' },
        },
        {
          path: 'creatChat',
          name: 'globalCreatChat',
          component: lazyView('creatChat/creatChat.vue'),
          meta: { title: '新建对话' },
        },
        {
          path: 'settings',
          name: 'settings',
          component: SettingsRouteOutlet,
          meta: { title: '设置' },
        },
        {
          path: 'agents',
          name: 'agentList',
          component: lazyView('agents/AgentList.vue'),
          meta: {
            title: 'Agent',
            placeholderTitle: 'Agent',
            placeholderDesc: '智能体编排能力尚未接入，敬请期待。',
            placeholderIcon: 'robot',
          },
        },
        {
          path: 'artifacts',
          name: 'artifactLibrary',
          component: lazyView('artifacts/ArtifactLibrary.vue'),
          meta: {
            title: '产物库',
            placeholderTitle: '产物库',
            placeholderDesc: '对话产物 / 文档预览能力尚未接入，敬请期待。',
            placeholderIcon: 'file-paste',
          },
        },
        {
          path: 'automations',
          name: 'automationList',
          component: lazyView('automation/AutomationList.vue'),
          meta: {
            title: '自动化',
            placeholderTitle: '自动化',
            placeholderDesc: '定时任务与自动化流程尚未接入，敬请期待。',
            placeholderIcon: 'system-application',
          },
        },
        {
          /**
           * 深链：`/platform/automations/:automationId` —— 直接打开该自动化的运行历史。
           *
           * ⚠️ 后端「等审批」的通知 link 就是这个格式
           *    （`PendingNotificationVO` L96 拼 `/platform/automations/<id>`），
           *    用户点通知要能一步落到**放行入口**上，而不是停在列表页自己找。
           */
          path: 'automations/:automationId',
          name: 'automationRuns',
          component: lazyView('automation/AutomationList.vue'),
          meta: { title: '自动化' },
        },
        {
          path: 'organizations',
          name: 'organizationList',
          component: lazyView('organization/OrganizationList.vue'),
          meta: {
            title: '组织',
            placeholderTitle: '组织',
            placeholderDesc: '组织与成员管理尚未接入，敬请期待。',
            placeholderIcon: 'usergroup',
          },
        },
        {
          path: 'toolbox',
          name: 'toolbox',
          component: lazyView('toolbox/Toolbox.vue'),
          meta: {
            title: '工具箱',
            placeholderTitle: '工具箱',
            placeholderDesc: '工具 / 连接器配置尚未接入，敬请期待。',
            placeholderIcon: 'tools',
          },
        },
      ],
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'notFound',
      redirect: '/platform/knowledge-bases',
    },
  ],
})

/* ==================================================================
 * 鉴权守卫
 * ------------------------------------------------------------------
 * ⚠️ **跳转不能放在请求层** —— `router → views → api → request → router`
 *    会绕成环。所以请求层只发「失败事件」，由这里注册处理函数。
 *
 * 身份判定只有一个来源：**localStorage 里有没有有效 token**。
 * 真正的有效性由后端判定（401 会清 token 并触发下面的回调）。
 * ================================================================== */

/** 跳登录页；已经在登录页就别再跳（避免冗余导航告警） */
function goLogin(redirect?: string): void {
  const current = router.currentRoute.value
  if (current.name === LOGIN_ROUTE) return
  void router
    .replace({
      path: '/login',
      query: redirect && redirect !== current.fullPath ? { redirect } : {},
    })
    .catch(() => {})
}

/**
 * 请求层的鉴权失败回调。
 *
 * - `unauthenticated`（401 / 20090·20091）→ 清 token 跳登录；
 * - `password-must-change`（403 / 20094）→ 跳强制改密页；
 * - `permission-denied`（403 / 20097·20069）→ 只提示，不跳页；
 * - `too-many-attempts`（429 / 20098）→ 只提示「登录失败次数过多」；
 * - `service-unavailable`（503 / 20099）→ 只提示，**保留 token 不跳登录**。
 */
onAuthFailure((detail) => {
  switch (detail.reason) {
    case 'unauthenticated':
      goLogin(router.currentRoute.value.fullPath)
      break
    case 'password-must-change':
      void router.replace({ path: '/force-password-change' }).catch(() => {})
      break
    case 'permission-denied':
      MessagePlugin.error(detail.message)
      break
    case 'too-many-attempts':
      MessagePlugin.warning(detail.message)
      break
    case 'service-unavailable':
      MessagePlugin.error(detail.message)
      break
    default:
      break
  }
})

/**
 * 路由守卫 —— 拦未登录访问，并把「初始密码没改」的用户赶到改密页。
 *
 * ⚠️ **强制改密页本身需要 token**（后端 `AuthService.changePassword()` 调
 *    `AuthContext.requireUserId()`），所以它不走「未登录放行」那一支。
 */
router.beforeEach((to) => {
  const authed = isAuthenticated()

  // 登录页：已登录且不需要改密 → 直接回首页
  if (to.name === LOGIN_ROUTE) {
    if (authed && !mustChangePassword()) return { path: '/' }
    return true
  }

  // 未登录 → 跳登录页，并带上原本要去的地方
  if (!authed) {
    return {
      path: '/login',
      query: to.fullPath === '/' ? {} : { redirect: to.fullPath },
    }
  }

  // 初始密码没改 → 强制改密（改密页自身放行）
  if (mustChangePassword()) {
    if (to.name === FORCE_PASSWORD_ROUTE) return true
    return {
      path: '/force-password-change',
      query: to.fullPath === '/' ? {} : { redirect: to.fullPath },
    }
  }

  // 不需要改密却访问改密页 → 回首页
  if (to.name === FORCE_PASSWORD_ROUTE) return { path: '/' }

  return true
})

router.afterEach((to) => {
  const title = (to.meta.title as string) || ''
  document.title = title ? `${title} - SmartQA` : 'SmartQA 智能问答平台'
})

export default router
