import { ToolCallContext } from "@/datastructs/index.js";
import { IAgent } from "./IAgent.js";
import { ITools } from "./ITools.js";
import { IToolsLibrary } from "./IToolsLibrary.js";
import { IAgentBuildMessageContext, IWorkflowPromptContext } from "./IWorkflowPromptContext.js";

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
}

