/**
 * Markdown 消毒配置（DOMPurify）
 * ---------------------------------------------------------------
 * 照抄 WeKnora `src/utils/markdownDomPurify.ts`，去掉本项目用不到的
 * 「protected-resource-card / sandbox artifact」那几处属性。
 *
 * ⚠️ 为什么单独一个文件：DOMPurify 的配置是**全局状态**（hooks 挂在实例上），
 *   聊天页和文档预览页共用一份配置，改一处两处都生效 —— 不要各处各写一份。
 */

import DOMPurify from 'dompurify'

export const domPurifyForbidTags = ['script', 'style', 'object', 'embed', 'form', 'input'] as const
export const domPurifyForbidAttr = [
  'onerror',
  'onload',
  'onclick',
  'onmouseover',
  'onfocus',
  'onblur',
] as const

/**
 * 允许的 URI scheme。
 *
 * - http/https/mailto/tel …：正常链接
 * - `data:image/`：内联图片（base64）
 * - `resource|storage|local|minio|cos|tos|s3|oss|ks3|obs:`：后端对象存储的内部地址
 * - 最后一条兜底：不含 `:` 的相对路径
 */
export const domPurifyAllowedUriRegexp =
  /^(?:(?:(?:f|ht)tps?|mailto|tel|callto|cid|xmpp|blob):|data:image\/|(?:resource|storage|local|minio|cos|tos|s3|oss|ks3|obs):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i

/** DOMPurify 安全选项（FORBID_* / URI scheme / DOM 标志） */
export const domPurifySecurityOptions = {
  ALLOWED_URI_REGEXP: domPurifyAllowedUriRegexp,
  FORBID_TAGS: [...domPurifyForbidTags],
  FORBID_ATTR: [...domPurifyForbidAttr],
  KEEP_CONTENT: true,
  RETURN_DOM: false,
  RETURN_DOM_FRAGMENT: false,
  RETURN_DOM_IMPORT: false,
  SANITIZE_DOM: true,
  SANITIZE_NAMED_PROPS: true,
  WHOLE_DOCUMENT: false,
} as const

/** 共享 hooks：剥脚本 / 事件属性；外链加 noopener；图片补 alt */
export const domPurifySecurityHooks = {
  beforeSanitizeElements: (currentNode: Node) => {
    if (!('tagName' in currentNode) || !('hasAttribute' in currentNode)) return
    const element = currentNode as Element
    if (element.tagName === 'SCRIPT') {
      element.remove()
      return
    }
    domPurifyForbidAttr.forEach((attr) => {
      if (element.hasAttribute(attr)) {
        element.removeAttribute(attr)
      }
    })
    // target 只在 afterSanitizeElements 里由我们自己补上，
    // 绝不能保留作者写的 target（SVG <a>、<area>、非 http href 会跳过那个 hook）
    if (element.hasAttribute('target')) {
      element.removeAttribute('target')
    }
  },
  afterSanitizeElements: (currentNode: Node) => {
    if (!('tagName' in currentNode) || !('getAttribute' in currentNode)) return
    const element = currentNode as Element
    if (element.tagName === 'A') {
      const href = element.getAttribute('href')
      if (href && href.startsWith('http')) {
        element.setAttribute('rel', 'noopener noreferrer')
        element.setAttribute('target', '_blank')
      }
    }
    if (element.tagName === 'IMG' && !element.getAttribute('alt')) {
      element.setAttribute('alt', '')
    }
  },
}

/** 聊天 Markdown 专用 hooks：所有链接都新窗口打开，绝不替换当前会话页 */
export const markdownDomPurifySecurityHooks = {
  ...domPurifySecurityHooks,
  afterSanitizeElements: (currentNode: Node) => {
    domPurifySecurityHooks.afterSanitizeElements(currentNode)
    if (!('tagName' in currentNode) || !('getAttribute' in currentNode)) return
    const element = currentNode as Element
    if (element.tagName === 'A' && element.getAttribute('href')) {
      element.setAttribute('rel', 'noopener noreferrer')
      element.setAttribute('target', '_blank')
    }
  },
}

/** 聊天 / 文档预览共用（KaTeX + SVG） */
export const markdownDomPurifyConfig = {
  ALLOWED_TAGS: [
    'p', 'br', 'strong', 'em', 'u', 'code', 'pre', 'ul', 'ol', 'li', 'blockquote',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'a', 'span', 'table', 'thead', 'tbody',
    'tr', 'th', 'td', 'img', 'figure', 'figcaption', 'div',
    'svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polygon',
    'polyline', 'text', 'tspan', 'defs', 'marker', 'filter', 'use',
    'clippath', 'lineargradient', 'radialgradient', 'stop', 'pattern',
    'image', 'foreignobject', 'desc', 'title', 'switch', 'symbol', 'mask',
    'math', 'annotation', 'semantics', 'mo', 'mi', 'mn', 'msup', 'mrow', 'mfrac', 'msqrt', 'mroot', 'mstyle',
    'button',
  ],
  ALLOWED_ATTR: [
    'href', 'title', 'target', 'rel', 'data-tooltip', 'data-url', 'data-kb-id',
    'data-chunk-id', 'data-doc', 'data-slug', 'class', 'role', 'tabindex', 'src', 'alt',
    'data-protected-src', 'data-img-loading', 'download',
    'width', 'height', 'style', 'id', 'type', 'aria-label', 'data-mermaid', 'disabled',
    'd', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
    'stroke-dasharray', 'stroke-dashoffset', 'stroke-miterlimit', 'stroke-opacity',
    'fill-opacity', 'opacity', 'transform', 'viewbox', 'preserveaspectratio',
    'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'rx', 'ry', 'r',
    'dx', 'dy', 'text-anchor', 'dominant-baseline', 'font-family', 'font-size',
    'font-weight', 'font-style', 'letter-spacing', 'word-spacing',
    'marker-start', 'marker-mid', 'marker-end', 'markerunits', 'markerwidth',
    'markerheight', 'refx', 'refy', 'orient', 'points', 'offset',
    'gradientunits', 'gradienttransform', 'spreadmethod', 'stop-color', 'stop-opacity',
    'patternunits', 'patterntransform', 'clippathunits', 'maskunits',
    'filterunits', 'primitiveunits', 'xmlns', 'xmlns:xlink', 'xlink:href',
    'version', 'baseprofile', 'enable-background', 'overflow', 'visibility',
    'display', 'pointer-events', 'cursor', 'data-emit', 'direction',
    'mathvariant', 'encoding', 'aria-hidden',
  ],
  USE_PROFILES: { html: true, svg: true, mathMl: true },
  // USE_PROFILES 会整体替换 ALLOWED_ATTR，而 html profile 默认不含 target，
  // 导致 afterSanitizeElements hook 加上的 target="_blank" 在随后的
  // _sanitizeAttributes 中被剥离。用 ADD_ATTR 在 profile 之上追加该属性。
  ADD_ATTR: ['target'],
  ...domPurifySecurityOptions,
}

/** DOMPurify 实例（已挂上 hooks，全局共用） */
export const markdownPurifier = DOMPurify

/**
 * 消毒 Markdown 渲染出来的 HTML。
 *
 * @param html 渲染后的 HTML
 * @param config 可选：覆盖默认配置
 */
export function sanitizeMarkdownHtml(
  html: string,
  config: Partial<typeof markdownDomPurifyConfig> = {},
): string {
  if (!html) return ''
  const merged = { ...markdownDomPurifyConfig, ...config }
  return DOMPurify.sanitize(html, merged as never) as unknown as string
}

/** 装上共享 hooks（只需调一次；重复调用是幂等的） */
let hooksInstalled = false
export function installMarkdownPurifyHooks(): void {
  if (hooksInstalled) return
  DOMPurify.addHook('beforeSanitizeElements', markdownDomPurifySecurityHooks.beforeSanitizeElements)
  DOMPurify.addHook('afterSanitizeElements', markdownDomPurifySecurityHooks.afterSanitizeElements)
  hooksInstalled = true
}

export default DOMPurify
