# Hook 代码审核报告

## 审核范围

| 模块 | 路径 | 角色 |
|------|------|------|
| 服务端 | `background/hookers/` | gRPC 服务端，管理钩子生命周期 |
| 客户端 | `hookers/` | gRPC 客户端，实现具体钩子逻辑 |
| 共享 Proto | `hookers/message_hooks/proto/` | 类型定义和 gRPC 服务接口 |

---

## 一、架构设计评估

### 1.1 整体架构（优秀）

```
┌─────────────────────────────────────────────────────────────────┐
│                    服务端 (background/hookers)                    │
│  ┌──────────────────┐  ┌──────────────────┐  ┌───────────────┐  │
│  │ MessageHookManager│  │ TenantHookManager │  │ HookServer    │  │
│  │ (消息钩子管理)     │  │ (租户钩子管理)     │  │ (gRPC Server) │  │
│  └────────┬─────────┘  └────────┬─────────┘  └───────┬───────┘  │
│           │                     │                     │          │
│  ┌────────┴─────────────────────┴─────────────────────┴───────┐  │
│  │                    hook_factory.go                          │  │
│  │         (GrpcHooker / GoPluginHooker / WebHooker)          │  │
│  └────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
                              │ gRPC
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    客户端 (hookers/)                              │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │              message_hooks/proto/ (共享)                    │ │
│  │    types.go + service.go + logger.go                       │ │
│  └────────────────────────────────────────────────────────────┘ │
│           │                          │                          │
│  ┌────────┴─────────┐      ┌────────┴─────────────────────┐    │
│  │ token_usage_grpc │      │ tenant_login_grpc             │    │
│  │ (Token用量计费)   │      │ (租户登录认证)                │    │
│  └──────────────────┘      └──────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────┘
```

**优点**：
- 清晰的职责分离：服务端管理生命周期，客户端实现业务逻辑
- 使用 gRPC 双向流式通信，支持实时注册和调用
- 自定义 JSONCodec 避免依赖 protoc 工具链
- 支持多种钩子类型（gRPC、Go Plugin、Webhook）

---

## 二、严重问题 (Critical)

### 2.1 [BUG] hook_server.go:166 - SetConn 未调用

**文件**: `background/hookers/hook_server.go:166`

```go
// 判断类型是否是 GRPC 的实现类，如果是则转换类型调用对应的 SetConn 方法设置连接对象
// 注意：这里需要从 stream 中获取连接信息
// 由于 gRPC stream 不直接暴露连接，我们需要使用其他方式
// 这里假设客户端会主动建立连接
_ = hooker  // ❌ 问题：SetConn 从未被调用
```

**影响**: 客户端注册成功后，服务端无法通过 gRPC 连接调用客户端的钩子方法，导致整个 Hook 系统无法工作。

**修复建议**: 
需要实现一个 gRPC 双向服务，让服务端能够调用客户端。当前架构存在问题：
- 服务端是 `HookRegistryServer`（接收注册）
- 客户端应该是 `HookExecutorServer`（接收调用）

但客户端 main.go 中没有启动 gRPC 服务器，也没有将连接传递给服务端。

### 2.2 [BUG] 客户端 main.go - HookExecutor 未注册

**文件**: `hookers/message_hooks/token_usage_grpc/main.go:112-113`

```go
// 创建 HookExecutor 实现
hookExecutor := NewHookExecutorImpl(service)
_ = hookExecutor // ❌ 问题：创建后未使用
```

**影响**: 客户端实现了 `HookExecutorServer` 接口，但从未启动 gRPC 服务器来接收服务端调用。

**修复建议**:
客户端需要启动自己的 gRPC 服务器，并在注册时告知服务端其监听地址：

```go
// 客户端应该：
// 1. 启动 gRPC 服务器监听
// 2. 注册 HookExecutorServer
// 3. 在注册请求中包含客户端地址
```

### 2.3 [BUG] 注册流程不完整

**问题**: 当前注册流程是单向的：
1. 客户端连接服务端的 gRPC 服务器
2. 客户端发送注册信息
3. 服务端记录客户端信息
4. 但服务端无法调用客户端（缺少连接）

