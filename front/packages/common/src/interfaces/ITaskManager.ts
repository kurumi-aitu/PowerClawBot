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



