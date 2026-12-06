import { createRouter, createWebHistory } from 'vue-router'
import { defineComponent, type Component } from 'vue'
import PlaceholderPage from '@/components/PlaceholderPage.vue'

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

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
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

router.afterEach((to) => {
  const title = (to.meta.title as string) || ''
  document.title = title ? `${title} - SmartQA` : 'SmartQA 智能问答平台'
})

export default router
