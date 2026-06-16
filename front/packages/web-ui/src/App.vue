<script setup lang="ts">
import { computed, onMounted, watch } from 'vue';
import { useRoute } from 'vue-router';
import axios from 'axios';
import MainLayout from './layouts/MainLayout.vue';
import { useChatStore, useUserStore } from '@xyxandwxx/agent-chat';
import { initAgentChatConfig, setAccessToken, clearAccessToken } from '@xyxandwxx/agent-chat';
import { configApi } from './api/index.js';

const route = useRoute();
const chatStore = useChatStore();
const userStore = useUserStore();

// Token 存储键
const ACCESS_TOKEN_KEY = 'power_claw_access_token';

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
    const token = localStorage.getItem(ACCESS_TOKEN_KEY);
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// 响应拦截器：统一错误处理和 token 刷新
apiInstance.interceptors.response.use(
  (response) => {
    // 对于 blob 响应，返回完整的 response 对象
    if (response.config.responseType === 'blob') {
      return response;
    }
    return response.data;
  },
  async (error) => {
    const originalRequest = error.config;

    // 如果是 401 或 403 错误且不是登录、注册、刷新 token 接口
    if (
      (error.response?.status === 401 || error.response?.status === 403) &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/login') &&
      !originalRequest.url?.includes('/register') &&
      !originalRequest.url?.includes('/refresh')
    ) {
      originalRequest._retry = true;

      try {
        // 尝试刷新 token
        const refreshToken = localStorage.getItem('power_claw_refresh_token');
        if (refreshToken) {
          const response = await axios.post(
            `${apiInstance.defaults.baseURL}/users/refresh`,
            { refreshToken }
          );

          if (response.data.success && response.data.data) {
            const { accessToken, refreshToken: newRefreshToken } = response.data.data;
            localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
            localStorage.setItem('power_claw_refresh_token', newRefreshToken);

            // 重新发送原请求
            originalRequest.headers.Authorization = `Bearer ${accessToken}`;
            return apiInstance(originalRequest);
          }
        }
      } catch (refreshError) {
        // 刷新 token 失败，清除本地存储并跳转到登录页
        localStorage.removeItem(ACCESS_TOKEN_KEY);
        localStorage.removeItem('power_claw_refresh_token');
        localStorage.removeItem('power_claw_user_info');

        // 如果不在登录页，跳转到登录页
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
        return Promise.reject(refreshError);
      }
    }

    // 统一错误处理
    const message = error.response?.data?.error || error.message || '请求失败';
    console.error('API Error:', message);
    return Promise.reject(error);
  }
);

// 初始化 agent-chat 配置
// 开发模式下 WebSocket 连接后端 3000 端口，生产模式下使用当前页面的 host/port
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
    accessToken: '',
    refreshToken: '',
    accessTokenKey: 'power_claw_access_token',
    refreshTokenKey: 'power_claw_refresh_token',
    userInfoKey: 'power_claw_user_info'
  }
});

// 设置 Token 异常回调（使用 chat store 的方法）
chatStore.setOnTokenExpired((code, message) => {
  console.error('[App] Token expired:', code, message);
  userStore.logout();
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
    // 同步 token 到 agent-chat 配置
    if (userStore.accessToken) {
      setAccessToken(userStore.accessToken);
    }
    chatStore.connect(userStore.accessToken || undefined);
    // 加载聊天设置
    loadChatSettings();
  } else {
    // 清除 token
    clearAccessToken();
    chatStore.disconnect();
  }
}, { immediate: true });

// 在应用启动时开始健康检查
onMounted(() => {
  // 初始化用户信息
  userStore.initFromStorage();
});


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
