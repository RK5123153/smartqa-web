<template>
  <div class="dialogue-wrap">
    <div class="dialogue-answers">
      <div class="dialogue-title">
        <span>新建对话</span>
      </div>

      <!-- 推荐问题网格 -->
      <SuggestedQuestions
        :questions="suggestedQuestions"
        :loading="suggestedLoading"
        :initial-load="suggestedInitialLoad"
        @select="handleSuggestedSelect"
        @refresh="refreshSuggestedQuestions"
      />

      <!-- 输入区 -->
      <div class="create-chat-composer">
        <InputField
          ref="inputFieldRef"
          compact
          @send-msg="handleSend"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { MessagePlugin } from 'tdesign-vue-next'
import InputField, { type InputSendPayload } from '@/components/Input-field.vue'
import { SuggestedQuestions, type SuggestedQuestion } from '@/components/suggested-questions'
import { newChat } from '@/api/chat'
import { useMenuStore } from '@/stores/menu'

const router = useRouter()
const menuStore = useMenuStore()

const inputFieldRef = ref<InstanceType<typeof InputField> | null>(null)

/** 新建对话页写死的推荐问题（贴合「智能客服 / RAG」场景） */
const DEFAULT_SUGGESTED_QUESTIONS: SuggestedQuestion[] = [
  { question: '这个知识库里都收录了哪些内容？' },
  { question: '帮我总结一下退款政策的关键条款' },
  { question: '客户最常问的十个问题是什么？' },
  { question: '如何配置一个带联网搜索的问答助手？' },
  { question: '知识库检索是怎么做向量匹配的？' },
  { question: '给我一份新员工入职指南' },
  { question: '如何排查「回答为空」这个故障？' },
  { question: '支持哪些模型，各自适合什么场景？' },
]

const suggestedQuestions = ref<SuggestedQuestion[]>([...DEFAULT_SUGGESTED_QUESTIONS])
const suggestedLoading = ref(false)
const suggestedInitialLoad = ref(true)
const suggestedOffset = ref(0)

function refreshSuggestedQuestions(): void {
  const pool = DEFAULT_SUGGESTED_QUESTIONS
  suggestedOffset.value = (suggestedOffset.value + 4) % pool.length
  const rotated = [
    ...pool.slice(suggestedOffset.value),
    ...pool.slice(0, suggestedOffset.value),
  ]
  suggestedQuestions.value = rotated.slice(0, 4)
}

function handleSuggestedSelect(item: SuggestedQuestion): void {
  void inputFieldRef.value?.triggerSend(item.question)
}

/**
 * 发送首条提问。
 *
 * ⚠️ `POST /chat/new` **只写会话头，不写这条提问** —— 提问是聊天接口归档时写的，
 *    两处都写历史里就重复了。所以这里的顺序是：
 *    1. 建会话拿 uuid
 *    2. 把首条提问交给对话页（menuStore.changeFirstQuery）
 *    3. 跳到 `/platform/chat/{uuid}`，由对话页发出去
 */
async function handleSend(payload: InputSendPayload): Promise<void> {
  const message = (payload.message ?? '').trim()
  if (!message) {
    MessagePlugin.info('请输入内容')
    return
  }

  suggestedLoading.value = true
  try {
    const created = await newChat({ message })
    const uuid = created?.uuid
    if (!uuid) {
      MessagePlugin.error('新建会话失败')
      return
    }

    // 首条提问交给对话页发出去
    menuStore.changeFirstQuery(message)

    await router.push(`/platform/chat/${uuid}`)
  } catch (err) {
    MessagePlugin.error(err instanceof Error ? err.message : '新建会话失败')
  } finally {
    suggestedLoading.value = false
  }
}

onMounted(() => {
  // 骨架卡只闪一下（没有推荐问题接口，先给写死的一组）
  suggestedInitialLoad.value = false
})
</script>

<style lang="less" scoped>
.dialogue-wrap {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  justify-content: center;
  align-items: center;
}

.dialogue-answers {
  display: flex;
  flex-flow: column;
  align-items: center;
  width: 100%;
  max-width: 960px;
  gap: 24px;
  padding: 24px 0 32px;
}

.dialogue-title {
  display: flex;
  color: var(--td-text-color-primary);
  font-family: var(--app-font-family);
  font-size: 28px;
  font-weight: 600;
  align-items: center;
  margin-bottom: 0;
}

.create-chat-composer {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
  width: 100%;
}
</style>
