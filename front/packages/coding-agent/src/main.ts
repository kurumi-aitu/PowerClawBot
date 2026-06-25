import { createApp } from 'vue'
import { createPinia } from 'pinia'
import ElementPlus, { ElMessage } from 'element-plus'
import 'element-plus/dist/index.css'
import { initAgentChatConfig, useUserStore
  , getWebSocketConfig
 } from '@xyxandwxx/agent-chat'
import { setNotifyHandler } from '@xyxandwxx/agent-chat'
import { useWorkspaceStore } from './stores/workspace'
import router, { setAppInitialized } from './router'
import App from './App.vue'
import './style.css'

// 从 URL 参数中读取 token 并持久化到 localStorage
// web-ui 跳转过来时会携带 ?token=xxx
const urlParams = new URLSearchParams(window.location.search)
const tokenFromUrl = urlParams.get('token')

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
const prodHost = window.location.hostname
const prodPort = 3000

initAgentChatConfig({
  tokenStorage: {
    token: tokenFromUrl || ''
  },
  api: {
    baseUrl: `http://${prodHost}:${prodPort}/api`
  },
  websocket: {
    host: prodHost,
    port: prodPort,
    path: '/ws',
    reconnectDelay: 5000
  }
})

console.log('agent-chat 配置:', getWebSocketConfig())  

// 创建应用
const app = createApp(App)
const pinia = createPinia()

// 使用插件
app.use(pinia)
app.use(ElementPlus)
app.use(router)
// 初始化登录状态（从 localStorage 恢复 token 和用户信息）
const userStore = useUserStore()
userStore.init().then(() => {
  setAppInitialized(true)
})



// 注册会话变更回调（需要在 pinia 挂载后执行）
const workspaceStore = useWorkspaceStore()
workspaceStore.registerSessionCallback()

// 挂载应用
app.mount('#app')
