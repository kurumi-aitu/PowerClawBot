# Hooker 实现计划

## 架构概述

- **background/hookers** 作为 TCP 服务端
- **hookers/** 目录下的模块作为客户端连接服务端
- 客户端连接后通过 `getInfo` 接口注册自己

---

## 核心流程

### 1. 服务端启动流程（按顺序执行）

```
服务端启动
    │
    ├─► 【第一步】启动 TCP Server 监听端口
    │       └─► 准备接收客户端连接
    │
    ├─► 【第二步】扫描 hooks/message/ 目录
    │   └─► 读取每个 hook.yaml
    │       ├─► 记录 id 到预注册列表
    │       ├─► 创建 MessageGrpcHook 实例（无连接状态）
    │       └─► 存储到 MessageHookManager
    │
    ├─► 【第三步】扫描 hooks/tenant/ 目录
    │   └─► 读取每个 hook.yaml
    │       ├─► 记录 id 到预注册列表
    │       ├─► 创建 TenantGrpcHook 实例（无连接状态）
    │       └─► 存储到 TenantHookManager
    │
    └─► 【第四步】执行 command 启动子程序
        └─► 启动所有配置的客户端程序
```

### 2. 客户端连接流程

```
Client                              Server (hook_server.go)
  │                                   │
  │──── TCP Connect ────────────────►│
  │                                   │
  │◄──── getInfo() ──────────────────│ 调用客户端接口获取身份
  │                                   │
  │──── { id, hookType } ───────────►│
  │                                   │
  │                                   ├─► 根据 id 查找已创建的 GrpcHook 实例
  │                                   │
  │                                   ├─► 把客户端连接设置到该实例中
  │                                   │   └─► hook.SetConnection(conn)
  │                                   │
  │◄──── RegisterAck ────────────────│
  │                                   │
  │       (保持连接，等待调用)          │
```

### 3. 关键设计：预创建实例 + 延迟绑定连接

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    实例创建与连接绑定                                     │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  【启动时】预创建实例（无连接状态）                                        │
│                                                                         │
│  MessageHookManager                                                     │
│    └─► hookers: map[string]IHooker                                      │
│          "token_usage" → MessageGrpcHook { conn: nil, ready: false }    │
│                                                                         │
│  TenantHookManager                                                      │
│    └─► hookers: map[string]IHooker                                      │
│          "tenant_login" → TenantGrpcHook { conn: nil, ready: false }    │
│                                                                         │
│  ─────────────────────────────────────────────────────────────────────  │
│                                                                         │
│  【客户端连接时】绑定连接                                                 │
│                                                                         │
│  1. 客户端连接，调用 getInfo() → { id: "token_usage", hookType: "message" }  │
│                                                                         │
│  2. 服务端根据 hookType 选择 Manager                                      │
│     └─► "message" → MessageHookManager                                  │
│     └─► "tenant"  → TenantHookManager                                   │
│                                                                         │
│  3. 根据 id 查找已创建的 GrpcHook 实例                                    │
│     └─► hook = manager.GetHooker("token_usage")                         │
│                                                                         │
│  4. 把连接设置到实例中                                                    │
│     └─► hook.SetConnection(conn)                                        │
│         └─► hook.ready = true                                           │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### 4. 钩子执行流程

```
用户消息 → ExecuteEngine → HookManager
                              │
                              ▼
                    findMatchingHooks()
                              │
                              ▼
                    检查 hook.ready 是否为 true
                              │
                    ┌─────────┴─────────┐
                    │                   │
                    ▼                   ▼
              ready = true         ready = false
                    │                   │
                    ▼                   ▼
            ExecuteHook()        返回错误信息
                    │            格式: <id>_<hooktype>_<name> 未连接
                    │            示例: token_usage_message_token_usage_grpc 未连接
                    ▼
            通过已绑定的连接调用客户端
                    │
                    ▼
            客户端执行业务逻辑 → 返回结果
```

### 5. 错误信息格式

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    错误信息格式                                           │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  格式: <id>_<hooktype>_<name> 未连接                                      │
│                                                                         │
│  示例:                                                                   │
│    token_usage_message_token_usage_grpc 未连接                           │
│    tenant_login_tenant_tenant_login_grpc 未连接                          │
│                                                                         │
│  说明:                                                                   │
│    - id: hook.yaml 中配置的 id 字段                                      │
│    - hooktype: message 或 tenant                                         │
│    - name: hook.yaml 中配置的 name 字段                                  │
│                                                                         │
│  触发场景:                                                                │
│    - 客户端程序未启动                                                     │
│    - 客户端程序启动但未连接                                               │
│    - 客户端连接断开                                                       │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### 6. 客户端断开重连处理

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    断开重连处理                                           │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  1. 客户端断开                                                           │
│     │                                                                   │
│     ├─► 检测到连接断开                                                   │
│     ├─► 设置 hook.ready = false                                          │
│     └─► 记录日志: <id>_<hooktype>_<name> 连接断开                         │
│                                                                         │
│  2. 客户端重连                                                           │
│     │                                                                   │
│     ├─► 新连接接入                                                       │
│     ├─► 调用 getInfo() 获取身份                                          │
│     ├─► 查找已存在的 GrpcHook 实例                                       │
│     └─► 调用 SetConnection() 绑定新连接                                  │
│         └─► hook.ready = true                                           │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 数据结构

### PreRegisteredHook 预注册钩子（从 hook.yaml 读取）

```go
type PreRegisteredHook struct {
    Id         string // 钩子唯一标识（来自 hook.yaml 的 id 字段）
    HookType   string // "message" 或 "tenant"
    Name       string // 钩子名称
    Command    string // 启动命令
    Endpoint   string // 客户端地址
    ConfigPath string // 配置文件路径
}
```

### ClientInfo 客户端信息（通过 getInfo 获取）

```go
type ClientInfo struct {
    Id       string `json:"id"`       // 钩子唯一标识
    HookType string `json:"hookType"` // "message" 或 "tenant"
}
```

### MessageGrpcHook 消息钩子实现

```go
type MessageGrpcHook struct {
    id           string
    hookType     string  // "message"
    name         string
    mu           sync.RWMutex
    conn         *grpc.ClientConn
    client       MessageHookServiceClient
    ready        bool
}

// SetConnection 设置客户端连接
func (h *MessageGrpcHook) SetConnection(conn *grpc.ClientConn) {
    h.mu.Lock()
    defer h.mu.Unlock()
    h.conn = conn
    h.client = NewMessageHookServiceClient(conn)
    h.ready = true
}

// IsReady 是否已就绪
func (h *MessageGrpcHook) IsReady() bool {
    h.mu.RLock()
    defer h.mu.RUnlock()
    return h.ready
}

// GetErrorMessage 获取未就绪时的错误信息
// 格式: <id>_<hooktype>_<name> 未连接
func (h *MessageGrpcHook) GetErrorMessage() string {
    return fmt.Sprintf("%s_%s_%s 未连接", h.id, h.hookType, h.name)
}

// BeforeSessionMessage 执行钩子
func (h *MessageGrpcHook) BeforeSessionMessage(ctx *UserSessionContext) error {
    if !h.IsReady() {
        return fmt.Errorf(h.GetErrorMessage())
    }
    // 通过连接调用客户端
    resp, err := h.client.ExecuteMessageHook(context.Background(), &ExecuteMessageHookRequest{
        Method: "BeforeSessionMessage",
        Args:   ctx,
    })
    // ...
}
```

### TenantGrpcHook 租户钩子实现

```go
type TenantGrpcHook struct {
    id           string
    hookType     string  // "tenant"
    name         string
    mu           sync.RWMutex
    conn         *grpc.ClientConn
    client       TenantHookServiceClient
    ready        bool
}

// SetConnection 设置客户端连接
func (h *TenantGrpcHook) SetConnection(conn *grpc.ClientConn) {
    h.mu.Lock()
    defer h.mu.Unlock()
    h.conn = conn
    h.client = NewTenantHookServiceClient(conn)
    h.ready = true
}

// IsReady 是否已就绪
func (h *TenantGrpcHook) IsReady() bool {
    h.mu.RLock()
    defer h.mu.RUnlock()
    return h.ready
}

// GetErrorMessage 获取未就绪时的错误信息
// 格式: <id>_<hooktype>_<name> 未连接
func (h *TenantGrpcHook) GetErrorMessage() string {
    return fmt.Sprintf("%s_%s_%s 未连接", h.id, h.hookType, h.name)
}

// Authenticate 执行认证
func (h *TenantGrpcHook) Authenticate(token string, userInfo IUser) (IUser, error) {
    if !h.IsReady() {
        return IUser{}, fmt.Errorf(h.GetErrorMessage())
    }
    // 通过连接调用客户端
    // ...
}
```

---

## hook.yaml 配置格式

### 消息钩子示例 (hooks/message/token_usage/hook.yaml)

```yaml
id: token_usage                    # 唯一标识（必需）
name: token_usage_grpc
describe: 租户平台 token 用量统计钩子
hookType: grpc
hookPoints:
  - before_session_message
  - after_session_message
enable: true
command: ./token_usage_grpc        # 客户端可执行文件
extra:
  base_url: http://api.example.com
  platform_id: "12345"
```

### 租户钩子示例 (hooks/tenant/tenant_login/hook.yaml)

```yaml
id: tenant_login                   # 唯一标识（必需）
name: tenant_login_grpc
describe: 租户登录验证钩子
hookType: grpc
hookPoints:
  - authenticate
enable: true
command: ./tenant_login_grpc       # 客户端可执行文件
extra:
  base_url: http://api.example.com
```

---

## 接口定义

### IGrpcHook 可绑定连接的钩子接口

```go
type IGrpcHook interface {
    // SetConnection 设置客户端连接
    SetConnection(conn *grpc.ClientConn)

    // IsReady 是否已就绪（已绑定连接）
    IsReady() bool

    // GetId 获取钩子标识
    GetId() string

    // GetHookType 获取钩子类型
    GetHookType() string

    // GetName 获取钩子名称
    GetName() string

    // GetErrorMessage 获取错误信息
    // 格式: <id>_<hooktype>_<name> 未连接
    GetErrorMessage() string
}
```

### IHookServer 钩子服务器接口

```go
type IHookServer interface {
    // Start 启动服务器
    Start() error

    // Stop 停止服务器
    Stop()

    // GetConnectedClients 获取已连接的客户端列表
    GetConnectedClients() []ConnectedClientInfo
}
```

---

## 文件结构

### 服务端 (background/hookers/)

```
background/hookers/
├── hook_types.go           # 类型定义
├── hook_store.go           # 钩子存储（扫描、预注册列表）
├── hook_manager.go         # MessageHookManager（管理消息钩子）
├── tenant_hook_manager.go  # TenantHookManager（管理租户钩子）
├── hook_server.go          # HookServerManager（TCP 服务端、连接处理）
├── message_grpc_hook.go    # MessageGrpcHook 实现
├── tenant_grpc_hook.go     # TenantGrpcHook 实现
├── register.go             # 注册逻辑
└── proto/
    └── hook_service.proto  # gRPC 服务定义
```

### 客户端 (hookers/)

```
hookers/
├── message_hooks/
│   └── token_usage_grpc/
│       ├── cmd/
│       │   └── main.go         # 入口：连接服务端、注册、等待调用
│       ├── service.go          # 业务逻辑实现
│       ├── config.go           # 配置加载
│       └── hook.yaml           # 包含 id 字段
│
└── tenant_hooks/
    └── tenant_login_grpc/
        ├── cmd/
        │   └── main.go         # 入口：连接服务端、注册、等待调用
        ├── service.go          # 业务逻辑实现
        ├── config.go           # 配置加载
        └── hook.yaml           # 包含 id 字段
```

---

## Proto 定义

```protobuf
syntax = "proto3";
package hook;

// 客户端提供的服务（服务端调用）
service HookExecutor {
    // 获取客户端信息
    rpc GetInfo(GetInfoRequest) returns (GetInfoResponse);

    // 执行消息钩子方法
    rpc ExecuteMessageHook(ExecuteMessageHookRequest) returns (ExecuteMessageHookResponse);

    // 执行租户钩子方法
    rpc ExecuteTenantHook(ExecuteTenantHookRequest) returns (ExecuteTenantHookResponse);
}

// 获取信息请求
message GetInfoRequest {}

// 获取信息响应
message GetInfoResponse {
    string id = 1;           // 钩子唯一标识（对应 hook.yaml 的 id）
    string hookType = 2;     // "message" 或 "tenant"
    string name = 3;         // 钩子名称（对应 hook.yaml 的 name）
}

// 执行消息钩子请求
message ExecuteMessageHookRequest {
    string method = 1;                    // "BeforeSessionMessage" 等
    UserSessionContext sessionContext = 2;
    HookToolCallContext toolContext = 3;
}

// 执行消息钩子响应
message ExecuteMessageHookResponse {
    HookResponse result = 1;
}

// 执行租户钩子请求
message ExecuteTenantHookRequest {
    string method = 1;                    // "Authenticate"
    AuthenticateRequest authRequest = 2;
}

// 执行租户钩子响应
message ExecuteTenantHookResponse {
    AuthenticateResponse result = 1;
}
```

---

## 关键流程详细说明

### 1. 服务端启动详细流程

```go
func (s *HookServerManager) Start() error {
    // 【第一步】启动 TCP Server
    listener, err := net.Listen("tcp", ":50051")
    // ... 创建 gRPC server
    go server.Serve(listener)

    // 【第二步】扫描 message hooks
    messageStore := NewHookStore(config, logger, "message")
    messageStore.Initialize()
    // 遍历扫描结果，为每个钩子创建 MessageGrpcHook 实例
    for id, reg := range messageStore.GetAllHooks() {
        hook := NewMessageGrpcHook(reg.Id, reg.HookType, reg.Name)
        messageHookManager.AddHooker(id, hook)
    }

    // 【第三步】扫描 tenant hooks
    tenantStore := NewHookStore(config, logger, "tenant")
    tenantStore.Initialize()
    // 遍历扫描结果，为每个钩子创建 TenantGrpcHook 实例
    for id, reg := range tenantStore.GetAllHooks() {
        hook := NewTenantGrpcHook(reg.Id, reg.HookType, reg.Name)
        tenantHookManager.AddHooker(id, hook)
    }

    // 【第四步】启动子程序
    for _, reg := range messageStore.GetAllHooks() {
        exec.Command(reg.Command).Start()
    }
    for _, reg := range tenantStore.GetAllHooks() {
        exec.Command(reg.Command).Start()
    }
}
```

### 2. 客户端连接处理详细流程

```go
func (s *HookServerManager) handleClientConnection(conn net.Conn) {
    // 【第一步】创建 gRPC 客户端连接
    grpcConn := grpc.NewClient(conn)

    // 【第二步】调用客户端 getInfo 获取身份
    client := NewHookExecutorClient(grpcConn)
    info, err := client.GetInfo(context.Background(), &GetInfoRequest{})

    // 【第三步】根据 hookType 选择 Manager
    var hook IGrpcHook
    switch info.HookType {
    case "message":
        hook = s.messageHookManager.GetHooker(info.Id)
    case "tenant":
        hook = s.tenantHookManager.GetHooker(info.Id)
    }

    // 【第四步】绑定连接到已创建的实例
    hook.SetConnection(grpcConn)

    // 【第五步】返回注册成功响应
    // ...
}
```

### 3. MessageGrpcHook 执行详细流程

```go
func (h *MessageGrpcHook) BeforeSessionMessage(ctx *UserSessionContext) error {
    // 【第一步】检查 ready 状态
    if !h.IsReady() {
        // 返回格式: <id>_<hooktype>_<name> 未连接
        return fmt.Errorf("%s_%s_%s 未连接", h.id, h.hookType, h.name)
    }

    // 【第二步】通过连接调用客户端
    resp, err := h.client.ExecuteMessageHook(context.Background(), &ExecuteMessageHookRequest{
        Method:         "BeforeSessionMessage",
        SessionContext: ctx,
    })

    // 【第三步】处理响应
    if resp.Result.Error != "" {
        return fmt.Errorf(resp.Result.Error)
    }
    return nil
}
```

---

## 实施步骤

### 第一阶段：基础类型定义

1. **修改 hook_types.go**
   - 添加 `PreRegisteredHook` 结构体
   - 添加 `ClientInfo` 结构体
   - 添加 `ConnectedClientInfo` 结构体
   - 添加 `IGrpcHook` 接口定义

2. **定义 proto**
   - 创建 `hook_service.proto`
   - 定义 `HookExecutor` 服务（客户端实现）
   - 定义 `GetInfo`、`ExecuteMessageHook`、`ExecuteTenantHook` 方法

### 第二阶段：存储层改造

3. **修改 hook_store.go**
   - `loadHookFromDir()` 读取 `id` 字段
   - 验证 `id` 字段不能为空
   - 维护 `preRegisteredHooks` 列表
   - 提供 `GetPreRegisteredHooks()` 方法

### 第三阶段：管理器层改造

4. **修改 hook_manager.go**
   - 添加 `GetHooker(id string)` 方法
   - 支持预创建 `MessageGrpcHook` 实例（无连接状态）
   - 支持通过 id 查找已创建的实例

5. **修改 tenant_hook_manager.go**
   - 添加 `GetHooker(id string)` 方法
   - 支持预创建 `TenantGrpcHook` 实例（无连接状态）
   - 支持通过 id 查找已创建的实例

### 第四阶段：钩子实现

6. **创建 message_grpc_hook.go**
   - 实现 `IGrpcHook` 接口
   - 实现 `SetConnection()` 方法
   - 实现 `IsReady()` 方法
   - 实现 `GetErrorMessage()` 方法
   - 实现 `BeforeSessionMessage()` 等钩子方法（检查 ready 状态）

7. **创建 tenant_grpc_hook.go**
   - 实现 `IGrpcHook` 接口
   - 实现 `SetConnection()` 方法
   - 实现 `IsReady()` 方法
   - 实现 `GetErrorMessage()` 方法
   - 实现 `Authenticate()` 方法（检查 ready 状态）

### 第五阶段：服务端实现

8. **重写 hook_server.go**
   - 实现启动顺序：TCP Server → 扫描 → 创建实例 → 启动子程序
   - 实现客户端连接处理：getInfo → 查找实例 → SetConnection
   - 实现 `GetConnectedClients()` 方法
   - 实现断开重连处理

### 第六阶段：客户端改造

9. **修改客户端 main.go**
   - 启动时连接服务端
   - 实现 `GetInfo()` 方法返回 `id` 和 `hookType`
   - 等待服务端调用
   - 实现断开重连逻辑

### 第七阶段：配置更新

10. **更新 hook.yaml**
    - 为每个钩子添加 `id` 字段
    - 验证配置完整性
