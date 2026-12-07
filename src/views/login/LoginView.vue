<template>
  <div class="login-page">
    <div class="login-card">
      <!-- 品牌区 -->
      <div class="login-brand">
        <svg class="login-brand__mark" viewBox="0 0 24 24" width="36" height="36" aria-hidden="true"
          xmlns="http://www.w3.org/2000/svg">
          <rect x="0.5" y="0.5" width="23" height="23" rx="6" fill="var(--td-brand-color)" />
          <path
            d="M6.3 12.2c0-2.3 1.8-4.1 3.6-4.1 1.3 0 2.2.7 2.5 1.7.3-1 1.3-1.7 2.5-1.7 1.8 0 3.6 1.8 3.6 4.1 0 2.6-2.2 4.6-6.1 5.9-3.9-1.3-6.1-3.3-6.1-5.9Z"
            fill="#fff"
          />
        </svg>
        <h1 class="login-brand__title">SmartQA</h1>
        <p class="login-brand__subtitle">智能问答平台</p>
      </div>

      <t-alert
        v-if="errorText"
        class="login-alert"
        theme="error"
        :message="errorText"
        closable
        @close="errorText = ''"
      />

      <!--
        ⚠️ 表单对象必须用 ref()，不能用 reactive()：
        TDesign 的 <t-form :data> + 字段 v-model 组合下，
        reactive 会让 vue-tsc 报一个指向不到真正原因的 TS2339 假错。
      -->
      <t-form ref="formRef" :data="form" label-align="top" @submit="handleSubmit">
        <t-form-item label="用户名">
          <t-input
            v-model="form.username"
            class="login-field"
            placeholder="请输入登录名"
            autocomplete="username"
            :maxlength="64"
            :disabled="submitting"
          />
        </t-form-item>

        <t-form-item label="密码">
          <t-input
            v-model="form.password"
            class="login-field"
            type="password"
            placeholder="请输入密码"
            autocomplete="current-password"
            :maxlength="128"
            :disabled="submitting"
            @enter="handleSubmit"
          />
        </t-form-item>

        <t-button
          class="login-submit"
          theme="primary"
          block
          size="large"
          type="submit"
          :loading="submitting"
          :disabled="!canSubmit"
        >
          登录
        </t-button>
      </t-form>

      <p class="login-hint">
        忘记密码请联系管理员重置；初始密码需在首次登录后立即修改。
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 登录页 —— `POST /v1/auth/login`
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-auth/.../controller/AuthController.java`
 *          `smartqa-service/docs/AUTH-WIRING-GUIDE.md` §5
 *
 * ⚠️ **登录成功后的两个分支**：
 *   1. `mustChangePassword=false` → 直接进首页；
 *   2. `mustChangePassword=true`  → **必须先跳强制改密页**，
 *      放行到别的页面后端会一律 403（`20094`）。
 *
 * ⚠️ **登录接口是唯一免 token 的路径**（见 `AUTH_TOKEN_EXEMPT_PATHS`）。
 *    `login()` 成功后会自己把 token 写进 localStorage，这里不用管。
 *
 * ⚠️ **错误语义不能混**：
 *   - `401` + `20092` 用户名或密码不正确 → 这里就地提示；
 *   - `429` + `20098` 登录失败次数过多（锁定 15 分钟）→ **不能提示「密码错误」**；
 *   - `403` + `20093` 账号被停用；
 *   - `503` + `20099` 鉴权服务不可用。
 */
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { MessagePlugin, type FormInstanceFunctions } from 'tdesign-vue-next'
import { login } from '@/api/auth'
import { AUTH_ERROR_CODE } from '@/utils/auth'

const route = useRoute()
const router = useRouter()

const formRef = ref<FormInstanceFunctions | null>(null)

/** 表单对象 —— 必须用 ref（见上方注释） */
const form = ref({ username: '', password: '' })

const submitting = ref(false)
const errorText = ref('')

const canSubmit = computed(() => form.value.username.trim().length > 0 && form.value.password.length > 0)

/** 登录后要去的页面（守卫塞进来的 redirect） */
function redirectTarget(): string {
  const raw = route.query.redirect
  const target = typeof raw === 'string' ? raw : ''
  // ⚠️ 只接受站内相对路径，避免被拼成外站地址做钓鱼跳转
  if (!target.startsWith('/') || target.startsWith('//')) return '/'
  return target
}

/** 按错误码给出准确的中文提示（锁定的提示语必须与「密码错误」区分开） */
function describeError(err: unknown): string {
  const code = (err as { errorCode?: string | null } | null)?.errorCode ?? null
  switch (code) {
    case AUTH_ERROR_CODE.LOGIN_FAILED:
      return '用户名或密码不正确'
    case AUTH_ERROR_CODE.TOO_MANY_ATTEMPTS:
      return '登录失败次数过多，请 15 分钟后重试'
    case AUTH_ERROR_CODE.ACCOUNT_DISABLED:
      return '账号已被停用，请联系管理员'
    case AUTH_ERROR_CODE.SERVICE_UNAVAILABLE:
      return '服务暂时不可用，请稍后重试'
    default:
      return err instanceof Error && err.message ? err.message : '登录失败，请稍后重试'
  }
}

async function handleSubmit(): Promise<void> {
  if (submitting.value) return
  const username = form.value.username.trim()
  const password = form.value.password
  if (!username || !password) {
    errorText.value = '请输入用户名和密码'
    return
  }

  submitting.value = true
  errorText.value = ''
  try {
    const session = await login({ username, password })
    if (!session.token) {
      errorText.value = '登录失败：服务端没有返回访问令牌'
      return
    }
    MessagePlugin.success(`欢迎回来，${session.user?.displayName || session.user?.username || username}`)
    // 初始密码没改 → 先去强制改密页，别放行到别的页面
    const target = redirectTarget()
    if (session.mustChangePassword) {
      await router.replace({ path: '/force-password-change', query: { redirect: target } })
      return
    }
    await router.replace(target)
  } catch (err) {
    errorText.value = describeError(err)
  } finally {
    submitting.value = false
  }
}
</script>

<style lang="less" scoped>
.login-page {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  padding: var(--app-space-6);
  box-sizing: border-box;
  background: var(--td-bg-color-page);
  color: var(--td-text-color-primary);
}

.login-card {
  width: 100%;
  max-width: 380px;
  padding: var(--app-space-8);
  box-sizing: border-box;
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-xl);
  background: var(--td-bg-color-container);
  box-shadow: var(--td-shadow-2);
}

.login-brand {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--app-space-2);
  margin-bottom: var(--app-space-6);
}

.login-brand__mark {
  flex-shrink: 0;
}

.login-brand__title {
  margin: 0;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-2xl);
  font-weight: 600;
  line-height: 28px;
}

.login-brand__subtitle {
  margin: 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
  line-height: 20px;
}

.login-alert {
  margin-bottom: var(--app-space-4);
}

.login-field {
  width: 100%;
}

.login-submit {
  margin-top: var(--app-space-2);
}

.login-hint {
  margin: var(--app-space-5) 0 0;
  color: var(--td-text-color-placeholder);
  font-size: var(--app-text-xs);
  line-height: 18px;
  text-align: center;
}
</style>
