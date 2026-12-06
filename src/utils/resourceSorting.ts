/**
 * 资源排序 —— 知识库列表页的「更新时间 / 创建时间 / 名称」排序
 * ---------------------------------------------------------------
 * 照抄 WeKnora `src/utils/resourceSorting.ts`（去掉 i18n，labelKey 换成本地中文表）。
 *
 * ⚠️ **为什么要单独一个文件**：列表页和详情页共用同一套排序语义，
 *    排序值要能存进 localStorage（`smartqa.kb.sort`），值集合不能各处各写一份。
 */

export type ResourceSortValue =
  | 'updated_desc'
  | 'updated_asc'
  | 'created_desc'
  | 'created_asc'
  | 'name_asc'
  | 'name_desc'

export type ResourceSortField = 'updated_at' | 'created_at' | 'name'

export interface ResourceSortOption {
  value: ResourceSortValue
  sortBy: ResourceSortField
  sortOrder: 'asc' | 'desc'
  /** 中文标签 */
  label: string
}

export interface ResourceSortAccessors<T> {
  getName: (item: T) => string | null | undefined
  getUpdatedAt: (item: T) => string | number | Date | null | undefined
  getCreatedAt: (item: T) => string | number | Date | null | undefined
}

export const DEFAULT_RESOURCE_SORT: ResourceSortValue = 'updated_desc'

export const RESOURCE_SORT_OPTIONS: readonly ResourceSortOption[] = [
  { value: 'updated_desc', sortBy: 'updated_at', sortOrder: 'desc', label: '最近更新' },
  { value: 'updated_asc', sortBy: 'updated_at', sortOrder: 'asc', label: '最早更新' },
  { value: 'created_desc', sortBy: 'created_at', sortOrder: 'desc', label: '最近创建' },
  { value: 'created_asc', sortBy: 'created_at', sortOrder: 'asc', label: '最早创建' },
  { value: 'name_asc', sortBy: 'name', sortOrder: 'asc', label: '名称升序' },
  { value: 'name_desc', sortBy: 'name', sortOrder: 'desc', label: '名称降序' },
]

/** 排序分组（三组：更新时间 / 创建时间 / 名称） */
export interface ResourceSortGroup {
  key: ResourceSortField
  label: string
  description: string
  options: ResourceSortOption[]
}

export const RESOURCE_SORT_GROUPS: readonly ResourceSortGroup[] = [
  {
    key: 'updated_at',
    label: '更新时间',
    description: '按知识库最后一次改动时间排序',
    options: RESOURCE_SORT_OPTIONS.filter((o) => o.sortBy === 'updated_at'),
  },
  {
    key: 'created_at',
    label: '创建时间',
    description: '按知识库创建时间排序',
    options: RESOURCE_SORT_OPTIONS.filter((o) => o.sortBy === 'created_at'),
  },
  {
    key: 'name',
    label: '名称',
    description: '按知识库名称排序',
    options: RESOURCE_SORT_OPTIONS.filter((o) => o.sortBy === 'name'),
  },
]

export function getResourceSortOption(value: ResourceSortValue): ResourceSortOption {
  return RESOURCE_SORT_OPTIONS.find((option) => option.value === value) ?? RESOURCE_SORT_OPTIONS[0]
}

/** 判断一个字符串是不是合法的排序值（localStorage 读出来时要做校验） */
export function isResourceSortValue(value: unknown): value is ResourceSortValue {
  return (
    typeof value === 'string' &&
    RESOURCE_SORT_OPTIONS.some((option) => option.value === value)
  )
}

function parseTimestamp(value: string | number | Date | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null
  const timestamp = value instanceof Date
    ? value.getTime()
    : typeof value === 'number'
      ? value
      : Date.parse(value)
  return Number.isFinite(timestamp) ? timestamp : null
}

function compareNullable<T>(
  left: T | null,
  right: T | null,
  direction: 1 | -1,
  compare: (a: T, b: T) => number,
): number {
  // 缺少时间或名称的旧数据始终排在末尾，避免切换升序后突然跑到最前面。
  if (left === null && right === null) return 0
  if (left === null) return 1
  if (right === null) return -1
  return compare(left, right) * direction
}

/**
 * 按排序值排一组资源。
 *
 * ⚠️ **稳定排序**：同值时按原始下标兜底（`left.index - right.index`），
 *    这样切换排序不会让「原本相邻的两项」随机互换位置。
 */
export function sortResourceItems<T>(
  items: readonly T[],
  value: ResourceSortValue,
  accessors: ResourceSortAccessors<T>,
): T[] {
  const option = getResourceSortOption(value)
  const direction: 1 | -1 = option.sortOrder === 'asc' ? 1 : -1
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

  return items
    .map((item, index) => ({ item, index }))
    .sort((left, right) => {
      let result = 0
      if (option.sortBy === 'name') {
        const leftName = accessors.getName(left.item)?.trim() || null
        const rightName = accessors.getName(right.item)?.trim() || null
        result = compareNullable(leftName, rightName, direction, (a, b) => collator.compare(a, b))
      } else {
        const getter = option.sortBy === 'updated_at'
          ? accessors.getUpdatedAt
          : accessors.getCreatedAt
        result = compareNullable(
          parseTimestamp(getter(left.item)),
          parseTimestamp(getter(right.item)),
          direction,
          (a, b) => a - b,
        )
      }
      return result || left.index - right.index
    })
    .map((entry) => entry.item)
}

/**
 * 先分组、组内再排序（分组顺序由 `groupOrder` 决定）。
 *
 * 知识库列表页的「我的知识库 / 共享给我」就是这个用法：
 * 组标题的先后是固定的，组内按用户选的排序方式排。
 */
export function sortResourcesWithinGroups<T, TGroup extends string>(
  items: readonly T[],
  value: ResourceSortValue,
  getGroup: (item: T) => TGroup,
  groupOrder: readonly TGroup[],
  accessors: ResourceSortAccessors<T>,
): T[] {
  const groups = new Map<TGroup, T[]>()
  for (const group of groupOrder) groups.set(group, [])
  for (const item of items) {
    const group = getGroup(item)
    const bucket = groups.get(group)
    if (bucket) bucket.push(item)
    else groups.set(group, [item])
  }

  return [...groups.values()].flatMap((group) => sortResourceItems(group, value, accessors))
}
