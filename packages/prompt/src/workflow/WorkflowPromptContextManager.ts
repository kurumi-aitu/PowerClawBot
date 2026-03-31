import * as path from 'path';
import * as fs from 'fs';
import { 
    // agentBuildMessageContextId,
     agentManagerId, IAgentBuildMessageContext, IAgentManager, ILogger, IMessageChannel, IMessageHandle, ISkillManager, IToolsManager, IWorkflowPromptContext, 
      loggerId, MessageSession, PowerClawConfig, powerClawConfigId, skillManagerId, toolsManagerId, 
    //  workflowPromptContextId,
     messageHandleId, 
     IWorkflowPromptContextManager,
     workflowPromptContextId,
     agentBuildMessageContextId} from '@xyxandwxx/common';
import { WorkflowMessageContext } from './WorkflowMessageContext';
import { AgentBuildMessageContext } from './AgentBuildMessageContext';
import { autoWired, standaloneService } from '@xyxandwxx/autofac';


export class WorkflowPromptContextManager implements IWorkflowPromptContextManager {

    /**
     * 配置
     */
    @autoWired(powerClawConfigId)
    private config : PowerClawConfig | undefined;

    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    private logger : ILogger | undefined;
    /**
     * 智能体管理器
     */
    @autoWired(agentManagerId)
    private agentManager : IAgentManager | undefined;

    /**
     * 技能管理器
     */
    @autoWired(skillManagerId)
    private skillManager : ISkillManager | undefined;
    /**
     * 工具管理器
     */
    @autoWired(toolsManagerId)
    private toolsManager : IToolsManager | undefined;
    /**
     * 消息句柄
     */
    @autoWired(messageHandleId)
    private messageHandle : IMessageHandle | undefined;


    public async createContext(session: MessageSession, messageChannel: IMessageChannel): Promise<IWorkflowPromptContext> {
        this.logger?.debug(`[WorkflowPromptContextManager] 开始创建工作流上下文，sessionId: ${session.sessionId}`);

        // 尝试加载已存在的上下文
        const existingContext = await this.loadContext(session.sessionId, messageChannel);

        let buildContext: IWorkflowPromptContext;

        if (existingContext) {
            this.logger?.debug(`[WorkflowPromptContextManager] 加载已存在的上下文成功`);
            buildContext = existingContext;
            // 更新 session 和 messageChannel
            buildContext.session = session;
            buildContext.messageChannel = messageChannel;
        } else {
            this.logger?.debug(`[WorkflowPromptContextManager] 未找到已存在的上下文文件，创建新上下文`);
            // 获取工作流上下文实例
            buildContext = standaloneService.get<IWorkflowPromptContext>(workflowPromptContextId);

            // 设置工作空间目录
            buildContext.workspaceDir = path.join(this.config!.rootDir, 'workflow_contexts', session.sessionId, 'workspace');
            this.logger?.debug(`[WorkflowPromptContextManager] 工作空间目录: ${buildContext.workspaceDir}`);

            // 设置必要的字段
            buildContext.session = session;
            buildContext.messageChannel = messageChannel;
            buildContext.startTime = Date.now();
            buildContext.endTime = 0;
            buildContext.useModels = this.config?.useModelContext;
        }

        this.logger?.debug(`[WorkflowPromptContextManager] 工作流上下文创建完成`);
        return buildContext;
    }

