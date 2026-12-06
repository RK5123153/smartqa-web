/**
 * 设置中心的分区定义
 * ---------------------------------------------------------------
 * 结构对齐 WeKnora `views/settings/Settings.vue` 的左侧分组导航：
 * 账户 / 空间 / 模型与运行时 / 数据与扩展 / 系统管理。
 *
 * ⚠️ **后端没有对应能力的分区仍然出现在导航里**，但处于禁用态：
 *   - 保留 WeKnora 的菜单结构（用户能看到「这里本来该有什么」）
 *   - 禁用项带「未接入」徽标，点击只提示原因，不会打开一个坏功能
 *   - 本期仅剩「发布集成」（integrations）禁用 —— 后端暂无 Webhook / 第三方渠道接口
 *
 * 有真实后端支撑、已实现的分区见 `ENABLED_SETTINGS_SECTIONS`，
 * 组件映射在 `Settings.vue` 里。
 */

export interface SettingsNavItem {
  key: string
  label: string
  /** TDesign 图标名（本地 sprite，public/tdesign-icons/0.4.1） */
  icon: string
  /** 后端未接入 → 禁用态 */
  disabled?: boolean
  /** 禁用原因（中文，点击时以提示形式展示） */
  reason?: string
}

export interface SettingsNavGroup {
  key: string
  label: string
  items: SettingsNavItem[]
}

export const SETTINGS_NAV_GROUPS: SettingsNavGroup[] = [
  {
    key: 'account',
    label: '账户',
    items: [
      { key: 'general', label: '常规设置', icon: 'setting' },
      { key: 'defaults', label: '默认对话设置', icon: 'setting-1' },
      { key: 'assistant', label: '助手偏好', icon: 'user' },
      { key: 'mymemory', label: '我的记忆', icon: 'bookmark' },
    ],
  },
  {
    key: 'workspace',
    label: '空间',
    items: [
      { key: 'tenant', label: '空间信息', icon: 'user-circle' },
      { key: 'members', label: '成员管理', icon: 'usergroup' },
    ],
  },
  {
    key: 'models_runtime',
    label: '模型与运行时',
    items: [
      { key: 'models', label: '模型清单', icon: 'control-platform' },
      { key: 'tools', label: '工具配置', icon: 'tools' },
      { key: 'roles', label: '模型角色', icon: 'bulletpoint' },
      { key: 'voice', label: '语音音色', icon: 'sound' },
      { key: 'ollama', label: 'Ollama', icon: 'server' },
    ],
  },
  {
    key: 'data_extensions',
    label: '数据与扩展',
    items: [
      { key: 'vectorstore', label: '向量库引擎', icon: 'data-base' },
      { key: 'parser', label: '解析引擎', icon: 'file-search' },
      { key: 'storage', label: '存储后端', icon: 'cloud' },
      { key: 'sandbox', label: '沙箱', icon: 'code' },
      { key: 'websearch', label: '联网搜索', icon: 'search' },
    ],
  },
  {
    key: 'system_administration',
    label: '系统管理',
    items: [
      { key: 'system', label: '系统信息', icon: 'info-circle' },
      { key: 'runtime-queues', label: '任务队列', icon: 'time' },
      { key: 'platform-api-keys', label: '平台 API 密钥', icon: 'secured' },
      { key: 'system-audit-log', label: '审计日志', icon: 'history' },
      {
        key: 'integrations',
        label: '发布集成',
        icon: 'link',
        disabled: true,
        reason: '后端暂无发布集成（Webhook / 第三方渠道）接口。',
      },
    ],
  },
]

/** 已有真实实现（内容来自后端或本地存储）的分区 key */
export const ENABLED_SETTINGS_SECTIONS = new Set([
  'general',
  'defaults',
  'assistant',
  'mymemory',
  'tenant',
  'members',
  'models',
  'tools',
  'roles',
  'voice',
  'ollama',
  'vectorstore',
  'parser',
  'storage',
  'sandbox',
  'websearch',
  'system',
  'runtime-queues',
  'platform-api-keys',
  'system-audit-log',
])

/** 默认落点分区 */
export const DEFAULT_SETTINGS_SECTION = 'general'

/** 按 key 查导航项 */
export function findSettingsNavItem(key: string): SettingsNavItem | undefined {
  for (const group of SETTINGS_NAV_GROUPS) {
    const hit = group.items.find((item) => item.key === key)
    if (hit) return hit
  }
  return undefined
}
