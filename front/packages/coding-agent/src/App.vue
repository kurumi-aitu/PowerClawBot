<script setup lang="ts">
import { computed } from 'vue'
import LoginPage from './views/LoginPage.vue'

// 检查是否已登录（通过 localStorage 中的 token 判断）
const isLoggedIn = computed(() => {
  const token = localStorage.getItem('power_claw_access_token')
  return !!token
})
</script>

<template>
  <LoginPage v-if="!isLoggedIn" />
  <router-view v-else />
</template>
