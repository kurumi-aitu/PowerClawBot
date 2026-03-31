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
     * 获取上下文
     */
    getContext(session : MessageSession): Promise<IWorkflowPromptContext | undefined>;

    /**
     * 保存上下文
     */
    saveContext(context: IWorkflowPromptContext): Promise<void>;


}
