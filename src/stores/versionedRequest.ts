/**
 * 带版本号的请求协调器 —— 防止旧响应覆盖新写入
 * ---------------------------------------------------------------
 * 照抄 WeKnora `src/stores/versionedRequest.ts`。
 *
 * 解决的问题：
 *  1. 「强制刷新」在另一个读取进行中发起时，排队到它后面执行，
 *     保证强制刷新拿到的数据比正在飞的那次更新；
 *  2. `invalidate()` 之后，正在飞的那次响应回来时**不再写入**状态
 *     —— 避免旧响应把新写入的数据盖回去。
 */

export interface VersionedRequestCoordinator<T> {
  /** 读取。`force=true` 时保证至少发起一次比当前更晚的请求 */
  fetch: (force?: boolean) => Promise<void>
  /** 作废当前版本：在飞响应的结果将不再写入 */
  invalidate: () => void
  /** 当前是否有请求在飞 */
  hasInFlightRequest: () => boolean
}

/**
 * 协调带缓存的读取，同时支持可靠的「强制刷新」。
 *
 * @param request 实际的数据请求
 * @param apply   把结果写入状态（版本不一致时不会被调用）
 */
export function createVersionedRequestCoordinator<T>(
  request: () => Promise<T>,
  apply: (value: T) => void,
): VersionedRequestCoordinator<T> {
  let revision = 0
  let startedSequence = 0
  let completedSequence = 0
  let forceTargetSequence = 0
  let inFlight: Promise<void> | null = null
  let forceQueue: Promise<void> | null = null

  const start = (): Promise<void> => {
    const requestRevision = revision
    const sequence = ++startedSequence
    const current = (async () => {
      const value = await request()
      if (requestRevision === revision) {
        apply(value)
      }
    })()

    inFlight = current
    void current.then(
      () => {
        completedSequence = Math.max(completedSequence, sequence)
        if (inFlight === current) inFlight = null
      },
      () => {
        completedSequence = Math.max(completedSequence, sequence)
        if (inFlight === current) inFlight = null
      },
    )
    return current
  }

  const fetch = (force = false): Promise<void> => {
    if (!inFlight) return start()
    if (!force) return inFlight

    // 强制刷新一定要有一次比「请求发起时在飞的那次」更晚的请求
    forceTargetSequence = Math.max(forceTargetSequence, startedSequence + 1)
    if (!forceQueue) {
      const queued = (async () => {
        while (completedSequence < forceTargetSequence) {
          if (inFlight) {
            try {
              await inFlight
            } catch {
              // 排队中的强制刷新在失败的读取之后也要继续跑
            }
          } else {
            await start()
          }
        }
      })()
      forceQueue = queued
      void queued.then(
        () => {
          if (forceQueue === queued) forceQueue = null
        },
        () => {
          if (forceQueue === queued) forceQueue = null
        },
      )
    }
    return forceQueue
  }

  return {
    fetch,
    invalidate: () => {
      revision += 1
    },
    hasInFlightRequest: () => inFlight !== null,
  }
}
