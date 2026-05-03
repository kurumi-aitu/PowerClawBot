import { autoWired } from "@xyxandwxx/autofac";
import { ILogger, ISessionService, IUserWorkflowSessionContext, loggerId, MessageSession } from "@xyxandwxx/common";



/**
 * session 服务实现
 */
export class SessionService implements ISessionService {

    /**
     * 用户全局上下文
     */
    userContext?: IUserWorkflowSessionContext;

    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    private logger? : ILogger;


    

    asyncRun(messageSession: MessageSession): Promise<void> {
        throw new Error("Method not implemented.");
    }

    terminal(messageId: string): Promise<void> {
        throw new Error("Method not implemented.");
    }
    
}

