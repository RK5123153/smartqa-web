import { ref } from 'vue'

/**
 * 全局命令面板（⌘K）的开关状态。
 *
 * 数据源（会话列表）由各模块注入：面板本身只负责展示与导航，
 * 见 components/GlobalCommandPalette/GlobalCommandPalette.vue 的 props/emit 约定。
 */
const paletteVisible = ref(false)
const paletteQuery = ref('')

export function useCommandPalette() {
  function openPalette(query = '') {
    paletteQuery.value = query
    paletteVisible.value = true
  }

  function closePalette() {
    paletteVisible.value = false
  }

  function togglePalette(query = '') {
    if (paletteVisible.value) {
      closePalette()
      return
    }
    openPalette(query)
  }

  return { paletteVisible, paletteQuery, openPalette, closePalette, togglePalette }
}
