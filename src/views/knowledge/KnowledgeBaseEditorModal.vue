<template>
  <SettingsModalShell
    :visible="visible"
    :title="editorMode === 'create' ? '新建知识库' : '知识库设置'"
    v-model="currentSection"
    :nav-groups="navGroups"
    :loading="loading"
    dialog-width="720px"
    @close="requestClose"
  >
    <div class="kb-editor">
      <!-- 基础信息 -->
      <div v-show="currentSection === 'basic'" class="section">
        <div class="section-header">
          <h3 class="section-title">基础信息</h3>
          <p class="section-desc">知识库的基本信息与用途说明。</p>
        </div>
        <div class="section-body">
          <div v-if="editorMode === 'edit' && form.kbId" class="form-item">
            <label class="form-label">知识库 ID</label>
            <p class="form-tip">ID 创建后不可修改。</p>
            <div class="kb-id-field">
              <code class="kb-id-value" :title="String(form.kbId)">{{ form.kbId }}</code>
              <t-button theme="default" size="small" variant="text" class="kb-id-copy" @click="copyKbId">
                <template #icon><t-icon name="file-copy" /></template>
              </t-button>
            </div>
          </div>

          <div v-if="editorMode === 'edit' && form.code" class="form-item">
            <label class="form-label">编码</label>
            <p class="form-tip">编码由系统生成，创建后不可修改。</p>
            <div class="kb-id-field">
              <code class="kb-id-value" :title="form.code">{{ form.code }}</code>
            </div>
          </div>

          <div class="form-item">
            <label class="form-label required">名称</label>
            <t-input
              v-model="form.name"
              placeholder="请输入知识库名称"
              :maxlength="50"
              :status="nameError ? 'error' : undefined"
              :tips="nameError"
              @blur="nameError = ''"
            />
          </div>

          <div class="form-item">
            <label class="form-label">描述</label>
            <t-textarea
              v-model="form.description"
              placeholder="简要说明这个知识库收录了什么内容"
              :maxlength="200"
              :autosize="{ minRows: 3, maxRows: 6 }"
            />
            <p class="form-tip">{{ (form.description || '').length }}/200</p>
          </div>
        </div>
      </div>

      <!-- 向量模型 -->
      <div v-show="currentSection === 'models'" class="section">
        <div class="section-header">
          <h3 class="section-title">向量模型</h3>
          <p class="section-desc">
            文档切分后用这个模型生成向量。留空则使用服务端默认模型
            （<code class="kb-inline-code">text-embedding-v3</code>）。
          </p>
        </div>
        <div class="section-body">
          <div class="form-item">
            <label class="form-label">Embedding 模型</label>
            <t-input
              v-model="form.embeddingModel"
              placeholder="text-embedding-v3"
              :maxlength="64"
            />
            <p class="form-tip">
              修改向量模型只影响**之后新上传**的文档；已入库的文档需要「重新切分」才会用新模型重建向量。
            </p>
          </div>
        </div>
      </div>

      <!-- 高级设置 -->
      <div v-show="currentSection === 'advanced'" class="section">
        <div class="section-header">
          <h3 class="section-title">高级设置</h3>
          <p class="section-desc">影响知识库在列表与问答中的可用性。</p>
        </div>
        <div class="section-body">
          <div class="form-item">
            <label class="form-label">启用状态</label>
            <div class="switch-row">
              <t-switch v-model="form.enabled" />
              <span class="switch-hint">
                {{ form.enabled ? '已启用：知识库正常出现在列表中，可被问答检索。' : '已停用：知识库不出现在列表中，问答也不会检索到它。' }}
              </span>
            </div>
          </div>

          <div v-if="editorMode === 'edit'" class="form-item">
            <label class="form-label">默认知识库</label>
            <p class="form-tip">
              默认知识库不允许删除（服务端会返回提示）。当前状态：{{ form.isDefault ? '是' : '否' }}
            </p>
          </div>
        </div>
      </div>
    </div>

    <template #footer-note>
      <span v-if="saveError" class="footer-error">{{ saveError }}</span>
    </template>
    <template #footer>
      <t-button variant="outline" @click="requestClose">取消</t-button>
      <t-button theme="primary" :loading="saving" @click="handleSave">
        {{ editorMode === 'create' ? '创建' : '保存' }}
      </t-button>
    </template>
  </SettingsModalShell>
</template>

<script setup lang="ts">
/**
 * 知识库编辑器弹窗（新建 / 设置）
 * ---------------------------------------------------------------
 * 照抄 WeKnora `src/views/knowledge/KnowledgeBaseEditorModal.vue` 的**分组导航结构**
 * （左导航 + 右内容，SettingsModalShell 承载），分组裁剪为后端支持的三个：
 *
 *   basic   —— 基础信息（名称 / 描述 / 编码）
 *   models  —— 向量模型
 *   advanced—— 启用状态
 *
 * ⚠️ **为什么不用 WeKnora 的那套分组**：WeKnora 有 FAQ / 解析器 / 分块 / 多模态 /
 *   ASR / 图谱 / 向量库绑定等十几个分组，本项目后端只支持
 *   `create / update` 的 `name / description / embeddingModel / enabled` 四个字段，
 *   多余的分组只能做出「改了不生效」的死 UI。
 */
import { computed, ref, watch } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import SettingsModalShell from '@/components/settings/SettingsModalShell.vue'
import {
  createKnowledgeBase,
  getKnowledgeBaseDetail,
  updateKnowledgeBase,
} from '@/api/knowledge'
import type { KnowledgeBaseDetailVO } from '@/types/api'

export type KbEditorMode = 'create' | 'edit'

