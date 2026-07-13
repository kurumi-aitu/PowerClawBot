import { createApp } from 'vue';
import { createPinia } from 'pinia';
import ElementPlus from 'element-plus';
import 'element-plus/dist/index.css';
import '@xyxandwxx/agent-chat/style.css';
import * as ElementPlusIconsVue from '@element-plus/icons-vue';
import { setNotifyHandler } from '@xyxandwxx/agent-chat';
import { initAgentChatConfig, useUserStore } from '@xyxandwxx/agent-chat';
import { ElMessage } from 'element-plus';
import App from './App.vue';
import router, { setAppInitialized } from './router.js';

// ===== 初始化 agent-chat 配置（必须在 Store 评估之前完成） =====
initAgentChatConfig({
  tokenStorage: {
    token: '',
  },
  api: {
    baseUrl: import.meta.env.VITE_API_BASE_URL || '/api'
  },
  websocket: {
    host: import.meta.env.VITE_WS_HOST || 'localhost',
    port: parseInt(import.meta.env.VITE_WS_PORT || '3000'),
    path: import.meta.env.VITE_WS_PATH || 'ws',
    reconnectDelay: 5000
  }
});

setNotifyHandler({
  success: (msg) => ElMessage.success(msg),
  error: (msg) => ElMessage.error(msg),
  warning: (msg) => ElMessage.warning(msg),
  info: (msg) => ElMessage.info(msg)
});
// ===== API 初始化结束 =====

const app = createApp(App);

// 注册图标
for (const [key, component] of Object.entries(ElementPlusIconsVue)) {
  app.component(key, component);
}

const pinia = createPinia();
app.use(pinia);
app.use(router);
app.use(ElementPlus);

// 初始化登录状态（从 localStorage 恢复 token 和用户信息）
const userStore = useUserStore();
userStore.init().then(() => {
  setAppInitialized(true);
});

app.mount('#app');
