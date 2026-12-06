<template>
  <transition name="follow-up-card">
    <div v-if="questions.length > 0" class="follow-ups" aria-live="polite">
      <div class="follow-ups__header">
        <span class="follow-ups__title">
          <t-icon name="lightbulb" />
          <span>你可能还想问</span>
        </span>
        <div class="follow-ups__actions">
          <button type="button" :disabled="loading" @click="refresh">
            <t-icon :name="loading ? 'loading' : 'refresh'" :class="{ 'is-spinning': loading }" />
            <span>换一批</span>
          </button>
          <button type="button" aria-label="关闭" @click="dismissed = true">
            <t-icon name="close" />
          </button>
        </div>
      </div>
      <div class="follow-ups__list">
        <button
          v-for="item in questions"
          :key="item"
          type="button"
          class="follow-ups__item"
          @click="emit('select', item)"
        >
          <span>{{ item }}</span>
          <t-icon name="arrow-right" />
        </button>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'

const props = defineProps<{
  /** 本轮助手回答正文 —— 用来从里面提炼追问 */
  answer?: string
  /** 本轮用户提问 */
  question?: string
  loading?: boolean
}>()

const emit = defineEmits<{
  (event: 'select', question: string): void
}>()

const dismissed = ref(false)
/** 换一批的轮次 —— 每次 +1，用来错开「固定候选」 */
const variant = ref(0)

/** 固定候选（后端没有推荐问题接口时的兜底） */
const GENERIC = [
  '换个说法再解释一遍',
  '能举一个具体的例子吗？',
  '这些结论的依据是什么？',
  '可以再总结成一段话吗？',
]

/** 从回答里的小标题 / 要点里提炼追问 */
function extractFromAnswer(answer: string): string[] {
  if (!answer) return []
  const picked: string[] = []
  const lines = answer.split(/\r?\n/)

  for (const line of lines) {
    const text = line.trim()
    if (!text) continue
    // 只取 Markdown 小标题
    const heading = /^#{1,4}\s+(.+)$/.exec(text)
    if (heading) {
      const title = heading[1].replace(/[*_`#]/g, '').trim()
      if (title && title.length <= 24) {
        picked.push(`关于「${title}」，能再展开说说吗？`)
      }
      continue
    }
    // 或者取首个短句当要点
    if (picked.length < 2) {
      const firstSentence = text.split(/[。！？.!?]/)[0]
      if (firstSentence && firstSentence.length >= 8 && firstSentence.length <= 28) {
        picked.push(`「${firstSentence.trim()}」这一点具体是指什么？`)
      }
    }
    if (picked.length >= 3) break
  }
  return picked
}

const questions = computed<string[]>(() => {
  if (dismissed.value) return []
  const derived = extractFromAnswer(props.answer ?? '')
  const pool = [...derived, ...GENERIC]
  const offset = variant.value % pool.length
  const rotated = [...pool.slice(offset), ...pool.slice(0, offset)]
  // 去重
  return Array.from(new Set(rotated)).slice(0, 4)
})

function refresh(): void {
  variant.value += 1
}

watch(
  () => [props.answer, props.question],
  () => {
    dismissed.value = false
    variant.value = 0
  },
)
</script>

<style scoped lang="less">
@import '../css/suggested-questions.less';

.follow-ups {
  width: 100%;
  max-width: 720px;
  margin: -4px 0 28px;
  margin-right: auto;
  padding: 12px;
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-xl);
  background: var(--td-bg-color-secondarycontainer);
}

.follow-ups__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-md);
  font-weight: 600;
}

.follow-ups__title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.follow-ups__title .t-icon {
  width: 14px;
  height: 14px;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-base);
}

.follow-ups__actions { display: flex; gap: 4px; }
.follow-ups__actions button {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--td-text-color-secondary);
  cursor: pointer;
  transition: background-color var(--app-motion-base), color var(--app-motion-base);
}
.follow-ups__actions button:hover:not(:disabled) {
  background: var(--td-bg-color-container-hover);
  color: var(--td-brand-color);
}
.follow-ups__actions button:disabled {
  cursor: not-allowed;
  opacity: .6;
}
.follow-ups__list { display: flex; flex-direction: column; gap: 6px; }
.follow-ups__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  padding: 9px 11px;
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-container);
  color: var(--td-text-color-primary);
  text-align: left;
  cursor: pointer;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
  transition: border-color var(--app-motion-base) ease, box-shadow var(--app-motion-base) ease, background var(--app-motion-base) ease;
}
.follow-ups__item:hover {
  .suggestion-chip-hover();
}
.follow-ups__item:hover .t-icon { color: var(--td-text-color-secondary); }
.is-spinning { animation: wk-spin 1s linear infinite; }

.follow-up-card-enter-active {
  transform-origin: left top;
  transition:
    opacity .22s ease .04s,
    transform .28s cubic-bezier(.22, .61, .36, 1) .04s,
    clip-path .28s cubic-bezier(.22, .61, .36, 1) .04s;
  will-change: opacity, transform, clip-path;
}
.follow-up-card-enter-from {
  opacity: 0;
  transform: translateY(-7px) scale(.985);
  clip-path: inset(0 0 55% 0 round 12px);
}
.follow-up-card-enter-to {
  opacity: 1;
  transform: translateY(0) scale(1);
  clip-path: inset(0 0 0 0 round 12px);
}

@media (prefers-reduced-motion: reduce) {
  .follow-up-card-enter-active { transition: none; }
}
</style>
