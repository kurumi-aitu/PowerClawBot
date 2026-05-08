# React Context 实现总结

## 已实现的功能

### 1. UserContext - 用户认证管理 ✅

**文件位置:** `src/context/UserContext.tsx`

**核心功能:**
- ✅ 用户注册
- ✅ 用户登录（普通用户）
- ✅ 租户登录
- ✅ 登出
- ✅ Token 刷新
- ✅ 获取当前用户信息
- ✅ 记住登录状态（localStorage/sessionStorage）
- ✅ 角色判断（admin/user/tenant）

**状态:**
```typescript
{
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isLoading: boolean;
  isLoggedIn: boolean;  // computed
  isAdmin: boolean;     // computed
  isTenant: boolean;    // computed
}
```

### 2. ChatContext - 聊天和 WebSocket 管理 ✅

**文件位置:** `src/context/ChatContext.tsx`

**核心功能:**
- ✅ WebSocket 连接管理
- ✅ 自动重连机制
- ✅ 消息流式接收
- ✅ 消息批处理优化
- ✅ 多智能体支持
- ✅ 智能体间消息转发
- ✅ 工具调用追踪
- ✅ 消息历史加载
- ✅ 消息分页
- ✅ 会话管理（创建/终止）
- ✅ 会话概览（token 使用统计）
- ✅ 认证错误处理

**状态:**
```typescript
{
  messages: Record<string, HistoryMessage[]>;
  isConnected: boolean;
  currentAgent: string;
  sessionId: string;
  isLoading: boolean;
  connectionError: string | null;
  authErrorCode: AuthErrorCode | null;
  agents: Agent[];
  sessionOverview: SessionOverview | null;
  sessionOverviewLoading: boolean;
  showToolCallLog: boolean;
  messageLimit: number;
  hasMoreMessages: Record<string, boolean>;
  isLoadingMore: boolean;
}
```

### 3. KnowledgeContext - 知识库管理 ✅

**文件位置:** `src/context/KnowledgeContext.tsx`

**核心功能:**
- ✅ 知识库 CRUD 操作
- ✅ 关键词搜索
- ✅ 语义搜索
- ✅ 标签过滤
- ✅ 标签统计
- ✅ 从 URL 导入
- ✅ 从文件导入（单个/多个）
- ✅ 导出知识库
- ✅ 相关知识推荐

**状态:**
```typescript
{
  knowledges: IKnowledgeMate[];
  selectedKnowledge: IKnowledgeMate | null;
  loading: boolean;
  searchQuery: string;
  selectedTags: string[];
  allTags: string[];          // computed
  tagCounts: Record<string, number>;  // computed
  filteredKnowledges: IKnowledgeMate[];  // computed
}
```

## 文件结构

```
packages/desktop/src/
├── context/
│   ├── AppContext.tsx              # 应用全局状态（已存在）
│   ├── ThemeContext.tsx            # 主题管理（已存在）
│   ├── LanguageContext.tsx         # 语言管理（已存在）
│   ├── UserContext.tsx             # 用户管理（新建）✨
│   ├── ChatContext.tsx             # 聊天管理（新建）✨
│   ├── KnowledgeContext.tsx        # 知识库管理（新建）✨
│   ├── index.ts                    # 统一导出（更新）
│   ├── README.md                   # 使用文档（新建）
│   └── IMPLEMENTATION_SUMMARY.md   # 本文档（新建）
├── examples/
│   └── ContextUsageExample.tsx     # 使用示例（新建）
├── App.tsx                          # 应用入口（更新）
└── types/
    └── index.ts                     # 类型定义（已存在）
```

## 集成方式

### App.tsx 中的 Provider 嵌套

```tsx
function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <UserProvider>
          <ChatProvider>
            <KnowledgeProvider>
              <AppProvider>
                <AppContent />
              </AppProvider>
            </KnowledgeProvider>
          </ChatProvider>
        </UserProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
```

**嵌套顺序说明:**
1. `ThemeProvider` - 最外层，影响整个应用的样式
2. `LanguageProvider` - 语言设置，独立于其他状态
3. `UserProvider` - 用户认证，ChatContext 依赖它的 token
4. `ChatProvider` - 依赖 UserProvider 的 accessToken
5. `KnowledgeProvider` - 独立功能，但可能需要用户认证
6. `AppProvider` - 应用级状态，如当前视图等

## 使用方式

### 基本用法

```tsx
import { useUser, useChat, useKnowledge } from '@/context';

function MyComponent() {
  // 用户管理
  const { user, isLoggedIn, login, logout } = useUser();

  // 聊天管理
  const { messages, isConnected, sendMessage } = useChat();

  // 知识库管理
  const { knowledges, loading, fetchKnowledges } = useKnowledge();

  // 使用这些状态和方法...
}
```

### 完整示例

参见 `src/examples/ContextUsageExample.tsx`

## 技术实现细节

### 1. 状态管理

使用 `useState` 管理可变状态：

```tsx
const [user, setUser] = useState<User | null>(null);
const [messages, setMessages] = useState<Record<string, HistoryMessage[]>>({});
```

### 2. 计算属性

使用 `useMemo` 实现计算属性：

```tsx
const isLoggedIn = useMemo(() => !!accessToken && !!user, [accessToken, user]);
const filteredKnowledges = useMemo(() => {
  return knowledges.filter(k => k.name.includes(searchQuery));
}, [knowledges, searchQuery]);
```

### 3. 方法优化

使用 `useCallback` 避免不必要的重新创建：

```tsx
const login = useCallback(async (data: LoginRequest) => {
  // 实现...
}, [dependencies]);
```

### 4. Refs（非响应式可变数据）

