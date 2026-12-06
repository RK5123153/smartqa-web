/**
 * 流式 Markdown 渲染管线
 * ---------------------------------------------------------------
 * 照抄 WeKnora `src/utils/chatMarkdownRenderer.ts` 的核心 —— 去掉了本项目用不到的
 * 引用标签（citationMarkdown）、实体链接（weknoraEntityLinks）、沙箱产物
 * （sandboxArtifactRefs）、mermaid 缓存（mermaidStreaming）、单波浪线扩展
 * （markedLiteralTilde）这几块。
 *
 * ⚠️ **流式防抖函数一个都不能少**。少了任何一个，流式过程中都会疯狂闪烁 / 跳版：
 *   - `stripTrailingStreamingHorizontalRule` —— 尾部 `---` 先被渲染成 `<hr>` 再消失
 *   - `stripTrailingStreamingListMarker`       —— 尾部孤立的 `-` 被当成 setext 下划线 → 上一行变成巨号标题
 *   - `closeDanglingStreamingEmphasis`        —— 悬空的 `**` 忽隐忽现 → 文字忽粗忽细
 *   - `replaceIncompleteImageWithPlaceholder` —— 半张图片语法先渲染成文字再消失
 *   - `normalizeFullwidthMarkdownImageParentheses` —— 模型把 `(` 写成 `（` 导致图片不渲染
 *   - `applyStreamingTailFade`                 —— 尾部渐隐的「正在生成」视觉
 */

import { Marked, Renderer, type Token, type Tokens } from 'marked'
import markedKatex from 'marked-katex-extension'
import { sanitizeMarkdownHtml } from '@/utils/markdownDomPurify'

/** 流式过程中未完成的图片，用骨架占位 */
export const STREAMING_IMAGE_PLACEHOLDER =
  '<span class="streaming-image-loading"><span class="streaming-image-loading__skeleton"></span></span>'

/** 尾部渐隐的默认长度（字符） */
export const STREAMING_TAIL_FADE_LENGTH = 24

export interface ImageRendererArgs {
  href: string
  title: string | null
  text: string
}

export interface ChatMarkdownRendererOptions {
  /** 自定义代码块渲染（不传则用默认） */
  codeRenderer?: Renderer['code']
  /** 自定义图片渲染 */
  imageRenderer?: (args: ImageRendererArgs) => string
  /** 非法图片 URL 的兜底 HTML */
  invalidImageHtml?: (href: string) => string
  /** 图片 URL 合法性判定 */
  isValidImageUrl?: (href: string) => boolean
}

export interface RenderChatMarkdownOptions {
  /** marked 的 renderer */
  renderer?: Renderer
  /** HTML 消毒（不传则用默认的 DOMPurify 配置） */
  sanitizeHtml?: (html: string) => string
  /** 内容还在增长，末尾可能是半个 Markdown */
  streaming?: boolean
}

/* ==================================================================
 * marked 实例
 * ================================================================== */

const chatMarked = new Marked(
  { breaks: true, gfm: true },
  markedKatex({ throwOnError: false, nonStandard: true }),
)

/** 让全局 marked 也支持 KaTeX（有些地方直接用 `marked()`） */
let globalMarkedConfigured = false
export function configureMarkedForChatMarkdown(): void {
  if (globalMarkedConfigured) return
  chatMarked.use(markedKatex({ throwOnError: false, nonStandard: true }))
  globalMarkedConfigured = true
}

/**
 * 把 LaTeX 的 `\[ \]` / `\( \)` 定界符统一成 `$ $`。
 *
 * 模型很爱写 `\[ ... \]`，但 marked-katex-extension 只认 `$`。
 */
export function preprocessMathDelimiters(rawText: string): string {
  if (!rawText || typeof rawText !== 'string') return ''
  return rawText
    .replace(/\\\[([\s\S]*?)\\\]/g, '$$$$$1$$$$')
    .replace(/\\\(([\\s\S]*?)\\\)/g, '$$$1$$')
}

