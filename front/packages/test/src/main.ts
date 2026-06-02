import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { createI18n } from 'vue-i18n';
import ElementPlus from 'element-plus';
import 'element-plus/dist/index.css';
import '@xyxandwxx/agent-chat/style.css';
import * as ElementPlusIconsVue from '@element-plus/icons-vue';
import axios from 'axios';
import { setApiInstance } from '@xyxandwxx/api-gateway/client';
import { setWebSocketConfig, setNotifyHandler } from '@xyxandwxx/api-gateway';
import { ElMessage } from 'element-plus';
import App from './App.vue';
import router from './router.js';
import zhCN from './locales/zh-CN.js';

// ===== API 初始化（必须在 Store 评估之前完成） =====
const ACCESS_TOKEN_KEY = 'power_claw_access_token';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' }
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(ACCESS_TOKEN_KEY);
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const message = error.response?.data?.error || error.message || '请求失败';
    return Promise.reject(new Error(message));
  }
);

setApiInstance(api);

setNotifyHandler({
  success: (msg) => ElMessage.success(msg),
  error: (msg) => ElMessage.error(msg),
  warning: (msg) => ElMessage.warning(msg),
  info: (msg) => ElMessage.info(msg)
});

setWebSocketConfig({
  host: import.meta.env.VITE_WS_HOST || 'localhost',
  port: parseInt(import.meta.env.VITE_WS_PORT || '3000'),
  path: import.meta.env.VITE_WS_PATH || 'ws',
  reconnectDelay: 5000,
  healthCheckInterval: 10000
});
// ===== API 初始化结束 =====

const i18n = createI18n({
  legacy: false,
  locale: 'zh-CN',
  fallbackLocale: 'zh-CN',
  messages: { 'zh-CN': zhCN }
});

const app = createApp(App);

// 注册图标
for (const [key, component] of Object.entries(ElementPlusIconsVue)) {
  app.component(key, component);
}

app.use(createPinia());
app.use(router);
app.use(i18n);
app.use(ElementPlus);

app.mount('#app');
