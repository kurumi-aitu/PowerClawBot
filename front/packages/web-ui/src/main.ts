import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { createI18n } from 'vue-i18n';
import ElementPlus, { ElMessage } from 'element-plus';
import 'element-plus/dist/index.css';
import * as ElementPlusIconsVue from '@element-plus/icons-vue';
import { initAgentChatConfig, setNotifyHandler, setWebSocketConfig } from '@xyxandwxx/agent-chat';
import App from './App.vue';
import router from './router/index.js';
import zhCN from './locales/zh-CN.js';
import enUS from './locales/en-US.js';


// 初始化 agent-chat 配置（只调用一次）
const isDev = import.meta.env.DEV;
initAgentChatConfig({
  api: {
    baseUrl: import.meta.env.VITE_API_BASE_URL || `${window.location.origin}/api`,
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
  }
});


// 设置通知处理器（将 Element Plus 的消息提示注入 api-gateway）
setNotifyHandler({
    success: (msg) => ElMessage.success(msg),
    error: (msg) => ElMessage.error(msg),
    warning: (msg) => ElMessage.warning(msg),
    info: (msg) => ElMessage.info(msg)
});

// 设置 WebSocket 配置
const localUrl = new URL(window.location.href);
setWebSocketConfig({
    host: import.meta.env.VITE_WS_HOST || window.location.hostname,
    port: import.meta.env.DEV
        ? parseInt(import.meta.env.VITE_WS_PORT || '3000')
        : parseInt(localUrl.port || '3000'),
    path: import.meta.env.VITE_WS_PATH || 'ws',
    reconnectDelay: 5000,
    healthCheckInterval: 10000
});

// 创建 i18n 实例
const i18n = createI18n({
    legacy: false,
    locale: 'zh-CN',
    fallbackLocale: 'en-US',
    messages: {
        'zh-CN': zhCN,
        'en-US': enUS
    }
});

// 创建应用
const app = createApp(App);

// 注册 Element Plus 图标
for (const [key, component] of Object.entries(ElementPlusIconsVue)) {
    app.component(key, component);
}

// 使用插件
app.use(createPinia());
app.use(router);
app.use(i18n);
app.use(ElementPlus);

// 挂载应用
app.mount('#app');
