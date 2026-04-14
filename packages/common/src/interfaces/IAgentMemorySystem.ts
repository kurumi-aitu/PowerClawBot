import { IAgentBuildMessageContext } from "./IWorkflowPromptContext.js";


/**
 * 智能体记忆系统接口
 */
export interface IAgentMemorySystem {
    /**
     * 智能体 处理记忆上下文提示词
     */
    agentMemoryPrompt?: string;

    /**
     * 自动整理智能体单次会话中的消息后记忆上下文
     * @param agentContext 智能体上下文
     * @returns 记忆上下文
     */
    autoAgentMemoryAfterMessage(agentContext : IAgentBuildMessageContext) : Promise<void>;
    
}

