# gRPC 重新实现计划

## 一、架构变更概述

### 1.1 角色反转

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                            角色变更                                             │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                 │
│  旧架构（有问题）:                                                              │
│  ─────────────────                                                              │
│    客户端 (子模块) ──注册──> 服务端 (background)                                │
│    服务端 ✗ 无法调用客户端                                                      │
│                                                                                 │
│  新架构（正确）:                                                                │
│  ─────────────────                                                              │
│    服务端 (子模块)  <──连接── 客户端 (background)                               │
│    客户端 可以调用 服务端                                                       │
│                                                                                 │
└─────────────────────────────────────────────────────────────────────────────────┘
```

### 1.2 新架构图

```
    background 进程 (客户端)                          子模块进程 (服务端)
    ════════════════════════                          ════════════════════

    ┌──────────────────────────────┐                 ┌────────────────────────┐
    │     MessageHookManager       │                 │   token_usage_grpc     │
    │     TenantHookManager        │                 │   (HookExecutor Server)│
    └──────────────┬───────────────┘                 └──────────────┬─────────┘
                   │                                                │
                   │ gRPC Client                                    │ gRPC Server
                   │                                                │
    ┌──────────────┴───────────────┐                 ┌──────────────┴─────────┐
    │   MessageGrpcHooker          │                 │   gRPC Server          │
    │   TenantGrpcHooker           │                 │   监听 localhost:50052 │
    │   ┌────────────────────────┐ │                 │   ┌──────────────────┐ │
    │   │  grpc.NewClient(       │ │                 │   │  RegisterHook    │ │
    │   │    "localhost:50052")  │─┼─────────────────┼──▶│  ExecutorServer  │ │
    │   └────────────────────────┘ │                 │   └──────────────────┘ │
    └──────────────────────────────┘                 └────────────────────────┘
                                                                         │
                                                                         ▼
                                                                ┌────────────────┐
                                                                │   TCP 连接     │
                                                                │  localhost:    │
                                                                │    50052      │
                                                                └────────────────┘
```

---

## 二、配置变更

### 2.1 hook.yaml 新增 `listenPort` 字段

```yaml
# token_usage_grpc/hook.yaml
id: token_usage
name: token_usage_grpc
describe: 租户平台 token 用量统计钩子（gRPC 版本）
hookCategory: message
hookType: grpc
hookPoints:
  - before_session_message
  - after_session_message
enable: true
command: ./token_usage_grpc
listenPort: 50052  # 新增：子模块 gRPC 服务器监听端口
extra:
  base_url: http://112.15.190.110:8085
  platform_id: "2064599548051947520"
  secret_key: |
    -----BEGIN PRIVATE KEY-----
    ...
    -----END PRIVATE KEY-----
```

```yaml
# tenant_login_grpc/hook.yaml
id: tenant_login
name: tenant_login_grpc
describe: 租户登录验证钩子（gRPC 版本）
hookCategory: tenant
hookType: grpc
hookPoints:
  - authenticate
enable: true
command: ./tenant_login_grpc
listenPort: 50053  # 新增：子模块 gRPC 服务器监听端口
extra:
  base_url: http://112.15.190.110:8085
```

### 2.2 HookConfig 结构体变更

```go
// HookConfig 钩子配置（从 hook.yaml 加载）
type HookConfig struct {
    Id           string          `yaml:"id"`
    Name         string          `yaml:"name"`
    Describe     string          `yaml:"describe"`
    HookCategory HookCategory    `yaml:"hookCategory"`
    HookType     HookType        `yaml:"hookType"`
    HookPoints   []HookTriggerType `yaml:"hookPoints"`
    Enable       bool            `yaml:"enable"`
    Command      string          `yaml:"command,omitempty"`
    Endpoint     string          `yaml:"endpoint,omitempty"`     // 保留，向后兼容
    ListenPort   int             `yaml:"listenPort,omitempty"`   // 新增：子模块监听端口
    Extra        map[string]interface{} `yaml:"extra,omitempty"`
}
```

---

## 三、Proto 服务变更

### 3.1 移除 HookRegistry 服务

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│  旧定义（移除）                                                                  │
├─────────────────────────────────────────────────────────────────────────────────┤
│  service HookRegistry {            // ❌ 移除                                    │
│      rpc Register (stream ...)     // 不再需要客户端注册                        │
│  }                                                                              │
└─────────────────────────────────────────────────────────────────────────────────┘
```

