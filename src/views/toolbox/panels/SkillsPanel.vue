<template>
  <section class="toolbox-panel">
    <!-- 面板头 -->
    <div class="panel-head">
      <div class="panel-head__text">
        <h3>技能</h3>
        <p>
          来自 <code>POST /v13/toolbox/skill/catalog/list</code> 与
          <code>POST /v13/toolbox/skill/list</code>。
        </p>
      </div>
      <div class="panel-head__actions">
        <t-button variant="outline" size="small" :loading="loading" @click="reload">
          <template #icon><t-icon name="refresh" size="16px" /></template>
          刷新
        </t-button>
        <t-button theme="primary" size="small" @click="registerVisible = true">
          <template #icon><t-icon name="add" size="16px" /></template>
          注册技能包
        </t-button>
      </div>
    </div>

    <t-alert v-if="error" theme="error" :message="error" class="panel-alert" />

    <!-- ⚠️ skillsAvailable=false 不能当成「技能被清空了」 -->
    <t-alert
      v-if="!skillsAvailable && !loading"
      theme="warning"
      message="技能能力当前未就绪（skillsAvailable=false）：沙箱侧还没配好技能能力，下面列出的是已注册的技能包，实际执行可能不可用。"
      class="panel-alert"
    />

    <!-- 已装技能清单（skill/list） -->
    <div class="sub-block">
      <h4 class="sub-block__title">已装技能清单</h4>
      <EmptyState
        v-if="installedSkills.length === 0"
        compact
        icon="app"
        title="清单里没有技能"
        description="POST /v13/toolbox/skill/list 没有返回任何技能。"
      />
      <div v-else class="chip-list">
        <div v-for="skill in installedSkills" :key="skill.name" class="chip">
          <span class="chip__name">{{ skill.name }}</span>
          <span class="chip__desc">{{ skill.description || '暂无说明' }}</span>
        </div>
      </div>
    </div>

    <!-- 技能目录（catalog/list） -->
    <div class="sub-block">
      <h4 class="sub-block__title">技能目录</h4>
      <t-loading :loading="loading" size="small">
        <EmptyState
          v-if="catalog.length === 0 && !error"
          compact
          icon="package"
          title="还没有注册技能包"
          description="注册一个技能包（zip 的 HTTP 地址），后端会拉下来存好。"
        >
          <t-button theme="primary" @click="registerVisible = true">注册技能包</t-button>
        </EmptyState>

        <div v-else class="resource-list">
          <article v-for="item in catalog" :key="item.id" class="resource-row">
            <div class="resource-row__main">
              <div class="resource-row__title">
                <span class="resource-row__name">{{ item.name }}</span>
                <t-tag v-if="item.version" theme="default" variant="light" size="small">
                  v{{ item.version }}
                </t-tag>
                <t-tag
                  :theme="item.installations.length > 0 ? 'success' : 'default'"
                  variant="light"
                  size="small"
                >
                  {{ item.installations.length > 0 ? `已装到 ${item.installations.length} 个沙箱` : '未安装' }}
                </t-tag>
              </div>
              <p class="resource-row__desc">{{ item.description || '暂无说明' }}</p>
              <p class="resource-row__meta">
                <span>ID {{ item.id }}</span>
                <span v-if="item.bundleSha256">sha256 {{ item.bundleSha256.slice(0, 12) }}…</span>
                <span v-if="item.createTime">注册于 {{ item.createTime }}</span>
              </p>
              <!-- 安装记录 -->
              <div v-if="item.installations.length > 0" class="install-list">
                <div v-for="inst in item.installations" :key="inst.sandboxConfigId" class="install-row">
                  <span class="install-row__name">
                    {{ inst.sandboxConfigName || inst.sandboxConfigId }}
                  </span>
                  <t-tag
                    :theme="inst.status === 'installed' ? 'success' : 'warning'"
                    variant="light"
                    size="small"
                  >
                    {{ inst.status || '未知' }}
                  </t-tag>
                  <span v-if="inst.error" class="install-row__error">{{ inst.error }}</span>
                </div>
              </div>
            </div>

            <div class="resource-row__actions">
              <t-button variant="text" size="small" @click="openInstall(item)">安装</t-button>
              <t-button
                variant="text"
                size="small"
                :loading="fileListId === item.id"
                @click="openFiles(item)"
              >
                文件
              </t-button>
              <t-button variant="text" theme="danger" size="small" @click="confirmDelete(item)">
                删除
              </t-button>
            </div>
          </article>
        </div>
      </t-loading>
    </div>

    <!-- 注册技能包 -->
    <t-dialog
      v-model:visible="registerVisible"
      header="注册技能包"
      :confirm-btn="{ content: '注册', theme: 'primary', loading: registering }"
      cancel-btn="取消"
      :close-on-esc="true"
      :close-on-overlay-click="false"
      width="560px"
      @confirm="handleRegister"
    >
      <t-form :data="registerForm" label-align="top">
        <t-form-item label="技能包地址（必须是带 scheme 的 URL，指向一个 zip）" required>
          <t-input
            v-model="registerForm.source"
            placeholder="https://example.com/my-skill.zip"
          />
        </t-form-item>
      </t-form>
      <t-alert
        theme="info"
        message="后端会按这个地址把 zip 拉下来；包里如果有 skill.json / manifest.json，会用它的 name / version / description。"
      />
    </t-dialog>

    <!-- 安装 -->
    <t-dialog
      v-model:visible="installVisible"
      :header="`安装技能 · ${installTarget?.name ?? ''}`"
      :confirm-btn="{ content: '安装', theme: 'primary', loading: installing }"
      cancel-btn="取消"
      :close-on-esc="true"
      :close-on-overlay-click="false"
      width="560px"
      @confirm="handleInstall"
    >
      <t-form :data="installForm" label-align="top">
        <t-form-item label="沙箱配置 ID（多个用逗号分隔）" required>
          <t-input v-model="installForm.sandboxConfigIds" placeholder="sandbox-a, sandbox-b" />
        </t-form-item>
        <t-form-item label="沙箱显示名（可选，格式 ID=名称，每行一个）">
          <t-textarea v-model="installForm.sandboxNames" placeholder="sandbox-a=默认沙箱" />
        </t-form-item>
      </t-form>
      <t-alert
        v-if="installResult"
        :theme="Object.keys(installResult.errors).length > 0 ? 'warning' : 'success'"
        :message="installResultMessage"
      />
    </t-dialog>

    <!-- 文件清单 + 内容 -->
    <t-dialog
      v-model:visible="filesVisible"
      :header="`技能包文件 · ${filesTarget?.name ?? ''}`"
      :footer="false"
      :close-on-esc="true"
      width="860px"
    >
      <t-alert v-if="filesError" theme="error" :message="filesError" class="panel-alert" />
      <div class="files-layout">
        <div class="files-side">
          <EmptyState
            v-if="files.length === 0 && !filesError"
            compact
            icon="folder"
            title="包里没有文件"
            description="POST /v13/toolbox/skill/file/list 返回空。"
          />
          <button
            v-for="file in files"
            :key="file.path"
            type="button"
            class="file-item"
            :class="{ 'is-active': file.path === selectedPath }"
            @click="openFileContent(file.path)"
          >
            <span class="file-item__path">{{ file.path }}</span>
            <span class="file-item__size">{{ file.size }} B</span>
          </button>
        </div>
        <div class="files-main">
          <EmptyState
            v-if="!fileContent && !contentLoading"
            compact
            icon="file"
            title="选一个文件看内容"
            description="点左侧的文件名，这里会显示后端返回的内容。"
          />
          <t-loading :loading="contentLoading" size="small">
            <div v-if="fileContent" class="file-content">
              <div class="file-content__head">
                <span class="file-content__path">{{ fileContent.path }}</span>
                <t-tag theme="default" variant="light" size="small">
                  {{ fileContent.mediaType || '未知类型' }}
                </t-tag>
                <t-tag theme="default" variant="light" size="small">
                  {{ fileContent.encoding || '未知编码' }}
                </t-tag>
                <span class="file-content__size">{{ fileContent.size }} B</span>
                <t-tag v-if="fileContent.truncated" theme="warning" variant="light" size="small">
                  已截断
                </t-tag>
              </div>
              <t-alert
                v-if="fileContent.binary"
                theme="info"
                message="这是二进制文件，后端给的是 base64 编码内容，不做在线渲染。"
              />
              <pre v-else class="file-content__body">{{ fileContent.content }}</pre>
            </div>
          </t-loading>
        </div>
      </div>
    </t-dialog>

    <!-- 删除确认 -->
    <t-dialog
      v-model:visible="deleteVisible"
      header="删除技能"
      :confirm-btn="{ content: '删除', theme: 'danger', loading: deleting }"
      cancel-btn="取消"
      :close-on-esc="true"
      :close-on-overlay-click="false"
      @confirm="handleDelete"
    >
      确定要删除技能「{{ pendingDelete?.name }}」吗？它的安装记录和包体会一并删掉，不可恢复。
    </t-dialog>
  </section>
