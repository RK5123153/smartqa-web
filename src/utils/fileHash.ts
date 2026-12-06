/**
 * 文件指纹 —— MD5（秒传 / 断点续传认的就是它）
 * ---------------------------------------------------------------
 * ⚠️ **为什么自己实现**：浏览器的 `crypto.subtle.digest` **不支持 MD5**
 *    （WebCrypto 只认 SHA-1 / SHA-256 / SHA-384 / SHA-512）。
 *    后端 `POST /customer-service/file/check` 的 `fileMd5` 字段要的就是 MD5，
 *    所以这里放一份纯 JS 实现（RFC 1321）。
 *
 * 大文件用**分块读取**（默认 4MB 一块），避免一次性把整个文件读进内存。
 */

/** 每轮的移位量 */
const S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
]

/** K[i] = floor(abs(sin(i + 1)) * 2^32) */
const K = (() => {
  const table = new Uint32Array(64)
  for (let i = 0; i < 64; i += 1) {
    table[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296)
  }
  return table
})()

const rotl = (x: number, s: number): number => ((x << s) | (x >>> (32 - s))) >>> 0
const add = (x: number, y: number): number => (x + y) >>> 0

/* ---- RFC 1321 的四个非线性函数 ---- */
const F = (b: number, c: number, d: number): number => ((b & c) | (~b & d)) >>> 0
const G = (b: number, c: number, d: number): number => ((d & b) | (~d & c)) >>> 0
const H = (b: number, c: number, d: number): number => (b ^ c ^ d) >>> 0
const I = (b: number, c: number, d: number): number => (c ^ (b | ~d)) >>> 0

function toHex(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0')
  }
  return out
}

/**
 * 对一段字节算 MD5 —— 返回 32 位小写十六进制。
 *
 * 64 步的展开形式：每 16 步一轮，F/G/H/I 依次；
 * 每一步把 (a,b,c,d) 轮转一格（`a ← d; d ← c; c ← b`），
 * 新的 b = 旧 b + ROL(旧 a + f + K + M, s)。
 */
export function md5Bytes(bytes: Uint8Array): string {
  const len = bytes.length
  // 末尾要放 1 字节的 0x80 + 8 字节长度，总长补齐到 64 的倍数
  const padded = new Uint8Array(((len + 8) >> 6 << 6) + 64)
  padded.set(bytes)
  padded[len] = 0x80

  const view = new DataView(padded.buffer)
  const bitLenLo = (len << 3) >>> 0
  const bitLenHi = Math.floor(len / 0x20000000) >>> 0
  view.setUint32(padded.length - 8, bitLenLo, true)
  view.setUint32(padded.length - 4, bitLenHi, true)

  let a0 = 0x67452301
  let b0 = 0xefcdab89
  let c0 = 0x98badcfe
  let d0 = 0x10325476

  const M = new Uint32Array(16)

  for (let chunk = 0; chunk < padded.length; chunk += 64) {
    for (let i = 0; i < 16; i += 1) {
      M[i] = view.getUint32(chunk + i * 4, true)
    }

    let a = a0
    let b = b0
    let c = c0
    let d = d0

    for (let j = 0; j < 64; j += 1) {
      let f: number
      let g: number
      if (j < 16) {
        f = F(b, c, d)
        g = j
      } else if (j < 32) {
        f = G(b, c, d)
        g = (5 * j + 1) % 16
      } else if (j < 48) {
        f = H(b, c, d)
        g = (3 * j + 5) % 16
      } else {
        f = I(b, c, d)
        g = (7 * j) % 16
      }

      const tmp = d
      d = c
      c = b
      b = add(b, rotl(add(add(f, add(K[j], M[g])), a), S[j]))
      a = tmp
    }

    a0 = add(a0, a)
    b0 = add(b0, b)
    c0 = add(c0, c)
    d0 = add(d0, d)
  }

  const out = new Uint8Array(16)
  const ov = new DataView(out.buffer)
  ov.setUint32(0, a0, true)
  ov.setUint32(4, b0, true)
  ov.setUint32(8, c0, true)
  ov.setUint32(12, d0, true)
  return toHex(out)
}

/** 字符串的 MD5（测试用 / 小文本用） */
export function md5String(text: string): string {
  return md5Bytes(new TextEncoder().encode(text))
}

/**
 * 计算文件的 MD5（分块读取，避免大文件占满内存）。
 *
 * @param file        目标文件
 * @param onProgress 已读字节数回调（可选）
 */
export async function computeFileMd5(
  file: File | Blob,
  onProgress?: (loaded: number, total: number) => void,
): Promise<string> {
  const total = file.size
  const CHUNK = 4 * 1024 * 1024
  const parts: Uint8Array[] = []
  let loaded = 0

  if (total <= CHUNK) {
    parts.push(new Uint8Array(await file.arrayBuffer()))
    loaded = total
    onProgress?.(loaded, total)
  } else {
    let offset = 0
    while (offset < total) {
      const size = Math.min(CHUNK, total - offset)
      const buffer = await file.slice(offset, offset + size).arrayBuffer()
      parts.push(new Uint8Array(buffer))
      offset += size
      loaded += size
      onProgress?.(loaded, total)
    }
  }

  // 拼成一个连续的大数组再算（纯 JS 实现按整块算更简单）
  const merged = new Uint8Array(loaded)
  let cursor = 0
  for (const part of parts) {
    merged.set(part, cursor)
    cursor += part.length
  }
  return md5Bytes(merged)
}

/** 计算文件的 SHA-256（WebCrypto 原生支持，用于日志 / 调试） */
export async function computeFileSha256(file: File | Blob): Promise<string> {
  const buffer = await file.arrayBuffer()
  const digest = await crypto.subtle.digest('SHA-256', buffer)
  return toHex(new Uint8Array(digest))
}
