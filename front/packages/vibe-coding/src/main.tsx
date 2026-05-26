import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
// 必须在 App 之前导入，确保 setApiInstance 已执行，后续所有 API 调用都能正常工作
import './services'
import App from './App'

// 从 URL 参数中读取 token 并持久化到 localStorage
// web-ui 跳转过来时会携带 ?token=xxx
const TOKEN_KEY = 'power_claw_access_token'
const urlParams = new URLSearchParams(window.location.search)
const tokenFromUrl = urlParams.get('token')
if (tokenFromUrl) {
  localStorage.setItem(TOKEN_KEY, tokenFromUrl)
  // 清除 URL 中的 token 参数，避免敏感信息残留在地址栏
  const cleanUrl = window.location.pathname + window.location.hash
  window.history.replaceState(null, '', cleanUrl)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