</template>

<script setup lang="ts">
/**
 * 技能面板
 * ---------------------------------------------------------------
 * 覆盖 `/v13/toolbox/skill/**` 全部 7 个端点：
 * list / catalog/list / catalog/register / catalog/install /
 * catalog/delete / file/list / GET file/content。
 *
 * ⚠️ **三个必须记住的口径**：
 *   1. `skillsAvailable=false` ≠ 「技能被清空了」—— 是沙箱侧能力没配好，
 *      界面必须提示，不能只给一个空列表。
 *   2. `catalog/install` 的**部分失败不算 HTTP 错误** ——
 *      出参是 `{ installs, errors }`，要自己看 `errors`。
 *   3. `register` 的 `source` 必须是**带 scheme 的 URL**（后端走 HTTP 拉 zip），
 *      传裸字符串会报 `URI with undefined scheme`。
 */
import { computed, onMounted, ref } from 'vue'
import { MessagePlugin } from 'tdesign-vue-next'
import EmptyState from '@/components/EmptyState.vue'
import {
  deleteSkill,
  getSkillFileContent,
  installSkill,
  listSkillCatalog,
  listSkillFiles,
  listSkills,
  registerSkill,
} from '@/api/toolbox'
import type {
  SkillCatalogItem,
  SkillFile,
  SkillFileContent,
  SkillInfo,
  SkillInstallResult,
} from '@/types/toolbox'

