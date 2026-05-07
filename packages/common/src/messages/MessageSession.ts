import { IAgentManager } from '@/interfaces/IAgentManager';
import { IUser } from '@/interfaces/IUser.js';
import type { DocumentInfo } from '@/messages/message.js';
import { IWorkflowStack } from './WorkflowMessage.js';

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
    runAgentOrGroup = "runAgentOrGroup",
    
    /**
     * 发布问题看板消息
     */
    publishIssureBoardMessage = "publishIssureBoardMessage",

    /**
     *  用户回答消息
     */
    userAnswerMessage = "userAnswerMessage"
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

    /**
     * 消息板子
     */
    MessageBoard = "messageBoard",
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
     * 用户信息
     */
    user: IUser;

    /**
     * 创建时间
     */
    createTime: number;

}


export interface AgentOrGroupSessionMessage extends MessageSession {
    /**
     * 运行的智能体信息
     */
    runAgentInfo : RunAgentInfo;
}


export interface IIssueBoardSessionMessage extends MessageSession {
    /**
     * 运行时间
     */
    runTime: number;

    /**
     * 是否处理完成
     */
    isHandled?: boolean;

    /**
     * 问题看板ID
     */
    issueBoardId: string;
}

/**
 * 用户回答消息会话
 * @param userAnswer 用户的回答
 * */
export interface UserAnswerSessionMessage extends MessageSession {
    /**
     * 用户具体回复的智能体名称
     */
    toAgent: string;
}

/**
 * 看板消息的执行堆栈逻辑
 */
export interface IssureBoardStack {
    /**
     * 运行智能体信息
     */
    runAgentInfo : RunAgentInfo;
    /**
     * 执行堆栈
     */
    stack : IWorkflowStack[];
}


/**
 * 获取运行的智能体名称
 * @param message 消息会话
 * @param agentManager 智能体管理器
 * @returns 运行的智能体名称
 */
export function getRunAgent(message: MessageSession, agentManager: IAgentManager) : string | undefined {
    if(message.from === MessageFromChannelType.MessageBoard) {
        return undefined;
    }
    let targetAgentName : string | undefined = undefined;
    if((message as any).runAgentInfo) {
        const runAgentInfo = (message as any).runAgentInfo as RunAgentInfo;
        if(runAgentInfo.type === RunAgentType.Agent) {
            targetAgentName = runAgentInfo.name;
        } else {
            const group = agentManager.getGroups().find(g => g.name === runAgentInfo.name); 
            targetAgentName = group?.entryAgent;
        }
        return targetAgentName;
    }

    return (message as any).toAgent || undefined;
}

export function getRunAgentByInfo(runAgentInfo : RunAgentInfo, agentManager: IAgentManager) : string | undefined {
    if(runAgentInfo.type === RunAgentType.Agent) {
        return runAgentInfo.name;
    } else {
        const group = agentManager.getGroups().find(g => g.name === runAgentInfo.name); 
        return group?.entryAgent;
    }
}

