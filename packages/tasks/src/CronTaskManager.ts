
import { autoWired } from "@xyxandwxx/autofac";
import { AgentOrGroupSessionMessage, ILogger, IMessageRunner, IPowerClawConfig, ITask, ITaskManager, IWorkflowPromptContextManager, loggerId, MessageFromChannelType, MessageRunChannelType, messageRunnerId, powerClawConfigId, workflowPromptContextManagerId } from "@xyxandwxx/common";
import cron, { ScheduledTask } from "node-cron";
import { v4 as uuidv4 } from 'uuid';
import * as fs from 'fs';
import * as path from 'path';
import { CronExpressionParser } from 'cron-parser';

/**
 * 定时任务管理器
 * 使用 node-cron 实现定时任务调度
 * 线程安全: 使用 Map 存储任务，通过锁机制保证并发安全
 */
export class CronTaskManager implements ITaskManager {
    /**
     * 全局配置
     */
    @autoWired(powerClawConfigId)
    private config? : IPowerClawConfig;

    /**
     * 工作流提示上下文管理器
     */
    @autoWired(workflowPromptContextManagerId)
    private workContextManager? : IWorkflowPromptContextManager;
    /**
     * 消息运行器
     */
    @autoWired(messageRunnerId)
    private messageRunner?: IMessageRunner;

    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    private logger?: ILogger;

    /**
     * 任务存储 Map (taskId -> ITask)
     */
    private tasks: Map<string, ITask> = new Map();

    /**
     * Cron 调度器 Map (taskId -> ScheduledTask)
     */
    private scheduledTasks: Map<string, ScheduledTask> = new Map();

    /**
     * 任务执行锁 Map (taskId -> boolean)
     * 防止同一个任务并发执行
     */
    private taskLocks: Map<string, boolean> = new Map();

    /**
     * 全局操作锁
     * 保护 tasks、scheduledTasks、taskLocks 的并发访问
     */
    private operationLock: boolean = false;

    /**
     * 文件操作锁 Map (username -> boolean)
     * 保护每个用户文件的并发访问
     */
    private fileLocks: Map<string, boolean> = new Map();

    /**
     * 是否已初始化
     */
    private initialized: boolean = false;

    /**
     * 获取操作锁
     */
    private async acquireOperationLock(): Promise<void> {
        while (this.operationLock) {
            await new Promise(resolve => setTimeout(resolve, 10));
        }
        this.operationLock = true;
    }

    /**
     * 释放操作锁
     */
    private releaseOperationLock(): void {
        this.operationLock = false;
    }

    /**
     * 获取任务执行锁
     */
    private async acquireTaskLock(taskId: string): Promise<boolean> {
        if (this.taskLocks.get(taskId)) {
            return false; // 任务正在执行中
        }
        this.taskLocks.set(taskId, true);
        return true;
    }

    /**
     * 释放任务执行锁
     */
    private releaseTaskLock(taskId: string): void {
        this.taskLocks.set(taskId, false);
    }

    /**
     * 获取文件操作锁
     */
    private async acquireFileLock(username: string): Promise<void> {
        while (this.fileLocks.get(username)) {
            await new Promise(resolve => setTimeout(resolve, 10));
        }
        this.fileLocks.set(username, true);
    }

    /**
     * 释放文件操作锁
     */
    private releaseFileLock(username: string): void {
        this.fileLocks.set(username, false);
    }

    /**
     * 获取任务文件路径
     */
    private getTaskFilePath(username: string): string {
        if (!this.config?.rootDir) {
            throw new Error("Config rootDir is not initialized");
        }
        const tasksDir = path.join(this.config.rootDir, 'tasks');
        return path.join(tasksDir, `${username}.json`);
    }

    /**
     * 确保任务目录存在
     */
    private ensureTasksDirectory(): void {
        if (!this.config?.rootDir) {
            throw new Error("Config rootDir is not initialized");
        }
        const tasksDir = path.join(this.config.rootDir, 'tasks');
        if (!fs.existsSync(tasksDir)) {
            fs.mkdirSync(tasksDir, { recursive: true });
            this.logger?.debug(`[CronTaskManager] Created tasks directory: ${tasksDir}`);
        }
    }

