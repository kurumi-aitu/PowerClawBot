import { autoWired } from "@xyxandwxx/autofac";
import { AgentUseModel, BaseMessage, CallUsage, ErrorMessage, IAgent, IAgentBuildMessageContext, ILogger, IMessageChannel, ISkill, IToolsManager, IWorkflowPromptContext, loggerId, MessageRole, MessageSession, OptionMessage, TokensUsage, toolsManagerId, UseModelContext, PowerClawConfig, powerClawConfigId } from "@xyxandwxx/common";
import path from "path";
import fs from "fs";

/**
 * 智能体构建消息上下文实现
 */
export class AgentBuildMessageContext implements IAgentBuildMessageContext {

    /**
     * 智能体
     */
    public agent?: IAgent;

    /**
     * 消息
     */
    public messages: BaseMessage[] = [];

    /**
     * 是否成功
     */
    public success?: boolean;

    /**
     * 令牌数
     */
    public tokens?: number;

    /**
     * 令牌使用统计
     */
    public tokensUsage?: TokensUsage;

    /**
     * 开始时间
     */
    public startTime?: number;

    /**
     * 结束时间
     */
    public endTime?: number;

    /**
     * 会话
     */
    public session?: MessageSession;

    /**
     * 使用模型上下文
     */
    public useModels?: AgentUseModel[];

    /**
     * 工作空间目录
     */
    public workspaceDir?: string;

    /**
     * 消息通道
     */
    public messageChannel?: IMessageChannel;

    /**
     * 当前使用的技能
     */
    public skill?: ISkill;

    /**
     * 工作流提示上下文
     */
    public workflowPromptContext?: IWorkflowPromptContext;

    /**
     * 工具调用统计
     */
    public toolUsage?: CallUsage = new CallUsage();

    /**
     * 技能调用统计
     */
    public skillUsage?: CallUsage = new CallUsage();

    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    private logger : ILogger | undefined;

    /**
     * 工具管理器
     */
    @autoWired(toolsManagerId)
    private toolsManager: IToolsManager | undefined;

    /**
     * 配置
     */
    @autoWired(powerClawConfigId)
    private config: PowerClawConfig | undefined;

    /**
     * 追加消息
     * @param message 消息
     */
    appendMessage(message: BaseMessage): void {
        this.messages.push(message);
    }

    /**
     * 追加错误消息,到列表
     */
    appendErrorMessage(message: string): void {
        this.messages.push(new ErrorMessage(message));
    }
    /**
     * 追加令牌使用情况
     * @param usage 令牌使用情况
     */
    appendTokensUsage(usage: TokensUsage): void {
        if(!this.tokensUsage) {
            this.tokensUsage = {
                promptTokens: 0,
                completionTokens: 0,
                totalTokens: 0,
            };
        }
        this.tokensUsage.promptTokens += usage.promptTokens || 0;
        this.tokensUsage.completionTokens += usage.completionTokens || 0;
        this.tokensUsage.totalTokens += usage.totalTokens || 0;
    }

    /**
     * 追加选项消息,到列表
     */
    appendOptionMessage(message: string): void {
        this.messages.push(new OptionMessage(message));
    }

    /**
     * 调用工具
     * @param context 智能体构建消息上下文
     * @param toolName 工具名称
     * @param args 参数
     * @returns 工具执行结果
     */
    async callTool(toolName: string, args: Map<string, any>): Promise<string> {
        const tools = await this.toolsManager!.getTools(this.agent!);
        if(!tools) {
            throw new Error(`未找到工具 : ${toolName}`);
        }
        // 首先在 agent 的工具中查找
        let agentTool = tools.find(tool => tool.name === toolName);
        // 如果 agent 中没有，尝试从 workflowPromptContext 获取
        if (!agentTool && this.workflowPromptContext) {
            const workflowTools = this.workflowPromptContext.getTools();
            agentTool = workflowTools.find(t => t.name === toolName);
        }

        if(agentTool) {
            const res = await agentTool.execute(this, args);
            // 将结果转换为字符串
            let resultText: string;
            if(res === undefined || res == null) {
                resultText = '';
            } else {
                resultText = typeof res === 'string' || typeof res === 'number' || typeof res === 'boolean' ? res.toString() : JSON.stringify(res);
            }

            // 工具结果持久化判断
            resultText = await this.persistToolResultIfNeeded(toolName, args, resultText);
            return resultText;
        }

        return JSON.stringify({ error: `工具 ${toolName} 不存在` });
    }

