<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useRouter } from 'vue-router';
import axios from 'axios';
import MainLayout from './layouts/MainLayout.vue';
import { useChatStore, useUserStore } from '@xyxandwxx/agent-chat';
import { initAgentChatConfig } from '@xyxandwxx/agent-chat';
import { configApi } from './api/index.js';
import { ElMessage } from 'element-plus';
import { setAppInitialized } from './router/index.js';

const route = useRoute();
const router = useRouter();
const chatStore = useChatStore();
const userStore = useUserStore();

// 注册 token 异常回调
// WebSocket 认证失败或 HTTP 401/403 时触发
userStore.setOnTokenExpiredCallback((code, message) => {
  console.warn('[App] Token expired:', code, message);
  ElMessage.warning('登录已过期，请重新登录');
  router.push('/login');
});

// 判断是否需要布局（登录和注册页面不需要）
const needsLayout = computed(() => {
  return route.meta.requiresAuth !== false;
});

// 加载聊天设置
const loadChatSettings = async () => {
  try {
    const res = await configApi.get();
    if (res.success && res.data?.chatSettings) {
      chatStore.showToolCallLog = res.data.chatSettings.showToolCallLog ?? true;
    }
  } catch (error) {
    console.error('[App] Failed to load chat settings:', error);
  }
};

// 同步初始化登录状态（从 localStorage 恢复 token 和用户信息）
userStore.init().then(() => {
  console.log('用户信息初始化完成')
  setAppInitialized(true);
});

// 已登录时异步加载聊天设置（不阻塞初始化）
if (userStore.isLoggedIn) {
  loadChatSettings();
}

</script>

<template>
  <MainLayout v-if="needsLayout" />
  <router-view v-else />
</template>

<style>
:root {
  --bg-primary: #ffffff;
  --bg-secondary: #f5f5f5;
  --text-primary: #303133;
  --text-secondary: #606266;

  /* Element Plus 变量 */
  --el-bg-color: #ffffff;
  --el-bg-color-page: #f5f5f5;
  --el-bg-color-overlay: #ffffff;
  --el-text-color-primary: #303133;
  --el-text-color-regular: #606266;
  --el-text-color-secondary: #909399;
  --el-text-color-placeholder: #a8abb2;
  --el-border-color: #dcdfe6;
  --el-border-color-light: #e4e7ed;
  --el-border-color-lighter: #ebeef5;
  --el-border-color-extra-light: #f2f6fc;
  --el-fill-color: #f0f2f5;
  --el-fill-color-light: #f5f7fa;
  --el-fill-color-lighter: #fafafa;
  --el-fill-color-extra-light: #fafcff;
  --el-fill-color-dark: #ebedf0;
  --el-fill-color-darker: #e6e8eb;
  --el-fill-color-blank: #ffffff;
}

.dark {
  --bg-primary: #1f1f1f;
  --bg-secondary: #2d2d2d;
  --text-primary: #ffffff;
  --text-secondary: #d0d0d0;

  /* Element Plus 暗色主题变量 */
  --el-bg-color: #1f1f1f;
  --el-bg-color-page: #141414;
  --el-bg-color-overlay: #1d1e1f;
  --el-text-color-primary: #e5eaf3;
  --el-text-color-regular: #cfd3dc;
  --el-text-color-secondary: #a3a6ad;
  --el-text-color-placeholder: #8d9095;
  --el-border-color: #4c4d4f;
  --el-border-color-light: #414243;
  --el-border-color-lighter: #363637;
  --el-border-color-extra-light: #2b2b2c;
  --el-fill-color: #303030;
  --el-fill-color-light: #262727;
  --el-fill-color-lighter: #1d1d1d;
  --el-fill-color-extra-light: #191919;
  --el-fill-color-dark: #39393a;
  --el-fill-color-darker: #424243;
  --el-fill-color-blank: #000000;
}

* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
  background-color: var(--bg-primary);
  color: var(--text-primary);
}

#app {
  height: 100vh;
}
</style>
