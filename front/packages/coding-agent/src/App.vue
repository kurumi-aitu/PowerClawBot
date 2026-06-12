<script setup lang="ts">
import { ref, provide, onMounted } from 'vue'
import LoginPage from './views/LoginPage.vue'

// 响应式的登录状态
const isLoggedIn = ref(false)

// 检查登录状态
const checkLoginStatus = () => {
  isLoggedIn.value = !!localStorage.getItem('power_claw_access_token')
}

// 提供给子组件
provide('checkLoginStatus', checkLoginStatus)
provide('isLoggedIn', isLoggedIn)

// 初始化时检查
onMounted(() => {
  checkLoginStatus()
})
</script>

<template>
  <LoginPage v-if="!isLoggedIn" />
  <router-view v-else />
</template>
