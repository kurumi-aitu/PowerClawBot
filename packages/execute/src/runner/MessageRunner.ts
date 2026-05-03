import { autoWired } from "@xyxandwxx/autofac";
import { ILogger, IMessageRunner, ISessionService, IWorkflowPromptContextManager, loggerId, MessageSession, workflowPromptContextManagerId } from "@xyxandwxx/common";




export class MessageRunner implements IMessageRunner {

    /**
     * 工作流提示词上下文管理器
     */
    @autoWired(workflowPromptContextManagerId)
    private workflowPromptContextManager? : IWorkflowPromptContextManager;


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
    getSessionService(username: string, sessionId: string): Promise<ISessionService | undefined> {
        throw new Error("Method not implemented.");
    }




    
}


