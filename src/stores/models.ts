/**
 * 模型清单 store —— 带 TTL 缓存（5 分钟）+ 当前模型
 * ---------------------------------------------------------------
 * 数据源：`GET /api/v13/models`（统一信封，`data` 是数组）。
 *
 * ⚠️ **当前模型的单一数据源在 settings store**（`settings.currentModelCode`）——
 *    这里只做「解析成 ModelInfo」和「写回」，不重复存一份 code。
 */

import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { getModelList } from '@/api/catalog'
import { useSettingsStore } from '@/stores/settings'
import type { ModelInfo } from '@/types/api'

/** 缓存有效期：5 分钟 */
export const MODELS_TTL_MS = 5 * 60 * 1000

export const useModelsStore = defineStore('models', () => {
  const models = ref<ModelInfo[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)
  /** 上次成功拉取的时间戳（epoch 毫秒） */
  const lastFetchedAt = ref(0)

  let inflight: Promise<void> | null = null

  function isFresh(): boolean {
    return lastFetchedAt.value > 0 && Date.now() - lastFetchedAt.value < MODELS_TTL_MS
  }

  /** 拉取模型清单（命中 TTL 缓存直接返回）；`force=true` 强制刷新 */
  async function loadModels(force = false): Promise<ModelInfo[]> {
    if (!force && isFresh()) return models.value
    if (inflight) {
      await inflight
      if (!force && isFresh()) return models.value
    }

    loading.value = true
    error.value = null
    const current = (async () => {
      try {
        const list = await getModelList()
        models.value = Array.isArray(list) ? list : []
        lastFetchedAt.value = Date.now()
      } catch (e) {
        error.value = e instanceof Error ? e.message : '模型清单加载失败'
        throw e
      } finally {
        loading.value = false
      }
    })()

    inflight = current
    try {
      await current
    } finally {
      if (inflight === current) inflight = null
    }
    return models.value
  }

  /** 让缓存过期（下次 loadModels 会重新拉） */
  function invalidate(): void {
    lastFetchedAt.value = 0
  }

  /* ---------------- 当前模型 ---------------- */

  const settings = useSettingsStore()

  /** 当前模型 code（单一数据源在 settings store） */
  const currentModelCode = computed(() => settings.currentModelCode())

  /** 当前模型对象；没选或找不到时回落到第一个可用模型 */
  const currentModel = computed<ModelInfo | null>(() => {
    const code = currentModelCode.value
    if (code) {
      const hit = models.value.find((m) => m.code === code)
      if (hit) return hit
    }
    return models.value[0] ?? null
  })

  /** 支持联网搜索的模型列表 */
  const webSearchModels = computed(() => models.value.filter((m) => m.webSearch))

  function setCurrentModel(code: string): void {
    settings.setCurrentModel(code)
  }

  return {
    models,
    loading,
    error,
    lastFetchedAt,
    isFresh,
    loadModels,
    invalidate,
    // 当前模型
    currentModelCode,
    currentModel,
    webSearchModels,
    setCurrentModel,
  }
})
