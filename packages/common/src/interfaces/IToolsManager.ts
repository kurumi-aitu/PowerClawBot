import { ToolCallContext } from "@/datastructs/index.js";
import { IAgent } from "./IAgent.js";
import { ITools } from "./ITools.js";
import { IMcpToolsLibrary, IToolsLibrary } from "./IToolsLibrary.js";
import { IAgentBuildMessageContext, IWorkflowPromptContext } from "./IWorkflowPromptContext.js";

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
    WEBSOCKET = 'websocket',
    /**
     * 可流 HTTP 传输
     */
    STREAMABLE_HTTP = 'streamable_http',
}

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
 * 工具管理器
 */
export interface IToolsManager {
    /**
     * 已加载的工具
     */
    tools: ITools[];
    
    /**
     * 工具库
     */
    toolLibrarys: IToolsLibrary[];
    
    /**
     * 加载工具到内存
     */
    loadToolsToMemory(): Promise<void>;

    /**
     * 加载工具
     */
    getTool(toolName : string): Promise<ITools | undefined>;

    /**
     * 执行工具
     * @param context 智能体构建消息上下文
     * @param toolName 工具名称
     * @param args 工具参数
     * @returns 工具执行结果
     */
    executeTool(context: ToolCallContext, args: Record<string, any>): Promise<string>;

    /**
     * 获取所有启用的工具
     */
    getEnabledTools(): ITools[];

    /**
     * 禁用工具
     * @param toolName 工具名称
     */
    disableTool(toolName: string): Promise<void>;

    /**
     * 启用工具
     * @param toolName 工具名称
     */
    enableTool(toolName: string): Promise<void>;

    /**
     * 获取智能体工具
     * @param agent 智能体实例
     */
    getTools(agent : IAgent) : Promise<ITools[]>;

    /**
     * 获取 MCP 工具库
     */
    getMcpToolsLibrarys() : IMcpToolsLibrary[];

    /**
     * 添加 MCP 客户端，并且尝试连接
     */
    appendMcpClient(client: MCPClientConfig): Promise<IMcpToolsLibrary | undefined>;

    /**
     * 更新 MCP 服务配置
     * @param name 服务名称
     * @param config 新的配置
     */
    updateMcpClient(name: string, config: MCPClientConfig): Promise<{ success: boolean; error?: string }>;

    /**
     * 删除 MCP 服务
     * @param name 服务名称
     */
    removeMcpClient(name: string): Promise<IMcpToolsLibrary | undefined>;

    /**
     * 获取 MCP 服务状态
     * @param name 服务名称
     */
    getMcpClientStatus(name: string): { connected: boolean; error?: string };

    /**
     * 获取所有 MCP 服务状态
     */
    getAllMcpClientStatus(): Record<string, { connected: boolean; error?: string }>;

    /**
     * 获取所有 MCP 服务（包含配置和状态）
     */
    getAllMcpServices(): Promise<Array<{ name: string; config: MCPClientConfig; status: { connected: boolean; error?: string } }>>;
}

