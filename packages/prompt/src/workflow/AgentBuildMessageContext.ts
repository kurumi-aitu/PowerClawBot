import { autoWired } from "@xyxandwxx/autofac";
import { AgentUseModel, BaseMessage, CallUsage, ErrorMessage, IAgent, IAgentBuildMessageContext, ILogger, IMessageChannel, ISkill, IToolsManager, 
    loggerId, MessageRole, MessageSession, OptionMessage, TokensUsage, toolsManagerId, UseModelContext, 
    IPowerClawConfig, powerClawConfigId, ToolResultMessage, 
    TimerMessage,
    IUserWorkflowSessionContext,
    IAgentManager,
    agentManagerId,
    IWorkflowStack} from "@xyxandwxx/common";
import path from "path";
import fs from "fs";

/**
 * 智能体构建消息上下文实现
 */
export class AgentBuildMessageContext implements IAgentBuildMessageContext {
    /**
     * 当前运行的堆栈序号
     */
    public currentRunStackIndex: number = 0;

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
     * 用户会话上下文
     */
    public userSessionContext?: IUserWorkflowSessionContext;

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
    private config: IPowerClawConfig | undefined;
    /**
     * 智能体管理器
     */
    @autoWired(agentManagerId)
    private agentManager?: IAgentManager;

    /**
     * 最大记忆数量
     */
    private readonly MAX_MEMORY_ITEMS = 200;

    /**
     * 互斥锁，用于保护消息追加操作
     */
    private messageMutex: Promise<void> = Promise.resolve();

    /**
     * 追加消息
     * @param message 消息
     */
    async appendMessage(message: BaseMessage): Promise<void> {
        await this.withLock(() => {
            // 需要同步插入一条时间消息
            if(message.role === MessageRole.User) {
                this.messages.push(new TimerMessage());
            }
            this.messages.push(message);
        });
    }

    /**
     * 追加错误消息到列表
     */
    async appendErrorMessage(message: string): Promise<void> {
        await this.appendMessage(new ErrorMessage(message));
    }

    /**
     * 追加令牌使用情况
     * @param usage 令牌使用情况
     */
    async appendTokensUsage(usage: TokensUsage): Promise<void> {
        await this.withLock(() => {
            if(!this.tokensUsage) {
                this.tokensUsage = {
                    promptTokens: 0,
                    completionTokens: 0,
                    totalTokens: 0,
                    cacheTokens: 0,
                };
            }
            this.tokensUsage.promptTokens += usage.promptTokens || 0;
            this.tokensUsage.completionTokens += usage.completionTokens || 0;
            this.tokensUsage.totalTokens += usage.totalTokens || 0;
            this.tokensUsage.cacheTokens += usage.cacheTokens || 0;
        });
    }

    /**
     * 追加选项消息到列表
     */
    async appendOptionMessage(message: string): Promise<void> {
        await this.appendMessage(new OptionMessage(message));
    }

    /**
     * 调用工具
     * @param context 智能体构建消息上下文
     * @param toolName 工具名称
     * @param toolCallId 工具调用ID
     * @param args 参数
     * @returns 工具执行结果
     */
    async callTool(stacks: IWorkflowStack[], toolName: string, toolCallId: string, args: Record<string, any>): Promise<string> {
        const tools = await this.toolsManager!.getTools(this.agent!);
        if(!tools) {
            throw new Error(`未找到工具 : ${toolName}`);
        }
        // 首先在 agent 的工具中查找
        let agentTool = tools.find(tool => tool.name === toolName);

        if(agentTool) {
            const res = await agentTool.execute({
                toolName: toolName, 
                toolCallId: toolCallId, 
                context: this,
                stacks: stacks,
            }, args);
            // 将结果转换为字符串
            let resultText: string;
            if(res === undefined || res == null) {
                resultText = '';
            } else {
                resultText = typeof res === 'string' || typeof res === 'number' || typeof res === 'boolean' ? res.toString() : JSON.stringify(res);
            }

            // 工具结果持久化判断
            resultText = await this.persistToolResultIfNeeded(toolName, resultText);
            return resultText;
        }

        throw new Error(`工具 ${toolName} 不存在`);
    }

    /**
     * 互斥锁辅助方法
     * @param fn 要执行的函数
     */
    private async withLock<T>(fn: () => T | Promise<T>): Promise<T> {
        const previousMutex = this.messageMutex;
        let releaseMutex: () => void;

        this.messageMutex = new Promise<void>(resolve => {
            releaseMutex = resolve;
        });

        try {
            await previousMutex;
            return await fn();
        } finally {
            releaseMutex!();
        }
    }

    /**
     * 根据配置判断是否需要持久化工具调用结果
     * @param toolName 工具名称
     * @param args 工具参数
     * @param resultText 工具结果文本
     */
    private async persistToolResultIfNeeded(toolName: string, resultText: string): Promise<string> {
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
        newContext.userSessionContext = this.userSessionContext;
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
        newContext.userSessionContext = this.userSessionContext;
        newContext.toolUsage = this.toolUsage;
        newContext.skillUsage = this.skillUsage;
        return newContext;
    }

