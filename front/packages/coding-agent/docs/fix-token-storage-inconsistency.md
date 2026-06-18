# 修复方案：统一 Token 存储管理

## ⚠️ 前提条件

> **需要先修改 agent-chat 模块**，在 `front/packages/agent-chat/src/index.ts` 中添加 `getToken` 导出：
>
> ```typescript
> // 在第 11 行附近，修改为：
> export { initAgentChatConfig, getTokenStorageConfig, setToken, clearToken, getToken } from './config.js';
> ```
>
> 原因：`getToken` 函数已在 `config.ts` 中定义，但未在 `index.ts` 中导出。

---

## 问题概述

coding-agent 模块存在两套 Token 存储机制，导致 WebSocket 认证可能失败：

| 来源 | Key 名称 | 使用场景 |
|------|----------|----------|
| coding-agent 自定义 | `coding_agent_tenant_token` | codingAgent.ts 的 axios 实例 |
| agent-chat 内置 | `power_claw_token` | agent-chat 的 WebSocket 连接和 API 实例 |

## 核心问题

1. **Token 双写**：登录时同时写入两个 key，但读取路径不一致
2. **登出不完整**：可能只清除一个 key 导致状态残留
3. **维护成本**：两套 axios 实例配置重复

## 修复方案

**统一使用 agent-chat 的 Token 管理**，移除 coding-agent 自定义的 axios 实例。

---

## 详细修改清单

### 1. 删除 `coding-agent/src/api/define.ts`

**原因**：该文件定义的 `TOKEN_KEY_DEFAULT` 将不再需要

**操作**：删除整个文件

---

### 2. 修改 `coding-agent/src/api/codingAgent.ts`

**当前问题**：
- 自建 axios 实例（第 102-109 行）
- 自定义请求拦截器（第 112-118 行）
- 自定义响应拦截器（第 121-128 行）
- 使用自己的 `TOKEN_KEY_DEFAULT`

**修改方案**：

```typescript
// ========== 删除以下代码 ==========
import { TOKEN_KEY_DEFAULT } from './define'

// 自建 axios 实例（删除）
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL
    || (import.meta.env.DEV
      ? `http://${window.location.hostname}:3001/api`
      : `${window.location.origin}/api`),
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' }
})

// 请求拦截器（删除）
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY_DEFAULT)
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// 响应拦截器（删除）
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const message = error.response?.data?.error || error.message || '请求失败'
    console.error('[CodingAgent API]', message)
    return Promise.reject(new Error(message))
  }
)


// ========== 替换为以下代码 ==========
import { getApiInstance } from '@xyxandwxx/agent-chat'