/* ==================================================================
 * 流式防抖
 * ================================================================== */

/**
 * 隐藏尾部还没写完的 Markdown 水平线候选。
 *
 * 模型经常用 `---` 开一段表格分隔线或别的结构。在那一帧，marked 会把它渲染成
 * `<hr>`，等后面几个字符到了又撤掉 —— 视觉上是一条横线来回闪。
 * 真正写完的水平线照样渲染，因为这个守卫只在流式期间生效。
 */
export function stripTrailingStreamingHorizontalRule(content: string): string {
  if (!content) return content
  return content.replace(
    /(^|\n)[ \t]{0,3}(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/,
    '$1',
  )
}

/**
 * 隐藏尾部还没写完的列表 / 下划线标记。
 *
 * `1. **AAAAA**\n   - ` 这种：marked 会把孤零零的 `-` 当成 setext 下划线，
 * 把上一行渲染成巨大的 `<h2>`，等 bullet 内容到了又缩回去 —— 一次巨大的版面抖动。
 * `text\n1. ` 和裸的 `==` / `--` 同理。
 *
 * 只有「整行就是一个数字」的尾行也要藏（`…\n1` 可能是 `1.` 的前半截），
 * 但句中的数字（`值是 1`）不受影响。
 */
export function stripTrailingStreamingListMarker(text: string): string {
  if (!text) return text
  return text.replace(/(^|\n)[ \t]*(?:[-*+]|[-=]{2,}|\d{1,9}[.)]?)[ \t]*$/, '$1')
}

/**
 * 未完成图片的骨架占位。
 *
 * `![alt](htt` 这种半截图片语法，先渲染成普通文字再消失 → 闪一下。
 * 这里替换成骨架。
 */
export function replaceIncompleteImageWithPlaceholder(content: string): string {
  if (!content) return ''

  const lastImgStart = content.lastIndexOf('![')
  if (lastImgStart < 0) return content

  const tail = content.slice(lastImgStart)
  const hasImageOpen = tail.startsWith('![')
  const hasBracketClose = tail.includes(']')
  const hasParenOpen = tail.includes('(')
  const hasParenClose = tail.includes(')')

  if (!hasImageOpen) return content

  if (!hasBracketClose || (hasParenOpen && !hasParenClose)) {
    return content.slice(0, lastImgStart) + STREAMING_IMAGE_PLACEHOLDER
  }

  return content
}

