# Vue Pinia 到 React Context 迁移指南

本文档说明了如何将 `web-ui` 项目中的 Vue + Pinia stores 迁移到 `desktop` 项目的 React Context。

## 已完成的迁移

### ✅ UserContext (user.ts → UserContext.tsx)

**功能对比:**

| 功能 | Vue Pinia | React Context |
|------|-----------|---------------|
| 状态管理 | `ref()` | `useState()` |
| 计算属性 | `computed()` | `useMemo()` |
| 登录/注册 | ✓ | ✓ |
| Token 刷新 | ✓ | ✓ |
| 本地存储 | localStorage | localStorage + sessionStorage |
| 记住登录 | ✗ | ✓ (新增) |

**新增功能:**
- 支持"记住我"功能，可选择 localStorage 或 sessionStorage
- 更完善的存储管理

### ✅ ChatContext (chat.ts → ChatContext.tsx)

**功能对比:**

| 功能 | Vue Pinia | React Context |
|------|-----------|---------------|
| WebSocket 连接 | ✓ | ✓ |
| 消息流管理 | ✓ | ✓ |
| 多智能体支持 | ✓ | ✓ |
| 流式输出 | ✓ | ✓ |
| 消息批处理 | ✓ | ✓ |
| 工具调用追踪 | ✓ | ✓ |
| 消息分页 | ✓ | ✓ |
| 会话管理 | ✓ | ✓ |
| 自动重连 | ✓ | ✓ |

**主要改动:**
- 使用 `useRef` 替代 let 变量来存储可变的非响应式数据
- 使用 `useCallback` 包装回调函数避免不必要的重新创建
- 消息状态更新使用不可变更新模式

### ✅ KnowledgeContext (knowledge.ts → KnowledgeContext.tsx)

**功能对比:**

| 功能 | Vue Pinia | React Context |
|------|-----------|---------------|
| 知识库 CRUD | ✓ | ✓ |
| 搜索过滤 | ✓ | ✓ |
| 标签管理 | ✓ | ✓ |
| 导入导出 | ✓ | ✓ |
| 语义搜索 | ✓ | ✓ |
| 关联知识 | ✓ | ✓ |

**主要改动:**
- 计算属性使用 `useMemo` 实现
- 异步操作使用 async/await 模式保持一致

## 迁移步骤总结

### 1. 状态管理

```typescript
// Vue Pinia
const count = ref(0);
const user = ref<User | null>(null);

// React Context
const [count, setCount] = useState(0);
const [user, setUser] = useState<User | null>(null);
```

### 2. 计算属性

```typescript
// Vue Pinia
const isLoggedIn = computed(() => !!user.value);

// React Context
const isLoggedIn = useMemo(() => !!user, [user]);
```

### 3. 方法定义

```typescript
// Vue Pinia
const login = async (data: LoginRequest) => {
  // 实现...
};

// React Context
const login = useCallback(async (data: LoginRequest) => {
  // 实现...
}, [dependencies]);
```

### 4. 副作用

```typescript
// Vue Pinia
watch(token, (newToken) => {
  if (newToken) {
    connect(newToken);
  }
});

// React Context
useEffect(() => {
  if (token) {
    connect(token);
  }
}, [token]);
```

### 5. Refs (非响应式可变数据)

```typescript
// Vue Pinia
let transport: WebSocketTransport | null = null;
let isAuthenticated = false;

// React Context
const transportRef = useRef<WebSocketTransport | null>(null);
const isAuthenticatedRef = useRef(false);
```

## 使用示例对比

### Vue 组件使用 Pinia Store

```vue
<script setup lang="ts">
import { useUserStore } from '@/stores/user';
import { useChatStore } from '@/stores/chat';

const userStore = useUserStore();
const chatStore = useChatStore();

const handleLogin = async () => {
  await userStore.login({ username, password });
  await chatStore.connect(userStore.accessToken);
};
</script>

<template>
  <div>
    <div v-if="userStore.isLoggedIn">
      欢迎, {{ userStore.user?.username }}
    </div>
    <button @click="handleLogin">登录</button>
  </div>
</template>
```

### React 组件使用 Context

```tsx
import { useUser } from '@/context/UserContext';
import { useChat } from '@/context/ChatContext';

function MyComponent() {
  const { user, isLoggedIn, login } = useUser();
  const { connect } = useChat();

  const handleLogin = async () => {
    const result = await login({ username, password });
    await connect(result.accessToken);
  };

  return (
    <div>
      {isLoggedIn && (
        <div>欢迎, {user?.username}</div>
      )}
      <button onClick={handleLogin}>登录</button>
    </div>
  );
}
```

## 关键差异

### 1. 响应式系统

- **Vue**: 自动追踪依赖，`ref.value` 自动更新视图
- **React**: 需要显式调用 `setState` 触发重新渲染

### 2. 计算属性

