<script setup lang="ts">
import { watch, onMounted } from 'vue';
import { useChatStore, useUserStore } from '@xyxandwxx/agent-chat';

const chatStore = useChatStore();
const userStore = useUserStore();

// 监听登录状态，登录后连接 WebSocket，登出后断开
watch(() => userStore.isLoggedIn, (loggedIn) => {
  if (loggedIn) {
    chatStore.connect(userStore.accessToken || undefined);
  } else {
    chatStore.disconnect();
  }
}, { immediate: true });

onMounted(() => {
  userStore.initFromStorage();
});
</script>

<template>
  <router-view />
</template>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
}

#app {
  height: 100vh;
}
</style>
