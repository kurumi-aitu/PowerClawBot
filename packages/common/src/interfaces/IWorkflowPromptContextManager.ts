import { MessageSession } from "@/messages/MessageSession.js";
import { IWorkflowPromptContext } from "./IWorkflowPromptContext.js";
import { IMessageChannel } from "./IMessageChannel.js";
import { AssistantMessage } from "@/messages/message.js";

/**
 * 当前工作流堆栈
 */
export interface IWorkflowStack {

    
    /**
     * 当前操作的 智能体 回复消息
     */
    assistantMessage: AssistantMessage;
}


/**
 * 工作流上下文管理器
 */
export interface IWorkflowPromptContextManager {
    /**
     * 创建一个上下文
     */
    createContext(session : MessageSession, messageChannel: IMessageChannel): Promise<IWorkflowPromptContext>;

    /**
     * 获取上下文
     * @param sessionId 会话 ID
     */
    getContext(sessionId : string): Promise<IWorkflowPromptContext | undefined>;

    /**
     * 保存上下文
     */
    saveContext(context: IWorkflowPromptContext): Promise<void>;

    /**
     * 获取用户的最新会话 ID
     * @param username 用户名
     * @returns 最新的 sessionId，如果不存在则返回 undefined
     */
    getUserLatestSession(username: string): Promise<string | undefined>;

}