    /**
     * 从文件加载用户任务
     * @param username 用户名
     */
    private async loadUserTasks(username: string): Promise<ITask[]> {
        await this.acquireFileLock(username);
        try {
            const filePath = this.getTaskFilePath(username);

            if (!fs.existsSync(filePath)) {
                return [];
            }

            const content = fs.readFileSync(filePath, 'utf-8');
            if (!content.trim()) {
                return [];
            }

            const tasks: ITask[] = JSON.parse(content);
            this.logger?.debug(`[CronTaskManager] Loaded ${tasks.length} tasks for user: ${username}`);
            return tasks;
        } catch (error) {
            this.logger?.error(`[CronTaskManager] Error loading tasks for user ${username}:`, error);
            return [];
        } finally {
            this.releaseFileLock(username);
        }
    }

    /**
     * 保存用户任务到文件
     * @param username 用户名
     */
    private async saveUserTasks(username: string): Promise<void> {
        await this.acquireFileLock(username);
        try {
            this.ensureTasksDirectory();

            // 获取该用户的所有任务
            const userTasks = Array.from(this.tasks.values())
                .filter(task => task.username === username);

            const filePath = this.getTaskFilePath(username);
            const content = JSON.stringify(userTasks, null, 2);

            fs.writeFileSync(filePath, content, 'utf-8');
            this.logger?.debug(`[CronTaskManager] Saved ${userTasks.length} tasks for user: ${username}`);
        } catch (error) {
            this.logger?.error(`[CronTaskManager] Error saving tasks for user ${username}:`, error);
            throw error;
        } finally {
            this.releaseFileLock(username);
        }
    }

    /**
     * 获取所有用户的任务文件
     */
    private getAllUserTaskFiles(): string[] {
        if (!this.config?.rootDir) {
            return [];
        }

        const tasksDir = path.join(this.config.rootDir, 'tasks');
        if (!fs.existsSync(tasksDir)) {
            return [];
        }

        return fs.readdirSync(tasksDir)
            .filter(file => file.endsWith('.json'))
            .map(file => path.join(tasksDir, file));
    }

    /**
     * 检查任务是否已经逾期
     * @param task 任务
     * @returns 如果任务已逾期返回 true
     */
    private isTaskOverdue(task: ITask): boolean {
        if (!task.cron || !task.once) {
            return false;
        }

        try {
            // 解析 cron 表达式（cron-parser 使用 6 位格式，node-cron 使用 5 位格式）
            // 为了兼容 node-cron 的 5 位格式，需要在前面添加秒数字段
            const cronExpressionWith6Fields = `0 ${task.cron}`;
            const expression = CronExpressionParser.parse(cronExpressionWith6Fields);
            const nextExecution = expression.next().toDate();
            const now = new Date();

            // 如果下次执行时间早于当前时间，说明任务已经逾期
            return nextExecution < now;
        } catch (error) {
            this.logger?.error(`[CronTaskManager] Error checking if task ${task.id} is overdue:`, error);
            return false;
        }
    }

    /**
     * 执行任务
     * @param task 要执行的任务
     */
    private async executeTask(task: ITask): Promise<void> {
        // 检查任务是否启用
        if (!task.isEnabled) {
            this.logger?.debug(`[CronTaskManager] Task ${task.id} is disabled, skipping execution`);
            return;
        }

        // 尝试获取任务执行锁
        const lockAcquired = await this.acquireTaskLock(task.id);
        if (!lockAcquired) {
            this.logger?.debug(`[CronTaskManager] Task ${task.id} is already running, skipping this execution`);
            return;
        }

        try {
            this.logger?.debug(`[CronTaskManager] Executing task: ${task.name} (${task.id})${task.once ? ' [ONCE]' : ''}`);

            if (!this.messageRunner) {
                throw new Error("Message runner is not initialized");
            }

            if (!this.workContextManager) {
                throw new Error("Workflow context manager is not initialized");
            }

            // 获取用户的最新 sessionId
            let sessionId = await this.workContextManager.getUserLatestSession(task.username);

            // 如果用户没有现有会话，创建新的 sessionId
            if (!sessionId) {
                sessionId = uuidv4();
                this.logger?.debug(`[CronTaskManager] User ${task.username} has no existing session, created new sessionId: ${sessionId}`);
            } else {
                this.logger?.debug(`[CronTaskManager] Using existing sessionId for user ${task.username}: ${sessionId}`);
            }

            // 构造消息会话
            const messageSession : AgentOrGroupSessionMessage = {
                sessionId: sessionId,
                newMessage: `[系统任务消息] : ${task.content}`,
                documents: [],
                from: MessageFromChannelType.Tasks,
                runMessageAsType: MessageRunChannelType.runAgentOrGroup,
                messageId: uuidv4(),
                runAgentInfo: task.runAgentInfo,
                createTime: Date.now(),
                user: {
                    id: uuidv4(),
                    username: task.username,
                    passwordHash: '',
                    role: 'user' as const,
                    createdAt: Date.now(),
                    updatedAt: Date.now(),
                    isEnabled: true
                }
            };

            // 使用消息运行器执行任务
            await this.messageRunner.runSessionMessage(messageSession);

            this.logger?.debug(`[CronTaskManager] Task ${task.id} executed successfully`);

            // 如果是单次任务，执行完成后自动删除
            if (task.once) {
                this.logger?.debug(`[CronTaskManager] Task ${task.id} is a one-time task, deleting after execution...`);
                await this.deleteTask(task.username, task.id);
                this.logger?.debug(`[CronTaskManager] One-time task ${task.id} has been deleted`);
            }
        } catch (error) {
            console.error(`[CronTaskManager] Error executing task ${task.id}:`, error);

            // 即使执行失败，单次任务也应该被删除
            if (task.once) {
                this.logger?.debug(`[CronTaskManager] One-time task ${task.id} failed but will be deleted`);
                try {
                    await this.deleteTask(task.username, task.id);
                } catch (deleteError) {
                    console.error(`[CronTaskManager] Error deleting one-time task ${task.id}:`, deleteError);
                }
            }
        } finally {
            // 释放任务执行锁
            this.releaseTaskLock(task.id);
        }
    }

