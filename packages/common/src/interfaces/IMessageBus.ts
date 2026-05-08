

/**
 * 问题看板
 */
export interface IIssueBoard {


    
}


/**
 * 消息总线
 */
export interface IMessageBus {
    /**
     * 会话 ID
     */
    sessionId : string;


    issueBoard: IIssueBoard;

}


