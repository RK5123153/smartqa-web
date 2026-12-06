/**
 * 知识库文件上传 store —— 分片上传三步的进度队列
 * ---------------------------------------------------------------
 * 后端的三步协议（**顺序固定**）：
 *   1. `POST /customer-service/file/check`        → 秒传 / 断点续传判断
 *   2. `POST /customer-service/file/upload-chunk` → 逐片上传（`chunkNumber` 从 0 开始）
 *   3. `POST /customer-service/file/merge-chunk`  → 合并成完整文件并登记进知识库
 *
 * 队列（`stores/uploadQueue.ts`）负责：限并发 2 / 取消 / 重试 / 进度广播。
 * 这个 store 负责：把三步的进度表达成任务状态（stage）。
 *
 * ⚠️ **秒传的两种情况都要处理**（后端 check 的三种结局）：
 *   - `needUpload=false` → 内容已入库，**一个字节都不用传**
 *   - `needUpload=false` + `needMerge=true` → 分片已齐、只差合并 → 直接走第 3 步
 *   - `needUpload=true` → 从头传或续传（`uploadedChunks` 是已传的片号）
 */

import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { checkFile, mergeChunk, uploadChunk } from '@/api/knowledge'
import { computeFileMd5 } from '@/utils/fileHash'
import {
  UploadQueue,
  type UploadRunContext,
  type UploadStage,
  type UploadStatus,
  type UploadTaskBase,
} from '@/stores/uploadQueue'

/** 分片大小：2MB。⚠️ 必须固定 —— 断点续传时新旧分片的边界必须一致 */
export const UPLOAD_CHUNK_SIZE = 2 * 1024 * 1024

/** 并发上限 */
export const UPLOAD_CONCURRENCY = 2

/** 上传任务 */
export interface UploadTaskItem extends UploadTaskBase {
  /** 所属知识库 id（null = 默认库） */
  kbId: number | null
  /** 原始文件（重试时要用） */
  file: File
  /** 文件 MD5（秒传认的就是它） */
  fileMd5: string
  /** 合并后拿到的知识库文件 id */
  mdStorageId: number | null
  /** 是否命中秒传 / 幂等合并 */
  duplicated: boolean
}

let taskSeq = 0

function nextTaskId(): string {
  taskSeq += 1
  return `upload-${Date.now()}-${taskSeq}`
}

/** 阶段 → 进度区间的权重（hash 5% / check 5% / 分片 80% / 合并 10%） */
const STAGE_WEIGHT = {
  hashing: { from: 0, to: 0.05 },
  checking: { from: 0.05, to: 0.1 },
  uploading: { from: 0.1, to: 0.9 },
  merging: { from: 0.9, to: 1 },
} as const

function applyStageProgress(stage: UploadStage, ratio: number): number {
  const range = STAGE_WEIGHT[stage as keyof typeof STAGE_WEIGHT]
  if (!range) return 0
  return range.from + (range.to - range.from) * Math.max(0, Math.min(1, ratio))
}

/**
 * 执行一个上传任务（内部函数，供队列调用）。
 */
