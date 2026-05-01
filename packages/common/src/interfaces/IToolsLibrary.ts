import { ToolCallContext } from "@/datastructs/index.js";
import { ITools } from "./ITools.js";
import { IAgentBuildMessageContext, IWorkflowPromptContext } from "./IWorkflowPromptContext.js";
import { MCPClientConfig, MCPTransportType } from "./IToolsManager.js";

/**
 * 工具库类型
 */
export enum ToolsLibraryType{
    /**
     * 系统工具库
     */
    system = "system",

    /**
     * MCP工具库
     */
    mcp = "mcp",
}



/**
 * 工具库接口
 */
export interface IToolsLibrary {
    /**
     * 工具库名称
     */
    name : string;

    /**
     * 工具库描述
     */
    describe : string;

    /**
     * 工具库工具列表
     */
    tools : ITools[];

    /**
     * 工具库类型
     */
    toolsLibraryType : ToolsLibraryType;

    /**
     * 调用工具
     * @param context 工具调用上下文
     * @param args 工具参数
     */
    call(context : ToolCallContext, args : Record<string, any>): Promise<any>;
}

/**
 * MCP工具库接口
 */
export interface IMcpToolsLibrary extends IToolsLibrary{
    /**
     * MCP工具库类型
     */
    toolsLibraryType : ToolsLibraryType.mcp;

    /**
     * MCP工具库传输类型
     */
    transportType : MCPTransportType;

    /**
     * MCP工具库配置
     */
    config : MCPClientConfig;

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
}


