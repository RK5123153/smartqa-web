<template>
  <div class="suggested-questions-container" :class="{ 'has-questions': !skeleton }">
    <!-- 骨架：6 张卡 -->
    <div v-if="skeleton" class="suggested-questions-inner">
      <div class="suggested-questions-title">
        <t-skeleton animation="gradient" :row-col="[{ width: '120px', height: '14px' }]" />
      </div>
      <div class="suggested-questions-grid">
        <div v-for="n in 6" :key="'sq-skel-' + n" class="suggested-question-card sq-card-skeleton">
          <t-skeleton animation="gradient" :row-col="[{ width: '100%', height: '14px', type: 'rect' }]" />
        </div>
      </div>
    </div>

    <!-- 真实内容 -->
    <transition v-else appear name="sq-fade">
      <div v-if="questions.length > 0" class="suggested-questions-inner" :key="renderKey">
        <div class="suggested-questions-title-row">
          <p class="suggested-questions-caption">
            <span class="suggested-questions-title">推荐问题</span>
            <button
              type="button"
              class="suggested-questions-refresh"
              :disabled="loading"
              title="换一批"
              aria-label="换一批推荐问题"
              @click="emit('refresh')"
            >
              <t-icon :name="loading ? 'loading' : 'refresh'" :class="{ 'sq-refresh-spin': loading }" />
            </button>
          </p>
        </div>
        <div class="suggested-questions-grid">
          <button
            v-for="(item, index) in questions"
            :key="item.question"
            type="button"
            class="suggested-question-card"
            :class="{ 'sq-card-visible': revealed }"
            :style="{ transitionDelay: revealed ? `${index * 50}ms` : '0ms' }"
            @click="emit('select', item)"
          >
            <span class="suggested-question-text">{{ item.question }}</span>
            <span v-if="item.source === 'faq'" class="suggested-question-badge faq">FAQ</span>
          </button>
        </div>
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'

export interface SuggestedQuestion {
  question: string
  /** 来源标记：faq = 来自问答库 */
  source?: string
}

const props = defineProps<{
  questions: SuggestedQuestion[]
  loading?: boolean
  /** 首屏加载中（显示骨架卡） */
  initialLoad?: boolean
}>()

const emit = defineEmits<{
  (event: 'select', item: SuggestedQuestion): void
  (event: 'refresh'): void
}>()

const revealed = ref(false)
/** 换一批时换 key，触发过渡动画重放 */
const renderKey = ref(0)

const skeleton = computed(() => props.initialLoad === true && props.questions.length === 0)

watch(
  () => props.questions,
  (list) => {
    if (list.length === 0) return
    revealed.value = false
    renderKey.value += 1
    nextTick(() => {
      revealed.value = true
    })
  },
  { immediate: true, deep: true },
)
</script>

<style scoped lang="less">
@import '../css/suggested-questions.less';

.suggested-questions-container {
  max-width: 960px;
  margin: 0 auto;
  padding: 0 16px;
}

.suggested-questions-inner {
  animation: skeletonFadeIn 0.3s ease-out;
}

@keyframes skeletonFadeIn {
  from {
    opacity: 0;
  }

  to {
    opacity: 1;
  }
}

/* 4 列网格 + hover 上浮 */
.suggested-questions-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  width: 100%;
}

@media (max-width: 1100px) {
  .suggested-questions-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 860px) {
  .suggested-questions-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 620px) {
  .suggested-questions-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.suggested-question-card {
  width: 100%;
  max-width: 100%;
  justify-content: flex-start;
  text-align: left;
  opacity: 0;
  transform: translateY(8px) scale(0.97);
  transition:
    opacity 0.35s @suggested-ease,
    transform 0.35s @suggested-ease,
    background 0.2s @suggested-ease,
    border-color 0.25s @suggested-ease,
    box-shadow 0.25s @suggested-ease;

  &.sq-card-skeleton {
    opacity: 1;
    transform: none;
    width: 100%;

    &:nth-child(2n),
    &:nth-child(3n),
    &:nth-child(5n) {
      width: 100%;
    }
  }

  &.sq-card-visible {
    opacity: 1;
    transform: translateY(0) scale(1);
  }

  &:not(.sq-card-skeleton):hover {
    transform: translateY(-2px);
    box-shadow: 0 6px 16px rgba(0, 0, 0, 0.08);
  }

  &:not(.sq-card-skeleton):active {
    transform: translateY(0) scale(0.98);
  }
}

.suggested-question-text {
  white-space: normal;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}

.sq-fade-enter-active {
  transition: opacity 0.35s @suggested-ease, transform 0.35s @suggested-ease;
}

.sq-fade-enter-from {
  opacity: 0;
  transform: translateY(10px);
}

.sq-fade-leave-active {
  transition: opacity var(--app-motion-fast) cubic-bezier(0.4, 0, 1, 1),
    transform 0.15s cubic-bezier(0.4, 0, 1, 1);
}

.sq-fade-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