### 3.2 保留 HookExecutor 服务

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│  保留（子模块实现，服务端）                                                      │
├─────────────────────────────────────────────────────────────────────────────────┤
│  service HookExecutor {                                                         │
│      rpc GetInfo (GetInfoRequest) returns (GetInfoResponse);                   │
│      rpc ExecuteMessageHook (ExecuteMessageHookRequest) returns (...);         │
│      rpc ExecuteTenantHook (ExecuteTenantHookRequest) returns (...);           │
│  }                                                                              │
└─────────────────────────────────────────────────────────────────────────────────┘
```

### 3.3 types.go 变更

```go
// 保留的类型
type GetInfoRequest struct {}
type GetInfoResponse struct {
    Id           string `json:"id"`
    HookCategory string `json:"hookCategory"`
    HookType     string `json:"hookType"`
    Name         string `json:"name"`
}

type ExecuteMessageHookRequest struct {
    Method         string              `json:"method"`
    SessionContext *UserSessionContext  `json:"sessionContext,omitempty"`
    ToolContext    *HookToolCallContext `json:"toolContext,omitempty"`
}

type ExecuteMessageHookResponse struct {
    Result *HookResponse `json:"result,omitempty"`
}

type ExecuteTenantHookRequest struct {
    Method      string              `json:"method"`
    AuthRequest *AuthenticateRequest `json:"authRequest,omitempty"`
}

type ExecuteTenantHookResponse struct {
    Result *AuthenticateResponse `json:"result,omitempty"`
}

// 移除的类型（不再需要）
// - RegisterRequest
// - RegisterResponse
// - HookRegistryServer
// - HookRegistryClient
// - HookRegistry_RegisterServer
// - HookRegistry_RegisterClient
// - HookRegistry_ServiceDesc
// - RegisterHookRegistryServer
```

---

## 四、服务端变更（子模块）

### 4.1 token_usage_grpc/main.go 变更

```go
package main

import (
    "fmt"
    "net"
    "os"
    "os/signal"
    "path/filepath"
    "syscall"

    hookproto "power-claw-bot/hookers/proto"

    "google.golang.org/grpc"
)

func main() {
    // 1. 初始化日志
    // 2. 加载配置（包含 listenPort）
    cfg, err := LoadConfig()
    if err != nil {
        // ...
    }

    // 3. 启动 gRPC 服务器（关键变更：子模块成为服务端）
    listenAddr := fmt.Sprintf(":%d", cfg.ListenPort)
    listener, err := net.Listen("tcp", listenAddr)
    if err != nil {
        logger.Error("监听端口失败: %v", err)
        os.Exit(1)
    }

    server := grpc.NewServer()
    
    // 注册 HookExecutor 服务
    service := NewHookServiceImpl(cfg)
    executorImpl := NewHookExecutorImpl(service)
    hookproto.RegisterHookExecutorServer(server, executorImpl)

    logger.Info("gRPC 服务器启动，监听地址: %s", listenAddr)
    
    // 非阻塞启动
    go func() {
        if err := server.Serve(listener); err != nil {
            logger.Error("gRPC 服务器异常退出: %v", err)
        }
    }()

    // 4. 优雅关闭
    sigCh := make(chan os.Signal, 1)
    signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)
    <-sigCh

    logger.Info("收到关闭信号，正在停止...")
    server.GracefulStop()
    logger.Info("服务已停止")
}
```

### 4.2 token_usage_grpc/config.go 变更

```go
type Config struct {
    ListenPort int    // 新增：gRPC 监听端口
    BaseUrl    string
    TenantId   string
    PlatformId string
    SecretKey  string
}

func LoadConfig() (*Config, error) {
    cfg := &Config{
        ListenPort: 50052, // 默认端口
    }

    hookCfg, err := loadHookConfig()
    if err == nil {
        // 读取 listenPort
        if hookCfg.ListenPort > 0 {
            cfg.ListenPort = hookCfg.ListenPort
        }
        // ... 其他配置读取
    }

    // 环境变量覆盖
    if v := os.Getenv("LISTEN_PORT"); v != "" {
        // 解析端口
    }

    return cfg, nil
}
```

### 4.3 tenant_login_grpc 同样变更

---

## 五、客户端变更（background/hookers）

### 5.1 删除 hook_server.go

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│  删除文件                                                                        │
├─────────────────────────────────────────────────────────────────────────────────┤
│  ❌ hook_server.go                                                               │
│     - HookServerManager 不再需要                                                │
│     - Register 方法不再需要                                                     │
│     - 客户端注册逻辑不再需要                                                    │
└─────────────────────────────────────────────────────────────────────────────────┘
```

