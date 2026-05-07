import { autoWired } from "@xyxandwxx/autofac";
import { IIssueBoard, IIssueBoardSessionMessage, IMessageBusManager, ISessionRuntime, IUserWorkflowSessionContext, RunAgentInfo, UserMessage, WorkflowAction, IWorkflowStack, ILogger, loggerId, IAgentManager, agentManagerId, getRunAgentByInfo } from "@xyxandwxx/common";
import { Runner } from "./Runner.js";


export class IssueMessageBus implements IMessageBusManager {
    /**
     * 用户 session 工作流上下文
     */
    public userContext? : IUserWorkflowSessionContext;

    /**
     * Runner 注册回调，用于将 IssueMessageBus 创建的 Runner 注册到 SessionRuntime
     * 以便统一管理和终止
     */
    public onRunnerCreated?: (issueBoardId: string, runner: Runner) => void;
    
    /**
     * 日志
     */
    @autoWired(loggerId)
    private logger?: ILogger;

    /**
     * 智能体管理
     */
    @autoWired(agentManagerId)
    private agentManager?: IAgentManager;

    /**
     * 问题看板操作锁映射表，保证同一个 issueBoard 的操作串行执行
     * Key: issueBoardId, Value: Promise<void>
     */
    private boardOperationLocks: Map<string, Promise<void>> = new Map();

    /**
     * 每个看板的消费循环运行标志
     * Key: issueBoardId
     */
    private boardRunningMap: Map<string, boolean> = new Map();

    /**
     * 消息管线总开关
     */
    private running: boolean = false;

    /**
     * 消息消费轮询间隔（毫秒）
     */
    private readonly pollInterval: number = 100;

    /**
     * 获取操作锁，保证对同一个 issueBoard 的操作串行执行
     */
    private async acquireLock(issueBoardId: string): Promise<void> {
        const existingLock = this.boardOperationLocks.get(issueBoardId);
        if (existingLock) {
            await existingLock.catch(() => {});
        }
    }

    /**
     * 执行带锁的操作
     */
    private async executeWithLock<T>(issueBoardId: string, operation: () => Promise<T>): Promise<T> {
        await this.acquireLock(issueBoardId);

        const operationPromise = operation();
        this.boardOperationLocks.set(issueBoardId, operationPromise.then(() => {}, () => {}));

        return operationPromise;
    }

    /**
     * 发布消息到问题看板
     * 消息会被放入对应 issueBoard 的消息队列中，保证同一个看板的消息串行处理
     */
    async publish(message: IIssueBoardSessionMessage): Promise<void> {
        this.ensureContext();

        const issueBoardId = message.issueBoardId;
        this.logger?.debug(`[IssueMessageBus] 发布消息到看板 ${issueBoardId}, messageId: ${message.messageId}`);

        await this.executeWithLock(issueBoardId, async () => {
            // 确保消息队列存在
            if (!this.userContext!.issureBoardMessageQueue[issueBoardId]) {
                this.userContext!.issureBoardMessageQueue[issueBoardId] = [];
            }

            // 将消息加入队列
            this.userContext!.issureBoardMessageQueue[issueBoardId].push(message);

            // 查找对应的看板并同步消息列表
            const board = this.userContext!.issureBoards.find(b => b.issueBoardId === issueBoardId);
            if (board) {
                board.messages.push(message);
            }

            this.logger?.debug(`[IssueMessageBus] 消息已入队, 看板: ${issueBoardId}, 队列长度: ${this.userContext!.issureBoardMessageQueue[issueBoardId].length}`);
        });
    }

    /**
     * 创建问题看板
     */
    async createIssueBoard(title: string, describe: string): Promise<IIssueBoard> {
        this.ensureContext();

        const issueBoardId = this.generateId();

        const board: IIssueBoard = {
            issueBoardId,
            title,
            describe,
            createTime: Date.now(),
            messages: [],
            subscribes: [],
        };

        // 初始化该看板的消息队列和执行堆栈
        this.userContext!.issureBoards.push(board);
        this.userContext!.issureBoardMessageQueue[issueBoardId] = [];
        this.userContext!.issureBoardExecuteStack[issueBoardId] = [];

        this.logger?.info(`[IssueMessageBus] 创建问题看板: ${title}, id: ${issueBoardId}`);

        // 如果消息管线已启动，为新看板启动独立的消费循环
        if (this.running) {
            this.startBoardConsumer(issueBoardId);
        }

        return board;
    }

