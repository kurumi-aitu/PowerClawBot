<script setup lang="ts">
import { computed } from 'vue'
import { useUserStore } from '@xyxandwxx/agent-chat'
import LoginPage from './views/LoginPage.vue'

const userStore = useUserStore()
const isLoggedIn = computed(() => userStore.isLoggedIn)
</script>

<template>
  <LoginPage v-if="!isLoggedIn" />
  <router-view v-else />
</template>
