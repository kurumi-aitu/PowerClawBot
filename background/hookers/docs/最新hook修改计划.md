# Hooker 最新修改计划

## 主要涉及项目
- [后端hook](background\hookers)
- [hook模块](hookers)

## 设计原则

1. **保持流式 `Register`** - 用于初始化交流，获取客户端基础类型和 id
2. **`hook_factory` 作为工具库** - 提供创建实例的工厂方法
3. **接口分离** - `IMessageHooker` 和 `ITenantHooker` 独立定义
4. **进程自管理** - 每个 hooker 自己管理子进程

---

## 接口设计

### IMessageHooker 消息钩子接口

```go
// i_message_hooker.go
type IMessageHooker interface {
    // GetId 获取钩子标识
    GetId() string

    // GetHookType 获取钩子类型（grpc/goPlugin/webhook）
    GetHookType() string

    // GetName 获取钩子名称
    GetName() string

    // GetReady 获取钩子是否已准备就绪
    GetReady() bool

    // GetHookPoints 获取钩子作用点
    GetHookPoints() []string

    // Start 启动钩子（启动子程序）
    Start() error

    // Restart 重启钩子（重启子程序）
    Restart() error

    // SetConn 设置连接对象
    SetConn(conn *grpc.ClientConn)

    // BeforeSessionMessage SessionMessage 运行前钩子
    // 返回 error 则中断执行，直接将错误返回给调用方
    BeforeSessionMessage(context *UserSessionContext) error

    // AfterSessionMessage SessionMessage 运行后钩子
    // fire-and-forget，并行执行，无需返回值
    AfterSessionMessage(context *UserSessionContext)

    // BeforeTool 工具调用前钩子
    // 返回 error 则跳过正常工具调用，直接设置工具结果为错误内容，标记调用失败
    BeforeTool(toolContext *HookToolCallContext) error

    // AfterTool 工具调用后钩子
    // fire-and-forget，并行执行，无需返回值
    AfterTool(toolContext *HookToolCallContext, result string)
}
```

### ITenantHooker 租户钩子接口

```go
// i_tenant_hooker.go
type ITenantHooker interface {
    // GetId 获取钩子标识
    GetId() string

    // GetHookType 获取钩子类型（grpc/goPlugin/webhook）
    GetHookType() string

    // GetName 获取钩子名称
    GetName() string

    // GetReady 获取钩子是否已准备就绪
    GetReady() bool

    // GetHookPoints 获取钩子作用点
    GetHookPoints() []string

    // Start 启动钩子（启动子程序）
    Start() error

    // Restart 重启钩子（重启子程序）
    Restart() error

    // SetConn 设置连接对象
    SetConn(conn *grpc.ClientConn)

    // Authenticate 通过 token 去租户系统进行认证，返回用户信息
    Authenticate(token string, userInfo IUser) (IUser, error)
}
```

---

## 结构体设计

### MessageGrpcHooker 消息 gRPC 钩子实现

```go
// message_grpc_hooker.go
type MessageGrpcHooker struct {
    Id         string   `json:"id"`
    HookType   string   `json:"hookType"`
    Name       string   `json:"name"`
    Ready      bool     `json:"ready"`
    HookPoints []string `json:"hookPoints"`
    Command    string   `json:"command"`
    
    process *os.Process
    conn    *grpc.ClientConn
    client  hookproto.HookExecutorClient
    mu      sync.RWMutex
}

// 实现 IMessageHooker 接口的所有方法
```

### TenantGrpcHooker 租户 gRPC 钩子实现

```go
// tenant_grpc_hooker.go
type TenantGrpcHooker struct {
    Id         string   `json:"id"`
    HookType   string   `json:"hookType"`
    Name       string   `json:"name"`
    Ready      bool     `json:"ready"`
    HookPoints []string `json:"hookPoints"`
    Command    string   `json:"command"`
    
    process *os.Process
    conn    *grpc.ClientConn
    client  hookproto.HookExecutorClient
    mu      sync.RWMutex
}

// 实现 ITenantHooker 接口的所有方法
```