    /**
     * 获取可以拼接到模型上下文的消息列表
     */
    public getModelContextMessages(): BaseMessage[] {
        return this.messages.filter(m => m.role !== MessageRole.Command
            && m.role !== MessageRole.Option && m.role !== MessageRole.Error && m.role !== MessageRole.System && m.role !== MessageRole.AskUser
            && m.role !== MessageRole.UserAnswer
        );
    }

       /**
     * 获取记忆内容文件路径
     */
    public getMemoryFilePath(): string {
        return path.join(this.workspaceDir!, 'memorys', 'index.md');
    }


    public async saveToMemory(index: number, title: string, content: string): Promise<void> {
        if (!this.workspaceDir || !this.agent) {
            throw new Error("工作空间目录或智能体不存在");
        }

        // 确保记忆目录存在
        const memoryDir = path.join(this.workspaceDir, 'memorys');
        await fs.promises.mkdir(memoryDir, { recursive: true });

        // 写入记忆内容
        const memoryItemPath = path.join(memoryDir, `memory_${index}.md`);
        await fs.promises.writeFile(memoryItemPath, content, 'utf-8');

        // 更新索引文件
        const indexFilePath = this.getMemoryFilePath();
        let indexContent = '';

        try {
            // 读取现有索引文件
            indexContent = await fs.promises.readFile(indexFilePath, 'utf-8');
        } catch {
            // 文件不存在，创建新的索引文件
            indexContent = `# ${this.agent.name} 的记忆库\n`;
        }

        // 解析现有索引条目
        const lines = indexContent.split('\n');
        const indexItems: string[] = [];

        for (const line of lines) {
            if (line.trim() && !line.startsWith('#')) {
                indexItems.push(line);
            }
        }

        // 检查是否已存在相同索引的条目
        const existingIndex = indexItems.findIndex(item => item.startsWith(`${index}.`));
        if (existingIndex >= 0) {
            // 更新现有条目
            indexItems[existingIndex] = `${index}. ${title}`;
        } else {
            // 添加新条目
            indexItems.push(`${index}. ${title}`);
        }

        // 确保不超过最大记忆数量
        if (indexItems.length > this.MAX_MEMORY_ITEMS) {
            indexItems.splice(0, indexItems.length - this.MAX_MEMORY_ITEMS);
        }

        // 重新生成索引文件内容
        const newIndexContent = `# ${this.agent.name} 的记忆库\n` + indexItems.join('\n');
        await fs.promises.writeFile(indexFilePath, newIndexContent, 'utf-8');
    }

    public async loadMemoryIndexContext(): Promise<string | undefined> {
        if (!this.workspaceDir) {
            throw new Error("工作空间目录不存在");
        }

        const indexFilePath = this.getMemoryFilePath();

        try {
            // 检查文件是否存在
            await fs.promises.access(indexFilePath);
            // 读取索引文件内容
            const content = await fs.promises.readFile(indexFilePath, 'utf-8');
            return content;
        } catch {
            // 文件不存在，返回undefined
            return undefined;
        }
    }

      /**
     * 加载记忆内容
     * @param indexes 索引列表
     */
    public async loadMemoryContent(indexes : string[]): Promise<string | undefined> {
        if (!this.workspaceDir) {
            throw new Error("工作空间目录不存在");
        }

        const memoryContents: string[] = [];

        for (const indexStr of indexes) {
            try {
                const index = parseInt(indexStr);
                if (isNaN(index)) {
                    continue;
                }

                // 构建记忆文件路径
                const memoryItemPath = path.join(this.workspaceDir, 'memorys', `memory_${index}.md`);

                // 检查文件是否存在
                await fs.promises.access(memoryItemPath);
                // 读取记忆内容
                const content = await fs.promises.readFile(memoryItemPath, 'utf-8');
                memoryContents.push(`# 记忆 ${index}\n${content}`);
            } catch {
                // 跳过不存在的记忆
                continue;
            }
        }

        if (memoryContents.length === 0) {
            return undefined;
        }

        return memoryContents.join('\n\n---\n\n');
    }

    /**
     * 查找工具调用结果消息
     * @param toolCallId 工具调用ID
     * @returns 工具调用结果消息
     */
    public async findToolResultMessage(toolCallId: string): Promise<ToolResultMessage | undefined> {
        // 从消息列表尾部开始遍历
        for (let i = this.messages.length - 1; i >= 0; i--) {
            const message = this.messages[i];

            // 如果遇到 AssistantMessage，停止查找
            if (message.role === MessageRole.Assistant) {
                break;
            } 

            // 检查是否是 ToolResultMessage 且 toolCallId 匹配
            if (message.role === MessageRole.ToolResult && (message as any).callId === toolCallId) {
                return message as ToolResultMessage;
            }
        }

        return undefined;
    }
}
