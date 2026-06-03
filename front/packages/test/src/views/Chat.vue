<script setup lang="ts">
import { useRouter } from 'vue-router';
import { AgentChatLayout } from '@xyxandwxx/agent-chat';

const router = useRouter();

// 登出处理（AgentChatLayout 内部已处理 store 登出，这里只需跳转路由）
const handleLogout = () => {
  router.push({ name: 'Login' });
};
</script>

<template>
  <AgentChatLayout
    theme="dark"
    message-list-type="sample"
    :show-toolbar="true"
    :show-agent-tabs="true"
    @logout="handleLogout"
  />
</template>

<style scoped>
/* 使用 AgentChatLayout 后无需额外样式 */
</style>