async function runUploadTask(task: UploadTaskItem, ctx: UploadRunContext): Promise<void> {
  const { file, kbId } = task

  /* ---------- ① 算 MD5 ---------- */
  ctx.setStage('hashing')
  const fileMd5 = await computeFileMd5(file, (loaded, total) => {
    ctx.report(applyStageProgress('hashing', total ? loaded / total : 1))
  })
  task.fileMd5 = fileMd5

  /* ---------- ② check：秒传 / 断点续传 ---------- */
  ctx.setStage('checking')
  const check = await checkFile(
    { fileMd5, kbId, fileName: file.name, fileSize: file.size },
    ctx.signal,
  )
  ctx.report(applyStageProgress('checking', 1))

  // 情况 A：内容已入库 → 秒传，不用传任何字节
  if (!check.needUpload && !check.needMerge) {
    task.duplicated = true
    ctx.report(1)
    return
  }

  /* ---------- ③ 传分片 ---------- */
  const fileSize = file.size
  const totalChunks =
    check.totalChunks && check.totalChunks > 0
      ? check.totalChunks
      : Math.max(1, Math.ceil(fileSize / UPLOAD_CHUNK_SIZE))
  // 分片大小由 totalChunks 反推 —— 保证同一会话里新旧分片边界一致
  const chunkSize = Math.ceil(fileSize / totalChunks)
  const uploaded = new Set<number>(check.uploadedChunks ?? [])

  ctx.setStage('uploading')
  ctx.reportChunks(uploaded.size, totalChunks)

  if (check.needUpload) {
    for (let index = 0; index < totalChunks; index += 1) {
      if (ctx.isCanceled()) return
      if (uploaded.has(index)) continue // 断点续传：跳过已传的片

      const start = index * chunkSize
      const end = Math.min(fileSize, start + chunkSize)
      const blob = file.slice(start, end)

      await uploadChunk({
        file: blob,
        fileMd5,
        chunkNumber: index, // ⚠️ 从 0 开始
        totalChunks,
        fileSize,
        chunkSize,
        fileName: file.name,
        kbId,
        signal: ctx.signal,
      })

      uploaded.add(index)
      ctx.reportChunks(uploaded.size, totalChunks)
      ctx.report(applyStageProgress('uploading', uploaded.size / totalChunks))
    }
  }

  /* ---------- ④ 合并 ---------- */
  ctx.setStage('merging')
  const merged = await mergeChunk(
    { fileMd5, fileName: file.name, fileSize, kbId },
    ctx.signal,
  )
  task.mdStorageId = merged.mdStorageId ?? null
  task.duplicated = Boolean(merged.duplicated)
  ctx.report(1)
}

export const useUploadTasksStore = defineStore('uploadTasks', () => {
  const tasks = ref<UploadTaskItem[]>([])

  const queue = new UploadQueue<UploadTaskItem>({
    concurrency: UPLOAD_CONCURRENCY,
    run: runUploadTask,
    onChange: (list) => {
      tasks.value = list
    },
  })

  /* ---------------- getters ---------------- */

  /** 正在上传的任务数 */
  const runningCount = computed(() => tasks.value.filter((t) => t.status === 'running').length)
  /** 排队中的任务数 */
  const pendingCount = computed(() => tasks.value.filter((t) => t.status === 'pending').length)
  /** 未完成的（排队中 + 上传中） */
  const activeCount = computed(() => runningCount.value + pendingCount.value)
  /** 有失败的任务 */
  const hasFailed = computed(() => tasks.value.some((t) => t.status === 'failed'))

  /** 某知识库下的任务 */
  function tasksOfKb(kbId: number | null): UploadTaskItem[] {
    return tasks.value.filter((t) => t.kbId === kbId)
  }

  function getTask(id: string): UploadTaskItem | undefined {
    return tasks.value.find((t) => t.id === id)
  }

  /* ---------------- actions ---------------- */

  /**
   * 入队一个文件 —— 返回 taskId。
   *
   * @param file 目标文件
   * @param kbId 所属知识库（null = 默认库）
   */
  function enqueueFile(file: File, kbId: number | null = null): string {
    const task: UploadTaskItem = {
      id: nextTaskId(),
      fileName: file.name,
      fileSize: file.size,
      kbId,
      file,
      fileMd5: '',
      mdStorageId: null,
      duplicated: false,
      status: 'pending',
      progress: 0,
      stage: 'queued',
      error: null,
      totalChunks: 0,
      uploadedChunks: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }
    queue.enqueue(task)
    return task.id
  }

  /** 批量入队 —— 返回 taskId 列表 */
  function enqueueFiles(files: File[] | FileList, kbId: number | null = null): string[] {
    return Array.from(files).map((file) => enqueueFile(file, kbId))
  }

  /** 取消（排队中出队；上传中 abort） */
  function cancel(id: string): void {
    queue.cancel(id)
  }

  /** 重试 */
  function retry(id: string): void {
    queue.retry(id)
  }

  /** 移除 */
  function remove(id: string): void {
    queue.remove(id)
  }

  /** 清空 */
  function clear(): void {
    queue.clear()
  }

  return {
    // 状态
    tasks,
    runningCount,
    pendingCount,
    activeCount,
    hasFailed,
    // 动作
    enqueueFile,
    enqueueFiles,
    cancel,
    retry,
    remove,
    clear,
    tasksOfKb,
    getTask,
  }
})

export type { UploadQueue, UploadRunContext, UploadStage, UploadStatus, UploadTaskBase }
