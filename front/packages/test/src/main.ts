import { createApp } from 'vue';
import { createPinia } from 'pinia';
import ElementPlus from 'element-plus';
import 'element-plus/dist/index.css';
import '@xyxandwxx/agent-chat/style.css';
import * as ElementPlusIconsVue from '@element-plus/icons-vue';
import { setNotifyHandler } from '@xyxandwxx/api-gateway';
import { initAgentChatConfig } from '@xyxandwxx/agent-chat';
import { ElMessage } from 'element-plus';
import App from './App.vue';
import router from './router.js';

// ===== 初始化 agent-chat 配置（必须在 Store 评估之前完成） =====
initAgentChatConfig({
  tokenStorage: {
    accessToken: '',
    refreshToken: '',
    accessTokenKey: 'power_claw_access_token',
    refreshTokenKey: 'power_claw_refresh_token',
    userInfoKey: 'power_claw_user_info'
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

app.use(createPinia());
app.use(router);
app.use(ElementPlus);

app.mount('#app');
