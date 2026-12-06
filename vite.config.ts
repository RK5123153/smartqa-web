import { fileURLToPath, URL } from 'node:url'
import { defineConfig, type ProxyOptions } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'

// 开发期后端网关地址。生产构建由 nginx / 网关直接托管前端静态资源，
// 代码里不写死后端地址，前端一律走 `/api` 前缀。
const DEV_PROXY_TARGET = process.env.VITE_DEV_PROXY_TARGET || 'http://127.0.0.1:8080'

/** 统一前缀 `/api` → 网关根路径；`/files` 为后端静态文件直出通道。 */
function buildProxy(): Record<string, ProxyOptions> {
  const common = {
    target: DEV_PROXY_TARGET,
    changeOrigin: true,
    secure: false,
  } as ProxyOptions

  return {
    // 前端统一使用 /api 前缀，开发期由 vite 剥掉，转发到网关根路径
    '/api': {
      ...common,
      rewrite: (p) => p.replace(/^\/api/, ''),
    },
    // SSE 长连接：不做压缩/缓冲由后端负责，这里仅保证不被代理层提前关闭
    '/files': common,
  }
}

export default defineConfig({
  plugins: [vue(), vueJsx()],
  resolve: {
    dedupe: ['vue'],
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  css: {
    preprocessorOptions: {
      less: {
        javascriptEnabled: true,
      },
    },
  },
  server: {
    // ⚠️ 端口 5173 在本机已被占用，故固定用 5175
    //    (它绑的是 --host 127.0.0.1,比 0.0.0.0 更精确,会「赢下」这个端口)。
    //    两个项目要能同时跑,这里改用 5175,并开 strictPort:
    //    端口再被占就直接报错退出,而不是静默跳到 5176 —— 静默跳端口会让
    //    「我以为打开的是新项目、其实是老项目」这种假验证发生。
    port: 5175,
    strictPort: true,
    host: true,
    proxy: buildProxy(),
  },
  preview: {
    port: 4175,
    strictPort: true,
    host: true,
    proxy: buildProxy(),
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          if (id.includes('mermaid') || id.includes('/dagre') || id.includes('cytoscape')) {
            return 'vendor-mermaid'
          }
          if (id.includes('marked') || id.includes('katex')) {
            return 'vendor-markdown'
          }
          if (id.includes('highlight.js')) {
            return 'vendor-highlight'
          }
        },
      },
    },
  },
})
