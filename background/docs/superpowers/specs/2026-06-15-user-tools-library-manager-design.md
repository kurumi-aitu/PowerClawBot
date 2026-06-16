# IUserToolsLibraryManager 设计文档

## 背景

现有 `IToolsManager` 是全局单例，管理所有工具库的原始实例。当不同用户使用同一个 MCP 工具库时，需要隔离各自的环境变量（envs），避免相互干扰。本设计引入 `IUserToolsLibraryManager`，在用户维度维护已 fork 的工具库池，实现工具库的用户级隔离。

## 目标

1. 根据 `userId` 和 `agentName` 查询该智能体挂载的工具列表（使用用户专属的 fork 副本）
2. 以用户为粒度维护内存中的工具库池，同一用户的所有会话共享同一工具池
3. 用户池中没有某工具库时，自动从 `IToolsManager` 取得原始库，用用户环境变量 fork 后加入池

## 接口定义

位置：`background/common/interfaces/user_tools_library_manager.go`

```go
// IUserToolsLibraryManager 用户工具池管理器接口
type IUserToolsLibraryManager interface {

    // GetToolsForUser 获取指定用户在指定智能体下可用的工具列表。
    // 若用户池中尚无某工具库的 fork，则自动从 IToolsManager 取得原始库，
    // 用用户环境变量 fork 后加入池，再返回。
    GetToolsForUser(userId string, agentName string) ([]ITools, error)

    // GetUserPool 获取指定用户的整个工具库池（调试 / 管理用）
    GetUserPool(userId string) []IToolsLibrary

    // ClearUserPool 清空指定用户的工具池（用户退出或需要重置时调用）
    ClearUserPool(userId string)
}
```

## 实现

### 结构体

位置：`background/agents/user_tools_library_manager.go`

```go
type UserToolsLibraryManager struct {
    mu              sync.RWMutex
    userPools       map[string][]interfaces.IToolsLibrary  // userId -> 已 fork 的工具库列表
    toolsManager    interfaces.IToolsManager
    agentManager    interfaces.IAgentManager
    userEnvsManager interfaces.IUserEnvsManager
}
```

### GetToolsForUser 流程

1. 从 `IAgentManager.GetAgent(agentName)` 获取 agent，拿到 `agent.Tools`（工具名列表）
2. 通过 `IToolsManager.GetToolLibrarys()` 找到每个工具对应的 `IToolsLibrary`，按库 ID 去重聚合
3. 对每个需要的工具库，用 `RLock` 检查用户池中是否已有同 `GetId()` 的 fork
4. 若无，升级为 `Lock`，调用 `IUserEnvsManager.GetEnvsByUserId(userId)` 获取 envs，再调用 `lib.Fork(envs)` 生成副本加入池
5. 从用户池中取出对应的 forked 库，组装 `[]ITools` 返回

### 并发安全

- 读操作（检查池、取工具）使用 `sync.RWMutex` 的 `RLock`
- 写操作（fork 新库入池）升级为 `Lock`
- 同一用户多个会话并发调用时安全

### 注册

在 `background/agents/register.go` 中以 `ore.Singleton` 注册：

```go
ore.RegisterFunc[interfaces.IUserToolsLibraryManager](ore.Singleton, func(ctx context.Context) (interfaces.IUserToolsLibraryManager, context.Context) {
    return NewUserToolsLibraryManager(), ctx
})
```

## 依赖关系

```
IUserToolsLibraryManager
  ├── IToolsManager      （获取原始工具库）
  ├── IAgentManager      （获取智能体的工具配置）
  └── IUserEnvsManager   （获取用户环境变量用于 fork）
```

## 生命周期

- 工具池为**内存级**，应用重启后重置
- 同一用户的所有会话共享同一工具池，首次访问某工具库时懒加载 fork
- 用户退出或需要重置时调用 `ClearUserPool(userId)`

## 文件清单

| 文件 | 说明 |
|------|------|
| `background/common/interfaces/user_tools_library_manager.go` | 接口定义 |
| `background/agents/user_tools_library_manager.go` | 实现 |
| `background/agents/register.go` | 注册（追加） |
