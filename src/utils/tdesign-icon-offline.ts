/**
 * TDesign 图标离线化 —— 阻断对腾讯 CDN 的请求，同时保证图标真的有内容。
 * ---------------------------------------------------------------
 * 背景：
 *   `tdesign-icons-vue-next` 的 Icon 组件在 `onMounted` 时会调用
 *   `checkScriptAndLoad(url, 't-svg-js-stylesheet--unique-class')`，
 *   往 document.body 注入指向
 *   `https://tdesign.gtimg.com/icon/<ver>/fonts/index.js` 的 <script>；
 *   IconFont 组件则用 `checkLinkAndLoad` 注入 `.../fonts/index.css`。
 *
 *   去重逻辑是按 **精确的 src/href 字符串** 匹配：
 *     document.querySelectorAll(`.${className}[src="${url}"]`)
 *
 *   两个必须同时处理的点：
 *   1. 不处理 → 无外网/内网环境请求失败，**全部图标不渲染**（静默空白，不报错，最难查）。
 *   2. 只「拦下来」而不提供替代 → 图标同样不渲染。
 *      所以拦 + 供，两件事必须成对。
 *
 * 处理方式（两步）：
 *   ① **占位桩**（本文件）：class 与 src/href 都和库将要用的完全一致，
 *      但用不可执行的 type / rel 让浏览器不去取。
 *      → 库的去重命中 → 库永远不自己追加节点 → **不发 CDN 请求、不重复注入 sprite**。
 *   ② **本地 sprite**：`index.html` 在 <head> 里**同步加载**
 *      `public/tdesign-icons/<ver>/fonts/index.js`，
 *      保证 Vue 挂载前 symbol 已进 DOM，`<use href="#t-icon-xxx">` 能解析。
 *
 * 版本说明：
 *   本地 sprite 的版本必须与「库硬编码请求的版本」一致，否则会注入两套 symbol，
 *   DOM 里出现重复 id，`<use>` 只会命中先到的那套（等于本地那份白下载）。
 *   当前 `tdesign-vue-next` 内嵌的 `tdesign-icons-vue-next@0.4.12` 硬编码
 *   `https://tdesign.gtimg.com/icon/0.4.6/fonts/index.js` → 本地放 0.4.6。
 *   升级依赖时按下面两步走：
 *     1) 改 `public/tdesign-icons/<新版本>/fonts/index.js` + `index.html` 里的路径
 *     2) 把 `LOCAL_SPRITE_VERSION` 与 `CDN_ICON_VERSIONS` 一起更新
 */

/** 本地 sprite 实际使用的版本（要与 index.html 里 <script src> 的路径一致） */
export const LOCAL_SPRITE_VERSION = '0.4.6'

/**
 * 需要被占位桩拦截的 CDN 版本号。
 *
 * 覆盖 0.4.0 ~ 0.4.20 是刻意的：桩只是几个不触网的惰性节点，成本极低，
 * 而「版本漂移导致库自己去请求 CDN」是要靠这个范围兜住的。
 * 拦截范围宽于实际请求版本没有副作用 —— 未命中的版本不会产生额外节点。
 */
export const CDN_ICON_VERSIONS = [
  '0.4.0', '0.4.1', '0.4.2', '0.4.3', '0.4.4', '0.4.5',
  '0.4.6', '0.4.7', '0.4.8', '0.4.9', '0.4.10', '0.4.11',
  '0.4.12', '0.4.13', '0.4.14', '0.4.15', '0.4.16', '0.4.17',
  '0.4.18', '0.4.19', '0.4.20',
]

/** 库注入 SVG sprite 用的 class（classPrefix 't' + '-svg-js-stylesheet--unique-class'） */
const SVG_SCRIPT_CLASS = 't-svg-js-stylesheet--unique-class'
/** 库注入 iconfont 样式表用的 class */
const ICONFONT_LINK_CLASS = 't-iconfont-stylesheet--unique-class'

const BLOCKED_SCRIPT_URLS = CDN_ICON_VERSIONS.map(
  (version) => `https://tdesign.gtimg.com/icon/${version}/fonts/index.js`,
)

const BLOCKED_LINK_URLS = CDN_ICON_VERSIONS.map(
  (version) => `https://tdesign.gtimg.com/icon/${version}/fonts/index.css`,
)

let installed = false

/**
 * 安装占位桩。必须在 Vue 挂载之前调用（见 src/main.ts）。
 *
 * 幂等：重复调用直接返回。
 */
export function installTDesignIconOfflineGuard(): void {
  if (installed || typeof document === 'undefined') return
  installed = true

  const body = document.body
  if (!body) {
    document.addEventListener(
      'DOMContentLoaded',
      () => {
        installed = false
        installTDesignIconOfflineGuard()
      },
      { once: true },
    )
    return
  }

  BLOCKED_SCRIPT_URLS.forEach((src) => {
    // 命中库的精确去重选择器 → 库不会再追加自己的节点
    if (document.querySelector(`script.${SVG_SCRIPT_CLASS}[src="${src}"]`)) return
    const stub = document.createElement('script')
    stub.setAttribute('class', SVG_SCRIPT_CLASS)
    stub.setAttribute('src', src)
    // 非 JS MIME 类型 → 浏览器按「数据块」处理：不 fetch、不执行
    stub.setAttribute('type', 'text/no-load')
    stub.setAttribute('data-smartqa-blocked-cdn', 'tdesign-icons')
    body.appendChild(stub)
  })

  BLOCKED_LINK_URLS.forEach((href) => {
    if (document.querySelector(`link.${ICONFONT_LINK_CLASS}[href="${href}"]`)) return
    const stub = document.createElement('link')
    stub.setAttribute('class', ICONFONT_LINK_CLASS)
    stub.setAttribute('href', href)
    // 非标准 rel → 浏览器不会当样式表请求
    stub.setAttribute('rel', 'preload-blocked')
    stub.setAttribute('data-smartqa-blocked-cdn', 'tdesign-icons')
    document.head.appendChild(stub)
  })
}
