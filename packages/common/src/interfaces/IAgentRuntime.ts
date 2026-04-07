import { MessageSession } from "@/messages/MessageSession.js";
import { IMessageChannel } from "./IMessageChannel.js";
import { IAgentBuildMessageContext } from "./IWorkflowPromptContext.js";
import { BaseMessage } from "@/messages/message.js";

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