const emit = defineEmits<{
  /** 目录有增删 → 让外层刷新角标 */
  (e: 'changed'): void
}>()

/* ==================================================================
 * 数据
 * ================================================================== */

const catalog = ref<SkillCatalogItem[]>([])
const installedSkills = ref<SkillInfo[]>([])
const skillsAvailable = ref(true)
const loading = ref(false)
const error = ref('')

async function reload(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    // 两个端点都拉 —— 目录是「注册了什么」，清单是「装了什么」
    const [catalogList, skillList] = await Promise.all([listSkillCatalog(), listSkills()])
    catalog.value = Array.isArray(catalogList) ? catalogList : []
    installedSkills.value = Array.isArray(skillList?.skills) ? skillList.skills : []
    skillsAvailable.value = skillList?.skillsAvailable !== false
  } catch (err) {
    catalog.value = []
    installedSkills.value = []
    error.value = err instanceof Error ? err.message : '技能数据加载失败'
  } finally {
    loading.value = false
  }
}

/* ==================================================================
 * 注册
 * ================================================================== */

const registerVisible = ref(false)
const registering = ref(false)
/**
 * 表单对象一律用 `ref()` 而不是 `reactive()`。
 *
 * ⚠️ 实测：`<t-form :data="X">` + `v-model="X.prop"` 这种组合下，
 * vue-tsc 会给绑定追加 `.value`（对 ref 正确，对 reactive 报
 * `Property 'value' does not exist`）。改用 ref 后类型检查通过。
 */
const registerForm = ref({ source: '' })

async function handleRegister(): Promise<void> {
  const source = registerForm.value.source.trim()
  if (!source) {
    MessagePlugin.warning('技能包地址不能为空')
    return
  }
  registering.value = true
  try {
    const result = await registerSkill({ source })
    MessagePlugin.success(`技能「${result.name}」已注册`)
    registerVisible.value = false
    registerForm.value.source = ''
    await reload()
    emit('changed')
  } catch (err) {
    // 拉不下来 / 不是 zip → 20073；地址没 scheme → 400
    MessagePlugin.error(err instanceof Error ? err.message : '注册技能包失败')
  } finally {
    registering.value = false
  }
}

/* ==================================================================
 * 安装
 * ================================================================== */

const installVisible = ref(false)
const installTarget = ref<SkillCatalogItem | null>(null)
const installing = ref(false)
const installResult = ref<SkillInstallResult | null>(null)
const installForm = ref({ sandboxConfigIds: '', sandboxNames: '' })

/** `ID=名称` 多行文本 → map */
function parseNameMap(text: string): Record<string, string> {
  const out: Record<string, string> = {}
  text.split('\n').forEach((line) => {
    const trimmed = line.trim()
    if (!trimmed) return
    const idx = trimmed.indexOf('=')
    if (idx <= 0) return
    out[trimmed.slice(0, idx).trim()] = trimmed.slice(idx + 1).trim()
  })
  return out
}