---

## HookFactory 工具库

```go
// hook_factory.go

// CreateMessageHooker 创建消息钩子实例
func CreateMessageHooker(reg *HookRegistration) (IMessageHooker, error) {
    switch reg.HookType {
    case HookTypeGrpc:
        return NewMessageGrpcHooker(reg)
    default:
        return nil, fmt.Errorf("不支持的钩子类型: %s", reg.HookType)
    }
}

// CreateTenantHooker 创建租户钩子实例
func CreateTenantHooker(reg *HookRegistration) (ITenantHooker, error) {
    switch reg.HookType {
    case HookTypeGrpc:
        return NewTenantGrpcHooker(reg)
    default:
        return nil, fmt.Errorf("不支持的钩子类型: %s", reg.HookType)
    }
}
```

---

## Manager 设计

### MessageHookManager

```go
// hook_manager.go
type MessageHookManager struct {
    store    *HookStore
    hookers  map[string]IMessageHooker  // id -> 钩子实例
    server   *HookServerManager         // 共享的服务器实例
    mu       sync.RWMutex
    logger   interfaces.ILogger
    loaded   bool
}

// Initialize 初始化管理器
func (m *MessageHookManager) Initialize() error {
    // 1. 扫描 hooks/message 目录
    // 2. 读取 hook.yaml 配置
    // 3. 通过 hook_factory 创建实例
    // 4. 调用 Start() 启动钩子
}
```

### TenantHookManager

```go
// tenant_hook_manager.go
type TenantHookManager struct {
    store    *HookStore
    hookers  map[string]ITenantHooker   // id -> 钩子实例
    server   *HookServerManager         // 共享的服务器实例
    mu       sync.RWMutex
    logger   interfaces.ILogger
    loaded   bool
}

// Initialize 初始化管理器
func (m *TenantHookManager) Initialize() error {
    // 1. 扫描 hooks/tenant 目录
    // 2. 读取 hook.yaml 配置
    // 3. 通过 hook_factory 创建实例
    // 4. 调用 Start() 启动钩子
}
```

---

## HookServerManager 设计

```go
// hook_server.go
type HookServerManager struct {
    server   *grpc.Server
    listener net.Listener
    config   interfaces.IPowerClawConfig
    logger   interfaces.ILogger
    
    // 共享引用，用于查找 hooker 实例
    messageHookManager *MessageHookManager
    tenantHookManager  *TenantHookManager
    
    mu      sync.Mutex
    started bool
}

// Register 流式注册方法（实现 HookRegistryServer）
func (s *HookServerManager) Register(stream hookproto.HookRegistry_RegisterServer) error {
    // 1. 接收客户端注册信息（id, hookType）
    // 2. 根据 hookType 选择 manager
    // 3. 根据 id 获取 hooker 实例
    // 4. 判断是否是 GrpcHooker 类型
    // 5. 调用 SetConn 设置连接
    // 6. 设置 Ready = true
    // 7. 监控连接，断开时 Ready = false，尝试 Restart()
}
```

---

## GrpcHooker.Start() 实现逻辑

```go
func (h *MessageGrpcHooker) Start() error {
    // 1. 解析 Command 字段
    // 2. 启动子进程
    // 3. 保存 process 引用
    // 4. 等待客户端通过 Register 连接
    return nil
}
```

## GrpcHooker.Restart() 实现逻辑

```go
func (h *MessageGrpcHooker) Restart() error {
    // 1. Kill 现有进程
    // 2. 重新调用 Start()
    return nil
}
```

---

## 连接监控与重连

