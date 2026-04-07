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
    
    /** ************** 特殊工具，不注册到工具库 ************** */
    /**
     * 运行智能体工具
     */
    runAgent : ITools;

    /**
     * 加载技能
     */
    loadSkill : ITools;

    /**
     * 加载技能资源
     */
    loadSkillResource : ITools;

    /**
     * 加载技能脚本
     */
    loadSkillScript : ITools;

    /**
     * 加载智能体记忆缓存
     */
    loadAgentMemory : ITools;

    /**
     * 加载智能体知识库
     */
    loadAgentKnowledge : ITools;

    /** ************** 特殊工具，不注册到工具库 ************** */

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
    getTool(toolName : string): Promise<ITools>;

    /**
     * 执行工具
     * @param context 智能体构建消息上下文
     * @param toolName 工具名称
     * @param args 工具参数
     * @returns 工具执行结果
     */
    executeTool(context: IAgentBuildMessageContext, toolName: string, args: Map<string, any>): Promise<string>;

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

