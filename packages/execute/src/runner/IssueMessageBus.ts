import { IIssueBoard, IIssueBoardSessionMessage, IMessageBusManager, ISessionRuntime, IUserWorkflowSessionContext, RunAgentInfo } from "@xyxandwxx/common";


export class IssueMessageBus implements IMessageBusManager {
    /**
     * 用户 session 工作流上下文
     */
    public userContext? : IUserWorkflowSessionContext;
    
    /**
     * session 运行时
     */
    public sessionRuntime?: ISessionRuntime;

    /**
     * 问题看板操作锁映射表，保证同一个 issueBoard 的操作串行执行
     * Key: issueBoardId, Value: Promise<void>
     */
    private boardOperationLocks: Map<string, Promise<void>> = new Map();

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

        return board;
    }

    /**
     * 删除问题看板
     */
    async removeIssueBoard(issueBoardId: string): Promise<void> {
        this.ensureContext();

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

    
    startMessageBus(): Promise<void> {
        throw new Error("Method not implemented.");
    }
    stopMessageBus(): Promise<void> {
        throw new Error("Method not implemented.");
    }
    
}