    /**
     * 调度任务
     * @param task 要调度的任务
     */
    private scheduleTask(task: ITask): void {
        // 如果任务不是 cron 类型或没有 cron 表达式，不调度
        if (!task.cron || task.type !== 'cron') {
            return;
        }

        // 停止已有的调度
        this.unscheduleTask(task.id);

        // 创建新的调度任务
        try {
            const scheduledTask = cron.schedule(task.cron, () => {
                this.executeTask(task).catch(error => {
                    console.error(`[CronTaskManager] Unhandled error in task ${task.id}:`, error);
                });

                // 如果是单次任务，执行后立即停止调度
                // 注意：executeTask 内部会删除任务，这里只是额外的保护措施
                if (task.once) {
                    this.unscheduleTask(task.id);
                }
            });

            this.scheduledTasks.set(task.id, scheduledTask);

            // 根据任务启用状态决定是否启动调度
            if (task.isEnabled) {
                scheduledTask.start();
            } else {
                scheduledTask.stop();
            }

            this.logger?.debug(`[CronTaskManager] Task ${task.id} scheduled with cron: ${task.cron}, enabled: ${task.isEnabled}${task.once ? ', one-time task' : ''}`);
        } catch (error) {
            console.error(`[CronTaskManager] Error scheduling task ${task.id}:`, error);
            throw new Error(`Invalid cron expression: ${task.cron}`);
        }
    }

    /**
     * 取消任务调度
     * @param taskId 任务ID
     */
    private unscheduleTask(taskId: string): void {
        const scheduledTask = this.scheduledTasks.get(taskId);
        if (scheduledTask) {
            scheduledTask.stop();
            this.scheduledTasks.delete(taskId);
            this.logger?.debug(`[CronTaskManager] Task ${taskId} unscheduled`);
        }
    }