**正确的流程应该是**:
1. 客户端启动 gRPC 服务器（HookExecutorServer）
2. 客户端连接服务端注册
3. 注册信息包含客户端地址
4. 服务端创建到客户端的 gRPC 连接
5. 服务端通过该连接调用客户端

---

## 三、中等问题 (Medium)

### 3.1 [代码重复] MessageGrpcHooker 与 TenantGrpcHooker

**文件**: 
- `background/hookers/message_grpc_hooker.go`
- `background/hookers/tenant_grpc_hooker.go`

两个结构体有 90% 以上的代码重复：
- `Start()`, `Restart()`, `SetConn()`, `GetReady()` 等方法完全相同
- 唯一区别是钩子执行方法不同

**建议**: 提取公共基类或使用组合模式：

```go
// BaseGrpcHooker 公共 gRPC 钩子基类
type BaseGrpcHooker struct {
    Id         string
    HookType   string
    Name       string
    Ready      bool
    HookPoints []string
    Command    string
    Process    *os.Process
    Conn       *grpc.ClientConn
    Client     hookproto.HookExecutorClient
    Mu         sync.RWMutex
}

// MessageGrpcHooker 消息钩子（组合基类）
type MessageGrpcHooker struct {
    BaseGrpcHooker
}

// TenantGrpcHooker 租户钩子（组合基类）
type TenantGrpcHooker struct {
    BaseGrpcHooker
}
```

### 3.2 [线程安全] Start() 方法中的竞态条件

**文件**: `background/hookers/message_grpc_hooker.go:118-126`

```go
func (h *MessageGrpcHooker) Start() error {
    h.Mu.Lock()
    defer h.Mu.Unlock()
    
    // ... 启动子进程 ...
    h.Process = cmd.Process
    
    // ❌ 问题：goroutine 中访问 h.Process 和 h.Ready
    // 此时 h.Mu 已释放，可能存在竞态
    go func() {
        if err := cmd.Wait(); err != nil {
            // 子进程退出
        }
        h.Mu.Lock()
        h.Process = nil
        h.Ready = false
        h.Mu.Unlock()
    }()
    
    return nil
}
```

**影响**: 虽然 goroutine 中使用了锁，但在 `Start()` 释放锁和 goroutine 获取锁之间，其他方法可能访问 `h.Process`。

**建议**: 在 `Start()` 中不释放锁，或者使用原子操作。

### 3.3 [配置管理] hook.yaml 中 enable 字段处理

**文件**: `background/hookers/hook_manager.go:351-361`

```go
// Enable 默认为 true（Go bool 默认值是 false，需要显式处理）
// 如果 YAML 中没有明确设置 enable 字段，默认启用
if !hookConfig.Enable {
    // 检查 YAML 中是否明确设置了 enable 字段
    var rawConfig map[string]interface{}
    if err := yaml.Unmarshal(data, &rawConfig); err == nil {
        if _, exists := rawConfig["enable"]; !exists {
            hookConfig.Enable = true
        }
    }
}
```

**问题**: 这种处理方式不够优雅，且需要解析两次 YAML。

**建议**: 使用 `*bool` 类型或自定义 Unmarshal 方法：

```go
type HookConfig struct {
    Enable *bool `yaml:"enable"` // 指针类型，nil 表示未设置
}

// 或者在加载后处理
if hookConfig.Enable == nil {
    defaultEnable := true
    hookConfig.Enable = &defaultEnable
}
```

### 3.4 [错误处理] gRPC 调用错误被忽略

**文件**: `background/hookers/message_grpc_hooker.go:229`

```go
// fire-and-forget
_, _ = client.ExecuteMessageHook(timeoutCtx, &hookproto.ExecuteMessageHookRequest{
    Method:         "AfterSessionMessage",
    SessionContext: protoCtx,
})
```

**问题**: fire-and-forget 模式下错误被完全忽略，可能导致问题无法被发现。

**建议**: 至少记录日志：

```go
if _, err := client.ExecuteMessageHook(timeoutCtx, req); err != nil {
    h.logger.Warn("AfterSessionMessage 调用失败: %v", err)
}
```

---

## 四、低等问题 (Low)

### 4.1 [代码风格] 注释语言不一致

**问题**: 部分注释使用中文，部分使用英文，不符合项目规范要求"必须使用中文注释"。