```go
// 在 Register 方法中
func (s *HookServerManager) Register(stream hookproto.HookRegistry_RegisterServer) error {
    // ... 注册逻辑 ...
    
    // 设置连接
    hooker.SetConn(conn)
    hooker.GetReady() = true
    
    // 监控连接
    go func() {
        // 阻塞等待连接断开
        <-stream.Context().Done()
        
        // 连接断开
        hooker.GetReady() = false
        s.logger.Warn(fmt.Sprintf("钩子 %s 连接断开", hooker.GetId()))
        
        // 尝试重启
        if err := hooker.Restart(); err != nil {
            s.logger.Error(fmt.Sprintf("钩子 %s 重启失败", hooker.GetId()), err)
        }
    }()
    
    return nil
}
```

---

## 文件结构

### 服务端 (background/hookers/)

```
background/hookers/
├── i_message_hooker.go      # IMessageHooker 接口定义
├── i_tenant_hooker.go       # ITenantHooker 接口定义
├── message_grpc_hooker.go   # MessageGrpcHooker 实现
├── tenant_grpc_hooker.go    # TenantGrpcHooker 实现
├── hook_factory.go          # 工具库：创建实例
├── hook_manager.go          # MessageHookManager
├── tenant_hook_manager.go   # TenantHookManager
├── hook_server.go           # HookServerManager（TCP 服务端）
├── hook_store.go            # 配置扫描存储
├── hook_types.go            # 类型定义
├── register.go              # ore 容器注册
└── proto/
    └── service.go           # gRPC 服务定义
```

### 客户端 (hookers/)

```
hookers/
├── message_hooks/
│   └── token_usage_grpc/
│       ├── main.go          # 入口文件（根目录）
│       ├── service.go       # 业务逻辑
│       ├── config.go        # 配置加载
│       └── hook.yaml
│
└── tenant_hooks/
    └── tenant_login_grpc/
        ├── main.go          # 入口文件（根目录）
        ├── service.go       # 业务逻辑
        ├── config.go        # 配置加载
        └── hook.yaml
```

---

## 注册策略

```go
// register.go
func Register() {
    // 1. 创建全局 HookServerManager 单例
    hookServer := NewHookServerManager(...)
    
    // 2. 注册 MessageHookManager（注入 hookServer）
    ore.RegisterFunc(ore.Singleton, func(ctx context.Context) (interfaces.IHookManager, context.Context) {
        manager := NewMessageHookManager(config, logger, hookServer)
        manager.Initialize()
        return manager, ctx
    })
    
    // 3. 注册 TenantHookManager（注入 hookServer）
    ore.RegisterFunc(ore.Singleton, func(ctx context.Context) (interfaces.ITenantHookManager, context.Context) {
        manager := NewTenantHookManager(config, logger, hookServer)
        manager.Initialize()
        return manager, ctx
    })
    
    // 4. 启动 HookServer
    hookServer.Start()
}
```

---

## 执行顺序

```
1. 创建 HookServerManager（单例）
2. 启动 TCP Server 监听
3. 创建 MessageHookManager
4. 创建 TenantHookManager
5. MessageHookManager.Initialize()
   - 扫描 hooks/message/
   - 通过 hook_factory 创建实例
   - 调用 Start() 启动子程序
6. TenantHookManager.Initialize()
   - 扫描 hooks/tenant/
   - 通过 hook_factory 创建实例
   - 调用 Start() 启动子程序
7. 等待客户端通过 Register 连接
8. 连接建立后，设置 Ready = true
9. 监控连接，断开时 Ready = false，尝试 Restart()
```

---

## Proto 定义（保持不变）

```go
// HookRegistry 服务（服务端实现）
service HookRegistry {
    rpc Register(stream) returns (stream);  // 流式注册
}

// HookExecutor 服务（客户端实现）
service HookExecutor {
    rpc ExecuteMessageHook(...) returns (...);
    rpc ExecuteTenantHook(...) returns (...);
}
```

---

## 错误信息格式

```
<id>_<hooktype>_<name> 未连接

示例：
token_usage_message_token_usage_grpc 未连接
tenant_login_tenant_tenant_login_grpc 未连接
```
