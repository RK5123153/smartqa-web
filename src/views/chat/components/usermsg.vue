<template>
  <div class="user_msg_container">
    <!-- @提及的知识库 / 文件 -->
    <div v-if="mentionedItems.length > 0" class="mentioned_items">
      <span
        v-for="item in mentionedItems"
        :key="item.id"
        class="mentioned_tag"
        :class="[mentionTagClass(item)]"
      >
        <span class="tag_icon">
          <t-icon v-if="item.type === 'kb'" :name="item.kb_type === 'faq' ? 'chat-bubble-help' : 'folder'" />
          <t-icon v-else :name="mentionTagIcon(item)" />
        </span>
        <span class="tag_name">{{ item.name }}</span>
      </span>
    </div>

    <!-- 上传的图片缩略图 -->
    <div v-if="images.length > 0" class="user_images">
      <img
        v-for="img in images"
        :key="img.id"
        :src="img.url"
        :alt="img.name"
        class="user_image_thumb"
        @click="previewImage(img)"
      />
    </div>

    <!-- 正文：纯文本，不走 Markdown -->
    <div class="user_msg">{{ content }}</div>

    <!-- 底部 meta 行：时间戳 + 复制 -->
    <div v-if="createTime || content" class="user_msg_meta">
      <time v-if="createTime" class="user_msg_time" :datetime="createTime" :title="createTime">
        {{ createTime }}
      </time>
      <div v-if="content" class="user_msg_actions">
        <t-tooltip content="复制">
          <button
            type="button"
            class="user_msg_action"
            aria-label="复制"
            @click="handleCopy"
          >
            <ChatActionIcon name="copy" />
          </button>
        </t-tooltip>
      </div>
    </div>

    <!-- 全屏预览 -->
    <t-image-viewer
      v-model:visible="previewVisible"
      :images="previewImages"
      :index="previewIndex"
      :navigation-arrow="images.length > 1"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import ChatActionIcon from '@/components/ChatActionIcon.vue'
import { copyToClipboard } from '@/utils/clipboard'
import type { MentionItem, UploadedImage } from '@/composables/useChatStream'

const props = defineProps<{
  content: string
  mentionedItems?: MentionItem[]
  images?: UploadedImage[]
  createTime?: string
}>()

const mentionTagClass = (item: MentionItem): string => {
  if (item.type === 'kb') return item.kb_type === 'faq' ? 'faq-tag' : 'kb-tag'
  return `${item.type || 'file'}-tag`
}

const mentionTagIcon = (item: MentionItem): string => {
  if (item.type === 'tag') return 'tag'
  if (item.type === 'mcp' || item.type === 'tool') return 'tools'
  if (item.type === 'skill') return 'robot'
  return 'file'
}

const mentionedItems = computed<MentionItem[]>(() => props.mentionedItems ?? [])
const images = computed<UploadedImage[]>(() => props.images ?? [])

const previewVisible = ref(false)
const previewIndex = ref(0)
const previewImages = computed(() => images.value.map((img) => img.url))

const previewImage = (img: UploadedImage): void => {
  previewIndex.value = Math.max(
    0,
    images.value.findIndex((item) => item.id === img.id),
  )
  previewVisible.value = true
}

const handleCopy = async (): Promise<void> => {
  const ok = await copyToClipboard(props.content)
  if (ok) {
    MessagePlugin.success('已复制')
  } else {
    MessagePlugin.error('复制失败')
  }
}
</script>

<style scoped lang="less">
@import '../../../components/css/chat-resource-chips.less';

.user_msg_container {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
  width: 100%;
}

.mentioned_items {
  .chat-mentioned-items(flex-end);
}

.mentioned_tag {
  .chat-mentioned-tag();
}

.user_msg {
  width: max-content;
  max-width: min(76%, 820px);
  display: flex;
  padding: 8px 12px;
  flex-direction: column;
  justify-content: center;
  align-items: flex-start;
  gap: 4px;
  flex: 1 0 0;
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-secondarycontainer);
  margin-left: auto;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-xl);
  line-height: 1.6;
  text-align: left;
  word-break: break-word;
  overflow-wrap: anywhere;
  box-sizing: border-box;
  white-space: pre-wrap;
}

.user_images {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  justify-content: flex-end;
  max-width: 100%;
}

.user_image_thumb {
  width: 120px;
  height: 120px;
  object-fit: cover;
  border-radius: var(--app-radius-sm);
  cursor: pointer;
  border: 1px solid var(--td-component-stroke);
  transition: opacity var(--app-motion-base);

  &:hover {
    opacity: 0.85;
  }
}
</style>

<style scoped>
.user_msg_meta {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  min-height: 28px;
  padding-right: 4px;
  color: var(--td-text-color-placeholder);
  opacity: 0;
  pointer-events: none;
  transition: opacity 140ms ease;
}

.user_msg_time {
  font-size: var(--app-text-sm);
  font-variant-numeric: tabular-nums;
  line-height: 20px;
}

.user_msg_actions {
  display: flex;
  align-items: center;
  gap: 2px;
  color: color-mix(in srgb, var(--td-text-color-primary) 55%, transparent);
}

.user_msg_container:hover .user_msg_meta,
.user_msg_container:focus-within .user_msg_meta {
  opacity: 1;
  pointer-events: auto;
}

.user_msg_action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: inherit;
  font-size: var(--app-text-xl);
  cursor: pointer;
}

.user_msg_action :deep(.chat-action-icon) {
  display: block;
  width: 16px;
  height: 16px;
  flex-shrink: 0;
}

.user_msg_action:hover {
  color: var(--td-text-color-secondary);
  background: var(--td-bg-color-container-hover);
}

.user_msg_action:focus-visible {
  outline: 2px solid var(--td-text-color-secondary);
  outline-offset: 2px;
}

@media (hover: none) {
  .user_msg_meta {
    opacity: 1;
    pointer-events: auto;
  }
}

@media (prefers-reduced-motion: reduce) {
  .user_msg_meta {
    transition: none;
  }
}
</style>
