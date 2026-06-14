<script setup lang="ts">
import { computed, inject } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { HomeFilled, Files, SwitchButton } from '@element-plus/icons-vue'
import { logout } from '../api/codingAgent'

const router = useRouter()
const route = useRoute()
const checkLoginStatus = inject<() => void>('checkLoginStatus')

// 从 localStorage 获取用户名
const username = computed(() => {
  try {
    const userInfo = localStorage.getItem('power_claw_user_info')
    if (userInfo) {
      const parsed = JSON.parse(userInfo)
      return parsed.username || parsed.id || '用户'
    }
  } catch {}
  return '用户'
})

// 检查是否已登录
const isLoggedIn = computed(() => !!localStorage.getItem('power_claw_access_token'))

// 当前是否在仪表盘页面
const isDashboard = computed(() => route.name === 'Dashboard')
// 当前是否在模板页面
const isTemplates = computed(() => route.name === 'Templates')

const goDashboard = () => router.push('/dashboard')
const goTemplates = () => router.push('/templates')
const handleLogout = () => {
  logout()
  checkLoginStatus?.()
  router.push('/login')
}
</script>

<template>
  <header class="app-header" v-if="isLoggedIn">
    <div class="app-header__left">
      <span class="app-header__logo" @click="goDashboard">AI 编程助手</span>
      <nav class="app-header__nav">
        <el-button
          :type="isDashboard ? 'primary' : 'default'"
          text
          @click="goDashboard"
        >
          <el-icon><HomeFilled /></el-icon>
          主页
        </el-button>
        <el-button
          :type="isTemplates ? 'primary' : 'default'"
          text
          @click="goTemplates"
        >
          <el-icon><Files /></el-icon>
          模板管理
        </el-button>
      </nav>
    </div>
    <div class="app-header__right">
      <span class="app-header__username">{{ username }}</span>
      <el-button text @click="handleLogout">
        <el-icon><SwitchButton /></el-icon>
        退出
      </el-button>
    </div>
  </header>
</template>

<style scoped>
.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 56px;
  padding: 0 24px;
  background-color: #0E1117;
  border-bottom: 1px solid #30363d;
  color: #c9d1d9;
}

.app-header__left {
  display: flex;
  align-items: center;
  gap: 24px;
}

.app-header__logo {
  font-size: 18px;
  font-weight: 600;
  color: #58a6ff;
  cursor: pointer;
  user-select: none;
}

.app-header__logo:hover {
  color: #79c0ff;
}

.app-header__nav {
  display: flex;
  gap: 4px;
}

.app-header__right {
  display: flex;
  align-items: center;
  gap: 16px;
}

.app-header__username {
  font-size: 14px;
  color: #8b949e;
}
</style>
