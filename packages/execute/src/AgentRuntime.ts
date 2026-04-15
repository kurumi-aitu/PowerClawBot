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
    commandMessageHandleId,
    ISessionRuntime,
    sessionAgentRuntimeId
} from "@xyxandwxx/common";
import { autoWired, standaloneService } from "@xyxandwxx/autofac";
import path from "node:path";
import { truncateText, truncateValue } from './utils/textUtils.js';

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
     * 会话创建锁
     * 记录正在创建中的会话，防止并发创建同一个 session
     * Key: sessionId, Value: Promise<ISessionRuntime>
     */
    private sessionCreationLocks: Map<string, Promise<ISessionRuntime>> = new Map();

    /**
     * 会话执行锁
     * 记录正在执行中的会话，防止同一个 session 被并发执行
     * Key: sessionId, Value: Promise<void>
     */
    private sessionExecutionLocks: Map<string, Promise<void>> = new Map();

    /**
     * 会话操作锁
     * 保护对单个 session 的所有操作（pause/continue/terminate/cleanup）的原子性
     * Key: sessionId, Value: Promise<void>
     */
    private sessionOperationLocks: Map<string, Promise<void>> = new Map();

    /**
     * 运行消息引擎
     * @param session 会话上下文
     * @returns 消息引擎运行结果
     */
    async run(session : MessageSession) : Promise<void> {
        this.logger?.debug(`[AgentRuntime] 开始运行消息引擎，sessionId: ${session.sessionId}, from: ${session.from}`);

        // 检查该会话是否正在执行中
        const existingExecution = this.sessionExecutionLocks.get(session.sessionId);
        if (existingExecution) {
            this.logger?.warn(`[AgentRuntime] 会话 ${session.sessionId} 正在执行中，等待前一个执行完成`);
            // 等待前一个执行完成
            await existingExecution;
        }

        // 创建新的执行 Promise
        const executionPromise = this.executeSession(session);
        this.sessionExecutionLocks.set(session.sessionId, executionPromise);

        try {
            await executionPromise;
        } finally {
            // 清理执行锁
            this.sessionExecutionLocks.delete(session.sessionId);
        }
    }

    /**
     * 执行会话（内部方法）
     * @param session 会话上下文
     */
    private async executeSession(session: MessageSession): Promise<void> {
        // 获取或创建会话运行时（线程安全）
        const sessionRuntime = await this.getOrCreateSessionRuntime(session);

        try {
            // 更新会话的新消息
            if (sessionRuntime.context && sessionRuntime.context.session) {
                sessionRuntime.context.session.newMessage = session.newMessage;
            }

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
            // 使用操作锁保护清理操作
            await this.executeWithLock(session.sessionId, async () => {
                // 检查会话是否应该被清理（可能已被其他操作清理）
                const runtime = this.sessionRuntimes.get(session.sessionId);
                if (runtime && runtime.context?.state === 'terminated') {
                    this.cleanupSession(session.sessionId);
                }
            });
        }
    }

    /**
     * 获取或创建会话运行时（线程安全）
     * @param session 会话上下文
     * @returns 会话运行时
     */
    private async getOrCreateSessionRuntime(session: MessageSession): Promise<ISessionRuntime> {
        // 先尝试从缓存中获取
        let sessionRuntime = this.sessionRuntimes.get(session.sessionId);
        if (sessionRuntime) {
            this.logger?.debug(`[AgentRuntime] 使用现有的 SessionRuntime 处理会话 ${session.sessionId}`);
            return sessionRuntime;
        }

        // 双重检查锁定模式（Double-Checked Locking）
        // 检查是否正在创建中
        let creationPromise = this.sessionCreationLocks.get(session.sessionId);
        if (!creationPromise) {
            // 原子操作：创建 Promise 并立即设置到 Map 中
            // 利用 JavaScript 单线程事件循环的特性，这段同步代码不会被打断
            creationPromise = this.createSessionRuntime(session);
            this.sessionCreationLocks.set(session.sessionId, creationPromise);

            // 包装 Promise，确保无论成功还是失败都清理锁
            creationPromise = creationPromise.finally(() => {
                this.sessionCreationLocks.delete(session.sessionId);
            });

            // 更新 Map 中的 Promise（包含 finally 的版本）
            this.sessionCreationLocks.set(session.sessionId, creationPromise);
        } else {
            this.logger?.debug(`[AgentRuntime] 会话 ${session.sessionId} 正在创建中，等待创建完成`);
        }

        // 等待创建完成
        return await creationPromise;
    }

    /**
     * 创建会话运行时（内部方法）
     * @param session 会话上下文
     * @returns 会话运行时
     */
    private async createSessionRuntime(session: MessageSession): Promise<ISessionRuntime> {
        this.logger?.debug(`[AgentRuntime] 为会话 ${session.sessionId} 创建新的 SessionRuntime`);

        // 创建新的会话运行时实例
        const sessionRuntime = standaloneService.get<ISessionRuntime>(sessionAgentRuntimeId);
        sessionRuntime.sessionId = session.sessionId;

        // 获取工作流上下文
        const workflowContext: IWorkflowPromptContext = await this.workflowContextManager!.createContext(session);
        sessionRuntime.context = workflowContext;

        // 保存到映射表
        this.sessionRuntimes.set(session.sessionId, sessionRuntime);

        return sessionRuntime;
    }

    /**
     * 清理会话（内部方法）
     * @param sessionId 会话ID
     */
    private cleanupSession(sessionId: string): void {
        this.sessionRuntimes.delete(sessionId);
        this.sessionCreationLocks.delete(sessionId);
        this.sessionExecutionLocks.delete(sessionId);
        this.sessionOperationLocks.delete(sessionId);
        this.logger?.debug(`[AgentRuntime] 会话 ${sessionId} 已清理`);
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
     * 暂停消息引擎
     * @param sessionId 会话ID
     */
    public async pause(sessionId: string): Promise<void> {
        this.logger?.debug(`[AgentRuntime] 暂停会话 ${sessionId}`);

        await this.executeWithLock(sessionId, async () => {
            // 等待会话创建完成
            const creationPromise = this.sessionCreationLocks.get(sessionId);
            if (creationPromise) {
                await creationPromise;
            }

            const sessionRuntime = this.sessionRuntimes.get(sessionId);
            if (!sessionRuntime) {
                throw new Error(`会话 ${sessionId} 不存在或未运行`);
            }

            await sessionRuntime.pause();
            this.logger?.debug(`[AgentRuntime] 会话 ${sessionId} 已暂停`);
        });
    }

    /**
     * 继续消息引擎
     * @param sessionId 会话ID
     */
    public async continue(sessionId: string): Promise<void> {
        this.logger?.debug(`[AgentRuntime] 继续会话 ${sessionId}`);

        await this.executeWithLock(sessionId, async () => {
            // 等待会话创建完成
            const creationPromise = this.sessionCreationLocks.get(sessionId);
            if (creationPromise) {
                await creationPromise;
            }

            const sessionRuntime = this.sessionRuntimes.get(sessionId);
            if (!sessionRuntime) {
                throw new Error(`会话 ${sessionId} 不存在或未运行`);
            }

            await sessionRuntime.continue();
            this.logger?.debug(`[AgentRuntime] 会话 ${sessionId} 已继续运行`);
        });
    }

    /**
     * 终止消息引擎
     * @param sessionId 会话ID
     */
    public async terminate(sessionId: string): Promise<void> {
        this.logger?.debug(`[AgentRuntime] 终止会话 ${sessionId}`);

        await this.executeWithLock(sessionId, async () => {
            // 等待会话创建完成
            const creationPromise = this.sessionCreationLocks.get(sessionId);
            if (creationPromise) {
                await creationPromise;
            }

            const sessionRuntime = this.sessionRuntimes.get(sessionId);
            if (!sessionRuntime) {
                throw new Error(`会话 ${sessionId} 不存在或未运行`);
            }

            await sessionRuntime.terminate();

            // 清理会话
            this.cleanupSession(sessionId);
            this.logger?.debug(`[AgentRuntime] 会话 ${sessionId} 已终止并清理完成`);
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

}