    /**
     * 初始化任务管理器
     * 从磁盘加载所有用户的任务并启动调度
     */
    async initialize(): Promise<void> {
        if (this.initialized) {
            this.logger?.debug('[CronTaskManager] Already initialized, skipping...');
            return;
        }

        await this.acquireOperationLock();
        try {
            this.logger?.debug('[CronTaskManager] Initializing task manager...');
            
            if (!this.config?.rootDir) {
                throw new Error("Config rootDir is not initialized");
            }

            this.ensureTasksDirectory();

            // 获取所有用户的任务文件
            const taskFiles = this.getAllUserTaskFiles();
            this.logger?.debug(`[CronTaskManager] Found ${taskFiles.length} user task files`);

            let totalTasks = 0;
            const overdueTasks: ITask[] = [];

            // 加载每个用户的任务
            for (const filePath of taskFiles) {
                try {
                    const username = path.basename(filePath, '.json');
                    const userTasks = await this.loadUserTasks(username);

                    for (const task of userTasks) {
                        // 存储任务到内存
                        this.tasks.set(task.id, task);
                        this.taskLocks.set(task.id, false);

                        // 检查单次任务是否逾期
                        if (task.once && this.isTaskOverdue(task)) {
                            this.logger?.info(`[CronTaskManager] Found overdue one-time task: ${task.name} (${task.id})`);
                            overdueTasks.push(task);
                        } else if (task.type === 'cron' && task.cron) {
                            // 如果是 cron 任务且未逾期，启动调度
                            this.scheduleTask(task);
                        }

                        totalTasks++;
                    }
                } catch (error) {
                    this.logger?.error(`[CronTaskManager] Error loading tasks from ${filePath}:`, error);
                }
            }

            this.initialized = true;
            this.logger?.debug(`[CronTaskManager] Initialization complete. Loaded ${totalTasks} tasks from ${taskFiles.length} users`);

            // 立即执行所有逾期的单次任务
            if (overdueTasks.length > 0) {
                this.logger?.info(`[CronTaskManager] Executing ${overdueTasks.length} overdue one-time tasks immediately...`);
                for (const task of overdueTasks) {
                    // 在后台执行，不阻塞初始化流程
                    this.executeTask(task).catch(error => {
                        console.error(`[CronTaskManager] Error executing overdue task ${task.id}:`, error);
                    });
                }
            }
        } finally {
            this.releaseOperationLock();
        }
    }

    /**
     * 获取任务列表
     * @param username 用户名，如果不提供则返回所有任务
     */
    getTasks(username?: string): ITask[] {
        const allTasks = Array.from(this.tasks.values());

        if (username) {
            return allTasks.filter(task => task.username === username);
        }

        return allTasks;
    }

    /**
     * 获取单个任务详情
     * @param username 用户名
     * @param taskId 任务ID
     */
    getTask(username: string, taskId: string): ITask | undefined {
        const task = this.tasks.get(taskId);

        // 验证任务所有权
        if (task && task.username === username) {
            return task;
        }

        return undefined;
    }

    /**
     * 根据任务名称查找任务
     * @param username 用户名
     * @param taskName 任务名称
     * @param exact 是否精确匹配，true 为精确匹配，false 为模糊匹配，默认 false
     * @returns 匹配的任务列表
     */
    findTasksByName(username: string, taskName: string, exact: boolean = false): ITask[] {
        // 获取所有任务
        const allTasks = Array.from(this.tasks.values());

        // 先筛选出该用户的任务
        const userTasks = allTasks.filter(task => task.username === username);

        // 根据匹配模式筛选任务
        if (exact) {
            // 精确匹配：任务名称完全相同（不区分大小写）
            return userTasks.filter(task =>
                task.name.toLowerCase() === taskName.toLowerCase()
            );
        } else {
            // 模糊匹配：任务名称包含搜索关键词（不区分大小写）
            const searchKeyword = taskName.toLowerCase();
            return userTasks.filter(task =>
                task.name.toLowerCase().includes(searchKeyword) ||
                task.describe.toLowerCase().includes(searchKeyword)
            );
        }
    }

    /**
     * 创建新任务
     * @param task 任务
     */
    async createTask(task: ITask): Promise<ITask> {
        await this.acquireOperationLock();
        try {
            // 检查任务ID是否已存在
            if (this.tasks.has(task.id)) {
                throw new Error(`Task with id ${task.id} already exists`);
            }

            // 验证 cron 表达式（如果是 cron 任务）
            if (task.type === 'cron' && task.cron) {
                if (!cron.validate(task.cron)) {
                    throw new Error(`Invalid cron expression: ${task.cron}`);
                }
            }

            // 存储任务
            this.tasks.set(task.id, task);
            this.taskLocks.set(task.id, false);

            // 检查单次任务是否逾期
            if (task.once && this.isTaskOverdue(task)) {
                this.logger?.info(`[CronTaskManager] Task created: ${task.name} (${task.id}) - Overdue, executing immediately`);

                // 保存到文件
                await this.saveUserTasks(task.username);

                // 立即执行逾期的单次任务（在后台执行）
                this.executeTask(task).catch(error => {
                    console.error(`[CronTaskManager] Error executing overdue task ${task.id}:`, error);
                });
            } else {
                // 调度任务
                this.scheduleTask(task);
                this.logger?.info(`[CronTaskManager] Task created: ${task.name} (${task.id})${task.once ? ' [ONCE]' : ''}`);

                // 保存到文件
                await this.saveUserTasks(task.username);
            }

            return task;
        } finally {
            this.releaseOperationLock();
        }
    }

