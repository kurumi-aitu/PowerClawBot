import { MessageSession } from "@/messages/MessageSession.js";
import { IMessageChannel } from "./IMessageChannel.js";
import { IAgentBuildMessageContext, IUserWorkflowSessionContext } from "./IWorkflowPromptContext.js";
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
     * 用户名称
     */
    username?: string;

    /**
     * 工作流上下文
     */
    context?: IUserWorkflowSessionContext;

    /**
     *  消息通道
     */
    messageMiddleware?: IMessageOrientedMiddleware;

    /**
     * 获取会话状态
     */
    getState() : WorkflowState

    /**
     * 运行智能体
     * @param stacks 工作流栈数组
     * @param stack 当前执行的堆栈
     * @param agentContext 智能体上下文
     */
    runAgent(stacks : IWorkflowStack[], stack : IWorkflowStack, agentContext : IAgentBuildMessageContext) : Promise<string>;

    /**
     * 终止消息引擎
     */
    terminate() : Promise<void>;

    /**
     * 运行会话服务
     */
    runSession() : Promise<void>;
    /**
     * 终止会话服务
     */
    stopSession() : Promise<void>;

    /**
     * 追加消息到会话
     * @param message 要追加的消息
     */
    run(message : MessageSession) : Promise<void>;
}


