import { autoWired } from "@xyxandwxx/autofac";
import { AgentUseModel, BaseMessage, CallUsage, ErrorMessage, IAgent, IAgentBuildMessageContext, ILogger, IMessageChannel, ISkill, IToolsManager, IWorkflowPromptContext, loggerId, MessageSession, OptionMessage, TokensUsage, toolsManagerId, UseModelContext } from "@xyxandwxx/common";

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
    public toolUsage?: CallUsage;

    /**
     * 技能调用统计
     */
    public skillUsage?: CallUsage;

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
            return `未找到工具 : ${toolName}`;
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
            // todo 如果是 string, number, boolean 还有其他常量值，则直接转字符串返回，其他都使用 JSON.stringify 转换
            if(res === undefined || res == null) {
                return '';
            }
            return typeof res === 'string' || typeof res === 'number' || typeof res === 'boolean' ? res.toString() : JSON.stringify(res);
        }

        return JSON.stringify({ error: `工具 ${toolName} 不存在` });
    }
}
