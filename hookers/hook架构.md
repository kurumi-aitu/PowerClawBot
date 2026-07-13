# Hook 框架架构图

## 整体分层架构

```mermaid
graph TB
    subgraph configLayer[配置层]
        A[IPowerClawConfig] --> B[PowerClawConfig]
    end
    
    subgraph storeLayer[存储层]
        E[HookStore]
    end
    
    subgraph managerLayer[管理器层]
        I[MessageHookManager]
        J[TenantHookManager]
    end
    
    subgraph serviceLayer[服务层]
        M[HookServerManager]
        N[MessageHookServiceImpl]
        O[TenantHookServiceImpl]
    end
    
    subgraph registerLayer[注册层]
        P[register.go]
    end

    A --> E
    E --> I
    E --> J
    I --> N
    J --> O
    M --> N
    M --> O
    P --> I
    P --> J
    P --> M
```

## 依赖注入关系

```mermaid
graph LR
    A[IPowerClawConfig] --> D[IHookManager]
    B[ILogger] --> D
    C[IUserManager] --> D
    A --> E[ITenantHookManager]
    B --> E
    D --> F[MessageHookManager]
    E --> G[TenantHookManager]
```

## 启动流程

```mermaid
sequenceDiagram
    participant Main as gateway/main
    participant Reg as register.go
    participant Ore as ore容器
    participant Store as HookStore
    participant Srv as HookServer

    Main->>Reg: Register()
    Reg->>Ore: 注册 IHookManager
    Ore->>Reg: 创建 MessageHookManager
    Reg->>Store: Initialize
    Store->>Store: 扫描 hooks/message/
    
    Reg->>Ore: 注册 ITenantHookManager
    Ore->>Reg: 创建 TenantHookManager
    Reg->>Store: Initialize
    Store->>Store: 扫描 hooks/tenant/
    
    Reg->>Srv: startHookServer
    Srv->>Srv: 监听 :50051
    Srv->>Srv: 注册服务
```

## 目录结构

```mermaid
graph TD
    A[rootDir] --> B[hooks]
    B --> C[message]
    B --> D[tenant]
    C --> E[token_usage/hook.yaml]
    C --> F[other_hook/hook.yaml]
    D --> G[tenant_login/hook.yaml]
    D --> H[other_hook/hook.yaml]
```

## 消息调用流程

```mermaid
sequenceDiagram
    participant User as 用户
    participant Eng as Engine
    participant HM as HookManager
    participant H as Hooker
    participant G as gRPC
    participant S as Service

    User->>Eng: 发送消息
    Eng->>HM: BeforeSessionMessage
    HM->>HM: findMatchingHooks
    
    loop 每个钩子
        HM->>H: BeforeSessionMessage
        alt 本地钩子
            H->>H: 执行
        else gRPC钩子
            H->>G: 调用
            G->>S: BeforeSessionMessage
            S-->>G: 返回
            G-->>H: 返回
        end
    end
    
    HM-->>Eng: 返回结果
```

## 客户端连接架构

```mermaid
graph TB
    subgraph server[服务端 background/hookers]
        A[HookServerManager]
        B[MessageHookService]
        C[TenantHookService]
    end

    subgraph client[客户端 hookers]
        D[token_usage_grpc]
        E[tenant_login_grpc]
    end

    D -->|gRPC| B
    E -->|gRPC| C
    
    D --> F[检查余额]
    D --> G[提交用量]
    E --> H[验证token]
    E --> I[返回用户]
```

## 钩子类型

| 类型 | 说明 | 实现方式 |
|------|------|----------|
| grpc | gRPC 服务 | 通过 gRPC 调用远程服务 |
| goPlugin | Go 插件 | 加载 .so 插件文件 |
| webhook | Webhook | HTTP 回调 |

## 触发点

| 触发点 | 说明 | 执行方式 |
|--------|------|----------|
| before_session_message | 会话消息前 | 串行执行，错误中断 |
| after_session_message | 会话消息后 | 并行执行，fire-and-forget |
| before_tool | 工具调用前 | 串行执行，错误中断 |
| after_tool | 工具调用后 | 并行执行，fire-and-forget |

## hook.yaml 配置示例

```yaml
name: token_usage_grpc
describe: 租户平台 token 用量统计钩子
hookType: grpc
hookPoints:
  - before_session_message
  - after_session_message
enable: true
endpoint: localhost:50051
extra:
  base_url: http://api.example.com
  platform_id: "12345"
```
