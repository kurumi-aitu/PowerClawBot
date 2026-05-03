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
     * @param agentContext 智能体上下文
     */
    runAgent(stacks : IWorkflowStack[], agentContext : IAgentBuildMessageContext) : Promise<string>;

    /**
     * 终止消息引擎
     */
    terminate() : Promise<void>;


}


