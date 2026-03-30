import 'reflect-metadata';
import { autoWired, standaloneService } from '@xyxandwxx/autofac';
import { IWorkflowPromptContext, IAgentBuildMessageContext, MessageSession, IAgent, IMessageChannel, IMessageHandle, ISkill, UseModelContext, ITools, IAgentManager, ISkillManager, IToolsManager, skillManagerId, agentManagerId, toolsManagerId, messageHandleId, agentBuildMessageContextId } from '@xyxandwxx/common';
import path from 'path';

/**
 * 工作流消息上下文
 */
export class WorkflowMessageContext implements IWorkflowPromptContext {
    
    
    /**
     * 技能管理器
     */
    @autoWired(skillManagerId)
    public skillManager?: ISkillManager | undefined;
    /**
     * 工具管理器
     */
    @autoWired(toolsManagerId)
    public toolsManager?: IToolsManager | undefined;
    /**
     * 代理管理器
     */
    @autoWired(agentManagerId)
    public agentManager?: IAgentManager | undefined;
    
    /**
     * 是否成功
     */
    public success?: boolean = true;

    /**
     * 令牌数
     */
    public tokens?: number;

    /**
     * 开始时间
     */
    public startTime: number = Date.now();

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
     * 模型上下文
     */
    public useModels?: UseModelContext[];

    /**
     * 消息句柄
     */
    @autoWired(messageHandleId)
    public messageHandle?: IMessageHandle;

    /**
     * 消息通道
     */
    public messageChannel?: IMessageChannel;

    /**
     * 参与本次工作流的所有 agent 上下文
     */
    public agentContexts: IAgentBuildMessageContext[] = [];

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
        let agent: IAgent;
        if (agentName) {
            // 根据名称获取智能体
            agent = await this.agentManager!.getAgent(agentName) || this.agentManager!.getAgent('main');
        } else {
            agent = await this.agentManager!.getAgent('main');
            
        }

        const agentContext = standaloneService.get<IAgentBuildMessageContext>(agentBuildMessageContextId);
        agentContext.agent = agent;
        agentContext.workflowPromptContext = this;
        agentContext.session = this.session;
        agentContext.useModels = this.useModels;
        agentContext.messageChannel = this.messageChannel;
        agentContext.startTime = Date.now();
        agentContext.endTime = 0;

        // 设置工作空间目录
        agentContext.workspaceDir = path.join(this.workspaceDir!, agent.name);

        // 添加到上下文列表
        this.agentContexts.push(agentContext);

        return agentContext;
    }

}