    /**
     * 根据配置判断是否需要持久化工具调用结果
     * @param toolName 工具名称
     * @param args 工具参数
     * @param resultText 工具结果文本
     */
    private async persistToolResultIfNeeded(toolName: string, args: Map<string, any>, resultText: string): Promise<string> {
        const toolCallConfig = this.config?.toolCallConfig;
        if (!toolCallConfig) {
            return resultText;
        }

        // 检查是否启用持久化
        const enablePersist = toolCallConfig.enablePersistResults ?? false;
        if (!enablePersist) {
            return resultText;
        }

        // 获取持久化字符数阈值，默认为 200
        const persistThreshold = toolCallConfig.persistResultSizeChars ?? 200;

        // 如果结果超过阈值，则持久化到本地文件
        if (resultText.length > persistThreshold) {
            try {
                const timestamp = Date.now();
                const toolResultDir = path.join(this.workspaceDir!, 'toolResult');

                // 确保目录存在
                await fs.promises.mkdir(toolResultDir, { recursive: true });

                const filePath = path.join(toolResultDir, `${timestamp}.txt`);

                // 构建持久化内容
                const persistContent = [
                    `工具: ${toolName}`,
                    `时间: ${new Date(timestamp).toISOString()}`,
                    `结果存放路径: ${filePath}`,
                ].join('\n');

                await fs.promises.writeFile(filePath, resultText, 'utf8');
                this.logger?.info(`工具调用结果已持久化到: ${filePath}`);
                return persistContent;
            } catch (error) {
                this.logger?.error(`工具结果持久化失败: ${error}`);
                return resultText;
            }
        }
        return resultText;
    }

    
    /**
     * 创建一个上下文，继承当前所有的状态
     */
    public forkContext(): IAgentBuildMessageContext {
        const newContext = new AgentBuildMessageContext();

        newContext.agent = this.agent;
        newContext.messages = [...this.messages];
        newContext.success = this.success;
        newContext.tokens = this.tokens;
        newContext.tokensUsage = this.tokensUsage;
        newContext.startTime = this.startTime;
        newContext.endTime = this.endTime;
        newContext.session = this.session;
        newContext.useModels = this.useModels;
        newContext.workspaceDir = this.workspaceDir;
        newContext.messageChannel = this.messageChannel;
        newContext.skill = this.skill;
        newContext.workflowPromptContext = this.workflowPromptContext;
        newContext.toolUsage = this.toolUsage;
        newContext.skillUsage = this.skillUsage;

        return newContext;
    }

    /**
     * 创建一个空的上下文
     */
    public forkEmptyContext(): IAgentBuildMessageContext {
        const newContext = new AgentBuildMessageContext();
        newContext.startTime = this.startTime;
        newContext.session = this.session;
        newContext.useModels = this.useModels;
        newContext.workspaceDir = this.workspaceDir;
        newContext.workflowPromptContext = this.workflowPromptContext;
        newContext.toolUsage = this.toolUsage;
        newContext.skillUsage = this.skillUsage;
        return newContext;
    }

    /**
     * 获取可以拼接到模型上下文的消息列表
     */
    public getModelContextMessages(): BaseMessage[] {
        return this.messages.filter(m => m.role !== MessageRole.Command
            && m.role !== MessageRole.Option && m.role !== MessageRole.Error && m.role !== MessageRole.System
        );
    }

       /**
     * 获取记忆内容文件路径
     */
    public getMemoryFilePath(): string {
        return path.join(this.workspaceDir!, 'memory.md');
    }

    /**
     * 加载记忆内容
     */
    public async loadMemoryContent(): Promise<string | undefined> {
        const memoryFilePath = this.getMemoryFilePath();
        if (!fs.existsSync(memoryFilePath)) {
            return '';
        }
        return fs.readFileSync(memoryFilePath, 'utf8');
    }
}
