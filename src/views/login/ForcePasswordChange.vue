<template>
  <div class="pwd-page">
    <div class="pwd-card">
      <div class="pwd-header">
        <t-icon name="secured" size="24px" class="pwd-header__icon" />
        <h1 class="pwd-header__title">修改初始密码</h1>
        <p class="pwd-header__desc">
          当前账号仍在使用初始密码，<strong>必须先修改才能继续使用</strong>。
          新密码至少 8 位，且不能与原密码相同。
        </p>
      </div>

      <t-alert
        v-if="errorText"
        class="pwd-alert"
        theme="error"
        :message="errorText"
        closable
        @close="errorText = ''"
      />

      <t-alert
        v-if="logoutText"
        class="pwd-alert"
        theme="warning"
        :message="logoutText"
      />

      <!-- 表单对象必须用 ref()，不能用 reactive()（见 LoginView.vue 的同类注释） -->
      <t-form ref="formRef" :data="form" label-align="top" @submit="handleSubmit">
        <t-form-item label="原密码">
          <t-input
            v-model="form.oldPassword"
            class="pwd-field"
            type="password"
            placeholder="请输入当前密码"
            autocomplete="current-password"
            :maxlength="128"
            :disabled="submitting"
          />
        </t-form-item>

        <t-form-item label="新密码">
          <t-input
            v-model="form.newPassword"
            class="pwd-field"
            type="password"
            placeholder="至少 8 位，且不能与原密码相同"
            autocomplete="new-password"
            :maxlength="128"
            :disabled="submitting"
          />
        </t-form-item>

        <t-form-item label="确认新密码">
          <t-input
            v-model="form.confirmPassword"
            class="pwd-field"
            type="password"
            placeholder="再输入一次新密码"
            autocomplete="new-password"
            :maxlength="128"
            :disabled="submitting"
            @enter="handleSubmit"
          />
        </t-form-item>

        <t-button
          class="pwd-submit"
          theme="primary"
          block
          size="large"
          type="submit"
          :loading="submitting"
          :disabled="!canSubmit"
        >
          提交并重新登录
        </t-button>
      </t-form>

      <t-button class="pwd-back" variant="text" block :disabled="submitting" @click="goLogin">
        返回登录页
      </t-button>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 强制改密页 —— `POST /v1/auth/password`
 * ---------------------------------------------------------------
 * 后端真源：`smartqa-auth/.../controller/AuthController.java`
 *          `smartqa-service/docs/AUTH-WIRING-GUIDE.md` §5
 *
 * 🔴 **改密成功后必须重新登录** —— 后端会吊销该用户的**全部**旧 token，
 *    当前这一枚也一起作废（`changePassword()` 已经清了本地会话）。
 *    所以这里跳回登录页，而不是直接进首页。
 *
 * ⚠️ **改密和登出必须带 token** —— 后端 `AuthService.changePassword()` 调
 *    `AuthContext.requireUserId()`，没 token 直接 401。
 *
 * 错误码：`400` + `20095` 原密码不对；`400` + `20096` 新密码不合规。
 */
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { MessagePlugin, type FormInstanceFunctions } from 'tdesign-vue-next'
import { changePassword } from '@/api/auth'
import { AUTH_ERROR_CODE } from '@/utils/auth'

/** 新密码最小长度（后端规则：至少 8 位） */
const MIN_PASSWORD_LENGTH = 8

const route = useRoute()
const router = useRouter()

const formRef = ref<FormInstanceFunctions | null>(null)

/** 表单对象 —— 必须用 ref（见上方注释） */
const form = ref({ oldPassword: '', newPassword: '', confirmPassword: '' })

const submitting = ref(false)
const errorText = ref('')
/** 改密成功后提示「需要重新登录」 */
const logoutText = ref('')

const canSubmit = computed(
  () =>
    form.value.oldPassword.length > 0 &&
    form.value.newPassword.length >= MIN_PASSWORD_LENGTH &&
    form.value.confirmPassword.length > 0,
)

/** 改密后要去的页面（登录页带过来的 redirect） */
function redirectTarget(): string {
  const raw = route.query.redirect
  const target = typeof raw === 'string' ? raw : ''
  if (!target.startsWith('/') || target.startsWith('//')) return '/'
  return target
}

/** 按错误码给出准确的中文提示 */
function describeError(err: unknown): string {
  const code = (err as { errorCode?: string | null } | null)?.errorCode ?? null
  switch (code) {
    case AUTH_ERROR_CODE.OLD_PASSWORD_WRONG:
      return '原密码不正确'
    case AUTH_ERROR_CODE.PASSWORD_INVALID:
      return `新密码不满足规则：至少 ${MIN_PASSWORD_LENGTH} 位，且不能与原密码相同`
    case AUTH_ERROR_CODE.TOKEN_INVALID:
    case AUTH_ERROR_CODE.REQUIRED:
      return '登录状态已失效，请重新登录后再修改密码'
    case AUTH_ERROR_CODE.SERVICE_UNAVAILABLE:
      return '服务暂时不可用，请稍后重试'
    default:
      return err instanceof Error && err.message ? err.message : '修改密码失败'
  }
}

async function handleSubmit(): Promise<void> {
  if (submitting.value) return
  const { oldPassword, newPassword, confirmPassword } = form.value
  if (!oldPassword || !newPassword) {
    errorText.value = '请填写原密码和新密码'
    return
  }
  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    errorText.value = `新密码至少 ${MIN_PASSWORD_LENGTH} 位`
    return
  }
  if (newPassword === oldPassword) {
    errorText.value = '新密码不能与原密码相同'
    return
  }
  if (newPassword !== confirmPassword) {
    errorText.value = '两次输入的新密码不一致'
    return
  }

  submitting.value = true
  errorText.value = ''
  try {
    await changePassword({ oldPassword, newPassword })
    MessagePlugin.success('密码已修改，请用新密码重新登录')
    // 旧 token 全部作废了 —— 回登录页重新登录
    logoutText.value = '密码已修改，原登录状态已失效，请重新登录。'
    await router.replace({ path: '/login', query: { redirect: redirectTarget() } })
  } catch (err) {
    errorText.value = describeError(err)
  } finally {
    submitting.value = false
  }
}

async function goLogin(): Promise<void> {
  await router.replace({ path: '/login', query: { redirect: redirectTarget() } })
}
</script>

<style lang="less" scoped>
.pwd-page {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  padding: var(--app-space-6);
  box-sizing: border-box;
  background: var(--td-bg-color-page);
  color: var(--td-text-color-primary);
}

.pwd-card {
  width: 100%;
  max-width: 420px;
  padding: var(--app-space-8);
  box-sizing: border-box;
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--app-radius-xl);
  background: var(--td-bg-color-container);
  box-shadow: var(--td-shadow-2);
}

.pwd-header {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--app-space-2);
  margin-bottom: var(--app-space-6);
  text-align: center;
}

.pwd-header__icon {
  color: var(--td-brand-color);
}

.pwd-header__title {
  margin: 0;
  color: var(--td-text-color-primary);
  font-size: var(--app-text-2xl);
  font-weight: 600;
  line-height: 28px;
}

.pwd-header__desc {
  margin: 0;
  color: var(--td-text-color-secondary);
  font-size: var(--app-text-sm);
  line-height: 20px;
}

.pwd-alert {
  margin-bottom: var(--app-space-4);
}

.pwd-field {
  width: 100%;
}

.pwd-submit {
  margin-top: var(--app-space-2);
}

.pwd-back {
  margin-top: var(--app-space-3);
  color: var(--td-text-color-secondary);
}
</style>
