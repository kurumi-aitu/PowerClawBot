import { MessageSession } from "@/messages/MessageSession";
import { IWorkflowPromptContext } from "./IWorkflowPromptContext";

/**
 * 工作流上下文管理器
 */
export interface IWorkflowPromptContextManager {
    /**
     * 创建一个上下文
     */
    createContext(session : MessageSession): IWorkflowPromptContext;

    /**
     * 保存上下文
     */
    saveContext(context: IWorkflowPromptContext): void;
}
