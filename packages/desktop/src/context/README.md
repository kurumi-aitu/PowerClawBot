# React Context 状态管理

本文档介绍了 desktop 项目中基于 React Context API 实现的状态管理系统，这些 Context 是从 `web-ui` 项目的 Vue + Pinia stores 转换而来。

## 目录结构

```
src/context/
├── AppContext.tsx          # 应用全局状态（导航、视图等）
├── ThemeContext.tsx        # 主题管理
├── LanguageContext.tsx     # 语言/国际化管理
├── UserContext.tsx         # 用户认证和管理
├── ChatContext.tsx         # 聊天和 WebSocket 连接管理
├── KnowledgeContext.tsx    # 知识库管理
├── index.ts                # 统一导出
└── README.md               # 本文档
```

## 安装和配置

### 1. 在 App.tsx 中配置 Provider

```tsx
import {
  ThemeProvider,
  LanguageProvider,
  UserProvider,
  ChatProvider,
  KnowledgeProvider,
  AppProvider
} from './context';

function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <UserProvider>
          <ChatProvider>
            <KnowledgeProvider>
              <AppProvider>
                <YourApp />
              </AppProvider>
            </KnowledgeProvider>
          </ChatProvider>
        </UserProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
```

**注意事项:**
- Provider 的嵌套顺序很重要
- `UserProvider` 必须在 `ChatProvider` 之前，因为聊天需要访问用户的 token
- `ThemeProvider` 和 `LanguageProvider` 应该在最外层

## Context 详细说明

### 1. UserContext - 用户管理

管理用户认证、登录状态和用户信息。

#### 状态

```tsx
interface UserContextType {
  // 状态
  user: User | null;                 // 当前用户信息
  accessToken: string | null;        // 访问令牌
  refreshToken: string | null;       // 刷新令牌
  isLoading: boolean;                // 加载状态

  // 计算属性
  isLoggedIn: boolean;               // 是否已登录
  isAdmin: boolean;                  // 是否是管理员
  isTenant: boolean;                 // 是否是租户

  // 方法
  register: (data: RegisterRequest) => Promise<any>;
  login: (data: LoginRequest, remember?: boolean) => Promise<any>;
  tenantLogin: (data: TenantLoginRequest, remember?: boolean) => Promise<any>;
  logout: () => Promise<void>;
  refresh: () => Promise<any>;
  fetchCurrentUser: () => Promise<User | undefined>;
  initFromStorage: () => void;
}
```

#### 使用示例

```tsx
import { useUser } from '@/context';

function LoginComponent() {
  const { login, isLoading, isLoggedIn, user } = useUser();

  const handleLogin = async () => {
    try {
      await login({
        username: 'user@example.com',
        password: 'password123'
      }, true); // remember = true 会将登录状态保存到 localStorage
      console.log('登录成功');
    } catch (error) {
      console.error('登录失败:', error);
    }
  };

  if (isLoggedIn) {
    return <div>欢迎, {user?.username}!</div>;
  }

  return <button onClick={handleLogin}>登录</button>;
}
```

#### 特性

- **记住登录状态**: 支持"记住我"功能，使用 localStorage 持久化
- **会话登录**: 不勾选"记住我"时使用 sessionStorage，关闭浏览器后自动清除
- **自动刷新 Token**: 提供 token 刷新机制
- **多角色支持**: 支持 admin、user、tenant 等多种角色

---

### 2. ChatContext - 聊天管理

管理 WebSocket 连接、消息流、智能体交互等。

#### 状态

```tsx
interface ChatContextType {
  // 状态
  messages: Record<string, HistoryMessage[]>;  // 按智能体分组的消息
  isConnected: boolean;                        // WebSocket 连接状态
  currentAgent: string;                        // 当前智能体
  sessionId: string;                           // 会话 ID
  isLoading: boolean;                          // 是否正在等待 AI 回复
  connectionError: string | null;              // 连接错误信息
  authErrorCode: AuthErrorCode | null;         // 认证错误码
  agents: Agent[];                             // 智能体列表
  sessionOverview: SessionOverview | null;     // 会话概览（token 使用等）
  sessionOverviewLoading: boolean;             // 会话概览加载状态
  showToolCallLog: boolean;                    // 是否显示工具调用日志
  messageLimit: number;                        // 消息展示上限
  hasMoreMessages: Record<string, boolean>;    // 是否有更多消息
  isLoadingMore: boolean;                      // 是否正在加载更多

  // 计算属性
  currentMessages: HistoryMessage[];           // 当前智能体的消息
  isTokenExpired: boolean;                     // Token 是否过期

  // 方法
  connect: (accessToken?: string) => Promise<void>;
  disconnect: () => void;
  sendMessage: (content: string, documents?: unknown[], targetAgent?: string) => Promise<void>;
  clearMessages: () => void;
  reloadHistory: () => Promise<void>;
  startNewSession: () => Promise<void>;
  terminateSession: () => Promise<void>;
  addMessage: (message: HistoryMessage) => void;
  addAgent: (agent: Agent) => void;
  setAgents: (agents: Agent[]) => void;
  clearAgents: () => void;
  fetchSessionOverview: () => Promise<boolean>;
  clearSessionOverview: () => void;
  loadMoreMessages: (agent?: string) => Promise<boolean>;
  getTransport: () => WebSocketTransport | null;
  setCurrentAgent: (agent: string) => void;
  setShowToolCallLog: (show: boolean) => void;
}
```

