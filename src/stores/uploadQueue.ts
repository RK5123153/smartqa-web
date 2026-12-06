/**
 * 上传队列引擎（与框架无关）
 * ---------------------------------------------------------------
 * 参照 WeKnora `src/stores/uploadQueue.ts` 的思路改写。
 *
 * 职责：
 *   - **限并发**（默认 2）—— 同时最多跑 N 个上传任务
 *   - **取消** —— 排队中直接出队；运行中 abort 掉底层请求
 *   - **重试** —— 失败的任务可以重新排队
 *   - **进度上报** —— 由任务自己调 `ctx.report()`，队列负责把变化广播出去
 *
 * 引擎不依赖 Vue；Pinia store（`stores/uploadTasks.ts`）负责把它接进响应式状态。
 */

import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

/** 任务状态 */
export type UploadStatus = 'pending' | 'running' | 'success' | 'failed' | 'canceled'

/** 任务阶段（知识库分片上传是三步：check → upload-chunk → merge-chunk） */
export type UploadStage =
  | 'queued' // 排队中
  | 'hashing' // 算文件 MD5
  | 'checking' // 调 /file/check（秒传 / 断点续传判断）
  | 'uploading' // 传分片
  | 'merging' // 调 /file/merge-chunk
  | 'done' // 完成
  | 'failed'
  | 'canceled'

/** 队列任务基类 */
export interface UploadTaskBase {
  /** 任务 id（唯一） */
  id: string
  /** 文件名 */
  fileName: string
  /** 文件大小（字节） */
  fileSize: number
  status: UploadStatus
  /** 总进度 0..1 */
  progress: number
  /** 当前阶段 */
  stage: UploadStage
  /** 失败原因（中文） */
  error: string | null
  /** 分片总数（0 = 未知 / 整文件上传） */
  totalChunks: number
  /** 已传分片数 */
  uploadedChunks: number
  createdAt: number
  updatedAt: number
}

/** 任务运行时上下文 */
export interface UploadRunContext {
  /** 中止信号（取消时 abort） */
  signal: AbortSignal
  /** 是否已取消 */
  isCanceled: () => boolean
  /** 上报总进度（0..1） */
  report: (progress: number) => void
  /** 上报阶段 */
  setStage: (stage: UploadStage) => void
  /** 上报分片进度 */
  reportChunks: (uploaded: number, total: number) => void
}

export interface UploadQueueOptions<T extends UploadTaskBase> {
  /** 并发数，默认 2 */
  concurrency?: number
  /** 执行一个任务 */
  run: (task: T, ctx: UploadRunContext) => Promise<void>
  /** 任务状态变化回调 */
  onChange?: (tasks: T[]) => void
}

/** 默认并发数 */
export const DEFAULT_UPLOAD_CONCURRENCY = 2

export class UploadQueue<T extends UploadTaskBase> {
  private readonly concurrency: number
  private readonly runTask: (task: T, ctx: UploadRunContext) => Promise<void>
  private listener: ((tasks: T[]) => void) | null

  private readonly items = new Map<string, T>()
  private readonly controllers = new Map<string, AbortController>()
  private readonly waiting: string[] = []
  private activeCount = 0

  constructor(options: UploadQueueOptions<T>) {
    this.concurrency = Math.max(1, options.concurrency ?? DEFAULT_UPLOAD_CONCURRENCY)
    this.runTask = options.run
    this.listener = options.onChange ?? null
  }

  /** 订阅状态变化 */
  subscribe(listener: (tasks: T[]) => void): void {
    this.listener = listener
    listener(this.list)
  }

  /** 当前所有任务 */
  get list(): T[] {
    return Array.from(this.items.values())
  }

  /** 正在跑的任务数 */
  get runningCount(): number {
    return this.activeCount
  }

  /** 排队中的任务数 */
  get pendingCount(): number {
    return this.waiting.length
  }

  /** 加入队列 */
  enqueue(task: T): T {
    this.items.set(task.id, task)
    this.waiting.push(task.id)
    this.emit()
    this.pump()
    return task
  }

  /** 取消（排队中直接出队；运行中 abort 底层请求） */
  cancel(id: string): void {
    const task = this.items.get(id)
    if (!task) return
    if (task.status === 'pending') {
      const index = this.waiting.indexOf(id)
      if (index >= 0) this.waiting.splice(index, 1)
      task.status = 'canceled'
      task.stage = 'canceled'
      task.updatedAt = Date.now()
      this.emit()
      return
    }
    if (task.status === 'running') {
      this.controllers.get(id)?.abort()
    }
  }

  /** 重试（失败 / 已取消的任务重新排队） */
  retry(id: string): void {
    const task = this.items.get(id)
    if (!task) return
    if (task.status === 'pending' || task.status === 'running') return
    task.status = 'pending'
    task.stage = 'queued'
    task.error = null
    task.progress = 0
    task.uploadedChunks = 0
    task.updatedAt = Date.now()
    if (!this.waiting.includes(id)) this.waiting.push(id)
    this.emit()
    this.pump()
  }