const COMPLETE_MARKDOWN_CODE_RE = /(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`)/g
const IMAGE_URL_SCHEME = '(?:https?|resource|storage|local|minio|s3|cos|tos|oss|obs|ks3)'
const FULLWIDTH_IMAGE_OPEN_RE = new RegExp(`(!\\[[^\\]\\n]*\\])（(?=${IMAGE_URL_SCHEME}://)`, 'gi')
const FULLWIDTH_IMAGE_CLOSE_RE = new RegExp(
  `(!\\[[^\\]\\n]*\\]\\(${IMAGE_URL_SCHEME}://[^）\\n]*?)）`,
  'gi',
)

/**
 * 修模型把图片的括号写成全角的情况：`![alt]（resource://…）` → `![alt](resource://…)`。
 *
 * 只处理支持的图片 URL scheme，且跳过代码块 —— 中文标点和 Markdown 示例不受影响。
 */
export function normalizeFullwidthMarkdownImageParentheses(content: string): string {
  if (!content || (!content.includes('（') && !content.includes('）'))) return content

  const parts = content.split(COMPLETE_MARKDOWN_CODE_RE)
  for (let i = 0; i < parts.length; i += 2) {
    parts[i] = parts[i]
      .replace(FULLWIDTH_IMAGE_OPEN_RE, '$1(')
      .replace(FULLWIDTH_IMAGE_CLOSE_RE, '$1)')
  }
  return parts.join('')
}

/**
 * 找到「只有最后一段还在增长」的块级 token。
 *
 * 让 marked 自己下降到引用 / 列表项里，判断尾巴到底是正文、代码还是别的结构。
 */
function streamingTail(text: string): Token | undefined {
  let token = chatMarked.lexer(text).at(-1)
  while (token?.type === 'blockquote' || token?.type === 'list' || token?.type === 'list_item') {
    const child: Token | undefined =
      token.type === 'list'
        ? token.items.at(-1)
        : 'tokens' in token
          ? token.tokens?.at(-1)
          : undefined
    if (!child) break
    token = child
  }
  return token
}

/** 掩掉标记本身的字符（保留换行），用来数成对的强调符 */
function maskMatches(text: string, regex: RegExp): string {
  return text.replace(regex, (match) => match.replace(/[^\n]/g, '\u0000'))
}

/** 强调符出现奇数次 = 没配对 */
function isOdd(text: string, marker: RegExp): boolean {
  const matches = text.match(marker)
  return matches ? matches.length % 2 === 1 : false
}

/**
 * 把悬空的行内标记稳住（流式期间）。
 *
 * 两种中途产物：
 *
 *  - 标记后面**什么都没有**（`… 实验**\n5. *`，或光秃秃的尾部 `**`）：
 *    含义不明 —— 可能是开粗体、开斜体，也可能是下一个 `**` 的开头。
 *    渲染出来会看到字面的 `*` / `~`，下一帧又消失 —— 藏起来。
 *  - 标记后面**有内容但没有收尾**（`**平台地址：…`）：
 *    是真的开了强调。补上收尾符，让 marked 从第一帧就渲染成强调，
 *    而不是先显示裸 `**` 再「啪」地变粗（流式粗体列表 / 标题的跳动就是这么来的）。
 *
 * 行内代码 / 围栏代码里的 `*` / 反引号不是强调，先掩掉。
 */
export function closeDanglingStreamingEmphasis(text: string): string {
  if (!text || !/[*~`]/.test(text)) return text

  const tail = streamingTail(text)
  if (!tail || tail.type === 'code' || tail.type === 'html') return text
  if (tail.type === 'table' && /\|\s*$/.test(text)) return text

  const inline: Token[] | undefined =
    tail.type === 'table'
      ? (tail.rows.at(-1) ?? tail.header).at(-1)?.tokens
      : 'tokens' in tail
        ? tail.tokens
        : undefined

  // 完成的行内 token 已经被 marked 配过对了。只数还在散文里的标记。
  if (!inline && tail.type !== 'list_item') return text

  let masked: string = inline?.length
    ? inline
        .map((token: Token) =>
          token.type === 'text' ? token.raw : token.raw.replace(/[^\n]/g, '\u0000'),
        )
        .join('')
    : tail.raw
  if (text.endsWith('\n') && !masked.endsWith('\n')) masked += '\n'

  // 保留反引号宽度 —— 行内代码的收尾不能被当成强调收尾
  const open = masked.match(/`+/)
  if (open && !masked.slice(open.index! + open[0].length).trim()) return text
  const inlineCloser = open?.[0] ?? ''
  if (open) {
    masked = masked.slice(0, open.index) + masked.slice(open.index).replace(/[^\n]/g, '\u0000')
  }

  // 丢掉「后面什么都没有」的尾部标记run：含义不明，还没到能渲染的时候
  let working = text
  if (!inlineCloser) {
    const trailing = masked.match(/[*~]+[ \t]*$/)
    if (trailing) {
      working = text.slice(0, text.length - trailing[0].length)
      masked = masked.slice(0, masked.length - trailing[0].length)
    }
  }

  // 行首的列表符号是结构，不是强调
  masked = masked.replace(/^(\s*)([*+-])(\s)/gm, (_m, p1, _p2, p3) => `${p1}\u0000${p3}`)

  const needStrike = isOdd(masked, /~~/g)
  const withoutBold = maskMatches(masked, /\*\*/g)
  const needBold = isOdd(masked, /\*\*/g)
  const needItalic = isOdd(withoutBold, /\*/g)

  let closers = inlineCloser
  if (needItalic) closers += '*'
  if (needBold) closers += '**'
  if (needStrike) closers += '~~'

  if (!closers) return working

  // 收尾强调符前面不能是空白（CommonMark 的 flanking 规则）——
  // 否则停在空格上的那一帧会渲染成非粗体，文字粗细反复闪。
  const trailingWs = working.match(/\s+$/)
  if (!trailingWs) return working + closers
  const cut = working.length - trailingWs[0].length
  return working.slice(0, cut) + closers + working.slice(cut)
}

/* ==================================================================
 * HTML 后处理
 * ================================================================== */

/** 给表格套一层容器（横向滚动 + 样式） */
export function wrapChatMarkdownTables(html: string): string {
  if (!html || !html.includes('<table')) return html
  return html.replace(
    /<table\b[\s\S]*?<\/table>/gi,
    (tableHtml) => `<div class="chat-markdown-table">${tableHtml}</div>`,
  )
}

const STANDALONE_STRONG_PARAGRAPH_RE =
  /<p>\s*<strong>((?:(?!<\/strong>)[\s\S])*?)<\/strong>\s*<\/p>/g

/**
 * 把「整段只有一段加粗」的段落标记成小标题样式。
 *
 * 有些模型不写真正的标题，而是写 `**小节标题：**`。
 *
 * ⚠️ 这里用正则整段匹配，而不是 CSS 的 `p:has(> strong:only-child)` ——
 *    CSS `:only-child` 不看文本节点，一个正常段落里只要**暂时**只有一段
 *    完成的 `**加粗**`（周围还有大段正文）就会命中，流式过程中会突然多出
 *    一大截上边距，又在第二段加粗完成时消失 —— 间距跳动。
 */
export function markStandaloneStrongParagraphs(html: string): string {
  if (!html || !html.includes('<strong>')) return html
  return html.replace(
    STANDALONE_STRONG_PARAGRAPH_RE,
    (match: string, inner: string, offset: number, full: string) => {
      // 列表项里的段落是列表正文，不是小标题 —— 标记它会加一大截边距，
      // 流式列表从紧凑变松散时整列跟着跳
      if (/<li>\s*$/.test(full.slice(0, offset))) return match
      return `<p class="md-strong-title"><strong>${inner}</strong></p>`
    },
  )
}

const TAIL_TEXT_RE = />([^<>]+)</g

/**
 * 尾部渐隐 —— 「正在生成」的视觉。
 *
 * 把最新流出来的正文包进 `stream-fade-tail` span，CSS 用 mask-image 让它的
 * 尾巴淡出（最新的字最淡，随着新内容到来逐渐变实）。
 *
 * ⚠️ 跑在**最终 HTML** 上：这样这个 span 不会被 Markdown 解析器 / 消毒器碰到；
 *   而且只包「最后一个有可见字符的文本run」。
 */
export function applyStreamingTailFade(html: string, tailLength = STREAMING_TAIL_FADE_LENGTH): string {
  if (!html) return html

  let lastMatch: RegExpExecArray | null = null
  let match: RegExpExecArray | null
  TAIL_TEXT_RE.lastIndex = 0
  while ((match = TAIL_TEXT_RE.exec(html)) !== null) {
    // 纯空白的 run（比如 marked 在 </li> 和 </ol> 之间塞的 \n）跳过，
    // 否则它会占掉「最后一个 run」的位置，渐隐就没了
    if (match[1].trim()) lastMatch = match
  }
  if (!lastMatch) return html

  const text = lastMatch[1]
  const textStart = lastMatch.index + 1
  const textEnd = textStart + text.length
  const chars = Array.from(text)
  const tailChars = chars.slice(Math.max(0, chars.length - tailLength))
  const tail = tailChars.join('')
  // 只包尾部 run，前面的空白留在 span 外面
  const tailTrimmed = tail.replace(/^\s+/, '')
  if (!tailTrimmed) return html
  const head = text.slice(0, text.length - tailTrimmed.length)
  const wrapped = `${head}<span class="stream-fade-tail">${tailTrimmed}</span>`
  return html.slice(0, textStart) + wrapped + html.slice(textEnd)
}

/* ==================================================================
 * 渲染入口
 * ================================================================== */

/** 创建带自定义图片 / 代码渲染的 renderer */
export function createChatMarkdownRenderer(options: ChatMarkdownRendererOptions = {}): Renderer {
  const renderer = new Renderer()

  if (options.imageRenderer) {
    renderer.image = ({ href, title, text }: Tokens.Image) => {
      const imageHref = href || ''
      if (!imageHref.trim()) return ''
      if (options.isValidImageUrl && !options.isValidImageUrl(imageHref)) {
        return options.invalidImageHtml?.(imageHref) ?? ''
      }
      return (
        options.imageRenderer?.({
          href: imageHref,
          title: title || null,
          text: text || '',
        }) ?? ''
      )
    }
  }

  if (options.codeRenderer) {
    renderer.code = options.codeRenderer
  }

  return renderer
}

/**
 * 渲染一段聊天 Markdown。
 *
 * @param rawMarkdown 原始 Markdown（流式时是不完整的）
 * @param options    渲染选项
 */
export function renderChatMarkdown(
  rawMarkdown: unknown,
  options: RenderChatMarkdownOptions = {},
): string {
  const rawText = typeof rawMarkdown === 'string' ? rawMarkdown : String(rawMarkdown || '')
  if (!rawText.trim()) return ''

  configureMarkedForChatMarkdown()

  const sanitizeHtml = options.sanitizeHtml ?? sanitizeMarkdownHtml

  // 1) 藏掉尾部没写完的块级标记（水平线 / 列表项）
  const streamingSafeText = options.streaming
    ? stripStreamingMarkerLines(rawText)
    : rawText

  // 2) 修全角括号 + 半截图片
  const normalizedImageMarkdown = normalizeFullwidthMarkdownImageParentheses(streamingSafeText)
  const imageSafe = replaceIncompleteImageWithPlaceholder(normalizedImageMarkdown)

  // 3) LaTeX 定界符归一
  const mathSafe = preprocessMathDelimiters(imageSafe)

  // 4) 稳住悬空的强调标记（补收尾 / 藏掉裸标记）
  //    跑两遍：补收尾符可能又露出一个裸的 `   - `（下一个 bullet 的开头）
  const balancedInline = options.streaming
    ? stripStreamingMarkerLines(closeDanglingStreamingEmphasis(mathSafe))
    : mathSafe

  // 5) 解析
  const html = chatMarked.parse(balancedInline, {
    ...(options.renderer ? { renderer: options.renderer } : {}),
    breaks: true,
    gfm: true,
    async: false,
  }) as string

  // 6) 后处理：表格包裹 → 整段加粗 → 消毒
  const tableWrappedHtml = wrapChatMarkdownTables(html)
  const strongTitleHtml = markStandaloneStrongParagraphs(tableWrappedHtml)
  const sanitized = sanitizeHtml(strongTitleHtml)

  // 7) 尾部渐隐（只在流式期间）
  return options.streaming ? applyStreamingTailFade(sanitized) : sanitized
}

/** 水平线 + 列表标记 一起处理 */
function stripStreamingMarkerLines(text: string): string {
  const stripped = stripTrailingStreamingListMarker(stripTrailingStreamingHorizontalRule(text))
  // 掩掉之后如果尾巴变成了代码块，说明那三行是围栏代码的一部分 —— 别动它
  return stripped !== text && streamingTail(text)?.type === 'code' ? text : stripped
}
