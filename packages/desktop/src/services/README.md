# Services 目录使用指南

## 目录结构

```
src/services/
├── storage.ts          # 存储服务
├── auth.ts            # 认证服务
├── apiClient.ts       # API 客户端初始化
└── README.md          # 本文档
```

## 文件说明

### 1. storage.ts - 存储服务

提供类型安全的 localStorage 封装。

```typescript
import { secureStorage } from '@/services/storage';

// 存储数据
secureStorage.set('key', { data: 'value' });

// 读取数据
const data = secureStorage.get<MyType>('key');

// 删除数据
secureStorage.remove('key');

// 清空所有
secureStorage.clear();
```

### 2. auth.ts - 认证服务

管理用户认证状态，与 `UserContext` 共享存储。

**注意:** 通常不需要直接使用，应该使用 `UserContext`。

```typescript
import { authService } from '@/services/auth';

// 获取 token（主要给 apiClient 使用）
const token = authService.getToken();

// 检查是否已认证
const isAuth = authService.isAuthenticated();

// 获取当前用户
const user = authService.getUser();
```

**与 UserContext 的关系:**
- `UserContext` 使用 `authService` 进行持久化存储
- `apiClient` 使用 `authService` 获取 token
- 两者共享相同的存储，确保状态同步

### 3. apiClient.ts - API 客户端初始化

在应用启动时自动初始化 API 客户端，配置：
- 自动附加 token 到请求头
- 统一处理 401 未授权错误

**注意:** 这个文件会在 `main.tsx` 中自动导入，无需手动调用。

```typescript
// main.tsx 中已经导入
import '@/services/apiClient';
```

## 如何使用 API

### ❌ 错误做法（旧的封装）

```typescript
// 不要这样做！api.ts 已被删除
import { apiService } from '@/services/api';
const agents = await apiService.getAgents();
```

### ✅ 正确做法（直接使用 api-gateway）

直接从 `@xyxandwxx/api-gateway/api` 导入需要的 API：

```typescript
import { agentsApi, skillsApi, toolsApi, messagesApi } from '@xyxandwxx/api-gateway/api';

// 使用 API
const agentsResult = await agentsApi.getAll();
const skillsResult = await skillsApi.getAll();
const toolsResult = await toolsApi.getAll();
```

## API 列表

### 可用的 API 模块

从 `@xyxandwxx/api-gateway/api` 可以导入以下 API：

```typescript
import {
  // 用户相关
  usersApi,
  
  // 智能体相关
  agentsApi,
  
  // 技能相关
  skillsApi,
  
  // 工具相关
  toolsApi,
  
  // 消息相关
  messagesApi,
  
  // 会话相关
  sessionsApi,
  
  // 配置相关
  configApi,
  
  // 模型相关
  modelsApi,
  
  // 知识库相关
  knowledgeApi,
} from '@xyxandwxx/api-gateway/api';
```

## 实际使用示例

### 示例 1: 在组件中获取智能体列表

```typescript
import React, { useEffect, useState } from 'react';
import { agentsApi } from '@xyxandwxx/api-gateway/api';
import type { Agent } from '@/types';

function AgentsView() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchAgents = async () => {
      setLoading(true);
      try {
        const result = await agentsApi.getAll();
        if (result.success && result.data) {
          setAgents(result.data);
        }
      } catch (error) {
        console.error('Failed to fetch agents:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchAgents();
  }, []);

  return (
    <div>
      {loading ? '加载中...' : agents.map(agent => (
        <div key={agent.id}>{agent.name}</div>
      ))}
    </div>
  );
}
```

### 示例 2: 创建自定义 Hook

```typescript
// hooks/useAgents.ts
import { useState, useEffect } from 'react';
import { agentsApi } from '@xyxandwxx/api-gateway/api';
import type { Agent } from '@/types';

export function useAgents() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchAgents = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await agentsApi.getAll();
      if (result.success && result.data) {
        setAgents(result.data);
      } else {
        setError(result.message || 'Failed to fetch agents');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  const createAgent = async (agent: Agent) => {
    try {
      const result = await agentsApi.create(agent);
      if (result.success) {
        await fetchAgents(); // 刷新列表
        return result.data;
      }
      throw new Error(result.message || 'Failed to create agent');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      throw err;
    }
  };

  const updateAgent = async (id: string, updates: Partial<Agent>) => {
    try {
      const result = await agentsApi.update(id, updates);
      if (result.success) {
        await fetchAgents(); // 刷新列表
        return result.data;
      }
      throw new Error(result.message || 'Failed to update agent');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      throw err;
    }
  };

  const deleteAgent = async (id: string) => {
    try {
      const result = await agentsApi.delete(id);
      if (result.success) {
        await fetchAgents(); // 刷新列表
      } else {
        throw new Error(result.message || 'Failed to delete agent');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      throw err;
    }
  };

  useEffect(() => {
    fetchAgents();
  }, []);

  return {
    agents,
    loading,
    error,
    fetchAgents,
    createAgent,
    updateAgent,
    deleteAgent,
  };
}
```

### 示例 3: 在组件中使用自定义 Hook

