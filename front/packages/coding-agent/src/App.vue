<script setup lang="ts">
import { computed } from 'vue'
import { useUserStore } from '@xyxandwxx/agent-chat'
import LoginPage from './views/LoginPage.vue'
import MainLayout from './views/MainLayout.vue'

const userStore = useUserStore()
const isLoggedIn = computed(() => userStore.isLoggedIn)
</script>

<template>
  <LoginPage v-if="!isLoggedIn" />
  <MainLayout v-else />
</template>