/** 安装结果 → 一句中文结论 */
const installResultMessage = computed(() => {
  const result = installResult.value
  if (!result) return ''
  const okCount = Object.keys(result.installs ?? {}).length
  const errorEntries = Object.entries(result.errors ?? {})
  if (errorEntries.length === 0) return `安装成功 ${okCount} 个沙箱`
  const detail = errorEntries.map(([id, reason]) => `${id}：${reason}`).join('；')
  return `成功 ${okCount} 个，失败 ${errorEntries.length} 个 —— ${detail}`
})

function openInstall(item: SkillCatalogItem): void {
  installTarget.value = item
  installResult.value = null
  installForm.value.sandboxConfigIds = ''
  installForm.value.sandboxNames = ''
  installVisible.value = true
}

async function handleInstall(): Promise<void> {
  const target = installTarget.value
  if (!target) return
  const ids = installForm.value.sandboxConfigIds
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)
  if (ids.length === 0) {
    MessagePlugin.warning('至少填一个沙箱配置 ID')
    return
  }
  installing.value = true
  try {
    const result = await installSkill({
      catalogId: target.id,
      sandboxConfigIds: ids,
      sandboxConfigNames: parseNameMap(installForm.value.sandboxNames),
    })
    installResult.value = result
    // ⚠️ 部分失败不是 HTTP 错误 —— 看 errors 决定提示等级
    if (Object.keys(result.errors ?? {}).length > 0) {
      MessagePlugin.warning(installResultMessage.value)
    } else {
      MessagePlugin.success(installResultMessage.value)
    }
    await reload()
  } catch (err) {
    MessagePlugin.error(err instanceof Error ? err.message : '安装失败')
  } finally {
    installing.value = false
  }
}

/* ==================================================================
 * 文件清单 + 内容
 * ================================================================== */

const filesVisible = ref(false)
const filesTarget = ref<SkillCatalogItem | null>(null)
const fileListId = ref<string | null>(null)
const filesError = ref('')
const files = ref<SkillFile[]>([])
const selectedPath = ref('')
const contentLoading = ref(false)
const fileContent = ref<SkillFileContent | null>(null)

async function openFiles(item: SkillCatalogItem): Promise<void> {
  filesTarget.value = item
  fileListId.value = item.id
  filesError.value = ''
  files.value = []
  fileContent.value = null
  selectedPath.value = ''
  filesVisible.value = true
  try {
    const list = await listSkillFiles(item.id)
    files.value = Array.isArray(list) ? list : []
  } catch (err) {
    filesError.value = err instanceof Error ? err.message : '读取文件清单失败'
  } finally {
    fileListId.value = null
  }
}

async function openFileContent(path: string): Promise<void> {
  const target = filesTarget.value
  if (!target) return
  selectedPath.value = path
  contentLoading.value = true
  fileContent.value = null
  try {
    fileContent.value = await getSkillFileContent(target.id, path)
  } catch (err) {
    // 路径不存在 → 20070「文件不存在:xxx」
    MessagePlugin.error(err instanceof Error ? err.message : '读取文件内容失败')
  } finally {
    contentLoading.value = false
  }
}

/* ==================================================================
 * 删除
 * ================================================================== */

const deleteVisible = ref(false)
const deleting = ref(false)
const pendingDelete = ref<SkillCatalogItem | null>(null)

function confirmDelete(item: SkillCatalogItem): void {
  pendingDelete.value = item
  deleteVisible.value = true
}

async function handleDelete(): Promise<void> {
  const target = pendingDelete.value
  if (!target) return
  deleting.value = true
  try {
    await deleteSkill(target.id)
    MessagePlugin.success(`技能「${target.name}」已删除`)
    deleteVisible.value = false
    pendingDelete.value = null
    await reload()
    emit('changed')
  } catch (err) {
    MessagePlugin.error(err instanceof Error ? err.message : '删除失败')
  } finally {
    deleting.value = false
  }
}

onMounted(() => {
  void reload()
})
</script>

<style lang="less" scoped>
.toolbox-panel {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
}

.panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-4);
  flex-wrap: wrap;

  &__text {
    h3 {
      margin: 0;
      font-size: var(--app-text-lg);
      font-weight: 600;
      line-height: 24px;
    }

    p {
      margin: var(--app-space-1) 0 0;
      color: var(--td-text-color-secondary);
      font-size: var(--app-text-sm);
      line-height: 20px;
    }

    code {
      font-family: var(--app-font-family-mono);
      font-size: var(--app-text-xs);
    }
  }

  &__actions {
    display: flex;
    align-items: center;
    gap: var(--app-space-2);
  }
}

