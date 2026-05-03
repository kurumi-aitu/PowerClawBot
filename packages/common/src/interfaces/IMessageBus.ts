import { IIssueBoardSessionMessage, RunAgentInfo } from "@/messages/MessageSession.js";



/**
 * 问题看板
 */
export interface IIssueBoard {

    /**
     * 任务看板id
     */
    issueBoardId : string

    /**
     * 标题
     */
    title: string;

    /**
     * 创建时间
     */
    createTime: number;

    /**
     * 描述
     */
    describe: string;

    /**
     * 消息列表
     */
    messages: IIssueBoardSessionMessage[];

    /**
     * 订阅者列表
     */
    subscribes: RunAgentInfo[];

}


/**
 * 消息总线管理器
 */
export interface IMessageBusManager {
    
    /**
     * 发布消息
     * @param message 消息
     */
    publish(message: IIssueBoardSessionMessage): Promise<void>;

    /**
     * 创建问题看板
     * @param sessionId 会话ID
     * @param title 标题
     * @param describe 描述
     */
    createIssueBoard(sessionId: string, title: string, describe: string): Promise<IIssueBoard>;
    
    /**
     * 删除问题看板
     * @param sessionId 会话ID
     * @param issueBoardId 问题看板ID
     */
    removeIssueBoard(sessionId: string, issueBoardId: string): Promise<void>;

    /**
     * 获取问题看板列表
     * @param sessionId 会话ID
     * @returns 问题看板列表
     */
    getIssueBoards(sessionId: string): Promise<IIssueBoard[]>;

    /**
     * 订阅问题看板
     * @param sessionId 会话ID
     * @param issueBoardId 问题看板ID
     * @param agentInfo 智能体信息
     */
    subscribeToIssueBoard(sessionId: string, issueBoardId: string, agentInfo: RunAgentInfo): Promise<void>;
}


