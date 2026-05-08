import 'reflect-metadata';
import { IWorkflowPromptContext, IAgentBuildMessageContext, MessageSession, IAgent, IMessageChannel, 
    ISkill, UseModelContext, ITools, IAgentManager, ISkillManager, IToolsManager, skillManagerId, agentManagerId, toolsManagerId, agentBuildMessageContextId,
    TokensUsage,
    AskUserData,
    WorkflowState,
    WorkflowAction,
    WorkflowActionMessageDataType,
    IWorkflowStack,
    MessageRunChannelType,
    // agentBuildMessageContextId
 } from '@xyxandwxx/common';
import path from 'path';
import { paramInject, standaloneService } from '@xyxandwxx/autofac';
import fs from 'fs';

/**
 * 工作流消息上下文
 */
export class WorkflowMessageContext implements IWorkflowPromptContext {

    /**
     * 运行的消息类型
     */
    public runMessageAsType?: MessageRunChannelType;
    
    /**
     * 是否成功
     */
    public success?: boolean = true;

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
     * 结束时间
     */
    public endTime: number = Date.now();

    /**
     * 消息会话
     */
    public session?: MessageSession;

    /**
     * 工作空间目录
     */
    public workspaceDir?: string = '';

    /**
     * 消息通道
     */
    public messageChannel?: IMessageChannel;

    /**
     * 参与本次工作流的所有 agent 上下文
     */
    public agentContexts: IAgentBuildMessageContext[] = [];
    
    /**
     * 工作流栈
     */
    public stack: IWorkflowStack[] = [];

    /**
     * 工作流状态
     */
    public state: WorkflowState = WorkflowState.Terminated;

    constructor(
        @paramInject(skillManagerId) private skillManager: ISkillManager,
        @paramInject(toolsManagerId) private toolsManager: IToolsManager,
        @paramInject(agentManagerId) private agentManager: IAgentManager
    ) {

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
     * 推送智能体到工作流栈
     * @param agent  智能体
     * @param toolCallId 工具调用ID
     * @param newMessage 新消息
     * @param fromAgent 是从哪个agent 调度过来的，如果 undefined 就是用户直接调度的
     */
    public pushAgentActionStack<T extends WorkflowAction>(action : T, message : WorkflowActionMessageDataType[T]): boolean {
        const index = this.stack.length;
        this.stack.push({
            action, message, isStart: false, index
        });
        return true;
    }
    public peekAgentStack(): IWorkflowStack | undefined {
        return this.stack[this.stack.length - 1];
    }
    /**
     * 弹出工作流栈顶部的智能体
     * @returns 智能体
     */
    public popAgentStack(): IWorkflowStack | undefined {
        return this.stack.pop();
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
     * 获取当前可以使用的智能体列表
     */
    getAgents(): IAgent[] {
        return this.agentManager?.agents || [];
    }
    /**
     * 获取当前可以使用的技能列表
     */
    getSkills(): ISkill[] {
        return this.skillManager?.skills || [];
    }
    /**
     * 获取当前可以使用的工具列表
     */
    getTools(): ITools[] {
        return this.toolsManager?.tools || [];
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
        agentContext.workflowPromptContext = this;
        agentContext.session = this.session;
        agentContext.startTime = Date.now();
        agentContext.endTime = 0;

        // 设置工作空间目录
        agentContext.workspaceDir = path.join(this.workspaceDir!, agent.name);
        fs.mkdirSync(agentContext.workspaceDir, { recursive: true });
        // 添加到上下文列表
        this.agentContexts.push(agentContext);

        return agentContext;
    }

}

