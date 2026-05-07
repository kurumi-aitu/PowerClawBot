import { autoWired, standaloneService } from "@xyxandwxx/autofac";
import { ILogger, IMessageRunner, ISessionRuntime, IWorkflowPromptContextManager, IUserWorkflowSessionContext, loggerId, MessageSession, sessionAgentRuntimeId, workflowPromptContextManagerId, WorkflowState } from "@xyxandwxx/common";
import { SessionRuntime } from "./SessionRuntime.js";


export class MessageRunner implements IMessageRunner {

    /**
     * 工作流提示词上下文管理器
     */
    @autoWired(workflowPromptContextManagerId)
    private workflowPromptContextManager?: IWorkflowPromptContextManager;

    /**
     * 会话运行时映射表
     * Key: username:sessionId
     */
    private sessionRuntimes: Map<string, ISessionRuntime> = new Map();

    /**
     * 会话操作锁映射表
     * Key: username:sessionId, Value: Promise<void>
     */
    private sessionOperationLocks: Map<string, Promise<any>> = new Map();

    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    private logger?: ILogger;


    /**
     * 生成会话运行时的唯一键
     */
    private getSessionKey(username: string, sessionId: string): string {
        return `${username}:${sessionId}`;
    }

    /**
     * 获取会话操作锁，保证对同一个 session 的操作串行执行
     */
    private async acquireOperationLock(key: string): Promise<void> {
        const existingLock = this.sessionOperationLocks.get(key);
        if (existingLock) {
            await existingLock.catch(() => {});
        }
    }

    /**
     * 执行带锁的操作
     */
    private async executeWithLock<T>(key: string, operation: () => Promise<T>): Promise<T> {
        await this.acquireOperationLock(key);

        const operationPromise = operation();
        this.sessionOperationLocks.set(key, operationPromise.then(() => {}, () => {}));

        return operationPromise;
    }

    /**
     * 启动一个常驻的会话服务
     */
    async startSessionService(username: string, sessionId: string): Promise<void> {
        const key = this.getSessionKey(username, sessionId);
        await this.executeWithLock(key, async () => {
            if (this.sessionRuntimes.has(key)) {
                this.logger?.warn(`[MessageRunner] 会话服务已存在: ${key}`);
                return;
            }

            this.logger?.debug(`[MessageRunner] 启动会话服务: ${key}`);

            // 创建新的会话运行时实例
            const sessionRuntime = standaloneService.get<ISessionRuntime>(sessionAgentRuntimeId);
            sessionRuntime.sessionId = sessionId;
            sessionRuntime.username = username;

            // 优先加载已存在的上下文，不存在则创建新的
            let workflowContext = await this.workflowPromptContextManager!.getContext(sessionId);
            if (!workflowContext) {
                this.logger?.debug(`[MessageRunner] 上下文不存在，创建新上下文: ${key}`);
                workflowContext = await this.workflowPromptContextManager!.createContext(username);
            }
            sessionRuntime.context = workflowContext;

            // 保存到映射表
            this.sessionRuntimes.set(key, sessionRuntime);
            this.logger?.debug(`[MessageRunner] 会话服务启动完成: ${key}`);
            // 异步运行服务
            sessionRuntime.runSession();
        });
    }

    /**
     * 停止一个常驻的会话服务
     */
    async stopSessionService(username: string, sessionId: string): Promise<void> {
        const key = this.getSessionKey(username, sessionId);
        await this.executeWithLock(key, async () => {
            const sessionRuntime = this.sessionRuntimes.get(key);
            if (!sessionRuntime) {
                this.logger?.warn(`[MessageRunner] 会话服务不存在: ${key}`);
                return;
            }

            this.logger?.debug(`[MessageRunner] 停止会话服务: ${key}`);

            // 终止会话运行时
            await sessionRuntime.stopSession();

            // 保存上下文
            if (sessionRuntime.context) {
                await this.workflowPromptContextManager?.saveContext(sessionRuntime.context);
            }

            // 从映射表中移除
            this.sessionRuntimes.delete(key);
            this.logger?.debug(`[MessageRunner] 会话服务已停止: ${key}`);
        });
    }

    /**
     * 获取会话运行时实例
     */
    async getSessionRuntime(username: string, sessionId: string): Promise<ISessionRuntime | undefined> {
        const key = this.getSessionKey(username, sessionId);
        return this.sessionRuntimes.get(key);
    }

    /**
     * 运行一个消息会话
     */
    async runSessionMessage(message: MessageSession): Promise<void> {
        const username = message.user.username;
        const sessionId = message.sessionId;
        const key = this.getSessionKey(username, sessionId);

        await this.executeWithLock(key, async () => {
            const sessionRuntime = this.sessionRuntimes.get(key);
            if (!sessionRuntime) {
                throw new Error(`会话服务不存在: ${key}，请先调用 startSessionService`);
            }

            // 确保会话运行时处于可运行状态
            if (sessionRuntime.getState() === WorkflowState.Terminated) {
                throw new Error(`会话服务已终止: ${key}`);
            }

            this.logger?.debug(`[MessageRunner] 运行消息会话: ${key}, message: ${message.newMessage?.substring(0, 50)}`);

            await sessionRuntime.run(message);
        });
    }
}