#### 使用示例

```tsx
import { useChat, useUser } from '@/context';
import { useEffect } from 'react';

function ChatComponent() {
  const { accessToken } = useUser();
  const {
    isConnected,
    isLoading,
    currentMessages,
    agents,
    connect,
    disconnect,
    sendMessage
  } = useChat();

  // 自动连接
  useEffect(() => {
    if (accessToken && !isConnected) {
      connect(accessToken);
    }

    return () => {
      disconnect();
    };
  }, [accessToken]);

  const handleSend = async (message: string) => {
    try {
      await sendMessage(message);
    } catch (error) {
      console.error('发送失败:', error);
    }
  };

  return (
    <div>
      <div>连接状态: {isConnected ? '已连接' : '未连接'}</div>
      <div>
        {currentMessages.map(msg => (
          <div key={msg.id}>
            <strong>{msg.role}:</strong> {msg.content}
          </div>
        ))}
      </div>
      <button onClick={() => handleSend('Hello')} disabled={!isConnected || isLoading}>
        发送消息
      </button>
    </div>
  );
}
```

#### 特性

- **WebSocket 自动重连**: 内置断线重连机制
- **流式消息**: 支持 AI 响应的流式输出
- **消息批处理**: 优化性能，批量更新消息
- **多智能体支持**: 支持与多个智能体同时对话
- **工具调用追踪**: 记录和显示工具调用过程
- **消息分页**: 支持加载历史消息
- **会话管理**: 支持创建新会话、终止会话等

---

### 3. KnowledgeContext - 知识库管理

管理知识库的增删改查、搜索、导入导出等功能。

#### 状态

```tsx
interface KnowledgeContextType {
  // 状态
  knowledges: IKnowledgeMate[];           // 知识库列表
  selectedKnowledge: IKnowledgeMate | null; // 当前选中的知识
  loading: boolean;                        // 加载状态
  searchQuery: string;                     // 搜索关键词
  selectedTags: string[];                  // 已选标签

  // 计算属性
  allTags: string[];                       // 所有标签
  tagCounts: Record<string, number>;       // 标签计数
  filteredKnowledges: IKnowledgeMate[];    // 过滤后的知识
  relatedKnowledges: (knowledgeId: string) => IKnowledgeMate[];

  // 方法
  fetchKnowledges: () => Promise<void>;
  createKnowledge: (data) => Promise<IKnowledgeMate | undefined>;
  updateKnowledge: (id, data) => Promise<IKnowledgeMate | undefined>;
  deleteKnowledge: (id: string) => Promise<void>;
  searchKnowledges: (query: string) => void;
  importFromUrl: (url, data?) => Promise<IKnowledgeMate | undefined>;
  importFromFile: (file, data?) => Promise<IKnowledgeMate | IKnowledgeMate[] | undefined>;
  importFromFiles: (files, data?) => Promise<IKnowledgeMate | IKnowledgeMate[] | undefined>;
  exportKnowledges: (ids?: string[]) => Promise<void>;
  semanticSearch: (query: string) => Promise<IKnowledgeMateSlice[]>;
  setSelectedKnowledge: (knowledge: IKnowledgeMate | null) => void;
  setSearchQuery: (query: string) => void;
  setSelectedTags: (tags: string[]) => void;
}
```

#### 使用示例

