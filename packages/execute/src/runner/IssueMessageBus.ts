import { IIssueBoard, IIssueBoardSessionMessage, IMessageBusManager, IUserWorkflowSessionContext, RunAgentInfo } from "@xyxandwxx/common";


export class IssueMessageBus implements IMessageBusManager {
    /**
     * 用户 session 工作流上下文
     */
    public userContext? : IUserWorkflowSessionContext;



    publish(message: IIssueBoardSessionMessage): Promise<void> {
        throw new Error("Method not implemented.");
    }
    createIssueBoard(title: string, describe: string): Promise<IIssueBoard> {
        throw new Error("Method not implemented.");
    }
    removeIssueBoard(issueBoardId: string): Promise<void> {
        throw new Error("Method not implemented.");
    }
    getIssueBoards(): Promise<IIssueBoard[]> {
        throw new Error("Method not implemented.");
    }
    subscribeToIssueBoard(issueBoardId: string, agentInfo: RunAgentInfo): Promise<void> {
        throw new Error("Method not implemented.");
    }


    


}

