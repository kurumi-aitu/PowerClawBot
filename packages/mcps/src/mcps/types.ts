import { IAgentBuildMessageContext, InputScheme, IParamInfo, ITools, IToolsLibrary, IWorkflowPromptContext } from "@xyxandwxx/common";
import { BaseMCPClient } from "./BaseMCPClient.js";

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
export class MCPTool implements ITools {
    /**
     * 工具名称
     */
    name: string = '';

    /**
     * 工具描述
     */
    describe: string = '';

    /**
     * 参数
     */
    params: InputScheme | IParamInfo[];

    /**
     * MCP 客户端
     */
    private mcpClient : BaseMCPClient;
    /**
     * 工具库
     */
    public toolLibrary: IToolsLibrary;

    /**
     * 构造函数
     * @param name 工具名称
     * @param description 工具描述
     * @param inputSchema 工具输入参数
     */
    constructor(name: string, description: string, inputSchema: any, mcpClient : BaseMCPClient) {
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
    execute(context: IAgentBuildMessageContext, args: Map<string, any>): Promise<any> {
        return this.mcpClient.call(context, this.name, args);
    }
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
    /**
     * 依赖的python 或者 node 的版本
     */
    version?: string;
    /**
     * 依赖项 是否依赖 python 或 node
     */
    dependency?: 'python' | 'node';
    /**
     * 传输类型
     */
    transportType: MCPTransportType;
    /**
     * 命令
     */
    command?: string;
    /**
     * 命令参数
     */
    args?: string[];
    /**
     * URL
     */
    url?: string;
    /**
     * 请求头
     */
    headers?: Record<string, string>;
    /**
     * 超时时间
     */
    timeout?: number;
    /**
     * 是否使用 shell
     */
    shell?: boolean;
    
    /**
     * 客户端名称
     */
    name: string;

    /**
     * 客户端描述
     */
    describe: string;

    /**
     * 环境变量
     */
    env?: Record<string, string>;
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
export interface MCPClient extends IToolsLibrary {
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
    call(context: IAgentBuildMessageContext, name: string, args: Map<string, any>): Promise<any>;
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
