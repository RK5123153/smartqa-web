/**
 * highlight.js 精简注册
 * ---------------------------------------------------------------
 * 只注册常用十几种语言 —— 全量注册有 190+ 种语言，每种几十 KB，
 * 打进主包会让首屏多几百 KB。
 *
 * 用法：
 *   import { highlightCode } from '@/utils/highlight'
 *   const html = highlightCode('const a = 1', 'javascript')
 *
 * 未注册的语言会回退到「自动探测」；探测不出来就原样输出（不报错）。
 */

import hljs from 'highlight.js/lib/core'

import bash from 'highlight.js/lib/languages/bash'
import c from 'highlight.js/lib/languages/c'
import cpp from 'highlight.js/lib/languages/cpp'
import csharp from 'highlight.js/lib/languages/csharp'
import css from 'highlight.js/lib/languages/css'
import diff from 'highlight.js/lib/languages/diff'
import go from 'highlight.js/lib/languages/go'
import ini from 'highlight.js/lib/languages/ini'
import java from 'highlight.js/lib/languages/java'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import less from 'highlight.js/lib/languages/less'
import markdown from 'highlight.js/lib/languages/markdown'
import php from 'highlight.js/lib/languages/php'
import plaintext from 'highlight.js/lib/languages/plaintext'
import python from 'highlight.js/lib/languages/python'
import ruby from 'highlight.js/lib/languages/ruby'
import rust from 'highlight.js/lib/languages/rust'
import scss from 'highlight.js/lib/languages/scss'
import shell from 'highlight.js/lib/languages/shell'
import sql from 'highlight.js/lib/languages/sql'
import typescript from 'highlight.js/lib/languages/typescript'
import xml from 'highlight.js/lib/languages/xml'
import yaml from 'highlight.js/lib/languages/yaml'

/** 注册的语言表 —— 名字用小写的通用别名 */
const LANGUAGES: Record<string, Parameters<typeof hljs.registerLanguage>[1]> = {
  bash,
  c,
  cpp,
  csharp,
  css,
  diff,
  go,
  ini,
  java,
  javascript,
  json,
  less,
  markdown,
  php,
  plaintext,
  python,
  ruby,
  rust,
  scss,
  shell,
  sql,
  typescript,
  xml,
  yaml,
}

/** 别名 → 注册名（marked 解析出来的语言名五花八门，统一映射一下） */
const ALIASES: Record<string, string> = {
  js: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  py: 'python',
  rb: 'ruby',
  sh: 'shell',
  zsh: 'shell',
  html: 'xml',
  'c++': 'cpp',
  'c#': 'csharp',
  cs: 'csharp',
  htm: 'xml',
  svg: 'xml',
  yml: 'yaml',
  md: 'markdown',
  txt: 'plaintext',
  text: 'plaintext',
  golang: 'go',
  kt: 'java',
  objc: 'c',
}

let registered = false

/** 注册全部语言（幂等） */
export function registerHighlightLanguages(): void {
  if (registered) return
  Object.entries(LANGUAGES).forEach(([name, definition]) => {
    hljs.registerLanguage(name, definition)
  })
  registered = true
}

/** 把语言名归一化（别名 → 注册名；没注册过返回 null） */
export function normalizeLanguage(language?: string | null): string | null {
  if (!language) return null
  const key = language.trim().toLowerCase()
  if (!key) return null
  if (LANGUAGES[key]) return key
  const alias = ALIASES[key]
  if (alias && LANGUAGES[alias]) return alias
  // marked 的 language-* class 名（lang-xxx）有时会带后缀
  const bare = key.replace(/^language-/, '').replace(/^lang-/, '')
  if (LANGUAGES[bare]) return bare
  const alias2 = ALIASES[bare]
  if (alias2 && LANGUAGES[alias2]) return alias2
  return null
}

/**
 * 高亮一段代码，返回带 `hljs` class 的 HTML。
 *
 * ⚠️ 返回的 HTML 仍然要过 DOMPurify（`sanitizeMarkdownHtml`）——
 *    highlight.js 会把语言名写进 class，必须确认它在白名单里。
 */
export function highlightCode(code: string, language?: string | null): string {
  if (!code) return ''
  registerHighlightLanguages()

  const normalized = normalizeLanguage(language)
  try {
    if (normalized) {
      return hljs.highlight(code, { language: normalized, ignoreIllegals: true }).value
    }
    // 没指定语言 → 自动探测（探测不出来就当纯文本）
    const result = hljs.highlightAuto(code)
    return result.value
  } catch {
    // 高亮失败（语法太怪）→ 原样返回，绝不让渲染整个消息失败
    return code
  }
}

/** 取 highlight.js 的 class 名（配合 CSS 用） */
export const HIGHLIGHT_CLASS_PREFIX = 'hljs'

export { hljs }
export default hljs
