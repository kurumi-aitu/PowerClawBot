import { createApp } from 'vue'
import { createPinia } from 'pinia'
import ElementPlus, { ElMessage } from 'element-plus'
import 'element-plus/dist/index.css'
import * as ElementPlusIconsVue from '@element-plus/icons-vue'
import { initAgentChatConfig } from '@xyxandwxx/agent-chat'
import { setNotifyHandler } from '@xyxandwxx/api-gateway'
import { useWorkspaceStore } from './stores/workspace'
import router from './router'
import App from './App.vue'
import './style.css'

// 从 URL 参数中读取 token 并持久化到 localStorage
// web-ui 跳转过来时会携带 ?token=xxx
const TOKEN_KEY = 'power_claw_access_token'
const REFRESH_TOKEN_KEY = 'power_claw_refresh_token'
const urlParams = new URLSearchParams(window.location.search)
const tokenFromUrl = urlParams.get('token')
if (tokenFromUrl) {
  localStorage.setItem(TOKEN_KEY, tokenFromUrl)
  // 清除 URL 中的 token 参数，避免敏感信息残留在地址栏
  const cleanUrl = window.location.pathname + window.location.hash
  window.history.replaceState(null, '', cleanUrl)
}

// 设置通知处理器（将 Element Plus 的消息提示注入 api-gateway）
setNotifyHandler({
  success: (msg) => ElMessage.success(msg),
  error: (msg) => ElMessage.error(msg),
  warning: (msg) => ElMessage.warning(msg),
  info: (msg) => ElMessage.info(msg)
})

// 初始化 agent-chat 配置（对接主 gateway，端口 3000）
// 开发环境：通过 vite proxy 转发 /gateway/api -> localhost:3000/api, /ws -> localhost:3000
// 生产环境：同域访问
const localUrl = new URL(window.location.href)
initAgentChatConfig({
  tokenStorage: {
    accessToken: localStorage.getItem(TOKEN_KEY) || '',
    refreshToken: localStorage.getItem(REFRESH_TOKEN_KEY) || '',
    accessTokenKey: TOKEN_KEY,
    refreshTokenKey: REFRESH_TOKEN_KEY,
    userInfoKey: 'power_claw_user_info'
  },
  api: {
    baseUrl: import.meta.env.VITE_GATEWAY_API_URL
      || (import.meta.env.DEV
        ? `${localUrl.protocol}//${localUrl.hostname}:${localUrl.port}/gateway/api`
        : `${localUrl.origin}/api`)
  },
  websocket: {
    host: import.meta.env.VITE_WS_HOST || localUrl.hostname,
    port: import.meta.env.DEV
      ? parseInt(import.meta.env.VITE_WS_PORT || localUrl.port)
      : parseInt(localUrl.port || (localUrl.protocol === 'https:' ? '443' : '80')),
    path: import.meta.env.VITE_WS_PATH || '/ws',
    reconnectDelay: 5000
  }
})

// 创建应用
const app = createApp(App)
const pinia = createPinia()

// 注册 Element Plus 图标
for (const [key, component] of Object.entries(ElementPlusIconsVue)) {
  app.component(key, component)
}

// 使用插件
app.use(pinia)
app.use(ElementPlus)
app.use(router)

// 注册会话变更回调（需要在 pinia 挂载后执行）
const workspaceStore = useWorkspaceStore()
workspaceStore.registerSessionCallback()

// 挂载应用
app.mount('#app')
