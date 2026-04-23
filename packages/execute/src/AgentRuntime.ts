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
    IPowerClawConfig,
    powerClawConfigId,
    ToolResultMessage,
    UserMessage,
    workflowPromptContextManagerId,
    IHandleCommandMessage,
    commandMessageHandleId,
    ISessionRuntime,
    sessionAgentRuntimeId,
    WorkflowState,
    WorkflowAction,
    IWorkflowStack
} from "@xyxandwxx/common";
import { autoWired, standaloneService } from "@xyxandwxx/autofac";

export class AgentRuntime implements IAgentRuntime {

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
     * 会话运行时映射表
     * Key: sessionId, Value: SessionRuntime
     */
    private sessionRuntimes: Map<string, ISessionRuntime> = new Map();
    /**
     * 会话操作锁映射表
     * Key: sessionId, Value: Promise<void>
     */
    private sessionOperationLocks: Map<string, Promise<any>> = new Map();


    /**
     * 运行消息引擎
     * @param session 会话上下文
     * @returns 消息引擎运行结果
     */
    async run(session : MessageSession) : Promise<void> {
        this.logger?.debug(`[AgentRuntime] 开始运行消息引擎，sessionId: ${session.sessionId}, from: ${session.from}`);
        // 获取或创建会话运行时（线程安全）
        const sessionRuntime = await this.createSessionRuntime(session);
        try {
            // 运行会话
            await sessionRuntime.run();
            // 保存上下文
            this.logger?.debug(`[AgentRuntime] 开始保存工作流上下文`);
            await this.workflowContextManager?.saveContext(sessionRuntime.context!);
            this.logger?.debug(`[AgentRuntime] 工作流上下文保存完成，消息引擎运行结束`);
        } catch (error) {
            this.logger?.error(`[AgentRuntime] 会话 ${session.sessionId} 运行出错:`, error);
            throw error;
        } finally {
            this.cleanupSession(session.sessionId);
        }
    }

    /**
     * 创建会话运行时（内部方法）
     * @param session 会话上下文
     * @returns 会话运行时
     */
    private async createSessionRuntime(session: MessageSession): Promise<ISessionRuntime> {
        return this.executeWithLock(session.sessionId, async () => {
            const tryGetSessionRuntime = this.getSessionRuntime(session.sessionId);
            if (tryGetSessionRuntime) {
                throw new Error(`会话 ${session.sessionId} 已存在 SessionRuntime`);
            }

            this.logger?.debug(`[AgentRuntime] 为会话 ${session.sessionId} 创建新的 SessionRuntime`);

            // 创建新的会话运行时实例
            const sessionRuntime = standaloneService.get<ISessionRuntime>(sessionAgentRuntimeId);
            sessionRuntime.sessionId = session.sessionId;

            // 获取工作流上下文
            const workflowContext: IWorkflowPromptContext = await this.workflowContextManager!.createContext(session);
            sessionRuntime.context = workflowContext;

            // 保存到映射表
            this.sessionRuntimes.set(session.sessionId, sessionRuntime);
            // 返回会话运行时
            return sessionRuntime;
        });
    }

    /**
     * 清理会话（内部方法）
     * @param sessionId 会话ID
     */
    private cleanupSession(sessionId: string): void {
        this.executeWithLock(sessionId, async () => {
            this.sessionRuntimes.delete(sessionId);
            this.logger?.debug(`[AgentRuntime] 会话 ${sessionId} 已清理`);
        });
    }

    /**
     * 获取会话操作锁（内部方法）
     * 保证对同一个 session 的操作串行执行
     * @param sessionId 会话ID
     * @returns 操作锁 Promise
     */
    private async acquireOperationLock(sessionId: string): Promise<void> {
        // 等待之前的操作完成
        const existingLock = this.sessionOperationLocks.get(sessionId);
        if (existingLock) {
            await existingLock.catch(() => {
                // 忽略之前操作的错误，继续执行当前操作
            });
        }
    }

    /**
     * 执行带锁的操作（内部方法）
     * @param sessionId 会话ID
     * @param operation 要执行的操作
     * @returns 操作结果
     */
    private async executeWithLock<T>(
        sessionId: string,
        operation: () => Promise<T>
    ): Promise<T> {
        // 等待之前的操作完成
        await this.acquireOperationLock(sessionId);

        // 创建新的操作 Promise
        const operationPromise = operation();
        this.sessionOperationLocks.set(sessionId, operationPromise.then(() => {}, () => {}));

        return operationPromise;
    }


    /**
     * 终止消息引擎
     * @param sessionId 会话ID
     */
    public async terminate(sessionId: string): Promise<void> {
        this.logger?.debug(`[AgentRuntime] 终止会话 ${sessionId}`);

        await this.executeWithLock(sessionId, async () => {
            const sessionRuntime = this.sessionRuntimes.get(sessionId);
            if (!sessionRuntime) {
                throw new Error(`会话 ${sessionId} 不存在或未运行`);
            }
            // 终止会话运行时
            await sessionRuntime.terminate();
        });
    }

    /**
     * 获取指定会话的运行时
     * @param sessionId 会话ID
     * @returns 会话运行时实例，如果不存在则返回 undefined
     */
    public getSessionRuntime(sessionId: string): ISessionRuntime | undefined {
        return this.sessionRuntimes.get(sessionId);
    }

    /**
     * 获取所有活跃的会话ID列表
     * @returns 会话ID数组
     */
    public getActiveSessions(): string[] {
        return Array.from(this.sessionRuntimes.keys());
    }


    /**
     * 运行临时智能体
     * @param context 智能体上下文
     * @param newMessage 新消息
     * @param fromAgent 发送消息的智能体
     */
    public async runTempAgent(context : IAgentBuildMessageContext, newMessage: string, fromAgent : IAgent) : Promise<string> {
        const sessionRuntime = standaloneService.get<ISessionRuntime>(sessionAgentRuntimeId);
        sessionRuntime.context = context.workflowPromptContext;
        sessionRuntime.sessionId = context.workflowPromptContext?.session?.sessionId;
        const stack: IWorkflowStack = {
            index: 0,
            action: WorkflowAction.runAgent,
            message: {
                agent: context.agent!.name,
                message: newMessage,
                fromAgent: fromAgent.name,
                functionCallId: '',
                fromStackIndex: 0,
            },
            isStart: false,
        };
        sessionRuntime.messageMiddleware = undefined; // 临时智能体不使用消息中间件
        return await sessionRuntime.runAgent(stack, context);
    }
}
