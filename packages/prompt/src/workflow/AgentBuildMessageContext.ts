import { AgentUseModel, BaseMessage, IAgent, IAgentBuildMessageContext, IMessageChannel, ISkill, IWorkflowPromptContext, MessageSession, TokensUsage, UseModelContext } from "@xyxandwxx/common";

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
     * 追加消息
     * @param message 消息
     */
    appendMessage(message: BaseMessage): void {
        this.messages.push(message);
    }

    /**
     * 调用工具
     * @param context 智能体构建消息上下文
     * @param toolName 工具名称
     * @param args 参数
     * @returns 工具执行结果
     */
    async callTool(toolName: string, args: Map<string, any>): Promise<string> {
        const tools = this.agent?.tools || this.workflowPromptContext?.getTools() || [];
        // 首先在 agent 的工具中查找
        const agentTool = tools.find(tool => tool.name === toolName);
        if (agentTool) {
            return agentTool.execute(this, args);
        }

        // 如果 agent 中没有，尝试从 workflowPromptContext 获取
        if (this.workflowPromptContext) {
            const workflowTools = this.workflowPromptContext.getTools();
            const tool = workflowTools.find(t => t.name === toolName);
            if (tool) {
                return tool.execute(this, args);
            }
        }

        throw new Error(`工具 ${toolName} 不存在`);
    }
}
