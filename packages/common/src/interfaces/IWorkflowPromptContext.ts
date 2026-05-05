import { BaseMessage, TokensUsage, ToolResultMessage } from "@/messages/message.js";
import { AgentOrGroupSessionMessage, IIssueBoardSessionMessage, IssureBoardStack, MessageRunChannelType, MessageSession, RunAgentInfo, RunAgentType } from "@/messages/MessageSession.js";
import { IAgent } from "./IAgent.js";
import { ISkill } from "./ISkill.js";
import { IMessageChannel } from "./IMessageChannel.js";
import { ITools } from "./ITools.js";
import { AgentUseModel, CallUsage } from "@/datastructs/index.js";
import { WorkflowAction, WorkflowState } from "@/enums/index.js";
import { IWorkflowStack, WorkflowActionMessageDataType } from "@/messages/WorkflowMessage.js";
import { IIssueBoard } from "./IMessageBus.js";

/**
 * 询问用户结构
 */
export interface AskUserData {
    /**
     * 当前操作的 函数调用ID, 可以用于检索使用的 `函数调用上下文` 用于恢复消息
     */
    functionCallId? : string;

    /**
     * 询问用户输入的消息
     */
    askMessage: string;
}



/**
 * 智能体构建消息上下文接口
 */
export interface IAgentBuildMessageContext {

    /**
     * 智能体
     */
    agent?: IAgent;

    /**
     * 消息
     */
    messages: BaseMessage [];

    /**
     * 工具调用统计情况
     */
    toolUsage?: CallUsage;

     /**
      * 技能调用统计情况
      */
    skillUsage?: CallUsage;

    /**
     * 令牌数
     */
    tokens? : number;

    /**
     * Token 使用统计（累加）
     */
    tokensUsage?: TokensUsage;

    /**
     * 开始时间
     */
    startTime?: number;

    /**
     * 结束时间
     */
    endTime?: number;

    /**
     * 会话
     */
    session?: MessageSession;

    /**
     * 工作空间目录
     */
    workspaceDir?: string;

    /**
     * 当前使用的技能
     */
    skill? : ISkill;

    /**
     * 当前运行的堆栈序号
     */
    currentRunStackIndex : number;

    /**
     * 工作流提示上下文
     */
    userSessionContext?: IUserWorkflowSessionContext;

    /**
     * 追加消息
     */
    appendMessage(message: BaseMessage): void;

    /**
     * 追加错误消息,追加错误消息到列表
     */
    appendErrorMessage(message: string): void;

    /**
     * 追加选项消息,追加操作消息到列表
     */
    appendOptionMessage(message: string): void;

    /**
     * 调用工具
     * @param toolName 工具名称
     * @param toolCallId 工具调用ID
     * @param args 参数
     * @returns 工具执行结果
     */
    callTool(toolName: string, toolCallId: string, args: Record<string, any>): Promise<string>;

    /**
     * 创建一个上下文，继承当前所有的状态
     */
    forkContext(): IAgentBuildMessageContext;

    /**
     * 获取可以拼接到模型上下文的消息列表
     */
    getModelContextMessages(): BaseMessage[];

    /**
     * 创建一个空的上下文
     */
    forkEmptyContext(): IAgentBuildMessageContext;
    
    /**
     * 获取记忆内容文件路径
     */
    getMemoryFilePath(): string;

    /**
     * 加载记忆内容
     * @param indexes 索引列表
     */
    loadMemoryContent(indexes : string[]): Promise<string | undefined>;

     /**
      * 保存记忆内容
      * @param content 内容
      * @param title 标题
      * @param index 索引
      */
    saveToMemory(index : number, title: string, content: string): Promise<void>;

    /**
     * 加载记忆索引文件内容
     */
    loadMemoryIndexContext(): Promise<string | undefined>;
    
    /**
     * 追加令牌使用情况
     * @param usage 令牌使用情况
     */
    appendTokensUsage(usage: TokensUsage): void;
    /**
     * 查找工具调用结果消息
     * @param toolCallId 工具调用ID
     * @returns 工具调用结果消息
     */
    findToolResultMessage(toolCallId : string) : Promise<ToolResultMessage | undefined>;
}


/**
 * 用户工作流会话上下文接口
 */
export interface IUserWorkflowSessionContext {
    /**
     * 会话id
     */
    sessionId: string;

    /**
     * 令牌数
     */
    tokens?: number;

    /**
     * 标题
     */
    title? : string;

    /**
     * 用户名
     */
    username? : string;
    
    /**
     * 开始时间
     */
    startTime: number;

    /**
     * 模型的使用情况
     */
    usedModels : Map<string, TokensUsage>;

    /**
     * 工作空间目录
     */
    workspaceDir?: string;

    /**
     * 智能体组列表
     */
    agentGroups: string[];

    /**
     * 参与本次工作流的所有agent
     */
    agentContexts: IAgentBuildMessageContext[];

    /**
     * 当前会话的问题看板列表
     */
    issureBoards: IIssueBoard[];

    /**
     * 任务看板消息队列
     */
    issureBoardMessageQueue: Record<string, IIssueBoardSessionMessage[]>;

    /**
     * 任务看板执行堆栈
     * <string, X> string 表示任务看板ID
     * X : Record<string, IssureBoardStack[]> 其中 string 表示智能体订阅的名称，IssureBoardStack[] 表示这个智能体或组在这个看板中执行的堆栈
     */
    issureBoardExecuteStack: Record<string, IssureBoardStack[]>;

    /**
     * 运行智能体或群智能体消息队列
     */
    runAgentOrGroupMessageQueue: AgentOrGroupSessionMessage[];

    /**
     * 运行智能体或群智能体执行堆栈
     */
    runAgentOrGroupMessageStack: IWorkflowStack[];

    /**
     * 加载智能体上下文
     * @param agentName 智能体名称
     * @returns 智能体上下文
     */
    loadAgentContext(agentName? : string): Promise<IAgentBuildMessageContext>;
    
    /**
     * 追加模型使用情况
     * @param modelId 模型ID
     * @param usage 模型使用情况
     */
    appendModelUsage(modelId: string, usage: TokensUsage): void;

    /**
     * 追加智能体组
     * @param agentGroupName 智能体组名称
     */
    appendAgentGroup(agentGroupName : string): void;
}