**示例**:
- `hook_server.go:103`: `// Register 客户端注册方法（实现 HookRegistryServer 接口）` ✓
- `service.go:287`: `// ---------- 转换工具 ----------` ✗

### 4.2 [未使用代码] tenant_login_grpc 中的 ListenAddr

**文件**: `hookers/tenant_hooks/tenant_login_grpc/config.go:24`

```go
type Config struct {
    // ListenAddr gRPC 监听地址
    ListenAddr string  // ❌ 从未使用
    // BaseUrl 租户平台 API 地址
    BaseUrl string
}
```

### 4.3 [日志优化] logger.go 中的日志轮转

**文件**: `hookers/message_hooks/proto/logger.go:148-179`

当前实现会在文件超限时创建新文件（`2006-01-02-0.log`, `2006-01-02-1.log`），但没有清理旧日志的机制。

**建议**: 添加最大日志文件数限制或按天数清理。

### 4.4 [安全性] secret 直接传递

**文件**: `background/hookers/impls/web_hooker.go:138-139`

```go
if secret, ok := w.reg.Extra["secret"].(string); ok && secret != "" {
    req.Header.Set("X-Hook-Secret", secret)
}
```

**问题**: secret 直接放在请求头中，没有签名机制。

**建议**: 使用 HMAC 签名代替直接传递 secret。

---

## 五、代码统计

| 模块 | 文件数 | 代码行数 | 问题数 |
|------|--------|----------|--------|
| 服务端 (background/hookers) | 12 | ~2,085 | 8 |
| 客户端 (hookers/) | 9 | ~1,803 | 3 |
| 合计 | 21 | ~3,888 | 11 |

---

## 六、问题汇总

| 严重级别 | 数量 | 说明 |
|----------|------|------|
| 🔴 Critical | 3 | SetConn 未调用、客户端未启动服务、注册流程不完整 |
| 🟡 Medium | 4 | 代码重复、竞态条件、配置处理、错误忽略 |
| 🟢 Low | 4 | 注释语言、未使用代码、日志轮转、安全性 |

---

## 七、修复优先级建议

### P0 (立即修复)
1. **实现完整的 gRPC 双向调用机制**
   - 客户端需要启动 gRPC 服务器
   - 注册时传递客户端地址
   - 服务端创建到客户端的连接并调用 SetConn

### P1 (尽快修复)
2. **提取公共基类减少代码重复**
3. **修复 Start() 方法的竞态条件**
4. **添加 fire-and-forget 调用的日志记录**

### P2 (计划修复)
5. **统一注释语言为中文**
6. **优化 enable 字段处理**
7. **添加日志清理机制**

---

## 八、架构改进建议

### 8.1 当前架构问题

当前架构存在根本性问题：**服务端无法主动调用客户端**。

```
当前（错误）:
客户端 ──注册──> 服务端
服务端 ──???──> 客户端  ❌ 没有连接

正确架构:
客户端 ──启动服务──> 监听 :50052
客户端 ──注册(含地址)──> 服务端
服务端 ──连接 :50052──> 客户端
服务端 ──调用──> 客户端 ✓
```

### 8.2 推荐方案

**方案 A: 双向流式 RPC**
- 使用 gRPC 双向流，注册后保持连接
- 服务端通过同一连接调用客户端
- 优点：简单，无需额外端口
- 缺点：连接断开后需要重新注册

**方案 B: 客户端反向连接（当前设计意图）**
- 客户端启动 gRPC 服务器
- 注册时告知地址
- 服务端创建到客户端的连接
- 优点：解耦清晰
- 缺点：需要客户端开放端口

**方案 C: 消息队列**
- 使用消息队列（如 NATS、Redis）进行通信
- 优点：高可用，支持重试
- 缺点：增加依赖

**建议采用方案 A**，与当前代码结构最接近，改动最小。

---

## 九、测试建议

1. **单元测试**
   - `loadHookFromDir()` 配置加载
   - `findMatchingHooks()` 钩子匹配逻辑
   - `signRSASHA256()` / `decryptRSA()` 加密函数

2. **集成测试**
   - 完整的注册流程
   - 钩子调用流程
   - 断线重连机制

3. **压力测试**
   - 并发钩子调用
   - 大量客户端注册

---

*审核时间: 2026-06-12*
*审核人: opencode*
