import { MessageSession } from "@/messages/MessageSession";
import { IWorkflowPromptContext } from "./IWorkflowPromptContext";
import { IMessageChannel } from "./IMessageChannel";

/**
 * 工作流上下文管理器
 */
export interface IWorkflowPromptContextManager {
    /**
     * 创建一个上下文
     */
    createContext(session : MessageSession, messageChannel: IMessageChannel): Promise<IWorkflowPromptContext>;

    /**
     * 加载上下文
     * @param sessionId 会话ID
     * @returns 工作流上下文，如果不存在则返回null
     */
    loadContext(sessionId: string): Promise<IWorkflowPromptContext | null>;

    /**
     * 保存上下文
     */
    saveContext(context: IWorkflowPromptContext): Promise<void>;
}