使用 `useRef` 存储不需要触发重渲染的可变数据：

```tsx
const transportRef = useRef<WebSocketTransport | null>(null);
const isAuthenticatedRef = useRef(false);
```

### 5. 副作用管理

使用 `useEffect` 处理副作用：

```tsx
useEffect(() => {
  // 初始化
  connect();
  
  // 清理
  return () => {
    disconnect();
  };
}, [accessToken]);
```

### 6. 不可变更新

React 要求状态更新必须是不可变的：

```tsx
// ❌ 错误：直接修改
messages[agent].push(newMessage);

// ✅ 正确：创建新对象
setMessages(prev => {
  const agentMessages = [...(prev[agent] || [])];
  agentMessages.push(newMessage);
  return { ...prev, [agent]: agentMessages };
});
```

## 性能优化

### 1. 消息批处理（ChatContext）

```tsx
// 在 50ms 内收集多个消息块，然后一次性更新
const MESSAGE_BATCH_CONFIG = {
  BATCH_INTERVAL: 50,
  MAX_BATCH_SIZE: 10
};
```

### 2. 计算属性缓存

所有计算属性都使用 `useMemo` 缓存，避免重复计算。

### 3. 回调函数缓存

使用 `useCallback` 缓存函数引用，避免子组件不必要的重新渲染。

### 4. 按需加载

- 消息支持分页加载
- 知识库列表支持搜索过滤

## 错误处理

### 1. 认证错误

```tsx
export type AuthErrorCode = 
  | 'TOKEN_EXPIRED' 
  | 'TOKEN_INVALID' 
  | 'TOKEN_MISSING' 
  | 'AUTH_FAILED';
```

### 2. 连接错误

```tsx
const [connectionError, setConnectionError] = useState<string | null>(null);
```

### 3. API 错误

所有 API 调用都包装在 try-catch 中，统一错误处理。

## 类型安全

所有 Context 都提供了完整的 TypeScript 类型定义：

```tsx
interface UserContextType { /* ... */ }
interface ChatContextType { /* ... */ }
interface KnowledgeContextType { /* ... */ }
```

## 测试建议

### 单元测试

```tsx
import { renderHook } from '@testing-library/react';
import { UserProvider, useUser } from '@/context/UserContext';

test('login should work', async () => {
  const { result } = renderHook(() => useUser(), {
    wrapper: UserProvider
  });
  
  await result.current.login({
    username: 'test',
    password: 'test'
  });
  
  expect(result.current.isLoggedIn).toBe(true);
});
```

### 集成测试

```tsx
import { render, screen } from '@testing-library/react';
import { UserProvider } from '@/context';

test('component should display user info', () => {
  render(
    <UserProvider>
      <MyComponent />
    </UserProvider>
  );
  
  expect(screen.getByText('Welcome')).toBeInTheDocument();
});
```

## 迁移检查清单

- ✅ UserContext 创建完成
- ✅ ChatContext 创建完成
- ✅ KnowledgeContext 创建完成
- ✅ index.ts 导出更新
- ✅ App.tsx 集成 Provider
- ✅ 使用示例创建
- ✅ README 文档创建
- ✅ 迁移指南创建
- ⏳ 更新现有组件使用新 Context
- ⏳ 移除旧的 auth service
- ⏳ 完整功能测试
- ⏳ 性能测试和优化

## 后续工作

### 短期（1-2 天）
1. 更新 `LoginView` 组件使用 `useUser`
2. 更新聊天相关组件使用 `useChat`
3. 更新知识库相关组件使用 `useKnowledge`
4. 移除旧的 `authService`

### 中期（3-7 天）
1. 编写单元测试
2. 编写集成测试
3. 性能测试和优化
4. 完善错误处理

### 长期（1-2 周）
1. 添加离线支持
2. 添加数据持久化
3. 优化 WebSocket 重连策略
4. 添加更多自定义 hooks

## 已知问题和限制

### 1. Context 性能

如果 Context 值频繁变化，可能导致所有消费者重新渲染。

**解决方案:**
- 使用 `useMemo` 和 `useCallback` 优化
- 考虑拆分大 Context 为多个小 Context
- 使用 React.memo 包装组件

### 2. 类型推断

某些情况下 TypeScript 可能无法正确推断类型。

**解决方案:**
- 显式声明类型
- 使用类型断言（谨慎使用）

### 3. 异步状态更新

React 的状态更新是异步的，可能导致时序问题。

**解决方案:**
- 使用函数式更新：`setState(prev => newState)`
- 使用 useEffect 监听状态变化

## 参考资料

### 代码文件
- `packages/web-ui/src/stores/` - 原始 Vue Pinia stores
- `packages/desktop/src/context/` - 新的 React Context
- `packages/api-gateway/src/api/` - API 接口
- `packages/api-gateway/src/types/` - 类型定义

### 文档
- `src/context/README.md` - Context 使用文档
- `CONTEXT_MIGRATION.md` - 迁移指南
- `src/examples/ContextUsageExample.tsx` - 使用示例

### 外部资源
- [React Context API](https://react.dev/learn/passing-data-deeply-with-context)
- [React Hooks](https://react.dev/reference/react)
- [Vue Pinia](https://pinia.vuejs.org/)

## 总结

我们成功地将 Vue + Pinia 的状态管理迁移到了 React Context，实现了：

1. **功能完整性**: 保留了所有原有功能
2. **类型安全**: 完整的 TypeScript 支持
3. **性能优化**: 使用批处理、缓存等技术
4. **易用性**: 提供了简洁的 API 和完善的文档
5. **可维护性**: 代码结构清晰，注释完善

下一步是将这些 Context 集成到现有组件中，并进行全面测试。
