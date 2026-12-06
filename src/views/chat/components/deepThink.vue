<template>
  <div class="deep-think">
    <div class="think-header" @click="toggleFold">
      <div class="think-title">
        <span v-if="thinking" class="thinking-status">
          <span class="thinking-indicator">
            <span class="indicator-dot"></span>
            <span class="indicator-ring"></span>
          </span>
          <span class="thinking-text">正在思考…</span>
        </span>
        <span v-else class="done-status">
          <t-icon class="done-icon" name="check-circle" />
          <span class="done-text">深度思考已完成</span>
        </span>
      </div>
      <div class="toggle-icon-wrapper">
        <t-icon :name="isFold ? 'chevron-down' : 'chevron-up'" class="toggle-icon" />
      </div>
    </div>
    <div class="think-content" v-show="!isFold || thinking">
      <div ref="contentInnerRef" class="content-inner">{{ reasoning }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'

const props = defineProps<{
  /** 思考链正文（`thinking` 事件累加出来的） */
  reasoning: string
  /** 是否还在思考中 */
  thinking: boolean
}>()

const isFold = ref(false)
const contentInnerRef = ref<HTMLElement | null>(null)

// 初始化时检查：如果思考已经完成（从历史记录加载），默认折叠
onMounted(() => {
  if (props.thinking === false) {
    isFold.value = true
  }
})

// 监听思考状态变化，自动折叠
watch(
  () => props.thinking,
  (newVal, oldVal) => {
    // 当 thinking 从 true 变为 false 时，自动折叠 thinking 内容
    if (oldVal === true && newVal === false) {
      isFold.value = true
    }
  },
)

// 监听内容变化，自动滚动到底部
watch(
  () => props.reasoning,
  () => {
    // 只在 thinking 进行中时滚动
    if (props.thinking) {
      nextTick(() => {
        if (contentInnerRef.value) {
          contentInnerRef.value.scrollTop = contentInnerRef.value.scrollHeight
        }
      })
    }
  },
)

const toggleFold = (): void => {
  // 只有思考完成后才能折叠/展开
  if (!props.thinking) {
    isFold.value = !isFold.value
  }
}
</script>

<style lang="less" scoped>
.deep-think {
  display: flex;
  flex-direction: column;
  font-size: var(--app-text-sm);
  width: 100%;
  border-radius: var(--app-radius-md);
  background-color: var(--td-bg-color-container);
  border: 0.5px solid var(--td-component-stroke);
  box-shadow: 0 2px 4px color-mix(in srgb, var(--td-brand-color) 8%, transparent);
  overflow: hidden;
  box-sizing: border-box;
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
  margin: 0 0 10px;

  .think-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 6px 14px;
    color: var(--td-text-color-primary);
    font-weight: 500;
    cursor: pointer;
    user-select: none;

    &:hover {
      background-color: color-mix(in srgb, var(--td-brand-color) 4%, transparent);
    }

    .think-title {
      display: flex;
      align-items: center;
    }

    .thinking-status {
      display: flex;
      align-items: center;

      .thinking-indicator {
        position: relative;
        width: 16px;
        height: 16px;
        margin-right: 8px;
        display: flex;
        align-items: center;
        justify-content: center;

        .indicator-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: var(--td-brand-color);
          animation: pulse-dot 1.8s ease-in-out infinite;
        }

        .indicator-ring {
          position: absolute;
          inset: 0;
          border-radius: 50%;
          border: 1.5px solid var(--td-brand-color);
          opacity: 0;
          animation: pulse-ring 1.8s ease-out infinite;
        }
      }

      .thinking-text {
        font-size: var(--app-text-sm);
        color: var(--td-text-color-primary);
        white-space: nowrap;
      }
    }

    .done-status {
      display: flex;
      align-items: center;

      .done-icon {
        width: 16px;
        height: 16px;
        margin-right: 8px;
        font-size: 16px;
        color: var(--td-brand-color);
      }

      .done-text {
        font-size: var(--app-text-sm);
        color: var(--td-text-color-primary);
        white-space: nowrap;
      }
    }

    .toggle-icon-wrapper {
      font-size: var(--app-text-base);
      padding: 0 2px 1px 2px;
      color: var(--td-brand-color);

      .toggle-icon {
        transition: transform var(--app-motion-base);
      }
    }
  }

  .think-content {
    border-top: 1px solid var(--td-bg-color-secondarycontainer);

    .content-inner {
      padding: 8px 14px;
      font-size: var(--app-text-sm);
      line-height: 1.6;
      color: var(--td-text-color-secondary);
      max-height: 200px;
      overflow-y: auto;
      word-break: break-word;
      white-space: pre-wrap;

      &::-webkit-scrollbar {
        width: 4px;
      }

      &::-webkit-scrollbar-thumb {
        background: var(--td-component-stroke);
        border-radius: 2px;
      }
    }
  }
}

@keyframes pulse-dot {
  0%, 100% {
    transform: scale(0.85);
    opacity: 0.6;
  }
  50% {
    transform: scale(1.1);
    opacity: 1;
  }
}

@keyframes pulse-ring {
  0% {
    transform: scale(0.5);
    opacity: 0.6;
  }
  100% {
    transform: scale(1.2);
    opacity: 0;
  }
}
</style>
