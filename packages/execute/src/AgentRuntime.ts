import 'reflect-metadata';
import {
    agentManagerId,
    AssistantMessage,
    BaseMessage,
    CommandMessage,
    contextAutoCompactId,
    IAgent,
    IAgentBuildMessageContext,
    IAgentManager,
    IContextAutoCompact,
    ILogger,
    IMessageChannel,
    IAgentRuntime,
    IModel,
    IWorkflowPromptContext,
    IWorkflowPromptContextManager,
    loggerId,
    MessageSession,
    modelId,
    PowerClawConfig,
    powerClawConfigId,
    ToolResultMessage,
    UserMessage,
    workflowPromptContextManagerId,
    IHandleCommandMessage,
    commandMessageHandleId
} from "@xyxandwxx/common";
import { autoWired, standaloneService } from "@xyxandwxx/autofac";
import path from "node:path";
import { truncateText, truncateValue } from './utils/textUtils.js';

export class AgentRuntime implements IAgentRuntime {
    
    /**
     * 配置
     */
    @autoWired(powerClawConfigId)
    private config : PowerClawConfig | undefined;
    /**
     * 工作流上下文管理器
     */
    @autoWired(workflowPromptContextManagerId)
    private workflowContextManager : IWorkflowPromptContextManager | undefined;

    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    private logger : ILogger | undefined;

 


    /**
     * 运行消息引擎
     * @param session 会话上下文
     * @param messageChannel 消息通道
     * @returns 消息引擎运行结果
     */
    async run(session : MessageSession, messageChannel : IMessageChannel) : Promise<void> {
        this.logger?.debug(`[MessageEngineContext] 开始运行消息引擎，sessionId: ${session.sessionId}, from: ${session.from}`);
        // 获取工作流上下文管理器
        const workflowContext : IWorkflowPromptContext = await this.workflowContextManager!.createContext(session);

        

        // 保存上下文
        this.logger?.debug(`[MessageEngineContext] 开始保存工作流上下文`);
        await this.workflowContextManager?.saveContext(workflowContext);
        this.logger?.debug(`[MessageEngineContext] 工作流上下文保存完成，消息引擎运行结束`);
        // 发送完成消息
        await messageChannel.done();
    }

    /**
     * 暂停消息引擎
     * @param sessionId 会话ID
     */
    public async pause(sessionId: string): Promise<void> {
        throw new Error('Method not implemented.');
    }

    /**
     * 继续消息引擎
     * @param sessionId 会话ID
     */
    public async continue(sessionId: string): Promise<void> {
        throw new Error('Method not implemented.');
    }
    /**
     * 终止消息引擎
     * @param sessionId 会话ID
     */
    public async terminate(sessionId: string): Promise<void> {
        throw new Error('Method not implemented.');
    }
    

}
