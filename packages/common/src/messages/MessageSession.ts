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

/**
 * 消息运行管道类型
 */
export enum MessageRunChannelType {

    /**
     * 智能体或群智能体
     */
    ToAgentOrGroup = "toAgentOrGroup",

    /**
     * 消息总线
     */
    MessageBus = "messageBus",
}

/**
 * 消息来源管道类型
 */
export enum MessageFromChannelType {
    /**
     * 网页聊天
     */
    Web = "web",    
    /**
     * 桌面版本
     */
    Desktop = "desktop",
    /**
     * 任务触发
     */
    Tasks = "tasks",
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
     * 发送者 channelType
     */
    from : MessageFromChannelType;

    /**
     * 消息运行类型
     */
    runMessageAsType?: MessageRunChannelType; 

    /**
     * 消息ID
     */
    messageId : string;

    /**
     * 智能体信息
     */
    runAgent? : RunAgentInfo;

    /**
     * 用户信息
     */
    user: IUser;
}

