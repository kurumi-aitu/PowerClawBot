import { MessageSession } from "@/messages/MessageSession.js";
import { IMessageChannel } from "./IMessageChannel.js";
import { IAgentBuildMessageContext, IWorkflowPromptContext } from "./IWorkflowPromptContext.js";
import { BaseMessage } from "@/messages/message.js";
import { IAgent } from "./IAgent.js";

/**
 * 会话运行时
 */
export interface ISessionRuntime {

        /**
     * 会话 ID
     */
    sessionId?: string;

    /**
     * 工作流上下文
     */
    context?: IWorkflowPromptContext;

    /**
     * 运行消息引擎
     */
    run() : Promise<void>;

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
    run(session : MessageSession) : Promise<void>;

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
}

