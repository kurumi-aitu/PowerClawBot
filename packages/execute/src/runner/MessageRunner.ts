import { autoWired } from "@xyxandwxx/autofac";
import { ILogger,  IMessageRunner,  ISessionRuntime,  IWorkflowPromptContextManager, loggerId, MessageSession, workflowPromptContextManagerId } from "@xyxandwxx/common";




export class MessageRunner implements IMessageRunner {

    /**
     * 工作流提示词上下文管理器
     */
    @autoWired(workflowPromptContextManagerId)
    private workflowPromptContextManager? : IWorkflowPromptContextManager;

    /**
     * 会话运行时
     */
    private sessionRuntimes: Record<string, ISessionRuntime> = {};

    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    private logger? : ILogger;


    startSessionService(username: string, sessionId: string): Promise<void> {
        throw new Error("Method not implemented.");
    }
    stopSessionService(username: string, sessionId: string): Promise<void> {
        throw new Error("Method not implemented.");
    }
    getSessionService(username: string, sessionId: string): Promise<ISessionRuntime | undefined> {
        throw new Error("Method not implemented.");
    }


    getSessionRuntime(username: string, sessionId: string): Promise<ISessionRuntime | undefined> {
        throw new Error("Method not implemented.");
    }
    
    runSessionMessage(message: MessageSession): Promise<void> {
        throw new Error("Method not implemented.");
    }

    
}