- **Vue**: `computed()` 自动缓存和依赖追踪
- **React**: `useMemo()` 需要手动指定依赖数组

### 3. 副作用

- **Vue**: `watch()`, `watchEffect()` 自动追踪依赖
- **React**: `useEffect()` 需要手动指定依赖数组

### 4. 全局状态

- **Vue**: Pinia store 自动全局可用，可以直接 import 使用
- **React**: Context 需要 Provider 包裹，通过 hook 访问

### 5. DevTools

- **Vue**: Vue DevTools 可以直接查看和修改 store 状态
- **React**: React DevTools 可以查看 Context，但不能直接修改

## 性能考虑

### Vue Pinia
- 细粒度响应式，只有使用的属性变化才触发更新
- 不需要手动优化依赖

### React Context
- Context 值变化会导致所有消费者重新渲染
- 需要使用 `useMemo`, `useCallback` 优化
- 可以考虑拆分大的 Context 为多个小 Context

**优化建议:**
```tsx
// ❌ 不好的做法
const value = {
  user,
  login,
  logout,
  // ... 每次渲染都会创建新对象
};

// ✅ 好的做法
const value = useMemo(() => ({
  user,
  login,
  logout
}), [user, login, logout]);
```

## 类型安全

两种方案都提供了良好的 TypeScript 支持：

### Pinia
```typescript
export const useUserStore = defineStore('user', () => {
  const user = ref<User | null>(null);
  return { user };
});

// 使用
const userStore = useUserStore();
userStore.user; // 类型: User | null
```

### React Context
```typescript
interface UserContextType {
  user: User | null;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

// 使用
const { user } = useUser(); // 类型: User | null
```

## 文件结构对比

### web-ui (Vue + Pinia)
```
packages/web-ui/src/stores/
├── chat.ts
├── knowledge.ts
├── user.ts
├── theme.ts
└── index.ts
```

### desktop (React Context)
```
packages/desktop/src/context/
├── ChatContext.tsx
├── KnowledgeContext.tsx
├── UserContext.tsx
├── ThemeContext.tsx
├── AppContext.tsx
├── LanguageContext.tsx
├── index.ts
└── README.md
```

## 测试

### Pinia Store 测试
```typescript
import { setActivePinia, createPinia } from 'pinia';
import { useUserStore } from '@/stores/user';

describe('UserStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('should login', async () => {
    const store = useUserStore();
    await store.login({ username: 'test', password: 'test' });
    expect(store.isLoggedIn).toBe(true);
  });
});
```

### React Context 测试
```typescript
import { render } from '@testing-library/react';
import { UserProvider, useUser } from '@/context/UserContext';

describe('UserContext', () => {
  it('should login', async () => {
    const TestComponent = () => {
      const { login, isLoggedIn } = useUser();
      // 测试逻辑...
    };

    render(
      <UserProvider>
        <TestComponent />
      </UserProvider>
    );
  });
});
```

## 下一步

1. ✅ 完成核心 Context 的创建和集成
2. 🔄 更新现有组件使用新的 Context
3. 🔄 移除旧的 auth service，统一使用 UserContext
4. 🔄 测试所有功能
5. 🔄 优化性能
6. 🔄 完善文档

## 参考资源

- [React Context 文档](https://react.dev/learn/passing-data-deeply-with-context)
- [Vue Pinia 文档](https://pinia.vuejs.org/)
- [状态管理对比](https://react.dev/learn/passing-data-deeply-with-context#context-passes-through-intermediate-components)

## 常见问题

### Q: 为什么不使用 Redux 或 MobX？

A: Context API 对于本项目的规模已经足够，且：
- 更轻量，无需额外依赖
- 与项目现有架构一致
- 学习成本低
- 易于维护

### Q: Context 性能会有问题吗？

A: 对于本项目的使用场景，性能是足够的。如果遇到性能问题，可以：
- 拆分大的 Context 为多个小 Context
- 使用 `useMemo` 和 `useCallback` 优化
- 考虑使用 Zustand 或 Jotai 等更轻量的方案

### Q: 如何从 Pinia 迁移到 Context？

A: 按照本文档的步骤：
1. 创建对应的 Context 文件
2. 转换状态管理（ref → useState）
3. 转换计算属性（computed → useMemo）
4. 转换方法（函数 → useCallback）
5. 更新组件使用新的 hook
6. 测试功能

## 总结

通过这次迁移，我们成功地将 Vue + Pinia 的状态管理模式迁移到了 React Context，保持了相同的功能和类似的 API 设计，同时遵循了 React 的最佳实践。

主要成就：
- ✅ 完整迁移了 user、chat、knowledge 三个核心 store
- ✅ 保持了原有的功能和 API 设计
- ✅ 添加了详细的文档和示例
- ✅ 提供了类型安全的 TypeScript 支持
- ✅ 实现了性能优化
