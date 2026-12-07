/**
 * 媒体 API —— TTS / 看图说话 / 文生图 / 文生音频 / 文生视频 / 音色清单
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-media/src/main/java/com/smartqa/media/controller/{Speech,Multimodal,Text2Img,Text2Video,Text2Audio}Controller.java`
 *
 * ⚠️ **响应形态不一致**：
 *   - `POST /v1/speeches`      → **二进制 audio/mpeg**（不是 JSON！别去 res.json()）
 *   - `GET  /v1/audios/voices`     → **裸数组**
 *   - `GET|POST /v1/images/text2img`   → **裸对象**
 *   - `GET|POST /v1/audios/text2audio` → **裸对象**
 *   - `GET|POST /v1/videos/text2video` → **裸对象**（含 taskId，用 `/v1/videos/task/{taskId}` 轮询）
 *   - `GET|POST /v1/multimodal-chats/generateStream` → **SSE**（用 `openChatStream`，见 `api/chat/streame.ts`）
 *
 * ⚠️ **SSE 的鉴权**：SSE 不走 axios 拦截器，`Authorization: Bearer <token>`
 *    由 `api/chat/streame.ts` 的 `buildStreamHeaders()` 自己拼 —— token **只能走请求头**，
 *    不能放 query（URL 会进日志 / Referer / 浏览器历史）。
 */

import { get, getBlob, post, unwrapEnvelope } from '@/utils/request'
import type {
  SpeechRequest,
  Text2AudioRequest,
  Text2AudioResponse,
  Text2ImgRequest,
  Text2ImgResponse,
  Text2VideoRequest,
  Text2VideoResponse,
  Text2VideoTask,
  VisionGenerateQuery,
  VoiceInfo,
} from '@/types/api'

export const MEDIA_API = {
  /** TTS（返回 audio/mpeg） */
  speech: '/v1/speeches',
  /** 看图说话 SSE */
  visionStream: '/v1/multimodal-chats/generateStream',
  /** 文生图 */
  text2img: '/v1/images/text2img',
  /** 文生音频 */
  text2audio: '/v1/audios/text2audio',
  /** 音色清单（裸数组） */
  voices: '/v1/audios/voices',
  /** 文生视频 */
  text2video: '/v1/videos/text2video',
  /** 文生视频 SSE */
  videoStream: '/v1/videos/text2video/stream',
  /** 视频任务查询 */
  videoTask: (taskId: string) => `/v1/videos/task/${encodeURIComponent(taskId)}`,
} as const

/* ==================================================================
 * TTS
 * ================================================================== */

/**
 * 语音合成。
 *
 * ⚠️ 返回 **audio/mpeg 二进制**（不是 JSON）。后端 TTS 关闭时返回 **501**
 * —— 前端应退回浏览器自带的 `speechSynthesis`。
 */
export async function textToSpeech(params: SpeechRequest): Promise<Blob> {
  const res = await post<Blob>(MEDIA_API.speech, params, { responseType: 'blob' })
  return res as unknown as Blob
}

/** 音色清单 —— **裸数组** */
export async function getVoiceList(): Promise<VoiceInfo[]> {
  const res = await get<VoiceInfo[]>(MEDIA_API.voices)
  return unwrapEnvelope<VoiceInfo[]>(res)
}

/* ==================================================================
 * 文生图 / 文生音频
 * ================================================================== */

/** 文生图 —— **裸对象** */
export async function textToImage(params: Text2ImgRequest): Promise<Text2ImgResponse> {
  const res = await post<Text2ImgResponse>(MEDIA_API.text2img, params)
  return unwrapEnvelope<Text2ImgResponse>(res)
}

/** 文生音频 —— **裸对象** */
export async function textToAudio(params: Text2AudioRequest): Promise<Text2AudioResponse> {
  const res = await post<Text2AudioResponse>(MEDIA_API.text2audio, params)
  return unwrapEnvelope<Text2AudioResponse>(res)
}

/* ==================================================================
 * 文生视频
 * ================================================================== */

/** 提交文生视频任务 —— **裸对象**（含 taskId） */
export async function textToVideo(params: Text2VideoRequest): Promise<Text2VideoResponse> {
  const res = await post<Text2VideoResponse>(MEDIA_API.text2video, params)
  return unwrapEnvelope<Text2VideoResponse>(res)
}

/** 轮询视频任务 —— **裸对象** */
export async function getVideoTask(
  taskId: string,
  provider?: string,
): Promise<Text2VideoTask> {
  const res = await get<Text2VideoTask>(MEDIA_API.videoTask(taskId), {
    params: provider ? { provider } : undefined,
  })
  return unwrapEnvelope<Text2VideoTask>(res)
}

/** 轮询视频任务直到成功 / 失败 */
export async function pollVideoTask(
  taskId: string,
  options: { provider?: string; intervalMs?: number; timeoutMs?: number } = {},
): Promise<Text2VideoTask> {
  const interval = options.intervalMs ?? 5000
  const timeout = options.timeoutMs ?? 15 * 60 * 1000
  const deadline = Date.now() + timeout

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const task = await getVideoTask(taskId, options.provider)
    const status = (task.status || '').toLowerCase()
    if (status === 'success' || status === 'fail' || status === 'failed') return task
    if (Date.now() > deadline) return task
    await new Promise((resolve) => window.setTimeout(resolve, interval))
  }
}

/* ==================================================================
 * 看图说话
 * ================================================================== */

/** 看图说话（SSE）的 GET 入参 —— 实际请求请用 `openChatStream` */
export function buildVisionStreamQuery(params: VisionGenerateQuery): Record<string, string> {
  const query: Record<string, string> = {}
  if (params.message) query.message = params.message
  if (params.image) query.image = params.image
  if (params.model) query.model = params.model
  if (params.system) query.system = params.system
  if (params.temperature !== undefined) query.temperature = String(params.temperature)
  if (params.maxTokens !== undefined) query.maxTokens = String(params.maxTokens)
  return query
}

/** 看图说话（同步，非流式）—— 返回纯文本 */
export async function visionGenerate(params: VisionGenerateQuery): Promise<string> {
  const res = await get<string>('/v1/multimodal-chats/generate', { params })
  return res as unknown as string
}

/** 图片二进制（文生图落盘后的访问路径） */
export function getImageBlob(nameOrPath: string): Promise<Blob> {
  const path = nameOrPath.startsWith('/') ? nameOrPath : `/v1/images/${nameOrPath}`
  return getBlob(path)
}