    /**
     * 删除问题看板
     */
    async removeIssueBoard(issueBoardId: string): Promise<void> {
        this.ensureContext();

        this.logger?.info(`[IssueMessageBus] 删除问题看板: ${issueBoardId}`);

        // 先停止该看板的消费循环
        this.stopBoardConsumer(issueBoardId);

        await this.executeWithLock(issueBoardId, async () => {
            const index = this.userContext!.issureBoards.findIndex(b => b.issueBoardId === issueBoardId);
            if (index === -1) {
                throw new Error(`问题看板 ${issueBoardId} 不存在`);
            }

            this.userContext!.issureBoards.splice(index, 1);
            delete this.userContext!.issureBoardMessageQueue[issueBoardId];
            delete this.userContext!.issureBoardExecuteStack[issueBoardId];
        });

        // 清理锁
        this.boardOperationLocks.delete(issueBoardId);

        this.logger?.debug(`[IssueMessageBus] 问题看板已删除: ${issueBoardId}`);
    }

    /**
     * 获取所有问题看板
     */
    async getIssueBoards(): Promise<IIssueBoard[]> {
        this.ensureContext();
        return [...this.userContext!.issureBoards];
    }

    /**
     * 订阅问题看板
     */
    async subscribeToIssueBoard(issueBoardId: string, agentInfo: RunAgentInfo): Promise<void> {
        this.ensureContext();

        await this.executeWithLock(issueBoardId, async () => {
            const board = this.userContext!.issureBoards.find(b => b.issueBoardId === issueBoardId);
            if (!board) {
                throw new Error(`问题看板 ${issueBoardId} 不存在`);
            }

            // 检查是否已订阅
            const alreadySubscribed = board.subscribes.some(
                s => s.name === agentInfo.name && s.type === agentInfo.type
            );
            if (!alreadySubscribed) {
                board.subscribes.push(agentInfo);
                this.logger?.info(`[IssueMessageBus] 智能体 ${agentInfo.name}(${agentInfo.type}) 订阅看板 ${issueBoardId}`);
            } else {
                this.logger?.debug(`[IssueMessageBus] 智能体 ${agentInfo.name} 已订阅看板 ${issueBoardId}，跳过`);
            }
        });
    }

    /**
     * 确保 userContext 已初始化
     */
    private ensureContext(): void {
        if (!this.userContext) {
            throw new Error("IssueMessageBus: userContext 未初始化");
        }
    }

