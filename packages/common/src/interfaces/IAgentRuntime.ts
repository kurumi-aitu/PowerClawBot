import { MessageSession } from "@/messages/MessageSession.js";
import { IMessageChannel } from "./IMessageChannel.js";
import { IAgentBuildMessageContext, IWorkflowPromptContext } from "./IWorkflowPromptContext.js";
import { BaseMessage } from "@/messages/message.js";
import { IAgent } from "./IAgent.js";
import { WorkflowState } from "@/enums/index.js";
import { IWorkflowStack } from "@/messages/WorkflowMessage.js";
import { IMessageOrientedMiddleware } from "./IMessageOrientedMiddleware.js";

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
     *  消息通道
     */
    messageMiddleware?: IMessageOrientedMiddleware;

    /**
     * 获取会话状态
     */
    getState() : WorkflowState

    /**
     * 运行消息引擎
     */
    run() : Promise<void>;

    /**
     * 运行智能体
     * @param stack 工作流栈
     * @param agentContext 智能体上下文
     */
    runAgent(stack : IWorkflowStack, agentContext : IAgentBuildMessageContext) : Promise<string>;

    /**
     * 终止消息引擎
     */
    terminate() : Promise<void>;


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
     * 终止消息引擎
     * @param sessionId 会话 ID
     */
    terminate(sessionId: string): Promise<void>;

    /**
     * 运行临时智能体
     * @param context 智能体上下文
     * @param newMessage 新消息
     * @param fromAgent 发送消息的智能体
     */
    runTempAgent(context : IAgentBuildMessageContext, newMessage: string, fromAgent : IAgent) : Promise<string>;
}

