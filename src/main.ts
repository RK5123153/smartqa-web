import { createApp } from 'vue'
import { createPinia } from 'pinia'
import TDesign from 'tdesign-vue-next'

import App from './App.vue'
import router from './router'
import { initTheme } from './composables/useTheme'
import { vStableHtml } from './directives/stableHtml'
import { installTDesignIconOfflineGuard } from './utils/tdesign-icon-offline'

// 样式顺序：TDesign 基础样式 → 设计令牌 → 组件级覆盖，
// 保证 theme.css 的品牌色变量能压过组件库默认值。
import 'tdesign-vue-next/es/style/index.css'
import './assets/theme/index.css'
import './assets/theme/tdesign-overrides.less'

// 必须在 Vue 组件挂载之前执行，避免 tdesign-icons 运行时请求 tdesign.gtimg.com
installTDesignIconOfflineGuard()

// 首屏前应用主题（index.html 已同步过一次，这里补齐响应式状态与系统主题监听）
initTheme()

const app = createApp(App)

// 全局错误处理：捕获未处理的组件错误，防止白屏
app.config.errorHandler = (err, instance, info) => {
  console.error('[SmartQA] Unhandled Vue error:', err, '\nComponent:', instance, '\nInfo:', info)
}

app.use(createPinia())
app.use(router)
app.use(TDesign)
app.directive('stable-html', vStableHtml)

router.isReady().then(() => {
  app.mount('#app')
})