    /**
     * 生成唯一 ID
     */
    private generateId(): string {
        return `ib_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    }


    /**
     * 启动消息管线，为每个已有的问题看板启动独立的消费循环
     */
    async startMessageBus(): Promise<void> {
        if (this.running) {
            this.logger?.warn(`[IssueMessageBus] 消息管线已在运行中`);
            return;
        }

        this.ensureContext();

        this.running = true;
        this.logger?.info(`[IssueMessageBus] 启动消息管线，看板数量: ${this.userContext!.issureBoards.length}`);

        // 为每个已有的看板启动独立的消费循环
        for (const board of this.userContext!.issureBoards) {
            this.startBoardConsumer(board.issueBoardId);
        }
    }

    /**
     * 停止消息管线，停止所有看板的消费循环
     */
    async stopMessageBus(): Promise<void> {
        this.logger?.info(`[IssueMessageBus] 停止消息管线`);
        this.running = false;

        // 停止所有看板的消费循环
        for (const issueBoardId of this.boardRunningMap.keys()) {
            this.stopBoardConsumer(issueBoardId);
        }
    }

    /**
     * 启动单个看板的消费循环
     */
    private startBoardConsumer(issueBoardId: string): void {
        if (this.boardRunningMap.get(issueBoardId)) {
            return;
        }
        this.logger?.debug(`[IssueMessageBus] 启动看板消费循环: ${issueBoardId}`);
        this.boardRunningMap.set(issueBoardId, true);
        this.boardConsumeLoop(issueBoardId);
    }

    /**
     * 停止单个看板的消费循环
     */
    private stopBoardConsumer(issueBoardId: string): void {
        this.logger?.debug(`[IssueMessageBus] 停止看板消费循环: ${issueBoardId}`);
        this.boardRunningMap.set(issueBoardId, false);
    }

    /**
     * 单个看板的独立消费循环
     */
    private async boardConsumeLoop(issueBoardId: string): Promise<void> {
        this.logger?.debug(`[IssueMessageBus] 看板 ${issueBoardId} 消费循环已启动`);

        while (this.running && this.boardRunningMap.get(issueBoardId)) {
            try {
                const queue = this.userContext!.issureBoardMessageQueue[issueBoardId];
                if (!queue || queue.length === 0) {
                    await this.delay(this.pollInterval);
                    continue;
                }

                await this.executeWithLock(issueBoardId, async () => {
                    const currentQueue = this.userContext!.issureBoardMessageQueue[issueBoardId];
                    if (!currentQueue || currentQueue.length === 0) {
                        return;
                    }

                    // 取出队首消息
                    const message = currentQueue.shift()!;
                    this.logger?.debug(`[IssueMessageBus] 看板 ${issueBoardId} 消费消息: ${message.messageId}, 剩余队列: ${currentQueue.length}`);

                    const board = this.userContext!.issureBoards.find(b => b.issueBoardId === issueBoardId);
                    if (!board) {
                        this.logger?.warn(`[IssueMessageBus] 看板 ${issueBoardId} 已不存在，跳过消息处理`);
                        return;
                    }

                    try {
                        await this.handleBoardMessage(board, message);
                        message.isHandled = true;
                        this.logger?.debug(`[IssueMessageBus] 看板 ${issueBoardId} 消息 ${message.messageId} 处理完成`);
                    } catch (err) {
                        message.isHandled = true;
                        this.logger?.error(`[IssueMessageBus] 看板 ${issueBoardId} 消息 ${message.messageId} 处理失败:`, err);
                    }
                });
            } catch (err) {
                this.logger?.error(`[IssueMessageBus] 看板 ${issueBoardId} 消费循环异常:`, err);
            }

            await this.delay(this.pollInterval);
        }

        this.logger?.debug(`[IssueMessageBus] 看板 ${issueBoardId} 消费循环已停止`);
        // 清理运行标记
        this.boardRunningMap.delete(issueBoardId);
    }

    /**
     * 处理单条问题看板消息，使用 sessionRuntime.runAgent 执行
     */
    private async handleBoardMessage(board: IIssueBoard, message: IIssueBoardSessionMessage): Promise<void> {
        this.logger?.debug(`[IssueMessageBus] 处理看板消息, board: ${board.issueBoardId}, message: ${message.messageId}, 订阅者: ${board.subscribes.length}`);

        let boardStacks = this.userContext?.issureBoardExecuteStack[board.issueBoardId];
        if(!boardStacks) {
            throw new Error(`看板 ${board.issueBoardId} 没有执行堆栈`);
        }

        await Promise.all(board.subscribes.map(async subscriber => {
            const targetAgentName = getRunAgentByInfo(subscriber, this.agentManager!);
            if(!targetAgentName) {
                this.logger?.warn(`[IssueMessageBus] 订阅者 ${subscriber.name} 没有指定运行智能体，跳过执行`);
                return;
            }
            const boardInfo = boardStacks.find(s => s.runAgentInfo.name === subscriber.name && s.runAgentInfo.type === subscriber.type);
            if(!boardInfo) {
                throw new Error(`看板 ${board.issueBoardId} 没有找到订阅者 ${subscriber.name} 的执行堆栈`);
            }
            if(!boardInfo.stack) {
                boardInfo.stack = []
            }
            const runner = new Runner(this.userContext!);
            this.onRunnerCreated?.(board.issueBoardId, runner);
            await runner.run(boardInfo.stack, message, targetAgentName);
        }));
        
    }

    /**
     * 延迟指定毫秒
     */
    private delay(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
    
}
