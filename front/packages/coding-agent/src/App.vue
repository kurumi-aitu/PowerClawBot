<script setup lang="ts">
import { computed, provide } from 'vue'
import { useUserStore } from '@xyxandwxx/agent-chat'
import LoginPage from './views/LoginPage.vue'

// 使用 userStore 的登录状态（从 localStorage 恢复）
const userStore = useUserStore()
const isLoggedIn = computed(() => userStore.isLoggedIn)

// 刷新登录状态（登录成功后调用，重新从 token 恢复用户信息）
const checkLoginStatus = () => {
  // 重新初始化，从 localStorage 恢复 token 和用户信息
  userStore.init()
}

// 提供给子组件
provide('isLoggedIn', isLoggedIn)
provide('checkLoginStatus', checkLoginStatus)
</script>

<template>
  <LoginPage v-if="!isLoggedIn" />
  <router-view v-else />
</template>