### 5.2 HookRegistration 结构体变更

```go
type HookRegistration struct {
    Id           string          `json:"id"`
    Name         string          `json:"name"`
    Describe     string          `json:"describe,omitempty"`
    HookCategory HookCategory    `json:"hookCategory"`
    HookType     HookType        `json:"hookType"`
    HookPoints   []HookTriggerType `json:"hookPoints"`
    Enable       bool            `json:"enable"`
    Command      string          `json:"command,omitempty"`
    ListenPort   int             `json:"listenPort,omitempty"`  // 新增
    Endpoint     string          `json:"endpoint,omitempty"`    // 保留，向后兼容
    ConfigPath   string          `json:"configPath,omitempty"`
    PluginPath   string          `json:"pluginPath,omitempty"`
    Extra        map[string]interface{} `json:"extra,omitempty"`
    CreateTime   int64           `json:"createTime"`
    UpdateTime   int64           `json:"updateTime"`
}
```

### 5.3 BaseGrpcHooker 变更

```go
type BaseGrpcHooker struct {
    Id         string   `json:"id"`
    HookType   string   `json:"hookType"`
    Name       string   `json:"name"`
    Ready      bool     `json:"ready"`
    HookPoints []string `json:"hookPoints"`
    Command    string   `json:"command"`
    ListenPort int      `json:"listenPort"`  // 新增：子模块监听端口

    Process *os.Process                    `json:"-"`
    Conn    *grpc.ClientConn               `json:"-"`
    Client  hookproto.HookExecutorClient   `json:"-"`
    Mu      sync.RWMutex                   `json:"-"`
}

// Connect 连接到子模块 gRPC 服务器（新增方法）
func (h *BaseGrpcHooker) Connect() error {
    h.Mu.Lock()
    defer h.Mu.Unlock()

    if h.Conn != nil {
        return nil // 已连接
    }

    addr := fmt.Sprintf("localhost:%d", h.ListenPort)
    conn, err := grpc.NewClient(addr,
        grpc.WithTransportCredentials(insecure.NewCredentials()),
        grpc.WithDefaultCallOptions(grpc.ForceCodec(hookproto.JSONCodec{})),
    )
    if err != nil {
        return fmt.Errorf("连接到 %s 失败: %w", addr, err)
    }

    h.Conn = conn
    h.Client = hookproto.NewHookExecutorClient(conn)
    h.Ready = true
    return nil
}

// Disconnect 断开连接（新增方法）
func (h *BaseGrpcHooker) Disconnect() {
    h.Mu.Lock()
    defer h.Mu.Unlock()

    if h.Conn != nil {
        h.Conn.Close()
        h.Conn = nil
        h.Client = nil
        h.Ready = false
    }
}
```

### 5.4 MessageHookManager 变更

```go
// Initialize 初始化管理器
func (hm *MessageHookManager) Initialize() error {
    hm.mu.Lock()
    defer hm.mu.Unlock()

    // 1. 加载钩子配置（不变）
    if err := hm.loadHooks(); err != nil {
        return fmt.Errorf("加载消息钩子配置失败: %w", err)
    }

    // 2. 创建实例
    for id, reg := range hm.hooks {
        hooker, err := CreateMessageHooker(reg)
        if err != nil {
            // ...
            continue
        }
        hm.hookers[id] = hooker
    }

    hm.loaded = true
    return nil
}

// StartAll 启动所有钩子（变更：不再启动子进程，而是连接到子模块）
func (hm *MessageHookManager) StartAll() error {
    hm.mu.RLock()
    defer hm.mu.RUnlock()

    for id, hooker := range hm.hookers {
        if err := hooker.Start(); err != nil {  // Start 现在调用 Connect
            hm.logger.Error(fmt.Sprintf("[MessageHookManager] 连接钩子 %s 失败", id), err)
        }
    }
    return nil
}
```

### 5.5 MessageGrpcHooker.Start() 变更

```go
// Start 启动钩子（变更为：启动子进程 + 连接到子模块）
func (h *MessageGrpcHooker) Start() error {
    // 1. 启动子进程（如果配置了 command）
    if h.Command != "" {
        if err := h.startProcess(); err != nil {
            return err
        }
        // 等待子模块启动
        time.Sleep(2 * time.Second)
    }

    // 2. 连接到子模块 gRPC 服务器
    if err := h.Connect(); err != nil {
        return err
    }

    return nil
}

// Restart 重启钩子
func (h *MessageGrpcHooker) Restart() error {
    // 1. 断开连接
    h.Disconnect()

    // 2. 重启子进程
    // 3. 重新连接
    return h.Start()
}
```

