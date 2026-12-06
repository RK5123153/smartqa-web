/**
 * 侧边栏历史会话的日期分组（对齐 WeKnora 的 components/sessionGrouping.ts 的日期部分）。
 *
 * 分组顺序：置顶 → 今天 → 昨天 → 近 7 天 → 近 30 天 → 近一年 → 更早
 */

export type DateBucketKey =
  | 'pinned'
  | 'today'
  | 'yesterday'
  | 'last7Days'
  | 'last30Days'
  | 'lastYear'
  | 'earlier'

export const DATE_BUCKET_ORDER: DateBucketKey[] = [
  'pinned',
  'today',
  'yesterday',
  'last7Days',
  'last30Days',
  'lastYear',
  'earlier',
]

/** 日期分组的中文标题 */
export const DATE_BUCKET_LABELS: Record<DateBucketKey, string> = {
  pinned: '置顶',
  today: '今天',
  yesterday: '昨天',
  last7Days: '近 7 天',
  last30Days: '近 30 天',
  lastYear: '近一年',
  earlier: '更早',
}

/** 参与分组的最小组装字段 */
export interface SessionForGrouping {
  id: string | number
  /** 置顶会话固定进入 pinned 分组 */
  isPinned?: boolean
  createTime?: string | number | null
  updateTime?: string | number | null
}

export interface SessionGroup<T extends SessionForGrouping = SessionForGrouping> {
  key: DateBucketKey | 'all'
  label: string
  items: T[]
}

/** 后端时间字段可能是 "2026-12-05 00:25:53" / ISO 串 / 毫秒时间戳 */
export function parseSessionTime(value?: string | number | null): Date | null {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'number') {
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? null : d
  }
  // "2026-12-05 00:25:53" → "2026-12-05T00:25:53"（Safari 不接受空格分隔）
  const normalized = value.includes(' ') && !value.includes('T')
    ? value.replace(' ', 'T')
    : value
  const d = new Date(normalized)
  if (!Number.isNaN(d.getTime())) return d
  const fallback = new Date(value.replace(/-/g, '/'))
  return Number.isNaN(fallback.getTime()) ? null : fallback
}

export function classifyDateBucket(value?: string | number | null): DateBucketKey {
  const date = parseSessionTime(value)
  if (!date) return 'earlier'

  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000)
  const sevenDaysAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000)
  const thirtyDaysAgo = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000)
  const oneYearAgo = new Date(today.getTime() - 365 * 24 * 60 * 60 * 1000)
  const sessionDate = new Date(date.getFullYear(), date.getMonth(), date.getDate())

  if (sessionDate.getTime() >= today.getTime()) return 'today'
  if (sessionDate.getTime() >= yesterday.getTime()) return 'yesterday'
  if (date.getTime() >= sevenDaysAgo.getTime()) return 'last7Days'
  if (date.getTime() >= thirtyDaysAgo.getTime()) return 'last30Days'
  if (date.getTime() >= oneYearAgo.getTime()) return 'lastYear'
  return 'earlier'
}

/** 按日期分组；置顶会话永远排在最前。 */
export function groupSessionsByDate<T extends SessionForGrouping>(
  sessions: T[],
  labels: Record<DateBucketKey, string> = DATE_BUCKET_LABELS,
): SessionGroup<T>[] {
  const buckets = new Map<DateBucketKey, T[]>()
  for (const key of DATE_BUCKET_ORDER) buckets.set(key, [])

  for (const session of sessions) {
    const bucket: DateBucketKey = session.isPinned
      ? 'pinned'
      : classifyDateBucket(session.updateTime ?? session.createTime)
    buckets.get(bucket)!.push(session)
  }

  return DATE_BUCKET_ORDER.filter((key) => (buckets.get(key)?.length ?? 0) > 0).map((key) => ({
    key,
    label: labels[key],
    items: buckets.get(key)!,
  }))
}

/** 不分组：置顶单独一组，其余平铺。 */
export function groupSessionsFlat<T extends SessionForGrouping>(
  sessions: T[],
  pinnedLabel: string = DATE_BUCKET_LABELS.pinned,
): SessionGroup<T>[] {
  const pinned = sessions.filter((s) => s.isPinned)
  const rest = sessions.filter((s) => !s.isPinned)
  const groups: SessionGroup<T>[] = []
  if (pinned.length) groups.push({ key: 'pinned', label: pinnedLabel, items: pinned })
  if (rest.length) groups.push({ key: 'all', label: '', items: rest })
  return groups
}
