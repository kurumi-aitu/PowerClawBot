<script setup lang="ts">
import { computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useRouter } from 'vue-router';
import axios from 'axios';
import MainLayout from './layouts/MainLayout.vue';
import { useChatStore, useUserStore } from '@xyxandwxx/agent-chat';
import { initAgentChatConfig } from '@xyxandwxx/agent-chat';
import { configApi } from './api/index.js';
import { ElMessage } from 'element-plus';

const route = useRoute();
const router = useRouter();
const chatStore = useChatStore();
const userStore = useUserStore();

// Token 存储键
const TOKEN_KEY = 'power_claw_token';

// 创建 axios 实例
const apiInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || `${window.location.origin}/api`,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json'
  }
});

// 请求拦截器：自动添加 token
apiInstance.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// 响应拦截器：统一错误处理
apiInstance.interceptors.response.use(
  (response) => {
    // 对于 blob 响应，返回完整的 response 对象
    if (response.config.responseType === 'blob') {
      return response;
    }
    return response.data;
  },
  (error) => {
    // 统一错误处理
    const message = error.response?.data?.error || error.message || '请求失败';
    console.error('API Error:', message);
    return Promise.reject(error);
  }
);

// 初始化 agent-chat 配置（只调用一次）
const isDev = import.meta.env.DEV;
initAgentChatConfig({
  api: {
    instance: apiInstance
  },
  websocket: {
    host: import.meta.env.VITE_WS_HOST || window.location.hostname,
    port: isDev
      ? parseInt(import.meta.env.VITE_WS_PORT || '3000')
      : parseInt(window.location.port || '3000'),
    path: import.meta.env.VITE_WS_PATH || '/ws'
  },
  tokenStorage: {
    token: '',
    tokenKey: TOKEN_KEY,
    userInfoKey: 'power_claw_user_info'
  }
});

// 注册 token 异常回调（init 时会自动注册到 HTTP 拦截器）
userStore.setOnTokenExpiredCallback(() => {
  console.warn('[App] Token expired, logging out');
  chatStore.disconnect();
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

// 监听登录状态，登录后连接 WebSocket，登出后断开
watch(() => userStore.isLoggedIn, (loggedIn) => {
  if (loggedIn) {
    chatStore.connect();
    loadChatSettings();
  } else {
    chatStore.disconnect();
  }
}, { immediate: true });

// 初始化登录状态（从 localStorage 恢复 token 并调 /me 验证）
userStore.init();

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
