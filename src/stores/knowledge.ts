/**
 * 知识库 store —— 知识库清单 + 当前选中
 * ---------------------------------------------------------------
 * 数据源：`GET /api/customer-service/knowledge-base/list`（统一信封，裸数据在 `data` 里）。
 *
 * ⚠️ 前端**不要硬编码知识库 id**（「1 是星球、2 是商城」那种）：
 *    选项从后端拿，库里加一行知识库前端不用改代码。
 */

import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { getKnowledgeBaseList, getKnowledgeBaseListAll } from '@/api/knowledge'
import { createVersionedRequestCoordinator } from '@/stores/versionedRequest'
import type { KnowledgeBaseDetailVO, KnowledgeBaseVO } from '@/types/api'

/** 知识库 id 的存储形态：后端是 number，前端统一用 string 传给路由/下拉框 */
export type KnowledgeBaseId = string

export const useKnowledgeStore = defineStore('knowledge', () => {
  /** 启用中的知识库（下拉框选项） */
  const knowledgeBases = ref<KnowledgeBaseVO[]>([])
  /** 全部知识库（含停用 + 统计，管理页用） */
  const allKnowledgeBases = ref<KnowledgeBaseDetailVO[]>([])

  /** 当前选中的知识库 id */
  const currentKbId = ref<KnowledgeBaseId | null>(null)

  const loading = ref(false)
  const error = ref<string | null>(null)
  /** 上次成功加载的时间戳 */
  const lastFetchedAt = ref(0)

  /* ---------------- 加载 ---------------- */

  const coordinator = createVersionedRequestCoordinator<KnowledgeBaseVO[]>(
    async () => getKnowledgeBaseList(),
    (list) => {
      knowledgeBases.value = Array.isArray(list) ? list : []
      lastFetchedAt.value = Date.now()
      // 选中的库已经不在清单里（被停用 / 被删）→ 取消选中
      if (
        currentKbId.value !== null &&
        !knowledgeBases.value.some((kb) => String(kb.id) === currentKbId.value)
      ) {
        currentKbId.value = null
      }
    },
  )

  /** 加载知识库清单（并发去重；`force=true` 强制刷新） */
  async function loadKnowledgeBases(force = false): Promise<KnowledgeBaseVO[]> {
    loading.value = true
    error.value = null
    try {
      await coordinator.fetch(force)
      return knowledgeBases.value
    } catch (e) {
      error.value = e instanceof Error ? e.message : '知识库清单加载失败'
      throw e
    } finally {
      loading.value = false
    }
  }

  /** 加载全部知识库（含停用 + 文件/切片/向量统计） */
  async function loadAllKnowledgeBases(): Promise<KnowledgeBaseDetailVO[]> {
    loading.value = true
    error.value = null
    try {
      const list = await getKnowledgeBaseListAll()
      allKnowledgeBases.value = Array.isArray(list) ? list : []
      return allKnowledgeBases.value
    } catch (e) {
      error.value = e instanceof Error ? e.message : '知识库列表加载失败'
      throw e
    } finally {
      loading.value = false
    }
  }

  /** 让缓存作废（下次 load 会重新拉） */
  function invalidate(): void {
    coordinator.invalidate()
    lastFetchedAt.value = 0
  }

  /* ---------------- 当前选中 ---------------- */

  /** 选中知识库（传 null 取消选中） */
  function selectKnowledgeBase(kbId: KnowledgeBaseId | number | null): void {
    currentKbId.value = kbId === null || kbId === undefined ? null : String(kbId)
  }

  /** 当前选中的知识库对象 */
  const currentKnowledgeBase = computed<KnowledgeBaseVO | null>(() => {
    if (currentKbId.value === null) return null
    return (
      knowledgeBases.value.find((kb) => String(kb.id) === currentKbId.value) ??
      allKnowledgeBases.value.find((kb) => String(kb.id) === currentKbId.value) ??
      null
    )
  })

  /** 当前选中的知识库 id（number 形态，发请求时用） */
  const currentKbIdNumber = computed<number | null>(() => {
    if (currentKbId.value === null) return null
    const parsed = Number(currentKbId.value)
    return Number.isFinite(parsed) ? parsed : null
  })

  /** 默认知识库 */
  const defaultKnowledgeBase = computed<KnowledgeBaseVO | null>(
    () => knowledgeBases.value.find((kb) => kb.defaultKb) ?? null,
  )

  /** 下拉框选项 */
  const options = computed(() =>
    knowledgeBases.value.map((kb) => ({
      label: kb.name,
      value: String(kb.id),
      disabled: false,
    })),
  )

  /** 按 id 查知识库 */
  function getById(kbId: KnowledgeBaseId | number): KnowledgeBaseVO | undefined {
    const key = String(kbId)
    return (
      knowledgeBases.value.find((kb) => String(kb.id) === key) ??
      allKnowledgeBases.value.find((kb) => String(kb.id) === key)
    )
  }

  return {
    // 状态
    knowledgeBases,
    allKnowledgeBases,
    currentKbId,
    loading,
    error,
    lastFetchedAt,
    // getters
    currentKnowledgeBase,
    currentKbIdNumber,
    defaultKnowledgeBase,
    options,
    // 动作
    loadKnowledgeBases,
    loadAllKnowledgeBases,
    invalidate,
    selectKnowledgeBase,
    getById,
  }
})