    public async loadContext(sessionId: string, messageChannel: IMessageChannel | undefined): Promise<IWorkflowPromptContext | undefined> {
        this.logger?.debug(`[WorkflowPromptContextManager] 开始加载工作流上下文，sessionId: ${sessionId}`);

        // 上下文保存目录
        const contextDir = path.join(this.config!.rootDir, 'workflow_contexts', sessionId);
        const contextFile = path.join(contextDir, 'context.json');

        // 检查上下文文件是否存在
        if (!fs.existsSync(contextFile)) {
            this.logger?.debug(`[WorkflowPromptContextManager] 上下文文件不存在: ${contextFile}`);
            return undefined;
        }

        try {
            // 读取主上下文文件
            this.logger?.debug(`[WorkflowPromptContextManager] 读取上下文文件: ${contextFile}`);
            const contextData = JSON.parse(fs.readFileSync(contextFile, 'utf8'));

            // 创建工作流上下文实例
            const buildContext: IWorkflowPromptContext = standaloneService.get<IWorkflowPromptContext>(workflowPromptContextId);

            // 设置基本字段
            buildContext.workspaceDir = contextData.workspaceDir;
            buildContext.startTime = contextData.startTime;
            buildContext.endTime = contextData.endTime;
            buildContext.tokens = contextData.tokens;
            buildContext.useModels = this.config?.useModelContext;
            buildContext.messageChannel = messageChannel;

            // 加载各个智能体的上下文
            const agentNames: string[] = contextData.agentNames || [];
            this.logger?.debug(`[WorkflowPromptContextManager] 需要加载 ${agentNames.length} 个智能体上下文`);

            for (const agentName of agentNames) {
                const agentFile = path.join(contextDir, `${agentName}.json`);
                if (!fs.existsSync(agentFile)) {
                    this.logger?.warn(`[WorkflowPromptContextManager] 智能体上下文文件不存在: ${agentFile}`);
                    continue;
                }

                try {
                    // 读取智能体上下文文件
                    const agentData = JSON.parse(fs.readFileSync(agentFile, 'utf8'));

                    // 从 agentManager 获取 IAgent 实例
                    const agent = await this.agentManager!.getAgent(agentName);

                    // 创建 AgentBuildMessageContext
                    const agentContext = standaloneService.get<IAgentBuildMessageContext>(agentBuildMessageContextId);
                    agentContext.agent = agent;
                    agentContext.workflowPromptContext = buildContext;
                    agentContext.messages = agentData.messages || [];
                    agentContext.success = agentData.success;
                    agentContext.tokens = agentData.tokens;
                    agentContext.startTime = agentData.startTime;
                    agentContext.endTime = agentData.endTime;
                    agentContext.workspaceDir = agentData.workspaceDir;
                    agentContext.messageChannel = messageChannel;
                    agentContext.tokensUsage = agentData.tokensUsage || undefined;

                    // 如果有技能名称，加载技能
                    if (agentData.skillName) {
                        agentContext.skill = await this.skillManager!.getSkill(agentData.skillName);
                    }

                    buildContext.agentContexts.push(agentContext);
                    this.logger?.debug(`[WorkflowPromptContextManager] 智能体上下文加载完成: ${agentName}, 消息数量: ${agentContext.messages.length}`);
                } catch (error) {
                    this.logger?.error(`[WorkflowPromptContextManager] 加载智能体上下文失败: ${agentName}, 错误: ${error}`);
                }
            }

            this.logger?.debug(`[WorkflowPromptContextManager] 工作流上下文加载完成，智能体数量: ${buildContext.agentContexts.length}`);
            return buildContext;
        } catch (error) {
            this.logger?.error(`[WorkflowPromptContextManager] 加载工作流上下文失败: ${error}`);
            return undefined;
        }
    }

    /**
     * 获取工作流上下文
     * @param session 会话对象
     * @returns 工作流上下文实例或 null
     */
    public async getContext(session: MessageSession): Promise<IWorkflowPromptContext | undefined> {
        return await this.loadContext(session.sessionId, undefined);
    }


    public async saveContext(context: IWorkflowPromptContext): Promise<void> {
        this.logger?.debug(`[WorkflowPromptContextManager] 开始保存工作流上下文，sessionId: ${context.session?.sessionId}`);

        // 上下文保存目录
        const contextDir = path.join(this.config!.rootDir, 'workflow_contexts', context.session?.sessionId || '');
        const contextFile = path.join(contextDir, 'context.json');
        this.logger?.debug(`[WorkflowPromptContextManager] 上下文保存路径: ${contextFile}`);

        // 确保目录存在
        if (!fs.existsSync(contextDir)) {
            this.logger?.debug(`[WorkflowPromptContextManager] 目录不存在，创建目录: ${contextDir}`);
            fs.mkdirSync(contextDir, { recursive: true });
        }

        // 构建要保存的主上下文数据
        const agentNames = context.agentContexts.map(ac => ac.agent!.name);
        const contextData = {
            agentNames: agentNames,
            workspaceDir: context.workspaceDir,
            startTime: context.startTime,
            endTime: context.endTime,
            tokens: context.tokens || 0
        };

        this.logger?.debug(`[WorkflowPromptContextManager] 保存主上下文数据，智能体数量: ${agentNames.length}`);
        // 保存主上下文
        fs.writeFileSync(contextFile, JSON.stringify(contextData, null, 2), 'utf8');

        // 保存每个智能体的上下文
        for (const agentContext of context.agentContexts) {
            const agentFile = path.join(contextDir, `${agentContext.agent!.name}.json`);

            // 构建智能体上下文数据
            const agentData = {
                messages: agentContext.messages,
                success: agentContext.success,
                tokens: agentContext.tokens || 0,
                startTime: agentContext.startTime,
                endTime: agentContext.endTime,
                workspaceDir: agentContext.workspaceDir,
                skillName: agentContext.skill ? agentContext.skill.name : null,
                tokensUsage: agentContext.tokensUsage || null            
            };

            this.logger?.debug(`[WorkflowPromptContextManager] 保存智能体上下文: ${agentContext.agent!.name}, 消息数量: ${agentContext.messages.length}`);
            fs.writeFileSync(agentFile, JSON.stringify(agentData, null, 2), 'utf8');
        }

        this.logger?.debug(`[WorkflowPromptContextManager] 工作流上下文保存完成`);
    }
 
}

