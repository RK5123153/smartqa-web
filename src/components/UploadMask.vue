<template>
  <div class="mask">
    <div class="upload-mask-icon">
      <t-icon name="upload" size="72px" />
    </div>
    <span class="drag-txt">拖拽文件到此处上传</span>
    <span class="drag-type-txt">支持 PDF、Word、Markdown、TXT 等文档格式</span>
    <span class="drag-type-txt">单个文件不超过 100 MB</span>
  </div>
</template>

<script setup lang="ts">
/** 全局拖拽上传遮罩：仅在拖入文件时由主布局展示。 */
</script>

<style scoped lang="less">
.mask {
  display: flex;
  flex-flow: column;
  justify-content: center;
  align-items: center;
}

.upload-mask-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 132px;
  height: 132px;
  border-radius: 50%;
  background: var(--td-brand-color-light);
  color: var(--td-brand-color);
}

.drag-txt {
  color: var(--td-brand-color);
  font-family: var(--app-font-family);
  font-size: var(--app-text-4xl);
  font-weight: 600;
  line-height: 26px;
  display: inline-block;
  margin: 12px 0 16px 0;
}

.drag-type-txt {
  width: 217px;
  color: var(--td-text-color-disabled);
  text-align: center;
  font-family: var(--app-font-family);
  font-size: var(--app-text-sm);
  font-weight: 400;
}
</style>
