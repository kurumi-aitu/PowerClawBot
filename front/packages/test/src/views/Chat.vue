<script setup lang="ts">
import { useRouter } from 'vue-router';
import { SampleChatLayout } from '@xyxandwxx/agent-chat';

const router = useRouter();

// 登出处理（SampleChatLayout 内部已处理 store 登出，这里只需跳转路由）
const handleLogout = () => {
  router.push({ name: 'Login' });
};
</script>

<template>
  <SampleChatLayout
    theme="dark"
    :show-toolbar="true"
    @logout="handleLogout"
  />
</template>

<style scoped>
/* 使用 SampleChatLayout 后无需额外样式 */
</style>