.panel-alert {
  margin-bottom: var(--app-space-3);
}

.sub-block {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);

  &__title {
    margin: 0;
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-sm);
    font-weight: 600;
    line-height: 20px;
  }
}

.chip-list {
  display: flex;
  gap: var(--app-space-2);
  flex-wrap: wrap;
}

.chip {
  display: flex;
  align-items: baseline;
  gap: var(--app-space-2);
  padding: var(--app-space-2) var(--app-space-3);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-pill);
  background: var(--td-bg-color-container);

  &__name {
    font-size: var(--app-text-sm);
    font-weight: 600;
    color: var(--td-text-color-primary);
  }

  &__desc {
    color: var(--td-text-color-placeholder);
    font-size: var(--app-text-xs);
  }
}

.resource-list {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
}

.resource-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--app-space-4);
  padding: var(--app-space-4);
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-md);
  background: var(--td-bg-color-container);
  flex-wrap: wrap;

  &__main {
    flex: 1;
    min-width: 0;
  }

  &__title {
    display: flex;
    align-items: center;
    gap: var(--app-space-2);
    flex-wrap: wrap;
  }

  &__name {
    font-size: var(--app-text-md);
    font-weight: 600;
    color: var(--td-text-color-primary);
  }

  &__desc {
    margin: var(--app-space-2) 0 0;
    color: var(--td-text-color-secondary);
    font-size: var(--app-text-sm);
    line-height: 20px;
  }

  &__meta {
    display: flex;
    gap: var(--app-space-4);
    flex-wrap: wrap;
    margin: var(--app-space-2) 0 0;
    color: var(--td-text-color-placeholder);
    font-size: var(--app-text-xs);
    line-height: 18px;
  }

  &__actions {
    display: flex;
    align-items: center;
    gap: var(--app-space-1);
    flex-shrink: 0;
    flex-wrap: wrap;
  }
}

.install-list {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-1);
  margin-top: var(--app-space-3);
  padding-top: var(--app-space-2);
  border-top: 1px dashed var(--td-component-stroke);
}

.install-row {
  display: flex;
  align-items: center;
  gap: var(--app-space-2);
  flex-wrap: wrap;

  &__name {
    font-family: var(--app-font-family-mono);
    font-size: var(--app-text-xs);
    color: var(--td-text-color-secondary);
  }

  &__error {
    color: var(--td-error-color);
    font-size: var(--app-text-xs);
  }
}

.files-layout {
  display: flex;
  gap: var(--app-space-4);
  min-height: 320px;
}

.files-side {
  flex: 0 0 240px;
  display: flex;
  flex-direction: column;
  gap: var(--app-space-1);
  overflow-y: auto;
}

.files-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.file-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-2);
  padding: var(--app-space-2) var(--app-space-3);
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--td-text-color-primary);
  font: inherit;
  font-size: var(--app-text-sm);
  text-align: left;
  cursor: pointer;

  &:hover {
    background: var(--td-bg-color-container-hover);
  }

  &.is-active {
    background: var(--td-bg-color-secondarycontainer);
    color: var(--td-text-color-brand);
  }

  &__path {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__size {
    flex-shrink: 0;
    color: var(--td-text-color-placeholder);
    font-size: var(--app-text-xs);
  }
}

.file-content {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-2);
  min-width: 0;

  &__head {
    display: flex;
    align-items: center;
    gap: var(--app-space-2);
    flex-wrap: wrap;
  }

  &__path {
    font-family: var(--app-font-family-mono);
    font-size: var(--app-text-sm);
    font-weight: 600;
    color: var(--td-text-color-primary);
  }

  &__size {
    color: var(--td-text-color-placeholder);
    font-size: var(--app-text-xs);
  }

  &__body {
    margin: 0;
    padding: var(--app-space-3);
    max-height: 380px;
    overflow: auto;
    border: 1px solid var(--td-component-stroke);
    border-radius: var(--app-radius-sm);
    background: var(--td-bg-color-secondarycontainer);
    color: var(--td-text-color-primary);
    font-family: var(--app-font-family-mono);
    font-size: var(--app-text-xs);
    line-height: 18px;
    white-space: pre-wrap;
    word-break: break-all;
  }
}
</style>
