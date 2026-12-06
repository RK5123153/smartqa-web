import type { ObjectDirective } from 'vue'

function imageIdentity(img: HTMLImageElement): string {
  return (img.getAttribute('data-protected-src') || img.currentSrc || img.src || '').trim()
}

function canMorph(current: Node, next: Node): boolean {
  if (current.nodeType !== next.nodeType) return false
  if (current.nodeType !== Node.ELEMENT_NODE) return true
  return (current as Element).tagName === (next as Element).tagName
}

function syncAttributes(current: Element, next: Element, preserved: Set<string> = new Set()): void {
  Array.from(current.attributes).forEach(({ name }) => {
    if (!preserved.has(name) && !next.hasAttribute(name)) current.removeAttribute(name)
  })
  Array.from(next.attributes).forEach(({ name, value }) => {
    if (!preserved.has(name) && current.getAttribute(name) !== value) {
      current.setAttribute(name, value)
    }
  })
}

function morphImage(current: HTMLImageElement, next: HTMLImageElement): void {
  const sameProtectedSource = Boolean(
    current.getAttribute('data-protected-src') &&
      current.getAttribute('data-protected-src') === next.getAttribute('data-protected-src'),
  )
  const sameIdentity = imageIdentity(current) === imageIdentity(next)
  const sameProtectedAlt = Boolean(
    current.getAttribute('data-protected-src') &&
      next.getAttribute('data-protected-src') &&
      current.alt &&
      current.alt === next.alt,
  )
  const keepDecodedImage =
    current.complete &&
    current.naturalWidth > 1 &&
    (sameProtectedSource || sameIdentity || sameProtectedAlt)

  if (sameProtectedSource && current.hasAttribute('data-protected-hidden')) {
    syncAttributes(current, next, new Set(['style', 'data-protected-hidden']))
    return
  }

  if (keepDecodedImage) {
    // 不把占位 src 覆盖到浏览器已解码的图片上，也不断开这个 DOM 节点，
    // 否则 Chromium 会在每一帧流式更新时丢掉已绘制的图片图层。
    syncAttributes(
      current,
      next,
      new Set(['src', 'data-protected-src', 'data-img-loading', 'data-auth-hydrated']),
    )
    return
  }

  syncAttributes(current, next)
}

function isMermaidCanvas(el: Element): boolean {
  return (
    el.classList.contains('chat-mermaid-block__canvas') ||
    (el.tagName === 'PRE' && el.classList.contains('mermaid'))
  )
}

function mermaidCanvasHasSvg(el: Element): boolean {
  return !!el.querySelector('svg')
}

function morphMermaidCanvas(current: Element, next: Element): void {
  // marked 输出的 HTML 里仍是 mermaid 源码；已渲染的图不能在流式刷新时闪回代码块。
  if (mermaidCanvasHasSvg(current) && !mermaidCanvasHasSvg(next)) {
    syncAttributes(current, next, new Set(['data-mermaid']))
    return
  }
  syncAttributes(current, next)
  morphChildren(current, next)
}

function morphNode(current: Node, next: Node): void {
  if (current.nodeType === Node.TEXT_NODE || current.nodeType === Node.COMMENT_NODE) {
    if (current.nodeValue !== next.nodeValue) current.nodeValue = next.nodeValue
    return
  }

  const currentElement = current as Element
  const nextElement = next as Element
  if (currentElement instanceof HTMLImageElement && nextElement instanceof HTMLImageElement) {
    morphImage(currentElement, nextElement)
    return
  }
  if (isMermaidCanvas(currentElement) && isMermaidCanvas(nextElement)) {
    morphMermaidCanvas(currentElement, nextElement)
    return
  }

  const currentImage = currentElement.firstElementChild
  const nextImage = nextElement.firstElementChild
  const keepHiddenParagraph =
    currentElement.tagName === 'P' &&
    currentElement.hasAttribute('data-protected-hidden') &&
    nextElement.children.length === 1 &&
    !nextElement.textContent?.trim() &&
    nextImage?.tagName === 'IMG' &&
    Boolean(currentImage?.getAttribute('data-protected-src')) &&
    currentImage?.getAttribute('data-protected-src') === nextImage?.getAttribute('data-protected-src')
  syncAttributes(
    currentElement,
    nextElement,
    keepHiddenParagraph ? new Set(['style', 'data-protected-hidden']) : undefined,
  )
  morphChildren(currentElement, nextElement)
}

function morphChildren(currentParent: ParentNode, nextParent: ParentNode): void {
  const desiredChildren = Array.from(nextParent.childNodes)
  let current = currentParent.firstChild

  for (const desired of desiredChildren) {
    if (current && canMorph(current, desired)) {
      const following = current.nextSibling
      morphNode(current, desired)
      current = following
      continue
    }

    // 只插入新增/不匹配的子树；已存在的匹配祖先与其中的图片始终保持在文档中。
    currentParent.insertBefore(desired.cloneNode(true), current)
  }

  while (current) {
    const following = current.nextSibling
    currentParent.removeChild(current)
    current = following
  }
}

/**
 * 就地修补已消毒的流式 HTML。
 *
 * 直接替换 innerHTML —— 或把已解码图片搬进游离模板 —— 会让 Chromium 在每一帧
 * 流式输出时短暂丢掉图片的绘制图层。该指令只修补文本与周边标记，不摘掉已
 * 匹配的已加载 <img> 节点。
 */
export const vStableHtml: ObjectDirective<HTMLElement, string> = {
  beforeMount(el, binding) {
    el.innerHTML = binding.value || ''
  },
  updated(el, binding) {
    const html = binding.value || ''
    if (html === binding.oldValue) return
    const template = document.createElement('template')
    template.innerHTML = html
    morphChildren(el, template.content)
  },
}
