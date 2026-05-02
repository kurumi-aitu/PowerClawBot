import { RunAgentInfo } from "@/messages/MessageSession.js";


export enum TaskType {
    /**
     * 普通任务
     */
    Normal = 'normal',
    /**
     * 定时任务
     */
    Cron = 'cron',
}

/**
 * 任务
 */
export interface ITask {
    /**
     * 任务ID
     */
    id: string;

    /**
     * 任务名称
     */
    name: string;

    /**
     * 任务描述
     */
    describe: string;

    /**
     * 任务类型
     */
    type: TaskType;

    /**
     * 任务正文描述
     */
    content: string;

    /**
     * 是否启用
     */
    isEnabled: boolean;

    /**
     * 用户名称
     */
    username : string;

    /**
     * 运行智能体信息
     */
    runAgentInfo : RunAgentInfo

    /**
     * 定时任务表达式
     */
    cron : string;

    /**
     * 是否仅执行一次
     */
    once: boolean;
}


/**
 * 任务执行结果
 */
export interface ITaskResult {
    /**
     * 任务ID
     */
    id: string;
    /**
     * 任务名称
     */
    name: string;
    /**
     * 任务类型
     */
    type: TaskType;
    /**
     * 任务参数
     */
    params: Record<string, any>;
    /**
     * 任务是否成功
     */
    success: boolean;
}


/**
 * 任务管理器
 */
export interface ITaskManager {
    /**
     * 获取任务列表
     * @param username 用户名，如果不提供则返回所有任务
     */
    getTasks(username?: string): ITask[];

    /**
     * 获取单个任务详情
     * @param username 用户名
     * @param taskId 任务ID
     */
    getTask(username: string, taskId: string): ITask | undefined;

    /**
     * 创建新任务
     * @param task 任务
     */
    createTask(task: ITask): Promise<ITask>;

    /**
     * 更新任务
     * @param username 用户名
     * @param task 任务
     */
    updateTask(username: string, task: ITask): Promise<ITask>;

    /**
     * 删除任务（根据任务ID）
     * @param username 用户名
     * @param taskId 任务ID
     */
    deleteTask(username: string, taskId: string): Promise<void>;

    /**
     * 删除任务（根据任务名称）
     * @param username 用户名
     * @param taskName 任务名称
     * @param exact 是否精确匹配，true 为精确匹配，false 为模糊匹配，默认 true
     * @returns 删除的任务数量
     */
    deleteTaskByName(username: string, taskName: string, exact?: boolean): Promise<number>;

    /**
     * 根据任务名称查找任务
     * @param username 用户名
     * @param taskName 任务名称
     * @param exact 是否精确匹配，true 为精确匹配，false 为模糊匹配，默认 false
     * @returns 匹配的任务列表
     */
    findTasksByName(username: string, taskName: string, exact?: boolean): ITask[];
}




