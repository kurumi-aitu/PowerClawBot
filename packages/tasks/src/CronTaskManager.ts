
import { autoWired } from "@xyxandwxx/autofac";
import { agentRuntimeId, IAgentRuntime, ITask, ITaskManager } from "@xyxandwxx/common";


export class CronTaskManager implements ITaskManager {
    /**
     * 智能体运行时
     */
    @autoWired(agentRuntimeId)
    private agentRuntime? : IAgentRuntime;



    getTasks(): ITask[] {
        throw new Error("Method not implemented.");
    }
    getTask(taskId: string): ITask | undefined {
        throw new Error("Method not implemented.");
    }
    createTask(task: ITask): ITask {
        throw new Error("Method not implemented.");
    }
    updateTask(task: ITask): ITask {
        throw new Error("Method not implemented.");
    }
    deleteTask(taskId: string): void {
        throw new Error("Method not implemented.");
    }
    
}

