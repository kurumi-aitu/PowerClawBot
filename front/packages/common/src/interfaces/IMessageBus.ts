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




