import { IToolsLibrary, ToolCallContext, ToolsLibraryType, ITaskManager, tasksManagerId, ITask, TaskType, RunAgentType } from "@xyxandwxx/common";
import { SimpleTool } from './datastructs/index.js';
import crypto from 'node:crypto';

/**
 * 生成 UUID v4
 */
function uuidv4(): string {
    return crypto.randomUUID();
}

/**
 * 定时任务工具库
 * 提供创建、查询、更新、删除定时任务的工具
 */
export class CronTaskToolLibrary implements IToolsLibrary {
    /**
     * 工具库名称
     */
    public name: string = "cronTaskToolLibrary";

    /**
     * 工具库描述
     */
    public describe: string = "提供定时任务管理的工具集合，支持创建、查询、更新和删除定时任务";

    /**
     * 工具库类型
     */
    toolsLibraryType: ToolsLibraryType = ToolsLibraryType.system;

    /**
     * 工具库中的工具列表
     */
    public tools: SimpleTool[];


    constructor(
        private taskManager: ITaskManager,
    ) {
        this.tools = this.initializeTools();
    }
    
    /**
     * 初始化工具列表
     */
    private initializeTools(): SimpleTool[] {
        return [
            // 1. 创建定时任务工具
            new SimpleTool(
                "createCronTask",
                "创建一个定时任务，支持周期性任务和单次任务。使用 cron 表达式指定执行时间。",
                [
                    { name: "name", type: "string", description: "任务名称", required: true },
                    { name: "content", type: "string", description: "任务内容，即要发送给智能体的消息", required: true },
                    { name: "cron", type: "string", description: "cron 表达式，格式：分 时 日 月 周。例如：'0 9 * * *' 表示每天早上9点", required: true },
                    { name: "once", type: "boolean", description: "是否为单次任务（执行一次后自动删除）", required: true, default: false },
                    { name: "describe", type: "string", description: "任务描述", required: false, default: "" },
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    if (!this.taskManager) {
                        return { success: false, message: "任务管理器未初始化" };
                    }

                    // 验证 cron 表达式
                    const cronExpression = args["cron"];

                    // 获取用户名
                    const username = context.context?.workflowPromptContext?.session?.user.username;
                    if (!username) {
                        return { success: false, message: "无法获取用户信息" };
                    }

                    if(!args['once']) {
                        throw new Error("必须指定是否为单次任务");
                    }

                    if(args["once"] && !args["cron"].includes("*")) {
                        throw new Error("单次任务必须指定执行时间");
                    }

                    // 获取智能体信息
                    const agentName = context.context!.workflowPromptContext!.session!.runAgent!.name;

                    // 构造任务对象
                    const task: ITask = {
                        id: uuidv4(),
                        name: args["name"],
                        describe: args["describe"],
                        type: TaskType.Cron,
                        content: args["content"],
                        isEnabled: args["isEnabled"] !== undefined ? args["isEnabled"] : true,
                        username: username,
                        runAgentInfo: {
                            name: agentName,
                            type: RunAgentType.Agent
                        },
                        cron: cronExpression,
                        once: args["once"] || false
                    };

                    // 创建任务
                    await this.taskManager.createTask(task);

                    return {
                        success: true,
                        message: `任务创建成功`,
                        taskId: task.id,
                        taskName: task.name,
                        cron: task.cron,
                        once: task.once,
                        nextExecution: this.getNextExecutionDescription(task.cron, task.once)
                    };
                  
                }
            ),

            // 2. 查询所有任务工具
            new SimpleTool(
                "listCronTasks",
                "查询当前用户的所有定时任务列表",
                [],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    if (!this.taskManager) {
                        return { success: false, message: "任务管理器未初始化" };
                    }

                    // 获取用户名
                    const username = context.context?.workflowPromptContext?.session?.user.username;
                    if (!username) {
                        return { success: false, message: "无法获取用户信息" };
                    }

                    // 获取所有任务
                    const userTasks = this.taskManager.getTasks(context.context.workflowPromptContext?.username!);

                    return {
                        success: true,
                        message: `找到 ${userTasks.length} 个任务`,
                        count: userTasks.length,
                        tasks: userTasks.map(task => ({
                            id: task.id,
                            name: task.name,
                            describe: task.describe,
                            content: task.content,
                            cron: task.cron,
                            once: task.once,
                            isEnabled: task.isEnabled,
                            agentName: task.runAgentInfo.name
                        }))
                    };
                 
                }
            ),

            // 3. 查询单个任务工具
            new SimpleTool(
                "getCronTask",
                "根据任务名称查询单个任务的详细信息",
                [
                    { name: "taskName", type: "string", description: "任务名称", required: true }
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const taskName = args["taskName"];

                    const task = this.taskManager.findTasksByName(context.context.workflowPromptContext?.username!, taskName, true)[0];

                    if (!task) {
                        return {
                            success: false,
                            message: `任务不存在: ${taskName}`
                        };
                    }

                    // 

                    return {
                        success: true,
                        task: {
                            id: task.id,
                            name: task.name,
                            describe: task.describe,
                            content: task.content,
                            cron: task.cron,
                            once: task.once,
                            isEnabled: task.isEnabled,
                            agentName: task.runAgentInfo.name,
                            type: task.type
                        }
                    };
                    
                }
            ),

            // 4. 更新任务工具
            new SimpleTool(
                "updateCronTask",
                "更新现有任务的信息，可以修改名称、描述、内容、cron表达式、启用状态等",
                [
                    { name: "queryTaskName", type: "string", description: "要更新的任务名称", required: true },
                    { name: "name", type: "string", description: "任务名称", required: false },
                    { name: "describe", type: "string", description: "任务描述", required: false },
                    { name: "content", type: "string", description: "任务内容", required: false },
                    { name: "cron", type: "string", description: "cron 表达式", required: false },
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    if (!this.taskManager) {
                        return { success: false, message: "任务管理器未初始化" };
                    }

                    const queryTaskName = args["queryTaskName"];

                    // 获取现有任务
                    const existingTask = this.taskManager.findTasksByName(context.context.workflowPromptContext?.username!, queryTaskName, true)[0];

                    if (!existingTask) {
                        return {
                            success: false,
                            message: `任务不存在: ${queryTaskName}`
                        };
                    }

                    // 验证任务所有权
                    const username = context.context?.workflowPromptContext?.session?.user.username;
                    if (existingTask.username !== username) {
                        return {
                            success: false,
                            message: "无权修改该任务"
                        };
                    }

                    // 更新任务字段
                    const updatedTask: ITask = {
                        ...existingTask,
                        name: args["name"] !== undefined ? args["name"] : existingTask.name,
                        describe: args["describe"] !== undefined ? args["describe"] : existingTask.describe,
                        content: args["content"] !== undefined ? args["content"] : existingTask.content,
                        cron: args["cron"] !== undefined ? args["cron"] : existingTask.cron,
                    };

                    // 更新任务
                    await this.taskManager.updateTask(context.context.workflowPromptContext?.username!, updatedTask);

                    return {
                        success: true,
                        message: `任务更新成功`,
                        taskId: updatedTask.id,
                        taskName: updatedTask.name
                    };
                
                }
            ),

            // 5. 删除任务工具
            new SimpleTool(
                "deleteCronTask",
                "删除指定的定时任务",
                [
                    { name: "queryTaskName", type: "string", description: "任务名称", required: true }
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    if (!this.taskManager) {
                        return { success: false, message: "任务管理器未初始化" };
                    }

                    const queryTaskName = args["queryTaskName"];

                    // 获取任务
                    const task = this.taskManager.findTasksByName(context.context.workflowPromptContext?.username!, queryTaskName, true)[0];

                    if (!task) {
                        return {
                            success: false,
                            message: `任务不存在: ${queryTaskName}`
                        };
                    }

                    // 验证任务所有权
                    const username = context.context?.workflowPromptContext?.session?.user.username;
                    if (task.username !== username) {
                        return {
                            success: false,
                            message: "无权删除该任务"
                        };
                    }

                    // 删除任务
                    await this.taskManager.deleteTask(context.context.workflowPromptContext?.username!, task.id);

                    return {
                        success: true,
                        message: `任务删除成功`,
                        taskName: task.name
                    };
                   
                }
            ),

            // 6. 启用/禁用任务工具
            new SimpleTool(
                "toggleCronTask",
                "启用或禁用指定的定时任务",
                [
                    { name: "queryTaskName", type: "string", description: "任务名称", required: true },
                    { name: "enabled", type: "boolean", description: "true 为启用，false 为禁用", required: true }
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const queryTaskName = args["queryTaskName"];
                    const enabled = args["enabled"];

                    // 获取现有任务
                    const existingTask = this.taskManager.findTasksByName(context.context.workflowPromptContext?.username!, queryTaskName, true)[0];

                    if (!existingTask) {
                        return {
                            success: false,
                            message: `任务不存在: ${queryTaskName}`
                        };
                    }

                    // 验证任务所有权
                    const username = context.context?.workflowPromptContext?.session?.user.username;
                    if (existingTask.username !== username) {
                        return {
                            success: false,
                            message: "无权修改该任务"
                        };
                    }

                    // 更新启用状态
                    const updatedTask: ITask = {
                        ...existingTask,
                        isEnabled: enabled
                    };

                    await this.taskManager.updateTask(context.context.workflowPromptContext?.username!, updatedTask);

                    return {
                        success: true,
                        message: `任务已${enabled ? '启用' : '禁用'}`,
                        taskId: updatedTask.id,
                        taskName: updatedTask.name,
                        isEnabled: enabled
                    };
        
            }),

            // 7. 搜索任务工具
            new SimpleTool(
                "searchCronTasks",
                "根据关键词搜索定时任务，支持精确匹配和模糊匹配",
                [
                    { name: "keyword", type: "string", description: "搜索关键词（任务名称或描述）", required: true },
                    { name: "exact", type: "boolean", description: "是否精确匹配，true 为精确匹配，false 为模糊匹配", required: false, default: false }
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    if (!this.taskManager) {
                        return { success: false, message: "任务管理器未初始化" };
                    }

                    // 获取用户名
                    const username = context.context?.workflowPromptContext?.username!;
                    if (!username) {
                        return { success: false, message: "无法获取用户信息" };
                    }

                    const keyword = args["keyword"];
                    const exact = args["exact"] || false;

                    // 搜索任务
                    const tasks = this.taskManager.findTasksByName(context.context.workflowPromptContext?.username!, keyword, exact);

                    return {
                        success: true,
                        message: `找到 ${tasks.length} 个任务`,
                        searchKeyword: keyword,
                        matchMode: exact ? "精确匹配" : "模糊匹配",
                        count: tasks.length,
                        tasks: tasks.map(task => ({
                            id: task.id,
                            name: task.name,
                            describe: task.describe,
                            content: task.content,
                            cron: task.cron,
                            once: task.once,
                            isEnabled: task.isEnabled,
                            agentName: task.runAgentInfo.name
                        }))
                    };
                    
                }
            )
        ];
    }

    /**
     * 获取下次执行时间的描述
     */
    private getNextExecutionDescription(cronExpression: string, once: boolean): string {
        if (once) {
            return "单次任务，执行后将自动删除";
        }

        // 简单的描述，可以根据 cron 表达式做更详细的解析
        const parts = cronExpression.split(' ');
        if (parts.length !== 5) {
            return "按 cron 表达式周期执行";
        }

        const [minute, hour, day, month, weekday] = parts;

        if (minute === '*' && hour === '*') {
            return "每分钟执行";
        }
        if (hour === '*' && day === '*' && month === '*' && weekday === '*') {
            return `每小时的第 ${minute} 分钟执行`;
        }
        if (day === '*' && month === '*' && weekday === '*') {
            return `每天 ${hour}:${minute.padStart(2, '0')} 执行`;
        }
        if (month === '*' && weekday !== '*') {
            return `每周${this.getWeekdayName(weekday)} ${hour}:${minute.padStart(2, '0')} 执行`;
        }

        return "按 cron 表达式周期执行";
    }

    /**
     * 获取星期名称
     */
    private getWeekdayName(weekday: string): string {
        const names: Record<string, string> = {
            '0': '日',
            '1': '一',
            '2': '二',
            '3': '三',
            '4': '四',
            '5': '五',
            '6': '六',
            '7': '日'
        };
        return names[weekday] || weekday;
    }

    /**
     * 调用工具
     * @param context 工具调用上下文
     * @param args 工具参数
     */
    async call(context: ToolCallContext, args: Record<string, any>): Promise<any> {
        const tool = this.tools.find(t => t.name === context.toolName);
        if (!tool) {
            throw new Error(`工具未找到: ${context.toolName}`);
        }
        return tool.execute(context, args);
    }
}
