/**
 * 会话活动状态 store —— 「运行中 / 未读」标记
 * ---------------------------------------------------------------
 * 参照 WeKnora `src/stores/sessionActivity.ts` 改写。
 *
 * 用途：侧边栏的会话条目上要显示
 *   - 「运行中」角标 —— 那一轮还在流式输出
 *   - 「未读」小红点 —— 那一轮答完了，但用户没在看这个会话
 */

import { defineStore } from 'pinia'
import { reactive } from 'vue'

export interface SessionActivity {
  /** 该会话当前是否有一轮在流式输出 */
  running: boolean
  /** 该会话是否有未读的新回答 */
  unread: boolean
  /** 最后一次活动时间（epoch 毫秒） */
  updatedAt: number
}

export const SESSION_ACTIVITY_STORAGE_KEY = 'smartqa.session_activity'

function safeGet(): string | null {
  try {
    return localStorage.getItem(SESSION_ACTIVITY_STORAGE_KEY)
  } catch {
    return null
  }
}

function safeSet(value: string): void {
  try {
    localStorage.setItem(SESSION_ACTIVITY_STORAGE_KEY, value)
  } catch (err) {
    console.warn('[SmartQA] failed to persist session activity:', err)
  }
}

function loadActivity(): Record<string, SessionActivity> {
  const raw = safeGet()
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw) as Record<string, SessionActivity>
    if (!parsed || typeof parsed !== 'object') return {}
    return parsed
  } catch {
    return {}
  }
}

export const useSessionActivityStore = defineStore('sessionActivity', () => {
  const entries = reactive<Record<string, SessionActivity>>(loadActivity())

  function persist(): void {
    safeSet(JSON.stringify(entries))
  }

  function ensure(chatId: string): SessionActivity {
    if (!entries[chatId]) {
      entries[chatId] = { running: false, unread: false, updatedAt: Date.now() }
    }
    return entries[chatId]
  }

  /** 标记「这一轮开始流式了」 */
  function markRunning(chatId: string): void {
    const entry = ensure(chatId)
    entry.running = true
    entry.updatedAt = Date.now()
    persist()
  }

  /** 标记「这一轮结束了」；`unread` 为 true 时同时点亮未读 */
  function markIdle(chatId: string, unread = false): void {
    const entry = ensure(chatId)
    entry.running = false
    if (unread) entry.unread = true
    entry.updatedAt = Date.now()
    persist()
  }

  /** 用户正在看这个会话 → 消掉未读 */
  function markRead(chatId: string): void {
    const entry = ensure(chatId)
    entry.unread = false
    entry.updatedAt = Date.now()
    persist()
  }

  /** 标记「有未读」 */
  function markUnread(chatId: string): void {
    const entry = ensure(chatId)
    entry.unread = true
    entry.updatedAt = Date.now()
    persist()
  }

  function isRunning(chatId: string): boolean {
    return Boolean(entries[chatId]?.running)
  }

  function isUnread(chatId: string): boolean {
    return Boolean(entries[chatId]?.unread)
  }

  function getActivity(chatId: string): SessionActivity {
    return ensure(chatId)
  }

  /** 会话被删除 → 清掉它的标记 */
  function remove(chatId: string): void {
    if (chatId in entries) {
      delete entries[chatId]
      persist()
    }
  }

  function clear(): void {
    Object.keys(entries).forEach((key) => delete entries[key])
    persist()
  }

  return {
    entries,
    markRunning,
    markIdle,
    markRead,
    markUnread,
    isRunning,
    isUnread,
    getActivity,
    remove,
    clear,
  }
})