    /**
     * 更新任务
     * @param username 用户名
     * @param task 任务
     */
    async updateTask(username: string, task: ITask): Promise<ITask> {
        await this.acquireOperationLock();
        try {
            // 检查任务是否存在
            if (!this.tasks.has(task.id)) {
                throw new Error(`Task with id ${task.id} does not exist`);
            }

            // 获取旧任务
            const oldTask = this.tasks.get(task.id)!;

            // 验证任务所有权
            if (oldTask.username !== username) {
                throw new Error(`User ${username} does not have permission to update task ${task.id}`);
            }

            // 验证 cron 表达式（如果是 cron 任务）
            if (task.type === 'cron' && task.cron) {
                if (!cron.validate(task.cron)) {
                    throw new Error(`Invalid cron expression: ${task.cron}`);
                }
            }

            const oldUsername = oldTask.username;

            // 更新任务
            this.tasks.set(task.id, task);

            // 重新调度任务
            this.scheduleTask(task);

            this.logger?.info(`[CronTaskManager] Task updated: ${task.name} (${task.id})`);

            // 如果用户名改变，需要同时更新两个用户的文件
            if (oldUsername !== task.username) {
                await this.saveUserTasks(oldUsername);
                await this.saveUserTasks(task.username);
            } else {
                await this.saveUserTasks(task.username);
            }

            return task;
        } finally {
            this.releaseOperationLock();
        }
    }

    /**
     * 删除任务（根据任务ID）
     * @param username 用户名
     * @param taskId 任务ID
     */
    async deleteTask(username: string, taskId: string): Promise<void> {
        await this.acquireOperationLock();
        try {
            // 检查任务是否存在
            const task = this.tasks.get(taskId);
            if (!task) {
                throw new Error(`Task with id ${taskId} does not exist`);
            }

            // 验证任务所有权
            if (task.username !== username) {
                throw new Error(`User ${username} does not have permission to delete task ${taskId}`);
            }

            // 取消调度
            this.unscheduleTask(taskId);

            // 删除任务
            this.tasks.delete(taskId);
            this.taskLocks.delete(taskId);

            this.logger?.info(`[CronTaskManager] Task deleted: ${taskId} by user ${username}`);

            // 保存到文件
            await this.saveUserTasks(username);
        } finally {
            this.releaseOperationLock();
        }
    }

    /**
     * 删除任务（根据任务名称）
     * @param username 用户名
     * @param taskName 任务名称
     * @param exact 是否精确匹配，true 为精确匹配，false 为模糊匹配，默认 true
     * @returns 删除的任务数量
     */
    async deleteTaskByName(username: string, taskName: string, exact: boolean = true): Promise<number> {
        await this.acquireOperationLock();
        try {
            // 查找匹配的任务
            const matchedTasks = this.findTasksByName(username, taskName, exact);

            if (matchedTasks.length === 0) {
                this.logger?.info(`[CronTaskManager] No tasks found to delete with name: ${taskName} for user ${username}`);
                return 0;
            }

            // 删除所有匹配的任务
            for (const task of matchedTasks) {
                // 取消调度
                this.unscheduleTask(task.id);

                // 删除任务
                this.tasks.delete(task.id);
                this.taskLocks.delete(task.id);

                this.logger?.info(`[CronTaskManager] Task deleted by name: ${task.name} (${task.id}) by user ${username}`);
            }

            // 保存到文件
            await this.saveUserTasks(username);

            this.logger?.info(`[CronTaskManager] Deleted ${matchedTasks.length} task(s) with name: ${taskName} for user ${username}`);
            return matchedTasks.length;
        } finally {
            this.releaseOperationLock();
        }
    }

    /**
     * 销毁任务管理器
     * 停止所有调度任务
     */
    async destroy(): Promise<void> {
        await this.acquireOperationLock();
        try {
            this.logger?.info('[CronTaskManager] Destroying task manager...');

            // 停止所有调度任务
            for (const [taskId, scheduledTask] of this.scheduledTasks.entries()) {
                scheduledTask.stop();
                this.logger?.info(`[CronTaskManager] Stopped task: ${taskId}`);
            }

            // 清空所有存储
            this.tasks.clear();
            this.scheduledTasks.clear();
            this.taskLocks.clear();
            this.fileLocks.clear();
            this.initialized = false;

            this.logger?.info('[CronTaskManager] Task manager destroyed');
        } finally {
            this.releaseOperationLock();
        }
    }
}

