import { MessageSession } from "@/messages/MessageSession";
import { IMessageChannel } from "./IMessageChannel";
import { IAgentBuildMessageContext } from "./IWorkflowPromptContext";
import { BaseMessage } from "@/messages/message";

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
     */
    runAgent(agentContext : IAgentBuildMessageContext, userMessage: string) : Promise<BaseMessage>;
}

