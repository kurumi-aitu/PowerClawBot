# 实现 mcp 客户端管理器

## 目录结构

|- mcpDir/
  |- mcp1/
    |- xxx
  |- mcp2/
    |- xxx
  |- mcp3/
    |- xxx
  |- mcp.json


## mcp.json 文件的实现

``` json
{
    "mcpServers": {
        "server1": {
            "transportType": "stdio",
            "command": "node",
            "args": ["mcp1/xxx"],
            "url": "http://localhost:3000/mcp1",
            "headers": {
                "Content-Type": "application/json"
            },
            "timeout": 10000,
            "shell": true,
            "name": "mcp1",
            "describe": "MCP1的描述"
        },
        "server2": {
            "transportType": "http",
            "command": "node",
            "args": ["mcp2/xxx"],
            "url": "http://localhost:3000/mcp2",
            "headers": {
                "Content-Type": "application/json"
            },
            "timeout": 10000,
            "shell": true,
            "name": "mcp2",
            "describe": "MCP2的描述"
        },
    }
}


```

``` typescript
export enum MCPTransportType {
    /**
     * 标准输入输出
     */
    STDIO = 'stdio',
    /**
     * HTTP 传输
     */
    HTTP = 'http',
    /**
     * SSE 传输
     */
    SSE = 'sse',
    /**
     * WebSocket 传输
     */
    WEBSOCKET = 'websocket'
}
```

## 注意
- 即使 transportType 为 HTTP，也可能是本地启动的服务。
- 其他类型也是需要注意
- 只要指定了command 和 args 就需要本地进程启动
