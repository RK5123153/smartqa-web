<template>
  <t-tooltip content="查看知识库信息" placement="top">
    <t-popup
      v-if="kbInfo"
      trigger="click"
      placement="bottom-right"
      :overlay-style="{ padding: 0 }"
      :overlay-inner-style="{ padding: 0 }"
    >
      <template #content>
        <div class="kb-info-card">
          <div class="kb-info-card-header">知识库信息</div>
          <div class="kb-info-card-body">
            <section class="kb-info-section">
              <h4 class="kb-info-section-title">基本信息</h4>
              <div class="kb-info-card-row">
                <span class="kb-info-card-label">名称</span>
                <span class="kb-info-card-value">{{ kbInfo.name }}</span>
              </div>
              <div class="kb-info-card-row">
                <span class="kb-info-card-label">编码</span>
                <span class="kb-info-card-value kb-info-card-value-mono">{{ kbInfo.code }}</span>
              </div>
              <div v-if="kbInfo.description" class="kb-info-card-row">
                <span class="kb-info-card-label">描述</span>
                <span class="kb-info-card-value kb-info-card-value-block">{{ kbInfo.description }}</span>
              </div>
              <div class="kb-info-card-row">
                <span class="kb-info-card-label">状态</span>
                <span class="kb-info-card-value">
                  <t-tag size="small" :theme="kbInfo.enabled ? 'success' : 'default'" variant="light">
                    {{ kbInfo.enabled ? '已启用' : '已停用' }}
                  </t-tag>
                  <t-tag v-if="kbInfo.defaultKb" size="small" theme="primary" variant="light">默认库</t-tag>
                </span>
              </div>
              <div class="kb-info-card-row">
                <span class="kb-info-card-label">向量模型</span>
                <span class="kb-info-card-value kb-info-card-value-mono">
                  {{ kbInfo.embeddingModel || '默认模型' }}
                </span>
              </div>
              <div v-if="kbInfo.createTime" class="kb-info-card-row">
                <span class="kb-info-card-label">创建时间</span>
                <span class="kb-info-card-value">{{ formatDateTime(kbInfo.createTime) }}</span>
              </div>
              <div v-if="kbInfo.updateTime" class="kb-info-card-row">
                <span class="kb-info-card-label">更新时间</span>
                <span class="kb-info-card-value">{{ formatDateTime(kbInfo.updateTime) }}</span>
              </div>
              <div v-if="supportedFileTypes.length" class="kb-info-card-row">
                <span class="kb-info-card-label">支持的文件类型</span>
                <span class="kb-info-card-value">
                  <span v-for="ft in supportedFileTypes" :key="ft" class="kb-info-card-ext">.{{ ft }}</span>
                </span>
              </div>
            </section>

            <section v-if="hasStats" class="kb-info-section">
              <h4 class="kb-info-section-title">统计</h4>
              <div class="kb-info-card-row">
                <span class="kb-info-card-label">文件数</span>
                <span class="kb-info-card-value kb-info-card-value-number">{{ kbInfo.fileCount ?? 0 }}</span>
              </div>
              <div class="kb-info-card-row">
                <span class="kb-info-card-label">切片数</span>
                <span class="kb-info-card-value kb-info-card-value-number">{{ kbInfo.chunkCount ?? 0 }}</span>
              </div>
              <div class="kb-info-card-row">
                <span class="kb-info-card-label">向量数</span>
                <span class="kb-info-card-value kb-info-card-value-number">{{ kbInfo.vectorCount ?? 0 }}</span>
              </div>
            </section>
          </div>
        </div>
      </template>
      <button type="button" class="kb-info-button" aria-label="知识库信息">
        <t-icon name="info-circle" size="16px" />
      </button>
    </t-popup>
  </t-tooltip>
</template>

<script setup lang="ts">
/**
 * 知识库信息浮层
 * ---------------------------------------------------------------
 * 照抄 WeKnora `src/components/KBInfoPopover.vue` 的骨架（左标签 / 右值），
 * 内容按 smartqa 后端的 `KnowledgeBaseDetailVO` 裁剪。
 */
import { computed } from 'vue'
import { formatDateTime } from '@/utils/fileFormat'
import type { KnowledgeBaseDetailVO } from '@/types/api'

const props = withDefaults(
  defineProps<{
    kbInfo: KnowledgeBaseDetailVO | null
    /** 支持的文件扩展名（不含点） */
    supportedFileTypes?: string[]
  }>(),
  { supportedFileTypes: () => [] },
)

/** 有没有统计数字可展示 */
const hasStats = computed(
  () =>
    props.kbInfo?.fileCount !== undefined ||
    props.kbInfo?.chunkCount !== undefined ||
    props.kbInfo?.vectorCount !== undefined,
)
</script>

<style scoped lang="less">
.kb-info-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid var(--td-component-stroke);
  border-radius: 50%;
  background: var(--td-bg-color-container);
  color: var(--td-text-color-secondary);
  cursor: pointer;
  transition: background-color var(--app-motion-fast) ease, color var(--app-motion-fast) ease;

  &:hover {
    background: var(--td-bg-color-container-hover);
    color: var(--td-text-color-primary);
  }

  &:focus-visible {
    outline: 2px solid var(--td-brand-color);
    outline-offset: 1px;
  }
}

.kb-info-card {
  width: 320px;
  max-width: calc(100vw - 32px);
  max-height: min(60vh, 460px);
  display: flex;
  flex-direction: column;
  color: var(--td-text-color-primary);
}

.kb-info-card-header {
  flex-shrink: 0;
  padding: 10px 14px;
  border-bottom: 1px solid var(--td-component-stroke);
  font-size: var(--app-text-base);
  font-weight: 600;
}

.kb-info-card-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 14px 14px;
}

.kb-info-section {
  & + & {
    margin-top: 14px;
    padding-top: 12px;
    border-top: 1px solid var(--td-component-stroke);
  }
}

.kb-info-section-title {
  margin: 0 0 8px;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  font-weight: 600;
  line-height: 18px;
}

.kb-info-card-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 4px 0;
  font-size: var(--app-text-md);
  line-height: 20px;
}

.kb-info-card-label {
  flex: 0 0 84px;
  color: var(--td-text-color-placeholder);
}

.kb-info-card-value {
  flex: 1;
  min-width: 0;
  color: var(--td-text-color-primary);
  word-break: break-word;
}

.kb-info-card-value-block {
  display: block;
}

.kb-info-card-value-mono {
  font-family: var(--app-font-family-mono);
  font-size: var(--app-text-sm);
}

.kb-info-card-value-number {
  font-variant-numeric: tabular-nums;
}

.kb-info-card-ext {
  display: inline-block;
  margin-right: 6px;
  padding: 1px 6px;
  border-radius: var(--app-radius-xs);
  background: var(--td-bg-color-secondarycontainer);
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-xs);
}
</style>