```typescript
import React from 'react';
import { useAgents } from '@/hooks/useAgents';

function AgentsManagement() {
  const { agents, loading, error, createAgent, deleteAgent } = useAgents();

  const handleCreate = async () => {
    try {
      await createAgent({
        name: '新智能体',
        describe: '描述',
        systemPrompt: '系统提示词',
      });
      console.log('创建成功');
    } catch (err) {
      console.error('创建失败:', err);
    }
  };

  if (loading) return <div>加载中...</div>;
  if (error) return <div>错误: {error}</div>;

  return (
    <div>
      <button onClick={handleCreate}>创建智能体</button>
      {agents.map(agent => (
        <div key={agent.id}>
          {agent.name}
          <button onClick={() => deleteAgent(agent.id)}>删除</button>
        </div>
      ))}
    </div>
  );
}
```

## Token 管理

### Token 是如何附加到请求的？

`apiClient.ts` 在应用启动时配置了全局 axios 实例：

```typescript
const instance = await createStandardInstance(API_BASE_URL, {
  getToken: () => authService.getToken(),
  onUnauthorized: () => {
    authService.clearAuth();
    window.location.reload();
  },
});
```

这意味着：
1. ✅ 所有请求自动附加 token
2. ✅ Token 过期时自动清除并刷新页面
3. ✅ 无需手动管理 token

### 示例：不需要手动添加 token

```typescript
// ❌ 不需要这样做
const token = authService.getToken();
const result = await agentsApi.getAll({ headers: { Authorization: `Bearer ${token}` } });

// ✅ 直接调用即可，token 自动附加
const result = await agentsApi.getAll();
```

## 错误处理

### API 返回格式

所有 API 返回统一格式：

```typescript
interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}
```

### 错误处理示例

```typescript
try {
  const result = await agentsApi.getAll();
  
  if (result.success && result.data) {
    // 成功
    console.log('数据:', result.data);
  } else {
    // API 返回错误
    console.error('错误:', result.message || result.error);
  }
} catch (error) {
  // 网络错误或其他异常
  console.error('请求失败:', error);
}
```

### 401 未授权处理

当 API 返回 401 时，`apiClient` 会自动：
1. 调用 `authService.clearAuth()` 清除认证信息
2. 刷新页面，让用户重新登录

无需手动处理 401 错误。

## 最佳实践

### 1. 封装业务逻辑到自定义 Hook

```typescript
// ✅ 推荐：创建 Hook
export function useAgents() {
  // 封装逻辑
}

// 在组件中使用
function MyComponent() {
  const { agents, loading } = useAgents();
}
```

### 2. 使用 Context 管理全局状态

```typescript
// ✅ 推荐：使用 Context
import { useUser } from '@/context';

function MyComponent() {
  const { user, login, logout } = useUser();
}
```

### 3. 不要重复封装 API

```typescript
// ❌ 不推荐：再次封装
class MyApiService {
  async getAgents() {
    return agentsApi.getAll();
  }
}

// ✅ 推荐：直接使用
import { agentsApi } from '@xyxandwxx/api-gateway/api';
const result = await agentsApi.getAll();
```

### 4. 集中处理错误

```typescript
// 创建错误处理工具
export async function handleApiCall<T>(
  apiCall: () => Promise<ApiResponse<T>>,
  errorMessage: string = '操作失败'
): Promise<T | null> {
  try {
    const result = await apiCall();
    if (result.success && result.data) {
      return result.data;
    } else {
      console.error(errorMessage, result.message || result.error);
      return null;
    }
  } catch (error) {
    console.error(errorMessage, error);
    return null;
  }
}

// 使用
const agents = await handleApiCall(
  () => agentsApi.getAll(),
  '获取智能体列表失败'
);
```

## 常见问题

### Q: 为什么删除了 api.ts？

A: `api.ts` 只是对 `@xyxandwxx/api-gateway/api` 的简单封装，没有增加额外价值，反而增加了维护成本和类型转换问题。直接使用更清晰、更易维护。

### Q: 如何知道有哪些 API 可用？

A: 查看 `packages/api-gateway/src/api/index.ts`，或者在 IDE 中查看 `@xyxandwxx/api-gateway/api` 的导出。

### Q: 需要自己处理 token 吗？

A: 不需要。`apiClient.ts` 已经配置了自动附加 token。

### Q: 401 错误如何处理？

A: 不需要手动处理。`apiClient.ts` 会自动清除认证信息并刷新页面。

### Q: 如何添加自定义请求逻辑？

A: 在自定义 Hook 或组件中添加业务逻辑，而不是创建新的封装层。

## 架构图

```
┌─────────────────────────────────────────┐
│           组件/自定义 Hook                │
│  (直接使用 @xyxandwxx/api-gateway/api)  │
└──────────────┬──────────────────────────┘
               │
               ↓
┌─────────────────────────────────────────┐
│      @xyxandwxx/api-gateway/api         │
│    (agentsApi, skillsApi, etc.)         │
└──────────────┬──────────────────────────┘
               │
               ↓
┌─────────────────────────────────────────┐
│           apiClient.ts                   │
│    (配置 axios，自动附加 token)          │
└──────────────┬──────────────────────────┘
               │
               ↓
┌─────────────────────────────────────────┐
│            auth.ts                       │
│         (提供 token)                     │
└──────────────┬──────────────────────────┘
               │
               ↓
┌─────────────────────────────────────────┐
│          storage.ts                      │
│      (localStorage 封装)                 │
└─────────────────────────────────────────┘
```

## 总结

- ✅ 直接使用 `@xyxandwxx/api-gateway/api` 的 API
- ✅ Token 自动附加，无需手动管理
- ✅ 401 错误自动处理
- ✅ 在自定义 Hook 中封装业务逻辑
- ✅ 使用 Context 管理全局状态
- ❌ 不要重复封装 API

保持简单，直接使用！🚀