```tsx
import { useKnowledge } from '@/context';
import { useEffect } from 'react';

function KnowledgeComponent() {
  const {
    knowledges,
    loading,
    filteredKnowledges,
    allTags,
    fetchKnowledges,
    createKnowledge,
    searchKnowledges,
    setSelectedTags
  } = useKnowledge();

  useEffect(() => {
    fetchKnowledges();
  }, []);

  const handleCreate = async () => {
    try {
      await createKnowledge({
        name: '新知识',
        description: '描述',
        tags: ['标签1', '标签2'],
        documentType: 'text',
        content: '内容'
      });
    } catch (error) {
      console.error('创建失败:', error);
    }
  };

  return (
    <div>
      <input
        type="text"
        placeholder="搜索知识..."
        onChange={(e) => searchKnowledges(e.target.value)}
      />
      <div>
        {allTags.map(tag => (
          <button key={tag} onClick={() => setSelectedTags([tag])}>
            {tag}
          </button>
        ))}
      </div>
      <div>
        {filteredKnowledges.map(k => (
          <div key={k.id}>{k.name}</div>
        ))}
      </div>
      <button onClick={handleCreate}>创建知识</button>
    </div>
  );
}
```

#### 特性

- **智能搜索**: 支持关键词搜索和语义搜索
- **标签过滤**: 支持按标签过滤知识
- **批量导入**: 支持从 URL、文件批量导入
- **导出功能**: 支持导出知识为 JSON 文件
- **关联知识**: 自动查找相关知识

---

## 最佳实践

### 1. 组件中使用 Context

```tsx
import { useUser, useChat } from '@/context';

function MyComponent() {
  const { user, isLoggedIn } = useUser();
  const { sendMessage, isConnected } = useChat();

  // 使用状态和方法
  // ...
}
```

### 2. 错误处理

```tsx
const handleAction = async () => {
  try {
    await someAction();
  } catch (error) {
    console.error('操作失败:', error);
    // 显示错误提示
  }
};
```

### 3. 清理副作用

```tsx
useEffect(() => {
  // 初始化
  connect();

  // 清理
  return () => {
    disconnect();
  };
}, []);
```

### 4. 条件渲染

```tsx
if (isLoading) {
  return <div>加载中...</div>;
}

if (!isLoggedIn) {
  return <LoginView />;
}

return <MainView />;
```

## 性能优化

### 1. 使用 useMemo 缓存计算结果

所有计算属性都使用了 `useMemo` 来避免不必要的重新计算。

### 2. 消息批处理

ChatContext 使用了消息批处理机制，将短时间内的多个消息更新合并为一次，提升性能。

### 3. 按需加载

- 消息支持分页加载，避免一次性加载大量数据
- 知识库列表按需过滤，不会对原始数据造成性能影响

## 与 Vue Pinia 的对比

| 特性 | Pinia (Vue) | Context (React) |
|------|-------------|-----------------|
| 状态管理 | `ref`, `reactive` | `useState` |
| 计算属性 | `computed` | `useMemo` |
| 副作用 | `watch`, `watchEffect` | `useEffect` |
| 依赖注入 | `inject`, `provide` | `useContext` |
| TypeScript | 良好支持 | 良好支持 |
| DevTools | Vue DevTools | React DevTools |

## 常见问题

### Q: 为什么需要这么多 Provider 嵌套?

A: 每个 Provider 管理不同的状态域，嵌套可以确保状态之间的依赖关系正确。例如，ChatProvider 需要访问 UserProvider 提供的 token。

### Q: 如何在非组件中使用这些状态?

A: 可以将 Context 中的状态和方法通过 props 传递给工具函数，或者在需要的地方重新调用 API。

### Q: 性能会有问题吗?

A: 使用了 `useMemo` 和 `useCallback` 进行优化，对于大多数场景性能是足够的。如果有极高的性能要求，可以考虑使用 Redux 或 Zustand。

### Q: 如何测试使用了 Context 的组件?

A: 在测试中提供 mock 的 Provider:

```tsx
import { render } from '@testing-library/react';
import { UserProvider } from '@/context';

test('my component', () => {
  render(
    <UserProvider>
      <MyComponent />
    </UserProvider>
  );
  // 测试逻辑...
});
```

## 相关文件

- Vue Pinia Stores: `packages/web-ui/src/stores/`
- React Context: `packages/desktop/src/context/`
- 使用示例: `packages/desktop/src/examples/ContextUsageExample.tsx`
- API Gateway: `packages/api-gateway/src/api/`
- 类型定义: `packages/api-gateway/src/types/`

## 贡献指南

如果需要添加新的 Context:

1. 创建新的 Context 文件，如 `NewContext.tsx`
2. 定义 Context 的类型接口
3. 实现 Provider 组件
4. 实现 useNew hook
5. 在 `index.ts` 中导出
6. 在 `App.tsx` 中添加 Provider
7. 更新本文档
8. 添加使用示例

## 参考资源

- [React Context API 文档](https://react.dev/learn/passing-data-deeply-with-context)
- [Vue Pinia 文档](https://pinia.vuejs.org/)
- [TypeScript 文档](https://www.typescriptlang.org/docs/)
