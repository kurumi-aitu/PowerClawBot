# Services 目录分析与优化

## 当前文件分析

### 1. storage.ts ✅ 保留
**用途:** 提供安全的本地存储服务
**依赖关系:**
- 被 `auth.ts` 使用
- 封装了 localStorage 操作，提供类型安全

**保留原因:**
- 提供统一的存储接口
- 错误处理和类型安全
- 被其他服务依赖

---

### 2. auth.ts ✅ 保留
**用途:** 认证服务，管理用户登录、token 等
**依赖关系:**
- 使用 `storage.ts`
- 被 `apiClient.ts` 使用（提供 token）
- 被 `UserContext.tsx` 使用（保持同步）

**保留原因:**
- `apiClient.ts` 需要在 React 组件外部获取 token
- 与 `UserContext` 共享存储，确保状态同步
- 提供给非 React 环境使用的认证逻辑

**关键点:**
```typescript
// apiClient 需要这个来获取 token
const instance = await createStandardInstance(API_BASE_URL, {
  getToken: () => authService.getToken(),
  onUnauthorized: () => {
    authService.clearAuth();
  },
});
```

---

### 3. apiClient.ts ✅ 保留
**用途:** 初始化 API Gateway 客户端
**依赖关系:**
- 使用 `auth.ts` 获取 token
- 配置全局 axios 实例

**保留原因:**
- 配置统一的 API 客户端
- 自动附加 token 到请求头
- 统一处理 401 未授权错误
- 在应用启动时自动初始化

**关键配置:**
```typescript
createStandardInstance(API_BASE_URL, {
  getToken: () => authService.getToken(),
  onUnauthorized: () => {
    authService.clearAuth();
    window.location.reload();
  },
});
```

---

### 4. api.ts ❌ 删除
**用途:** 对 `@xyxandwxx/api-gateway/api` 的二次封装
**依赖关系:**
- 使用 `@xyxandwxx/api-gateway/api` 的各种 API
- 使用 `authService` 获取 token
- **没有其他文件引用它**

**删除原因:**
1. **不必要的封装层**: 只是简单地调用 api-gateway 的接口，没有增加额外价值
2. **类型转换问题**: 使用了大量的 `as unknown as` 类型断言
3. **维护成本**: 每次 api-gateway 更新都需要同步更新
4. **直接使用更好**: 其他地方可以直接导入 `@xyxandwxx/api-gateway/api`

**代码示例（不必要的封装）:**
```typescript
// api.ts - 不必要的封装
async getAgents(): Promise<{ success: boolean; data: Agent[] }> {
  return agentsApi.getAll() as unknown as Promise<{ success: boolean; data: Agent[] }>;
}

// 实际使用时可以直接：
import { agentsApi } from '@xyxandwxx/api-gateway/api';
const result = await agentsApi.getAll();
```

---

## 优化方案

### 删除 api.ts

**影响范围:** 无（没有文件引用它）

**迁移步骤:**
1. 删除 `api.ts` 文件
2. 在需要使用 API 的地方直接导入：
   ```typescript
   import { agentsApi, skillsApi, toolsApi, messagesApi } from '@xyxandwxx/api-gateway/api';
   ```

### 更新使用示例

**之前（使用 api.ts）:**
```typescript
import { apiService } from '@/services/api';

const agents = await apiService.getAgents();
const skills = await apiService.getSkills();
```

**之后（直接使用）:**
```typescript
import { agentsApi, skillsApi } from '@xyxandwxx/api-gateway/api';

const agents = await agentsApi.getAll();
const skills = await skillsApi.getAll();
```

---

## 最终目录结构

```
packages/desktop/src/services/
├── storage.ts       ✅ 保留 - 存储服务
├── auth.ts          ✅ 保留 - 认证服务
├── apiClient.ts     ✅ 保留 - API 客户端初始化
└── api.ts           ❌ 删除 - 不必要的封装
```

---

## 架构说明

### 1. 存储层
```
localStorage
    ↓
storage.ts (封装)
    ↓
auth.ts (使用)
    ↓
UserContext (同步状态)
```

### 2. API 层
```
@xyxandwxx/api-gateway/api (原始 API)
    ↓
apiClient.ts (配置 token)
    ↓
组件直接使用 (无需额外封装)
```

### 3. 认证流程
```
UserContext (React 状态)
    ↔
auth.ts (持久化存储)
    ↔
apiClient.ts (HTTP 请求)
```

---

## 优势

### 删除 api.ts 后的优势：

1. **减少代码量**: 移除 140+ 行不必要的代码
2. **类型安全**: 直接使用 api-gateway 的类型，无需类型转换
3. **易于维护**: api-gateway 更新后自动获得新功能
4. **清晰的依赖**: 直接看到使用了哪些 API
5. **减少抽象层**: 降低代码复杂度

### 保留其他文件的优势：

1. **storage.ts**: 统一的存储接口，错误处理
2. **auth.ts**: 在 React 外部管理认证，与 Context 同步
3. **apiClient.ts**: 统一配置 HTTP 客户端

---

## 常见问题

### Q: 为什么保留 auth.ts 而不是只用 UserContext？

A: 因为 `apiClient.ts` 需要在 React 组件树之外获取 token。`apiClient` 在 `main.tsx` 中初始化，此时还没有 React Context。

### Q: 如果需要添加自定义 API 逻辑怎么办？

A: 在具体使用的组件或 hook 中添加：
```typescript
// hooks/useAgents.ts
import { agentsApi } from '@xyxandwxx/api-gateway/api';

export function useAgents() {
  const [agents, setAgents] = useState([]);
  
  const fetchAgents = async () => {
    const result = await agentsApi.getAll();
    // 自定义逻辑
    setAgents(result.data);
  };
  
  return { agents, fetchAgents };
}
```

### Q: apiClient.ts 会自动附加 token 吗？

A: 是的，`createStandardInstance` 会配置 axios 拦截器，自动调用 `getToken()` 并附加到请求头。

---

## 迁移检查清单

- [x] 分析 api.ts 的依赖关系
- [x] 确认没有文件引用 api.ts
- [ ] 删除 api.ts 文件
- [ ] 验证应用正常运行
- [ ] 更新相关文档

---

## 总结

通过删除不必要的 `api.ts` 封装层，我们简化了代码架构，同时保留了必要的服务：

- ✅ **storage.ts** - 存储服务基础设施
- ✅ **auth.ts** - 认证服务（与 UserContext 同步）
- ✅ **apiClient.ts** - API 客户端配置
- ❌ **api.ts** - 不必要的封装（删除）

这样的架构更清晰、更易维护，同时保持了良好的分层和职责分离。