### 5.6 register.go 变更

```go
// 全局变量移除
// var hookServerManager *HookServerManager  // ❌ 移除

// Register 注册服务
func Register() {
    cfg := serverids.GetPowerClawConfig()
    logger := serverids.GetLogger()

    // 1. 注册 MessageHookManager（不再需要 HookServerManager）
    ore.RegisterFunc(ore.Singleton, func(ctx context.Context) (interfaces.IHookManager, context.Context) {
        manager := NewMessageHookManager(cfg, logger)  // 移除 server 参数
        
        if err := manager.Initialize(); err != nil {
            logger.Error("[MessageHookManager] 初始化失败", err)
        }
        if err := manager.StartAll(); err != nil {
            logger.Error("[MessageHookManager] 启动钩子失败", err)
        }
        return manager, ctx
    })

    // 2. 注册 TenantHookManager
    ore.RegisterFunc(ore.Singleton, func(ctx context.Context) (interfaces.ITenantHookManager, context.Context) {
        manager := NewTenantHookManager(cfg, logger)  // 移除 server 参数
        
        if err := manager.Initialize(); err != nil {
            logger.Error("[TenantHookManager] 初始化失败", err)
        }
        if err := manager.StartAll(); err != nil {
            logger.Error("[TenantHookManager] 启动钩子失败", err)
        }
        return manager, ctx
    })
}

// 移除以下函数
// func StopHookServer() { ... }          // ❌ 移除
// func GetHookServerManager() { ... }    // ❌ 移除
```

---

## 六、交互流程（新架构）

```
    background 进程 (客户端)                          子模块进程 (服务端)
    ════════════════════════                          ════════════════════

    ┌─────────────────────────────────────────────────────────────────┐
    │                       启动阶段                                   │
    └─────────────────────────────────────────────────────────────────┘

    background                                            子模块
    ──────────                                            ──────
    ① 加载 hook.yaml 配置                                    │
       hooks/message/token_usage/hook.yaml                   │
       hooks/tenant/tenant_login/hook.yaml                   │
           │                                                 │
           │                                                 │
    ② 创建 GrpcHooker 实例                                   │
       {id, listenPort: 50052, ...}                          │
           │                                                 │
           │                                                 │
    ③ 调用 hooker.Start()                                    │
           │                                                 │
           ├─ ④ 启动子进程 ──────────────────────────────────▶│
           │     command: ./token_usage_grpc                 │
           │                                                 │
           │     等待 2 秒                                    │
           │                                                 │
           │                              ⑤ 子模块启动 gRPC Server │
           │                                 监听 localhost:50052  │
           │                                                 │
           ├─ ⑥ grpc.NewClient("localhost:50052") ───────────▶│
           │     建立 TCP 连接                                 │
           │                                                 │
           │  ⑦ 调用 GetInfo() 验证连接                       │
           │ ────────────────────────────────────────────────▶│
           │ <────────────────────────────────────────────────│
           │     {id, hookCategory, hookType, name}           │
           │                                                 │
           │  ⑧ hooker.Ready = true                          │
           │                                                 │

    ┌─────────────────────────────────────────────────────────────────┐
    │                       运行阶段 (钩子调用)                        │
    └─────────────────────────────────────────────────────────────────┘

    background                                            子模块
    ──────────                                            ──────
           │                                                 │
           │  ⑨ 用户消息触发钩子                               │
           │     MessageHookManager.BeforeSessionMessage()   │
           │         │                                       │
           │         ▼                                       │
           │     MessageGrpcHooker.BeforeSessionMessage()    │
           │         │                                       │
           │  ⑩ ExecuteMessageHook ─────────────────────────▶│
           │     {method: "BeforeSessionMessage",           │
           │      sessionContext: {...}}                      │
           │                                                 │
           │                              ⑪ 子模块处理钩子逻辑│
           │                                 (检查余额等)     │
           │                                                 │
           │ <────── ExecuteMessageHookResponse ─────────────│
           │        {result: {error: ""}}                    │
           │                                                 │
           │  ⑫ 继续执行消息                                  │
           │                                                 │

    ┌─────────────────────────────────────────────────────────────────┐
    │                       断线重连阶段                               │
    └─────────────────────────────────────────────────────────────────┘

    background                                            子模块
    ──────────                                            ──────
           │                                                 │
           │  ⑬ 子模块进程崩溃或网络断开                       │
           │     │                                           │
           │     ✗ TCP 连接断开                               │
           │         │                                       │
           │         ▼                                       │
           │  ⑭ 检测到连接失败                                │
           │     hooker.Ready = false                        │
           │         │                                       │
           │         ▼                                       │
           │  ⑮ 调用 hooker.Restart()                        │
           │         │                                       │
           │         ├─ 断开旧连接                            │
           │         ├─ 重启子进程                            │
           │         └─ 重新连接                              │
           │                                                 │
```

