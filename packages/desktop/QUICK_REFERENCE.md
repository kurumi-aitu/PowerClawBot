# 快速参考

## 🎯 Context 使用

### 导入
```tsx
import { useUser, useChat, useKnowledge } from '@/context';
```

### UserContext
```tsx
const { 
  user,           // 当前用户
  isLoggedIn,     // 是否登录
  login,          // 登录
  logout,         // 登出
  register        // 注册
} = useUser();

// 登录
await login({ username, password }, remember);

// 登出
await logout();
```

### ChatContext
```tsx
const { 
  messages,       // 消息列表
  isConnected,    // 连接状态
  sendMessage,    // 发送消息
  connect,        // 连接
  disconnect      // 断开
} = useChat();

// 连接
await connect(accessToken);

// 发送消息
await sendMessage('Hello');
```

### KnowledgeContext
```tsx
const { 
  knowledges,         // 知识列表
  fetchKnowledges,    // 获取列表
  createKnowledge,    // 创建
  searchKnowledges    // 搜索
} = useKnowledge();

// 获取列表
await fetchKnowledges();

// 创建知识
await createKnowledge({
  name: '知识名称',
  documentType: 'text',
  content: '内容'
});
```

---

## 🔌 API 使用

### 导入
```tsx
import { agentsApi, skillsApi, messagesApi } from '@xyxandwxx/api-gateway/api';
```

### 调用示例
```tsx
// 获取列表
const result = await agentsApi.getAll();
if (result.success && result.data) {
  const agents = result.data;
}

// 创建
const result = await agentsApi.create(agent);

// 更新
const result = await agentsApi.update(id, updates);

// 删除
const result = await agentsApi.delete(id);
```

---

## 📝 可用的 API

```tsx
import {
  usersApi,      // 用户
  agentsApi,     // 智能体
  skillsApi,     // 技能
  toolsApi,      // 工具
  messagesApi,   // 消息
  sessionsApi,   // 会话
  configApi,     // 配置
  modelsApi,     // 模型
  knowledgeApi,  // 知识库
} from '@xyxandwxx/api-gateway/api';
```

---

## 🛠️ Services

### authService
```tsx
import { authService } from '@/services/auth';

// 获取 token（通常不需要手动调用）
const token = authService.getToken();

// 检查认证
const isAuth = authService.isAuthenticated();
```

### storage
```tsx
import { secureStorage } from '@/services/storage';

// 存储
secureStorage.set('key', data);

// 读取
const data = secureStorage.get('key');

// 删除
secureStorage.remove('key');
```

---

## ⚡ 快速开始模板

### 组件模板
```tsx
import React, { useEffect, useState } from 'react';
import { agentsApi } from '@xyxandwxx/api-gateway/api';
import type { Agent } from '@/types';

function MyComponent() {
  const [data, setData] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const result = await agentsApi.getAll();
        if (result.success && result.data) {
          setData(result.data);
        }
      } catch (error) {
        console.error('Failed:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  if (loading) return <div>Loading...</div>;
  return <div>{/* 渲染数据 */}</div>;
}
```

### 自定义 Hook 模板
```tsx
import { useState, useEffect } from 'react';
import { agentsApi } from '@xyxandwxx/api-gateway/api';

export function useAgents() {
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchAgents = async () => {
    setLoading(true);
    try {
      const result = await agentsApi.getAll();
      if (result.success && result.data) {
        setAgents(result.data);
      }
    } catch (error) {
      console.error('Failed:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAgents();
  }, []);

  return { agents, loading, fetchAgents };
}
```

---

## 🚫 不要这样做

### ❌ 不要使用已删除的导入
```tsx
// ❌ 已删除
import { useAuth } from '@/context/AuthContext';
import { apiService } from '@/services/api';
```

### ❌ 不要手动添加 token
```tsx
// ❌ 不需要
const token = authService.getToken();
const result = await fetch(url, {
  headers: { Authorization: `Bearer ${token}` }
});
```

### ❌ 不要重复封装 API
```tsx
// ❌ 不推荐
class MyApiService {
  async getAgents() {
    return agentsApi.getAll();
  }
}
```

---

## ✅ 推荐做法

### ✅ 使用新的 Context
```tsx
import { useUser, useChat, useKnowledge } from '@/context';
```

### ✅ 直接使用 API
```tsx
import { agentsApi } from '@xyxandwxx/api-gateway/api';
const result = await agentsApi.getAll();
```

### ✅ 创建自定义 Hook
```tsx
export function useAgents() {
  // 封装业务逻辑
}
```

---

## 📚 文档链接

- **Context 详细文档**: `src/context/README.md`
- **Services 使用指南**: `src/services/README.md`
- **迁移指南**: `CONTEXT_MIGRATION.md`
- **完成总结**: `MIGRATION_COMPLETE.md`
- **使用示例**: `src/examples/ContextUsageExample.tsx`

---

## 🎓 记住这些

1. ✅ **Context**: 用于状态管理（user、chat、knowledge）
2. ✅ **API**: 直接从 `@xyxandwxx/api-gateway/api` 导入
3. ✅ **Token**: 自动附加，无需手动管理
4. ✅ **错误**: 401 自动处理，其他需要手动处理
5. ✅ **Hook**: 封装业务逻辑到自定义 Hook

---

## 💡 提示

- 所有 API 调用自动附加 token
- UserContext 与 authService 自动同步
- 401 错误自动清除认证并刷新页面
- 可以在任何组件中使用 Context
- 推荐创建自定义 Hook 封装逻辑

---

## 🆘 遇到问题？

1. 查看详细文档：`src/context/README.md`
2. 查看示例代码：`src/examples/ContextUsageExample.tsx`
3. 检查是否使用了正确的导入
4. 确认 Provider 已在 App.tsx 中配置

---

## 📞 快速查找

| 需求 | 使用 |
|------|------|
| 用户登录/登出 | `useUser()` |
| 发送消息 | `useChat()` |
| 管理知识库 | `useKnowledge()` |
| 调用 API | `import { xxxApi } from '@xyxandwxx/api-gateway/api'` |
| 存储数据 | `secureStorage` |
| 获取 token | `authService.getToken()` (通常不需要) |

---

保持简单，直接使用！🚀
