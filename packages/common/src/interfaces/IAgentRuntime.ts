import { MessageSession } from "@/messages/MessageSession.js";
import { IMessageChannel } from "./IMessageChannel.js";
import { IAgentBuildMessageContext } from "./IWorkflowPromptContext.js";
import { BaseMessage } from "@/messages/message.js";
import { IAgent } from "./IAgent.js";

/**
 * 智能体运行时
 */
export interface IAgentRuntime {
    
    /**
     * 运行消息引擎
     */
    run(session : MessageSession, messageChannel : IMessageChannel) : Promise<void>;

    
    /**
     * 运行智能体
     * @param agentContext 智能体上下文
     * @param userMessage 用户消息 (如果fromAgent 为空则为用户消息, 否则为智能体消息)
     * @param fromAgent 消息来源智能体
     */
    runAgent(agentContext : IAgentBuildMessageContext, userMessage: string, fromAgent? : IAgent) : Promise<BaseMessage>;
}