---

## 七、文件变更清单

### 7.1 删除文件

| 文件 | 原因 |
|------|------|
| `background/hookers/hook_server.go` | 不再需要 gRPC 服务器和注册逻辑 |

### 7.2 修改文件

| 文件 | 变更内容 |
|------|----------|
| **Proto 层** | |
| `hookers/message_hooks/proto/types.go` | 移除 RegisterRequest/RegisterResponse，新增 ListenPort |
| `hookers/message_hooks/proto/service.go` | 移除 HookRegistry 服务定义，保留 HookExecutor |
| **服务端（子模块）** | |
| `hookers/message_hooks/token_usage_grpc/hook.yaml` | 新增 listenPort: 50052 |
| `hookers/message_hooks/token_usage_grpc/config.go` | 新增 ListenPort 字段 |
| `hookers/message_hooks/token_usage_grpc/main.go` | 改为启动 gRPC Server |
| `hookers/tenant_hooks/tenant_login_grpc/hook.yaml` | 新增 listenPort: 50053 |
| `hookers/tenant_hooks/tenant_login_grpc/config.go` | 新增 ListenPort 字段 |
| `hookers/tenant_hooks/tenant_login_grpc/main.go` | 改为启动 gRPC Server |
| **客户端（background）** | |
| `background/hookers/hook_types.go` | HookConfig/HookRegistration 新增 ListenPort |
| `background/hookers/base_grpc_hooker.go` | 新增 ListenPort 字段、Connect/Disconnect 方法 |
| `background/hookers/message_grpc_hooker.go` | Start 改为 Connect，移除进程管理 |
| `background/hookers/tenant_grpc_hooker.go` | 同上 |
| `background/hookers/hook_manager.go` | 移除 server 参数 |
| `background/hookers/tenant_hook_manager.go` | 移除 server 参数 |
| `background/hookers/hook_factory.go` | 更新构造函数 |
| `background/hookers/register.go` | 移除 HookServerManager 相关代码 |

### 7.3 新增文件

| 文件 | 说明 |
|------|------|
| `background/hookers/docs/grpc重新实现计划.md` | 本文档 |

---

## 八、端口分配

| 子模块 | 端口 | 配置文件 |
|--------|------|----------|
| token_usage_grpc | 50052 | hook.yaml → listenPort |
| tenant_login_grpc | 50053 | hook.yaml → listenPort |
| 未来新增的子模块 | 50054+ | 递增分配 |

---

## 九、实施步骤

### 阶段 1: Proto 层变更
1. 修改 `types.go`，移除 RegisterRequest/RegisterResponse
2. 修改 `service.go`，移除 HookRegistry 服务定义
3. 验证编译

### 阶段 2: 子模块变更
1. 修改 `hook.yaml`，添加 listenPort
2. 修改 `config.go`，读取 listenPort
3. 修改 `main.go`，启动 gRPC Server
4. 验证子模块独立运行

### 阶段 3: 客户端变更
1. 修改 `hook_types.go`，添加 ListenPort 字段
2. 修改 `base_grpc_hooker.go`，实现 Connect/Disconnect
3. 修改 `message_grpc_hooker.go`，重写 Start/Restart
4. 修改 `tenant_grpc_hooker.go`，同上
5. 修改 `hook_manager.go`，移除 server 参数
6. 修改 `tenant_hook_manager.go`，同上
7. 删除 `hook_server.go`
8. 修改 `register.go`，简化注册逻辑
9. 验证编译

### 阶段 4: 集成测试
1. 启动 background 服务
2. 验证自动启动子模块
3. 验证钩子调用
4. 验证断线重连

---

## 十、优势总结

| 对比项 | 旧架构 | 新架构 |
|--------|--------|--------|
| 连接数 | 2 个（双向） | 1 个（客户端→服务端） |
| 客户端端口 | 需要开放 | 不需要 |
| 注册流程 | 复杂 | 无需注册 |
| 断线处理 | 需要重启子进程 | 自动重连 |
| 配置复杂度 | 需要 endpoint | 只需 listenPort |
| 实现复杂度 | 高 | 低 |