// 获取 agent-chat 的 axios 实例（已配置 token 拦截器和错误处理）
const api = getApiInstance()
```

**注意**：需要检查 `getApiInstance()` 的返回值类型，确保与原有 api 兼容。

---

### 3. 修改 `coding-agent/src/api/codingAgent.ts` 的 login 函数

**当前代码**（第 134-144 行）：
```typescript
export async function login(data: LoginRequest): Promise<LoginResponse> {
  const res: ApiResponse<LoginResponse> = await api.post('/coding-agent/auth/login', data)
  if (res.success && res.data) {
    // 保存 token 到 localStorage
    localStorage.setItem(TOKEN_KEY_DEFAULT, res.data.accessToken)  // ← 删除
    // 同步 token 到 agent-chat 配置
    setToken(res.data.accessToken)
    return res.data
  }
  throw new Error(res.error || '登录失败')
}
```

**修改后**：
```typescript
export async function login(data: LoginRequest): Promise<LoginResponse> {
  const res: ApiResponse<LoginResponse> = await api.post('/coding-agent/auth/login', data)
  if (res.success && res.data) {
    // 统一使用 agent-chat 的 setToken 管理 token
    setToken(res.data.accessToken)
    return res.data
  }
  throw new Error(res.error || '登录失败')
}
```

---

### 4. 修改 `coding-agent/src/api/codingAgent.ts` 的 logout 函数

**当前代码**（第 149-153 行）：
```typescript
export function logout(): void {
  localStorage.removeItem(TOKEN_KEY_DEFAULT)  // ← 删除
  // 清除 agent-chat 配置中的 token
  clearToken()
}
```

**修改后**：
```typescript
export function logout(): void {
  // 统一使用 agent-chat 的 clearToken 清除 token
  clearToken()
}
```

---

### 5. 修改 `coding-agent/src/stores/workspace.ts`

**当前代码**（第 41 行）：
```typescript
import { TOKEN_KEY_DEFAULT } from '@/api/define'
```

**修改方案**：删除此导入，改用 agent-chat 的方式获取 token

**当前使用位置**（第 41-43 行）：
```typescript
const token = localStorage.getItem(TOKEN_KEY_DEFAULT)
if (!token) {
  console.error('[Workspace] 未找到认证 token')
```

**修改后**：
```typescript
import { getToken } from '@xyxandwxx/agent-chat'

// ... 在 initWorkspace 函数中 ...
const token = getToken()
if (!token) {
  console.error('[Workspace] 未找到认证 token')
```

---

### 6. 修改 `coding-agent/src/components/WorkspacePanel.vue`

**当前代码**（第 19 行）：
```typescript
import { TOKEN_KEY_DEFAULT } from '@/api/define.ts'
```

**当前使用位置**（第 150 行）：
```typescript
watch(hasAgent, (bound) => {
  if (!bound && !!localStorage.getItem(TOKEN_KEY_DEFAULT)) {
    ElMessage.error('当前用户未绑定智能体，请联系管理员配置')
  }
}, { immediate: true })
```

**修改方案**：

```typescript
// 删除导入
// import { TOKEN_KEY_DEFAULT } from '@/api/define.ts'

// 导入 getToken
import { getToken } from '@xyxandwxx/agent-chat'

// 修改 watch
watch(hasAgent, (bound) => {
  if (!bound && !!getToken()) {
    ElMessage.error('当前用户未绑定智能体，请联系管理员配置')
  }
}, { immediate: true })
```

---

### 7. 修改 `coding-agent/src/main.ts`（可选优化）

**当前代码**（第 14-16 行）从 URL 读取 token：
```typescript
const urlParams = new URLSearchParams(window.location.search)
const tokenFromUrl = urlParams.get('token')
```

**建议**：保留此逻辑，因为这是从 web-ui 跳转过来时携带 token 的方式。但确保 `initAgentChatConfig` 的 token 参数不会覆盖 localStorage 中已有的有效 token。

**检查点**：确认 `agent-chat/src/config.ts` 第 190-192 行的逻辑：
```typescript
// 仅在 token 非空时写入 localStorage，避免覆盖已有的登录 token
if (globalConfig.tokenStorage.token && globalConfig.tokenStorage.token !== '') {
  setToken(globalConfig.tokenStorage.token)
}
```

这段逻辑是正确的，只有传入非空 token 才会写入 localStorage。

---

## 影响范围分析

| 文件 | 修改类型 | 风险 |
|------|----------|------|
| `api/define.ts` | 删除 | 低 - 仅内部使用 |
| `api/codingAgent.ts` | 重构 | 中 - 核心 API 文件 |
| `stores/workspace.ts` | 小改 | 低 - 仅 token 获取方式 |
| `components/WorkspacePanel.vue` | 小改 | 低 - 仅 token 获取方式 |

## 验证步骤

1. **登录测试**
   - 正常登录 → 检查 localStorage 只有 `power_claw_token`
   - 检查 WebSocket 连接成功

2. **登出测试**
   - 登出 → 检查 `power_claw_token` 已清除
   - 刷新页面 → 确认处于未登录状态

3. **Token 过期测试**
   - 手动删除 `power_claw_token` → 检查页面跳转到登录页

4. **功能回归测试**
   - 工作空间初始化
   - 快照功能
   - 历史记录功能

## 回滚方案

如果出现问题，恢复以下文件即可：
- `api/define.ts`
- `api/codingAgent.ts`
- `stores/workspace.ts`
- `components/WorkspacePanel.vue`

建议在修改前创建 git 分支备份。
