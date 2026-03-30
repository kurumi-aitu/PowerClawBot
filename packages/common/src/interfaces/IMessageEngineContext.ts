import { MessageSession } from "@/messages/MessageSession";
import { IMessageChannel } from "./IMessageChannel";
import { IAgentBuildMessageContext } from "./IWorkflowPromptContext";
import { BaseMessage } from "@/messages/message";

/**
 * 消息引擎上下文
 */
export interface IMessageEngineContext {
    
    /**
     * 运行消息引擎
     */
    run(session : MessageSession, messageChannel : IMessageChannel) : Promise<void>;

    /**
     * 运行智能体
     */
    runAgent(agentContext : IAgentBuildMessageContext, userMessage: string) : Promise<BaseMessage>;
}

