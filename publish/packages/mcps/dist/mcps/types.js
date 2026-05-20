export var MCPTransportType;
(function (MCPTransportType) {
    /**
     * 标准输入输出
     */
    MCPTransportType["STDIO"] = "stdio";
    /**
     * HTTP 传输
     */
    MCPTransportType["HTTP"] = "http";
    /**
     * SSE 传输
     */
    MCPTransportType["SSE"] = "sse";
    /**
     * WebSocket 传输
     */
    MCPTransportType["WEBSOCKET"] = "websocket";
})(MCPTransportType || (MCPTransportType = {}));
/**
 * MCP 工具
 */
export class MCPTool {
    /**
     * 工具名称
     */
    name = '';
    /**
     * 工具描述
     */
    describe = '';
    /**
     * 参数
     */
    params;
    /**
     * MCP 客户端
     */
    mcpClient;
    /**
     * 工具库
     */
    toolLibrary;
    /**
     * 构造函数
     * @param name 工具名称
     * @param description 工具描述
     * @param inputSchema 工具输入参数
     */
    constructor(name, description, inputSchema, mcpClient) {
        this.name = name;
        this.describe = description;
        this.mcpClient = mcpClient;
        this.toolLibrary = mcpClient;
        this.params = inputSchema;
    }
    /**
     * 调用工具
     * @param args 工具参数
     */
    execute(context, args) {
        return this.mcpClient.call(context, args);
    }
}
