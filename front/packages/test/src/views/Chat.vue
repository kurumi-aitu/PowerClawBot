<script setup lang="ts">
import { useRouter } from 'vue-router';
import { SampleChatLayout, useChatStore, getTokenStorageConfig } from '@xyxandwxx/agent-chat';

const router = useRouter();
const chatStore = useChatStore();

// 注册 Token 过期/无效回调，跳转登录页
chatStore.setOnTokenExpired((code, message) => {
  const { accessTokenKey, refreshTokenKey, userInfoKey } = getTokenStorageConfig();
  localStorage.removeItem(accessTokenKey);
  localStorage.removeItem(refreshTokenKey);
  localStorage.removeItem(userInfoKey);
  console.log('Token 过期或无效，跳转登录页', code, message);
  router.push({ name: 'Login' });
});
</script>

<template>
  <SampleChatLayout theme="dark" 
  :show-agent-info="false" />
</template>

<style scoped>
/* 使用 SampleChatLayout 后无需额外样式 */
</style>
