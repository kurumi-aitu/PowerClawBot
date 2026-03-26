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

/**
 * MCP 消息
 */
export interface MCPMessage {
    jsonrpc: '2.0';
    id?: string | number | null;
    method?: string;
    params?: any;
    result?: any;
    error?: {
        code: number;
        message: string;
        data?: any;
    };
}

/**
 * MCP 工具
 */
export interface MCPTool {
    name: string;
    description: string;
    inputSchema: any;
}

/**
 * MCP 资源
 */
export interface MCPResource {
    uri: string;
    name: string;
    description?: string;
    mimeType?: string;
}

/**
 * MCP 资源内容
 */
export interface MCPResourceContent {
    uri: string;
    mimeType?: string;
    text?: string;
    blob?: string;
}

/**
 * MCP 能力
 */
export interface MCPCapabilities {
    tools?: {
        listChanged?: boolean;
    };
    resources?: {
        subscribe?: boolean;
        listChanged?: boolean;
    };
    prompts?: {
        listChanged?: boolean;
    };
}

/**
 * MCP 客户端配置
 */
export interface MCPClientConfig {
    transportType: MCPTransportType;
    command?: string;
    args?: string[];
    url?: string;
    headers?: Record<string, string>;
    timeout?: number;
    shell?: boolean;
}

/**
 * MCP 服务配置
 */
export interface MCPServiceConfig extends MCPClientConfig {
    name: string;
    enabled: boolean;
}

/**
 * MCP 服务配置文件
 */
export interface MCPServiceConfigFile {
    services: MCPServiceConfig[];
}

/**
 * MCP 客户端
 */
export interface MCPClient {
    /**
     * 连接
     */
    connect(): Promise<void>;
    /**
     * 断开连接
     */
    disconnect(): Promise<void>;
    /**
     * 是否已连接
     */
    isConnected(): boolean;
    /**
     * 列出工具
     */
    listTools(): Promise<MCPTool[]>;
    /**
     * 调用工具
     */
    callTool(name: string, args: any): Promise<any>;
    /**
     * 列出资源
     */
    listResources(): Promise<MCPResource[]>;
    /**
     * 读取资源内容
     */
    readResource(uri: string): Promise<MCPResourceContent>;
    /**
     * 监听事件
     */
    on(event: string, callback: (...args: any[]) => void): void;
    /**
     * 取消监听事件
     */
    off(event: string, callback: (...args: any[]) => void): void;
}
