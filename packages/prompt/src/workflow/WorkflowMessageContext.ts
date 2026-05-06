import 'reflect-metadata';
import { IAgentBuildMessageContext, MessageSession, IAgent, IMessageChannel, 
    ISkill, UseModelContext, ITools, IAgentManager, ISkillManager, IToolsManager, skillManagerId, agentManagerId, toolsManagerId, agentBuildMessageContextId,
    TokensUsage,
    AskUserData,
    WorkflowState,
    WorkflowAction,
    WorkflowActionMessageDataType,
    IWorkflowStack,
    MessageRunChannelType,
    IUserWorkflowSessionContext,
    AgentOrGroupSessionMessage,
    IIssueBoard,
    IIssueBoardSessionMessage,
    IssureBoardStack,
    // agentBuildMessageContextId
 } from '@xyxandwxx/common';
import path from 'path';
import { paramInject, standaloneService } from '@xyxandwxx/autofac';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';

/**
 * 工作流消息上下文
 */
export class UserSessionMessageContext implements IUserWorkflowSessionContext {

    /**
     * 令牌数
     */
    public tokens?: number;

    /**
     * 标题
     */
    public title? : string;

    /**
     * 用户名
     */
    public username?: string;

    /**
     * 开始时间
     */
    public startTime: number = Date.now();

    /**
     * 模型的使用情况
     */
    public usedModels: Map<string, TokensUsage> = new Map();

    /**
     * 工作空间目录
     */
    public workspaceDir?: string = '';

    /**
     * 参与本次工作流的所有 agent 上下文
     */
    public agentContexts: IAgentBuildMessageContext[] = [];
    /**
     * 会话id
     */
    public sessionId: string;
    /**
     * 当前会话的问题看板列表
     */
    public issureBoards: IIssueBoard[] = [];
    /**
     * 任务看板消息队列
     */
    public issureBoardMessageQueue: Record<string, IIssueBoardSessionMessage[]> = {};
    /**
     * 任务看板执行栈
     */
    public issureBoardExecuteStack: Record<string, IssureBoardStack[]> = {};
    /**
     * 运行的智能体或智能体组消息队列
     */
    public runAgentOrGroupMessageQueue: AgentOrGroupSessionMessage[] = [];
    /**
     * 运行的智能体或智能体组执行栈
     */
    public runAgentOrGroupMessageStack: IWorkflowStack[] = [];

    constructor(
        @paramInject(skillManagerId) private skillManager: ISkillManager,
        @paramInject(toolsManagerId) private toolsManager: IToolsManager,
        @paramInject(agentManagerId) private agentManager: IAgentManager
    ) {
        this.sessionId = uuidv4();
    }
    

    /**
     * 智能体组列表
     */
    public agentGroups: string[] = [];


    /**
     * 追加智能体组
     * @param agentGroupName 智能体组名称
     */
    appendAgentGroup(agentGroupName: string): void {
        if(this.agentGroups.includes(agentGroupName)) {
            return;
        }
        this.agentGroups.push(agentGroupName);
    }
    
    /**
     * 追加模型使用情况
     * @param modelId 模型ID
     * @param usage 模型使用情况
     */
    appendModelUsage(modelId: string, usage: TokensUsage): void {
        let usageTokens = this.usedModels.get(modelId);
        if(!usageTokens) {
            usageTokens = {
                promptTokens: 0,
                completionTokens: 0,
                totalTokens: 0,
                cacheTokens: 0,
            };
            this.usedModels.set(modelId, usageTokens);
        }
        usageTokens.promptTokens += usage.promptTokens || 0;
        usageTokens.completionTokens += usage.completionTokens || 0;
        usageTokens.totalTokens += usage.totalTokens || 0;
        usageTokens.cacheTokens += usage.cacheTokens || 0;
    }

    /**
     * 加载智能体上下文
     * @param agentName 智能体名称（可选，如果未提供则使用第一个可用的智能体）
     * @returns 智能体上下文
     */
    async loadAgentContext(agentName?: string): Promise<IAgentBuildMessageContext> {
        // 如果已经存在该智能体的上下文，直接返回
        if (agentName) {
            const existingContext = this.agentContexts.find(ac => ac.agent?.name === agentName);
            if (existingContext) {
                return existingContext;
            }
        } 
        // 创建新的智能体上下文
        let agent: IAgent | undefined;
        if (agentName) {
            // 根据名称获取智能体
            agent = await this.agentManager!.getAgent(agentName) || await  this.agentManager!.getAgent('main');
        } else {
            agent = await this.agentManager!.getAgent('main');
        }
        if (!agent) {
            throw new Error(`未找到智能体: ${agentName}`);
        }

        const agentContext = standaloneService.get<IAgentBuildMessageContext>(agentBuildMessageContextId);
        agentContext.agent = agent;
        agentContext.userSessionContext = this;
        agentContext.startTime = Date.now();

        // 设置工作空间目录
        agentContext.workspaceDir = path.join(this.workspaceDir!, agent.name);
        fs.mkdirSync(agentContext.workspaceDir, { recursive: true });
        // 添加到上下文列表
        this.agentContexts.push(agentContext);

        return agentContext;
    }

}

