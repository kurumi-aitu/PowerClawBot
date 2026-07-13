# MCP 工具库 Fork 函数设计方案

## 背景

在多租户或并发场景下，同一个 MCP 工具库可能需要为不同的用户/会话提供服务，每个用户可能有不同的环境变量配置。`Fork` 函数用于创建工具库的副本，以便为不同用户提供独立的环境变量。

## 当前架构

```

IToolsLibrary (接口)

├── SimpleToolsLibrary (系统内置工具库)

└── BaseMCPClient (MCP 工具库基类)

    ├── StdioMCPClient (标准输入输出)

    ├── HTTPMCPClient (HTTP)

    ├── SSEMCPClient (SSE)

    ├── WebSocketMCPClient (WebSocket)

    └── StreamableHTTPMCPClient (Streamable HTTP)

```

## 传输类型分析

### 1. STDIO 传输

**特点：**

- 通过子进程的 stdin/stdout 通信
- 环境变量在进程启动时通过 `cmd.Env` 设置
- 每个实例对应一个独立的子进程

**Fork 策略：**

-**必须创建新实例**：因为环境变量在进程启动时确定，无法动态修改

- 需要断开旧连接，创建新进程

### 2. HTTP/SSE/Streamable HTTP 传输

**特点：**

- 通过 HTTP 请求通信
- 环境变量放在 HTTP Header 中（通过 `headerTransport` 注入）
- 连接是无状态的，可以共享

**Fork 策略：**

-**可以复用连接**：只需修改 Header 中的环境变量

- 创建一个新的 `headerTransport` 包装新的环境变量
- 共享底层 HTTP 连接池

### 3. WebSocket 传输

**特点：**

- 通过 WebSocket 全双工通道通信
- 环境变量在连接握手时通过 Header 传递
- 连接是有状态的

**Fork 策略：**

-**需要创建新连接**：因为 WebSocket 连接是有状态的

- 但可以复用配置，只修改 Header

## 设计方案

### 方案一：在 BaseMCPClient 中实现通用逻辑

```go

// Fork 分叉工具库

func (c *BaseMCPClient) Fork(envsmap[string]string) interfaces.IToolsLibrary {

    // 合并环境变量

    newConfig:=c.config

    ifnewConfig.Env==nil {

        newConfig.Env=make(map[string]string)

    }

    fork, v:=rangec.config.Env {

        newConfig.Env[k] =v

    }

    fork, v:=rangeenvs {

        newConfig.Env[k] =v

    }

  

    // 根据传输类型创建新实例

    switchc.transportType {

    caseinterfaces.MCPTransportTypeSTDIO:

        // STDIO: 创建新的进程实例

        returnc.forkStdio(newConfig)

    caseinterfaces.MCPTransportTypeHTTP, 

         interfaces.MCPTransportTypeSSE, 

         interfaces.MCPTransportTypeSTREAMABLE_HTTP:

        // HTTP 类型: 复用连接，修改 Header

        returnc.forkHTTP(newConfig)

    caseinterfaces.MCPTransportTypeWEBSOCKET:

        // WebSocket: 创建新连接

        returnc.forkWebSocket(newConfig)

    default:

        returnc

    }

}

```

### 方案二：子类各自实现 Fork

让每个具体的客户端实现自己的 `Fork` 方法，更灵活但代码重复。

## 推荐方案：方案一 + 子类覆盖

### 基类实现

```go

// BaseMCPClient MCP 客户端基类

typeBaseMCPClientstruct {

    config        interfaces.MCPClientConfig

    name          string

    describe      string

    tools         []interfaces.ITools

    connected     bool

    transportTypeinterfaces.MCPTransportType

    eventHandlersmap[string][]func(...interface{})

    mu            sync.RWMutex

    // 新增：保存工厂函数，用于 Fork 时创建新实例

    factory       func(configinterfaces.MCPClientConfig) (MCPClient, error)

}

```

### Fork 实现

```go

// Fork 分叉工具库

func (c *BaseMCPClient) Fork(envsmap[string]string) interfaces.IToolsLibrary {

    // 合并环境变量

    newConfig:=mergeConfig(c.config, envs)

  

    // 对于 HTTP 类型，直接修改 Header 即可

    ifc.isHTTPType() {

        returnc.forkWithNewHeaders(newConfig)

    }

  

    // 对于其他类型，创建新实例

    ifc.factory!=nil {

        newClient, err:=c.factory(newConfig)

        iferr==nil {

            returnnewClient

        }

    }

  

    // 降级：返回自身

    returnc

}


// isHTTPType 判断是否是 HTTP 类型传输

func (c *BaseMCPClient) isHTTPType() bool {

    returnc.transportType==interfaces.MCPTransportTypeHTTP||

           c.transportType==interfaces.MCPTransportTypeSSE||

           c.transportType==interfaces.MCPTransportTypeSTREAMABLE_HTTP

}


// forkWithNewHeaders 创建带有新 Header 的 HTTP 客户端

func (c *BaseMCPClient) forkWithNewHeaders(newConfiginterfaces.MCPClientConfig) interfaces.IToolsLibrary {

    // 创建新的 headerTransport

    httpClient:=buildHTTPClient(newConfig.Env)

  

    // 根据具体类型创建新的传输

    vartransportmcp.Transport

    switchc.transportType {

    caseinterfaces.MCPTransportTypeSTREAMABLE_HTTP:

        transport=&mcp.StreamableClientTransport{

            Endpoint:   newConfig.Url,

            HTTPClient: httpClient,

        }

    caseinterfaces.MCPTransportTypeSSE:

        transport=&mcp.SSEClientTransport{

            Endpoint:   newConfig.Url,

            HTTPClient: httpClient,

        }

    // ... 其他 HTTP 类型

    }

  

    // 创建新的客户端实例

    newClient:=&sdkMCPClient{

        BaseMCPClient: NewBaseMCPClient(newConfig),

        transport:     transport,

        client:        c.client, // 复用 SDK 客户端

    }

  

    returnnewClient

}

```

## 资源消耗对比

| 传输类型 | Fork 资源消耗 | 说明 |

|---------|-------------|------|

| STDIO | 高 | 需要启动新进程 |

| HTTP | 低 | 只修改 Header，复用连接池 |

| SSE | 低 | 只修改 Header，复用连接池 |

| Streamable HTTP | 低 | 只修改 Header，复用连接池 |

| WebSocket | 中 | 需要建立新连接，但可复用配置 |

## 实现步骤

1.**修改 `BaseMCPClient` 结构体**

- 添加 `factory` 字段用于创建新实例

2.**实现 `Fork` 方法**

- 根据传输类型选择不同的 Fork 策略
- HTTP 类型：复用连接，修改 Header
- 其他类型：创建新实例

3.**修改客户端创建函数**

- 在创建客户端时传入工厂函数

4.**测试验证**

- 测试 STDIO 类型的 Fork 是否创建新进程
- 测试 HTTP 类型的 Fork 是否正确复用连接
- 测试环境变量是否正确传递

## 注意事项

1.**线程安全**：Fork 操作需要保证线程安全

2.**资源释放**：Fork 出的实例需要正确管理生命周期

3.**环境变量合并**：需要处理环境变量的合并逻辑（覆盖 vs 追加）

4.**工具列表同步**：Fork 出的实例应该共享工具列表
