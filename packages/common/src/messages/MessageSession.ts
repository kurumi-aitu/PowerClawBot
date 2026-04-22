import { IUser } from '@/interfaces/IUser.js';
import type { DocumentInfo } from '@/messages/message.js';

/**
 * 运行的智能体类型
 */
export enum RunAgentType {
    /**
     * 普能体
     */
    Agent = "agent",

    /**
     * 群智能体
     */
    Group = "group",
} 

/**
 * 运行智能体信息
 */
export interface RunAgentInfo {
    /**
     * 智能体名称
     */
    name: string;   

    /**
     * 智能体类型
     */
    type: RunAgentType;
}

export interface MessageSession {

    /**
     * 消息会话ID
     */
    sessionId : string;

    /**
     * 新消息
     */
    newMessage : string;
    
    /**
     * 文档列表
     */
    documents: DocumentInfo[];

    /**
     * 发送者
     */
    from : string;

    /**
     * 消息ID
     */
    messageId : string;

    /**
     * 智能体名称
     */
    runAgent? : RunAgentInfo;
    /**
     * 用户信息
     */
    user: IUser;
}