const props = withDefaults(
  defineProps<{
    visible: boolean
    mode?: KbEditorMode
    /** 编辑模式下的知识库 id */
    kbId?: number | string | null
  }>(),
  { mode: 'create', kbId: null },
)

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'success'): void
}>()

/** 当前分区 */
const currentSection = ref('basic')
const loading = ref(false)
const saving = ref(false)
const saveError = ref('')
const nameError = ref('')

/** 表单 */
const form = ref({
  kbId: null as number | null,
  code: '',
  name: '',
  description: '',
  embeddingModel: '',
  enabled: true,
  isDefault: false,
})

const editorMode = computed<KbEditorMode>(() => props.mode)

/** 左侧导航分组 */
const navGroups = computed(() => [
  {
    key: 'basic',
    label: '基础配置',
    items: [
      { key: 'basic', label: '基础信息', icon: 'edit' },
      { key: 'models', label: '向量模型', icon: 'server' },
      { key: 'advanced', label: '高级设置', icon: 'setting' },
    ],
  },
])

/** 打开时重置表单 */
function resetForm(): void {
  form.value = {
    kbId: null,
    code: '',
    name: '',
    description: '',
    embeddingModel: '',
    enabled: true,
    isDefault: false,
  }
  currentSection.value = 'basic'
  saveError.value = ''
  nameError.value = ''
}

/** 编辑模式：拉详情填充表单 */
async function loadDetail(): Promise<void> {
  if (props.kbId === null || props.kbId === undefined || props.kbId === '') return
  loading.value = true
  saveError.value = ''
  try {
    // ⚠️ `getKnowledgeBaseDetail` 运行时返回的是**已拆信封的明细对象**
    //    （api 层内部调了 unwrapEnvelope），但它的 TS 声明还写着信封类型
    //    `ApiResponse<KnowledgeBaseDetailVO>` —— 这里收窄成明细类型。
    const detail = (await getKnowledgeBaseDetail({ id: Number(props.kbId) })) as unknown as KnowledgeBaseDetailVO
    form.value = {
      kbId: detail.id,
      code: detail.code ?? '',
      name: detail.name ?? '',
      description: detail.description ?? '',
      embeddingModel: detail.embeddingModel ?? '',
      enabled: detail.enabled !== false,
      isDefault: Boolean(detail.defaultKb),
    }
  } catch (e) {
    saveError.value = e instanceof Error ? e.message : '知识库信息加载失败'
  } finally {
    loading.value = false
  }
}

watch(
  () => props.visible,
  (visible) => {
    if (!visible) return
    resetForm()
    if (props.mode === 'edit') void loadDetail()
  },
  { immediate: true },
)

/** 复制知识库 ID */
async function copyKbId(): Promise<void> {
  const text = String(form.value.kbId ?? '')
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
    MessagePlugin.success('知识库 ID 已复制')
  } catch {
    MessagePlugin.warning('复制失败，请手动选中复制')
  }
}

/** 关闭（保存中不允许关） */
function requestClose(): void {
  if (saving.value) return
  emit('update:visible', false)
}

/** 保存 */
async function handleSave(): Promise<void> {
  const name = form.value.name.trim()
  if (!name) {
    nameError.value = '知识库名称不能为空'
    currentSection.value = 'basic'
    return
  }

  saving.value = true
  saveError.value = ''
  try {
    if (props.mode === 'create') {
      await createKnowledgeBase({
        name,
        description: form.value.description.trim() || undefined,
        embeddingModel: form.value.embeddingModel.trim() || undefined,
      })
      MessagePlugin.success('知识库创建成功')
    } else {
      if (form.value.kbId === null) {
        saveError.value = '缺少知识库 ID'
        return
      }
      await updateKnowledgeBase({
        id: form.value.kbId,
        name,
        description: form.value.description.trim(),
        embeddingModel: form.value.embeddingModel.trim(),
        enabled: form.value.enabled,
      })
      MessagePlugin.success('知识库设置已保存')
    }
    emit('success')
    emit('update:visible', false)
  } catch (e) {
    saveError.value = e instanceof Error ? e.message : '保存失败'
    MessagePlugin.error(saveError.value)
  } finally {
    saving.value = false
  }
}
</script>

<style scoped lang="less">
.kb-editor {
  padding: 4px 2px;
}

.section-header {
  margin-bottom: 18px;
}

.section-title {
  margin: 0;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-lg);
  font-weight: 600;
  line-height: 24px;
}

.section-desc {
  margin: 4px 0 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-md);
  line-height: 20px;
}

.form-item {
  margin-bottom: 18px;

  &:last-child { margin-bottom: 0; }
}

.form-label {
  display: block;
  margin-bottom: 6px;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-md);
  font-weight: 500;
  line-height: 20px;

  &.required::after {
    content: '*';
    margin-left: 4px;
    color: var(--td-error-color);
  }
}

.form-tip {
  margin: 6px 0 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-sm);
  line-height: 18px;
}

.kb-id-field {
  display: flex;
  align-items: center;
  gap: 8px;
}

.kb-id-value {
  padding: 4px 8px;
  border-radius: var(--app-radius-sm);
  background: var(--td-bg-color-secondarycontainer);
  color: var(--td-text-color-secondary);
  font-family: var(--app-font-family-mono);
  font-size: var(--app-text-sm);
}

.kb-inline-code {
  padding: 1px 5px;
  border-radius: var(--app-radius-xs);
  background: var(--td-bg-color-secondarycontainer);
  font-family: var(--app-font-family-mono);
  font-size: 0.9em;
}

.switch-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.switch-hint {
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
  line-height: 18px;
}

.footer-error {
  color: var(--td-error-color);
  font-size: var(--app-text-sm);
}
</style>
