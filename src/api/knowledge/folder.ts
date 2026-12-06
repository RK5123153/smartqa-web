/**
 * 知识库文件夹 API（5 条）
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-service/docs/BACKFILL-API.md` §知识库文件夹树
 *   `GET  /customer-service/folder/tree`       知识库文件夹树
 *   `POST /customer-service/folder/move`       移动文件到文件夹
 *   `POST /customer-service/folder/rename`     重命名文件夹
 *   `POST /customer-service/folder/file/list`  文件夹里的文件列表
 *   `POST /customer-service/folder/delete`     删除文件夹
 *
 * ⚠️ **路径串模型**（后端 `db/30_knowledge_folder.sql`）：
 *   - 根目录 = **空串**（**不是 `/`**），`NULL` ≡ 根目录，路径**无前导斜杠**
 *   - 层级 ≤ 16 / 单段 ≤ 128 / 总长 ≤ 1024，超了后端抛 `20085`（**不截断**）
 *   - **没有「新建空文件夹」** —— 路径必须挂在至少一个文件上；文件夹里的文件
 *     全被移走后，该文件夹自动从树上消失
 *   - `delete` = 把文件夹（含子树）里的文件**全部挪到根目录**，**不删文件**；
 *     根目录删不了 → `20084`
 *
 * 错误码：`20022` 知识库不存在 / `20080` 文件夹不存在 / `20081` 文件夹名为空 /
 *          `20082` 文件夹重名 / `20084` 系统文件夹不允许删除 / `20085` 路径非法 /
 *          `20086` 移动失败
 */

import { get, post, unwrapEnvelope, unwrapEnvelopeWithMeta, type EnvelopeMeta } from '@/utils/request'
import type {
  FolderDeleteRequest,
  FolderDeleteResultVO,
  FolderFileItemVO,
  FolderFileListRequest,
  FolderMoveRequest,
  FolderMoveResultVO,
  FolderRenameRequest,
  FolderRenameResultVO,
  FolderTreeVO,
} from '@/types/knowledgeExt'

/* ==================================================================
 * 路径常量
 * ================================================================== */

export const FOLDER_API = {
  /** 知识库文件夹树（GET，query 带 kbId） */
  tree: '/customer-service/folder/tree',
  /** 移动文件到文件夹 */
  move: '/customer-service/folder/move',
  /** 重命名文件夹（可选 newPath 换父目录） */
  rename: '/customer-service/folder/rename',
  /** 文件夹里的文件列表（页码分页） */
  fileList: '/customer-service/folder/file/list',
  /** 删除文件夹（文件挪回根目录，不删文件） */
  remove: '/customer-service/folder/delete',
} as const

/* ==================================================================
 * 接口
 * ================================================================== */

/** 知识库文件夹树 */
export async function getFolderTree(kbId: number): Promise<FolderTreeVO> {
  const res = await get<unknown>(FOLDER_API.tree, { params: { kbId } })
  return unwrapEnvelope<FolderTreeVO>(res)
}

/**
 * 移动文件到文件夹。
 *
 * ⚠️ `targetPath` 传 `""` = 移回根目录；`ids` 单批 ≤ 200。
 */
export async function moveFilesToFolder(params: FolderMoveRequest): Promise<FolderMoveResultVO> {
  const res = await post<unknown>(FOLDER_API.move, params)
  return unwrapEnvelope<FolderMoveResultVO>(res)
}

/**
 * 重命名文件夹。
 *
 * ⚠️ 只带 `path` + `newName` = 原地改末段；
 *    带 `newPath` = `newPath` 是**完整新路径**，`newName` 被忽略（实测口径）。
 */
export async function renameFolder(params: FolderRenameRequest): Promise<FolderRenameResultVO> {
  const res = await post<unknown>(FOLDER_API.rename, params)
  return unwrapEnvelope<FolderRenameResultVO>(res)
}

/**
 * 文件夹里的文件列表（页码分页）。
 *
 * ⚠️ 分页字段在**信封顶层**（`total` / `size` / `current` / `pages`）。
 * ⚠️ 行类型是 `FolderFileItemVO`，**不是** `MdFileVO` —— 字段不一样，别混用。
 */
export async function getFolderFileList(
  params: FolderFileListRequest,
): Promise<EnvelopeMeta<FolderFileItemVO[]>> {
  const res = await post<unknown>(FOLDER_API.fileList, params)
  return unwrapEnvelopeWithMeta<FolderFileItemVO[]>(res)
}

/**
 * 删除文件夹。
 *
 * ⚠️ **不删文件** —— 该文件夹（含子树）里的文件**全部挪到根目录**，
 *    返回的 `movedToRoot` 就是被挪走的文件数。根目录删不了 → `20084`。
 */
export async function deleteFolder(params: FolderDeleteRequest): Promise<FolderDeleteResultVO> {
  const res = await post<unknown>(FOLDER_API.remove, params)
  return unwrapEnvelope<FolderDeleteResultVO>(res)
}
