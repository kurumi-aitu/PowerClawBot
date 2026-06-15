<script setup lang="ts">
import { ref, computed, inject } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { Monitor, HomeFilled, Files, SwitchButton, Fold, Expand } from '@element-plus/icons-vue'
import { logout } from '../api/codingAgent'

const router = useRouter()
const route = useRoute()
const checkLoginStatus = inject<() => void>('checkLoginStatus')

// 侧边栏是否折叠
const isCollapsed = ref(false)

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

// 当前激活的菜单
const activeMenu = computed(() => {
  const name = route.name as string
  if (name === 'Dashboard') return '/dashboard'
  if (name === 'Templates') return '/templates'
  if (name === 'ProjectDetail') return '/dashboard'
  return '/dashboard'
})

// 切换折叠
const toggleCollapse = () => {
  isCollapsed.value = !isCollapsed.value
}

// 菜单选择
const handleMenuSelect = (index: string) => {
  router.push(index)
}

// 退出登录
const handleLogout = () => {
  logout()
  checkLoginStatus?.()
  router.push('/login')
}
</script>

<template>
  <div class="app-layout">
    <!-- 左侧菜单 -->
    <aside class="app-sidebar" :class="{ 'app-sidebar--collapsed': isCollapsed }">
      <!-- Logo -->
      <div class="app-sidebar__logo" @click="router.push('/dashboard')">
        <el-icon :size="24"><Monitor /></el-icon>
        <span v-show="!isCollapsed" class="app-sidebar__logo-text">AI 编程助手</span>
      </div>

      <!-- 菜单 -->
      <el-menu
        :default-active="activeMenu"
        :collapse="isCollapsed"
        class="app-sidebar__menu"
        @select="handleMenuSelect"
      >
        <el-menu-item index="/dashboard">
          <el-icon><HomeFilled /></el-icon>
          <template #title>主页</template>
        </el-menu-item>
        <el-menu-item index="/templates">
          <el-icon><Files /></el-icon>
          <template #title>模板管理</template>
        </el-menu-item>
      </el-menu>

      <!-- 底部用户信息 -->
      <div class="app-sidebar__footer">
        <el-button text @click="toggleCollapse" class="app-sidebar__collapse-btn">
          <el-icon>
            <Fold v-if="!isCollapsed" />
            <Expand v-else />
          </el-icon>
        </el-button>
        <div v-show="!isCollapsed" class="app-sidebar__user">
          <span class="app-sidebar__username">{{ username }}</span>
          <el-button text size="small" @click="handleLogout">
            <el-icon><SwitchButton /></el-icon>
          </el-button>
        </div>
      </div>
    </aside>

    <!-- 右侧内容 -->
    <main class="app-main">
      <router-view />
    </main>
  </div>
</template>

<style scoped>
.app-layout {
  display: flex;
  height: 100vh;
  width: 100%;
  background-color: #0E1117;
  color: #c9d1d9;
}

/* 侧边栏 */
.app-sidebar {
  display: flex;
  flex-direction: column;
  width: 220px;
  background-color: #161b22;
  border-right: 1px solid #30363d;
  transition: width 0.3s ease;
  overflow: hidden;
  flex-shrink: 0;
}

.app-sidebar--collapsed {
  width: 64px;
}

/* Logo */
.app-sidebar__logo {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 56px;
  padding: 0 20px;
  cursor: pointer;
  color: #58a6ff;
  flex-shrink: 0;
  white-space: nowrap;
}

.app-sidebar__logo:hover {
  color: #79c0ff;
}

.app-sidebar__logo-text {
  font-size: 16px;
  font-weight: 600;
}

/* 菜单 */
.app-sidebar__menu {
  flex: 1;
  border-right: none;
  background-color: transparent;
  overflow-y: auto;
  overflow-x: hidden;
}

.app-sidebar__menu:not(.el-menu--collapse) {
  width: 100%;
}

:deep(.el-menu-item) {
  color: #c9d1d9;
  height: 48px;
  line-height: 48px;
}

:deep(.el-menu-item:hover) {
  background-color: rgba(88, 166, 255, 0.1);
}

:deep(.el-menu-item.is-active) {
  color: #58a6ff;
  background-color: rgba(88, 166, 255, 0.15);
}

:deep(.el-menu--collapse .el-menu-item) {
  padding: 0 20px;
}

/* 底部 */
.app-sidebar__footer {
  display: flex;
  flex-direction: column;
  padding: 12px;
  border-top: 1px solid #30363d;
  flex-shrink: 0;
}

.app-sidebar__collapse-btn {
  color: #8b949e;
  width: 100%;
  justify-content: center;
}

.app-sidebar__collapse-btn:hover {
  color: #c9d1d9;
}

.app-sidebar__user {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 4px;
  margin-top: 8px;
}

.app-sidebar__username {
  font-size: 13px;
  color: #8b949e;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 主内容区 */
.app-main {
  flex: 1;
  overflow: auto;
  min-width: 0;
}
</style>
