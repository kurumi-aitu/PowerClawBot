import { MessageSession } from "@/messages/MessageSession.js";
import { IAgentBuildMessageContext, IUserWorkflowSessionContext } from "./IWorkflowPromptContext.js";
import { WorkflowContextHistoryHeader } from "@/datastructs/index.js";

/**
 * 工作流上下文管理器
 */
export interface IWorkflowPromptContextManager {
    /**
     * 创建一个上下文
     */
    createContext(username: string): Promise<IUserWorkflowSessionContext>;

    /**
     * 获取上下文
     * @param username 用户名
     */
    getContext(username : string): Promise<IUserWorkflowSessionContext | undefined>;

    /**
     * 保存上下文
     */
    saveContext(context: IUserWorkflowSessionContext): Promise<void>;

    /**
     * 保存智能体上下文
     * @param agentContext 智能体上下文 ，包含智能体名称、类型、堆栈等信息
     */
    saveAgentContext(agentContext: IAgentBuildMessageContext): Promise<void>;

    /**
     * 获取用户的最新会话 ID
     * @param username 用户名
     * @returns 最新的 sessionId，如果不存在则返回 undefined
     */
    getUserLatestSession(username: string): Promise<string | undefined>;

    /**
     * 获取用户的会话历史记录
     * @param username 用户名
     * @returns 会话历史记录数组
     */
    getUserHistorySessions(username : string) : Promise<WorkflowContextHistoryHeader[]>
}
