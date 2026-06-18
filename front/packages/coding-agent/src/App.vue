<script setup lang="ts">
import { computed, provide } from 'vue'
import { useUserStore } from '@xyxandwxx/agent-chat'
import LoginPage from './views/LoginPage.vue'

// 使用 userStore 的登录状态（从 localStorage 恢复）
const userStore = useUserStore()
const isLoggedIn = computed(() => userStore.isLoggedIn)

// 提供给子组件
provide('isLoggedIn', isLoggedIn)
</script>

<template>
  <LoginPage v-if="!isLoggedIn" />
  <router-view v-else />
</template>