  /** 从队列里移除 */
  remove(id: string): void {
    this.cancel(id)
    this.items.delete(id)
    this.controllers.delete(id)
    this.emit()
  }

  /** 清空 */
  clear(): void {
    Array.from(this.items.keys()).forEach((id) => {
      this.cancel(id)
      this.items.delete(id)
    })
    this.controllers.clear()
    this.waiting.length = 0
    this.emit()
  }

  private emit(): void {
    this.listener?.(this.list)
  }

  private pump(): void {
    while (this.activeCount < this.concurrency && this.waiting.length > 0) {
      const id = this.waiting.shift()
      if (!id) break
      const task = this.items.get(id)
      if (!task) continue
      this.start(task)
    }
  }

  private start(task: T): void {
    const controller = new AbortController()
    this.controllers.set(task.id, controller)
    this.activeCount += 1
    task.status = 'running'
    task.updatedAt = Date.now()
    this.emit()

    const ctx: UploadRunContext = {
      signal: controller.signal,
      isCanceled: () => controller.signal.aborted,
      setStage: (stage) => {
        task.stage = stage
        task.updatedAt = Date.now()
        this.emit()
      },
      report: (progress) => {
        const clamped = Math.max(0, Math.min(1, progress))
        task.progress = clamped
        task.updatedAt = Date.now()
        this.emit()
      },
      reportChunks: (uploaded, total) => {
        task.uploadedChunks = uploaded
        task.totalChunks = total
        task.updatedAt = Date.now()
        this.emit()
      },
    }

    void this.runTask(task, ctx)
      .then(() => {
        if (controller.signal.aborted) {
          task.status = 'canceled'
          task.stage = 'canceled'
        } else {
          task.status = 'success'
          task.stage = 'done'
          task.progress = 1
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) {
          task.status = 'canceled'
          task.stage = 'canceled'
        } else {
          task.status = 'failed'
          task.stage = 'failed'
          task.error = err instanceof Error ? err.message : String(err)
        }
      })
      .finally(() => {
        this.controllers.delete(task.id)
        this.activeCount -= 1
        task.updatedAt = Date.now()
        this.emit()
        this.pump()
      })
  }
}

/* ==================================================================
 * Pinia 包装：通用上传队列
 * ------------------------------------------------------------------
 * 知识库文档上传请用 `stores/uploadTasks.ts` 的 `useUploadTasksStore()`
 * （它认识「check → upload-chunk → merge-chunk」三步）。
 * 这个 store 给「普通单文件上传」（图片、附件等）用。
 * ================================================================== */

export interface GenericUploadTask extends UploadTaskBase {
  /** 附加信息（调用方自定义） */
  payload?: unknown
}

/** 通用上传任务的执行器 */
export type GenericUploadRunner = (
  task: GenericUploadTask,
  ctx: UploadRunContext,
) => Promise<void>

export const useUploadQueueStore = defineStore('uploadQueue', () => {
  const tasks = ref<GenericUploadTask[]>([])

  let runner: GenericUploadRunner | null = null
  let concurrency = DEFAULT_UPLOAD_CONCURRENCY

  const queue = new UploadQueue<GenericUploadTask>({
    concurrency,
    run: (task, ctx) => {
      if (!runner) throw new Error('上传队列尚未配置执行器')
      return runner(task, ctx)
    },
    onChange: (list) => {
      tasks.value = list
    },
  })

  /** 配置执行器与并发上限（必须在 enqueue 之前调用） */
  function configure(options: { run: GenericUploadRunner; concurrency?: number }): void {
    runner = options.run
    if (options.concurrency) concurrency = options.concurrency
  }

  /** 入队一个任务 —— 返回 taskId */
  function enqueue(task: Omit<GenericUploadTask, 'id' | 'status' | 'progress' | 'stage' | 'error' | 'createdAt' | 'updatedAt' | 'totalChunks' | 'uploadedChunks'> & { id?: string }): string {
    const id = task.id ?? `queue-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    queue.enqueue({
      totalChunks: 0,
      uploadedChunks: 0,
      status: 'pending',
      progress: 0,
      stage: 'queued',
      error: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      ...task,
      id,
    })
    return id
  }

  const runningCount = computed(() => tasks.value.filter((t) => t.status === 'running').length)
  const pendingCount = computed(() => tasks.value.filter((t) => t.status === 'pending').length)
  const activeCount = computed(() => runningCount.value + pendingCount.value)
  const hasFailed = computed(() => tasks.value.some((t) => t.status === 'failed'))

  function getTask(id: string): GenericUploadTask | undefined {
    return tasks.value.find((t) => t.id === id)
  }

  return {
    // 状态
    tasks,
    runningCount,
    pendingCount,
    activeCount,
    hasFailed,
    // 动作
    configure,
    enqueue,
    cancel: (id: string) => queue.cancel(id),
    retry: (id: string) => queue.retry(id),
    remove: (id: string) => queue.remove(id),
    clear: () => queue.clear(),
    getTask,
  }
})
