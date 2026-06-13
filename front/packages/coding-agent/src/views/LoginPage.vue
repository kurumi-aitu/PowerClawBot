<script setup lang="ts">
import { ref, inject } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Monitor } from '@element-plus/icons-vue'
import { login, type LoginRequest } from '../api/codingAgent'

const router = useRouter()
const checkLoginStatus = inject<() => void>('checkLoginStatus')

const username = ref('')
const password = ref('')
const isSubmitting = ref(false)

const handleLogin = async () => {
  if (!username.value.trim() || !password.value.trim()) {
    ElMessage.warning('请输入用户名和密码')
    return
  }

  isSubmitting.value = true
  try {
    const data: LoginRequest = {
      username: username.value.trim(),
      password: password.value.trim()
    }
    await login(data)
    ElMessage.success('登录成功')
    // 更新登录状态
    checkLoginStatus?.()
    // 跳转到主页
    router.push('/dashboard')
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '登录失败')
  } finally {
    isSubmitting.value = false
  }
}

const handleKeyDown = (e: KeyboardEvent) => {
  if (e.key === 'Enter') {
    handleLogin()
  }
}
</script>

<template>
  <div class="login-page">
    <div class="login-card">
      <!-- Logo -->
      <div class="login-card__header">
        <div class="login-card__logo">
          <el-icon :size="28" color="#fff"><Monitor /></el-icon>
        </div>
        <h1 class="login-card__title">AI 编程助手</h1>
        <p class="login-card__subtitle">登录后开始对话式编程</p>
      </div>

      <!-- 登录表单 -->
      <el-form
        @submit.prevent="handleLogin"
        label-position="top"
        class="login-card__form"
      >
        <el-form-item label="用户名">
          <el-input
            v-model="username"
            placeholder="请输入用户名"
            size="large"
            autofocus
            @keydown="handleKeyDown"
          />
        </el-form-item>

        <el-form-item label="密码">
          <el-input
            v-model="password"
            type="password"
            placeholder="请输入密码"
            size="large"
            show-password
            @keydown="handleKeyDown"
          />
        </el-form-item>

        <el-button
          type="primary"
          size="large"
          :loading="isSubmitting"
          :disabled="!username.trim() || !password.trim()"
          class="login-card__submit"
          @click="handleLogin"
        >
          {{ isSubmitting ? '登录中...' : '登录' }}
        </el-button>
      </el-form>
    </div>
  </div>
</template>

<style scoped>
.login-page {
  width: 100%;
  height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: #0E1117;
}

.login-card {
  width: 380px;
  background-color: #161B22;
  border: 1px solid #30363d;
  border-radius: 12px;
  padding: 40px 32px;
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.4);
}

.login-card__header {
  text-align: center;
  margin-bottom: 32px;
}

.login-card__logo {
  width: 56px;
  height: 56px;
  background: linear-gradient(135deg, #2563eb, #7c3aed);
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0 auto 16px;
}

.login-card__title {
  font-size: 20px;
  font-weight: 700;
  color: #e6edf3;
  margin: 0 0 4px;
}

.login-card__subtitle {
  font-size: 13px;
  color: #8b949e;
  margin: 0;
}

.login-card__form {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.login-card__form :deep(.el-form-item__label) {
  color: #c9d1d9;
  font-size: 13px;
}

.login-card__form :deep(.el-input__wrapper) {
  background-color: #0d1117;
  border-color: #30363d;
  box-shadow: 0 0 0 1px #30363d;
}

.login-card__form :deep(.el-input__wrapper:hover) {
  box-shadow: 0 0 0 1px #58a6ff;
}

.login-card__form :deep(.el-input__wrapper.is-focus) {
  box-shadow: 0 0 0 1px #58a6ff;
}

.login-card__form :deep(.el-input__inner) {
  color: #e6edf3;
}

.login-card__submit {
  width: 100%;
  margin-top: 8px;
  height: 40px;
  font-size: 14px;
  font-weight: 600;
}
</style>
