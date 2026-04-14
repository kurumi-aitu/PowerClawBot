import { MessageSession } from "@/messages/MessageSession.js";
import { IMessageChannel } from "./IMessageChannel.js";
import { IAgentBuildMessageContext } from "./IWorkflowPromptContext.js";
import { BaseMessage } from "@/messages/message.js";
import { IAgent } from "./IAgent.js";

/**
 * 会话运行时
 */
export interface ISessionRuntime {

    /**
     * 会话ID
     */
    sessionId?: string;
    /**
     * 运行消息引擎
     */
    run(context : IAgentBuildMessageContext) : Promise<void>;
    /**
     * 终止消息引擎
     */
    terminate() : Promise<void>;
    /**
     * 暂停消息引擎
     */
    pause() : Promise<void>;
    /**
     * 继续消息引擎
     */
    continue() : Promise<void>;
}

/**
 * 智能体运行时
 */
export interface IAgentRuntime {
    
    /**
     * 运行消息引擎
     */
    run(session : MessageSession, messageChannel : IMessageChannel) : Promise<void>;

    /**
     * 暂停消息引擎
     * @param sessionId 会话 ID
     */
    pause(sessionId: string): Promise<void>;

    /**
     * 继续消息引擎
     * @param sessionId 会话 ID
     */
    continue(sessionId: string): Promise<void>;

    /**
     * 终止消息引擎
     * @param sessionId 会话 ID
     */
    terminate(sessionId: string): Promise<void>;

    // /**
    //  * 运行智能体
    //  * @param agentContext 智能体上下文
    //  * @param userMessage 用户消息 (如果fromAgent 为空则为用户消息, 否则为智能体消息)
    //  * @param fromAgent 消息来源智能体
    //  */
    // runAgent(agentContext : IAgentBuildMessageContext, userMessage: string, fromAgent? : IAgent) : Promise<BaseMessage>;
}

