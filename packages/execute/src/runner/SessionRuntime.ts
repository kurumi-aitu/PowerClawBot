import { autoWired, paramInject, standaloneService } from "@xyxandwxx/autofac";
import { agentMemorySystemId, AskAgentMessage, AskUserMessage, AssistantMessage, 
    BaseMessage, CallFunction, ChannelMessageType, commandMessageHandleId, 
    ErrorMessage, IAgentBuildMessageContext, IAgentMemorySystem, IAgentManager, 
    agentManagerId, IHandleCommandMessage, ILogger, IMessageOrientedMiddleware, IModel, 
    ISessionRuntime, IUserWorkflowSessionContext, IWorkflowPromptContextManager, IWorkflowStack, loggerId, messageMiddlewareId, modelId, 
    IPowerClawConfig, powerClawConfigId, ToolResultMessage, truncateText, truncateValue, UserAnswer, UserMessage, WorkflowAction, WorkflowActionRunAgentMessage, WorkflowActionRunAskUserMessage, WorkflowActionRunUserMessage, workflowPromptContextManagerId, WorkflowState, RunAgentType, 
    fakeAgentToAsk,
    MessageSession} from "@xyxandwxx/common";

/**
 * 会话运行时
 */
export class SessionRuntime implements ISessionRuntime {
 
    /**
     * 会话 ID
     */
    public sessionId?: string;

    /**
     * 工作流上下文
     */
    public context?: IUserWorkflowSessionContext;
    /**
     * 配置
     */
    private config : IPowerClawConfig;

    /**
     * 消息中间件
     */
    public messageMiddleware?: IMessageOrientedMiddleware;

    /**
     * 日志记录器
     */
    public logger: ILogger;

    /**
     * 工作流上下文管理器
     */
    public workflowContextManager: IWorkflowPromptContextManager;
    
    /**
     * 命令消息处理函数
     */
    private commandMessageHandle : IHandleCommandMessage;
    /**
     * 智能体记忆系统
     */
    private agentMemorySystem : IAgentMemorySystem;
    /**
     * 智能体管理器
     */
    private agentManager? : IAgentManager;
    /**
     * 获取会话状态
     */
    private state: WorkflowState = WorkflowState.Running;
    /**
     * 模型
     */
    private model : IModel | undefined;


    constructor(
    @paramInject(powerClawConfigId) config : IPowerClawConfig, 
    @paramInject(messageMiddlewareId) messageMiddleware : IMessageOrientedMiddleware, 
    @paramInject(loggerId) logger : ILogger, 
    @paramInject(workflowPromptContextManagerId) workflowContextManager : IWorkflowPromptContextManager,
    @paramInject(commandMessageHandleId) commandMessageHandle : IHandleCommandMessage,
    @paramInject(agentMemorySystemId) agentMemorySystem : IAgentMemorySystem,
    @paramInject(agentManagerId) agentManager : IAgentManager
) {
        this.config = config;
        this.messageMiddleware = messageMiddleware;
        this.logger = logger;
        this.workflowContextManager = workflowContextManager;
        this.commandMessageHandle = commandMessageHandle;
        this.agentMemorySystem = agentMemorySystem;
        this.agentManager = agentManager;
    }

    /**
     * 获取会话状态
     */
    getState(): WorkflowState {
        return this.state;
    }

    /**
     * 创建标题
     * @param userMessage 用户消息
     */
    private async createTitle(userMessage : string, agentContext : IAgentBuildMessageContext) : Promise<string> {
        try {
            this.logger?.debug(`[SessionRuntime] 开始创建标题，用户消息: ${truncateText(userMessage, 50)}`);
            const title = await fakeAgentToAsk(
`
# 请为以下用户消息创建一个简短的标题，要求能概括消息的主要内容，且不超过10个字:\n\n
## 注意
1. 只需要返回标题文本，不要任何解释说明。除了标题任何多余的字符都不需要.
`,
            userMessage, agentContext
            );
            this.logger?.debug(`[SessionRuntime] 标题创建完成: "${title}"`);
            return title;
        } catch (error) {
            this.logger?.error(`[SessionRuntime] 创建标题失败:`, error);
            return ''; // 返回空字符串作为后备
        }
    }


    public async run(session: MessageSession) : Promise<void> {
        try{
            this.logger?.debug(`[MessageEngineContext] 开始运行消息引擎，sessionId: ${session.sessionId}, from: ${session.from}`);

            // 获取工作流上下文管理器
            const workflowContext : IUserWorkflowSessionContext = await this.workflowContextManager!.createContext(session);
            this.state = WorkflowState.Running;
            
            // 检查是否指定了智能体
            if(!session.runAgent) {
                this.logger?.error(`[MessageEngineContext] 会话 ${session.sessionId} 没有指定智能体`);
                throw new Error(`会话 ${session.sessionId} 没有指定智能体`);
            }

            // 获取智能体名称（支持 runAgent）
            let agentName: string;
            if (session.runAgent.type === RunAgentType.Agent) {
                // 直接使用智能体名称
                agentName = session.runAgent.name;
            } else if (session.runAgent.type === RunAgentType.Group) {
                // 从智能体组获取入口智能体
                this.context?.appendAgentGroup(session.runAgent!.name);
                const groups = this.agentManager!.getGroups();
                const targetGroup = groups.find(g => g.name === session.runAgent!.name);
                if (!targetGroup) {
                    this.logger?.error(`[MessageEngineContext] 智能体组 ${session.runAgent.name} 不存在`);
                    throw new Error(`智能体组 ${session.runAgent.name} 不存在`);
                }
                agentName = targetGroup.entryAgent;
                this.logger?.info(`[MessageEngineContext] 使用智能体组 ${session.runAgent.name} 的入口智能体: ${agentName}`);
            } else {
                this.logger?.error(`[MessageEngineContext] 未知的智能体类型: ${session.runAgent.type}`);
                throw new Error(`未知的智能体类型: ${session.runAgent.type}`);
            }

            let current : IWorkflowStack | undefined = this.context!.peekAgentStack();
            // 获取入口智能体上下文
            let agentContext = await workflowContext.loadAgentContext(current ? current.message.agent : agentName);

            // 处理命令消息
            if(await this.handleCommandMessage(session.newMessage, agentContext)){
                // 命令消息处理成功，结束会话
                return;
            }

            // 如果执行堆栈为空，则创建初始堆栈
            if(this.context!.stack!.length == 0) {
                // 添加运行用户堆栈和消息
                this.context!.pushAgentActionStack(WorkflowAction.runUser, {
                    message: session.newMessage,
                    agent: agentName!,
                    fromStackIndex: 0
                });
                const newUserMessage = new UserMessage(session.newMessage!, agentContext.agent!.name, session.documents);
                agentContext.appendMessage(newUserMessage);
                // 发送用户消息到消息通道
                await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.UserMessage>(this.sessionId!, ChannelMessageType.UserMessage, newUserMessage);
            } else if(current && current.action === WorkflowAction.runAskUser) {
                await this.handleStackForFunctionCall(this.context!.popAgentStack()!, this.context!, session.newMessage);
                await agentContext.appendMessage(new UserAnswer(session.newMessage));
                await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.UserAnswer>(this.sessionId!, ChannelMessageType.UserAnswer, {
                    agentName: agentContext.agent!.name,
                    userAnswer: session.newMessage,
                });
            }

            // 启动或恢复消息池
            await this.messageMiddleware?.startSession(this.sessionId!);

            // 尝试创建新的标题
            this.logger?.debug(`[MessageEngineContext] title : ${this.context?.title}, newMessage: ${session.newMessage}`);
            if(this.context!.title === undefined) {
                this.logger?.debug(`[MessageEngineContext] 尝试创建新的标题`);
                if(session.newMessage) {
                    this.context!.title = await this.createTitle(session.newMessage, agentContext);
                }
            }

            // 执行总体循环
            while (this.state === WorkflowState.Running
                && this.context!.stack.length > 0) {
                let current = this.context!.peekAgentStack();
                agentContext = await this.context!.loadAgentContext(current?.message.agent);    
                if(!agentContext) {
                    throw new Error(`智能体 ${current?.message.agent} 不存在`);
                }
                current = this.context!.peekAgentStack();
                // 运行智能体
                await this.runAgent(current!, agentContext);
                current = this.context!.peekAgentStack();
                // 如果需要询问用户则先退出
                if(current && current.action === WorkflowAction.runAskUser) {
                    // 处理用户询问消息
                    await this.handleAskForUserMessage(current.message as WorkflowActionRunAskUserMessage, agentContext);
                    break;
                }
            }

        } finally {
            // 发送执行结束
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.Done>(this.sessionId!, ChannelMessageType.Done, {
                sessionId: this.sessionId!,
            });
            this.messageMiddleware?.clearSessionMessages(this.sessionId!);
            this.workflowContextManager?.saveContext(this.context!);
            this.state = WorkflowState.Finished;
        }
    }

    /**
     *  处理执行堆栈
     * @param stack 当前执行堆栈
     * @param context 工作流上下文 
     * @param resultMessage 当前智能体执行结果消息
     */
    private async handleStackForFunctionCall(stack : IWorkflowStack, context : IUserWorkflowSessionContext, resultMessage : string) {
        const optionAgent = stack.action === WorkflowAction.runAgent ? (stack.message as WorkflowActionRunAgentMessage).fromAgent : (stack.message as WorkflowActionRunAskUserMessage).agent;
        const functionCallId = (stack.message as any).functionCallId;
        const fromAgentContext = await context.loadAgentContext(optionAgent!);
        if(!fromAgentContext){
            this.logger?.error(`[MessageEngineContext] 智能体 ${optionAgent} 不存在`);
            return;
        }
        const functionCallResult = await fromAgentContext.findToolResultMessage(functionCallId!);
        if(functionCallResult){
            functionCallResult!.content = resultMessage;
        } else {
            this.logger?.error(`[MessageEngineContext] 未找到工具调用结果消息: ${functionCallId}`);
            return;
        }
    }


    /**
     * 运行智能体
     * @param stack 执行堆栈
     * @param agentContext 智能体上下文
     * @param userMessage 用户消息
     */
    public async runAgent(stacks : IWorkflowStack[], agentContext : IAgentBuildMessageContext) : Promise<string> {
        const stack = stacks[stacks.length - 1];
        let agentAnswerMessage : string = '';
        try {
            agentContext.currentRunStackIndex = stack.index;
            // 获取模型
            this.model = standaloneService.get(modelId);
            // 如果不是单纯的回复消息, 并且不是工具调用的回复 (stack.isStart === false 是保证相同的堆栈消息再次进入的时候，只处理一次)
            if((stack.action === WorkflowAction.runUser || stack.action === WorkflowAction.runAgent) && !stack.isStart) {
                const workflowMessage = stack.message as any;
                const newUserMessage = workflowMessage.message as string;

                if(stack.action === WorkflowAction.runAgent) {
                    const askAgentMessage = new AskAgentMessage(newUserMessage!, workflowMessage.fromAgent, workflowMessage.agent);
                    agentContext.appendMessage(askAgentMessage);
                    // 发送智能体间消息到消息通道
                    await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AskAgentMessage>(this.sessionId!, ChannelMessageType.AskAgentMessage, {
                        message: askAgentMessage,
                    });
                } 
            }

            let loopCount = 0;
            while (this.state !== WorkflowState.Terminated) {
                loopCount++;
                this.logger?.debug(`[MessageEngineContext] 开始第 ${loopCount} 次对话循环`);

                // 调用模型进行单次对话
                const assistant = await this.model!.chat(agentContext);
                agentContext.appendMessage(assistant);
                // 判断是否还有工具调用
                const hasToolCalls = await this.callFunctions(agentContext, assistant);
                // 发送工具调用完成消息到消息通道
                this.messageMiddleware?.sendMessageEvent<ChannelMessageType.OnceDone>(this.sessionId!, ChannelMessageType.OnceDone, {
                    agentName: agentContext.agent!.name,
                })
                // 归档上下文为记忆（包含压缩判断、中短期记忆保存、长期记忆归档）
                await this.agentMemorySystem!.archiveMemory(agentContext);
                // 如果没有工具调用，结束对话循环 // 如果有询问用户数据，则需要保留当前堆栈进行回退
                if (!hasToolCalls) {
                    break;
                }
                // 如果出现不是当前堆栈的动作，则先退出当前的执行堆栈
                const current = stacks[stacks.length - 1];
                if(current && current.index !== stack.index) {
                    break;
                }
            }

            agentAnswerMessage = agentContext.messages[agentContext.messages.length - 1].content;
        } catch (error) {
            this.logger?.error(`[runAgent] 处理用户消息时出错: `, error);
            const errorMessage = error instanceof Error ? error.message : JSON.stringify(error);
            // 收集错误信息
            agentContext.appendErrorMessage(`处理用户消息时出错: ${errorMessage}`);
            // 发送错误消息到消息通道
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.Error>(this.sessionId!, ChannelMessageType.Error, {
                error: errorMessage,
                agentName: agentContext.agent!.name,
            });
            
            agentAnswerMessage = `处理用户消息时出错: ${JSON.stringify(error)}`;
        } finally{
            stack.isStart = true;
        }
     

        // 重新查看当前的执行堆栈
        const current = stacks[stacks.length - 1];
        // 如果当前是完整执行了, 没有产生新的执行堆栈, 并且不能是临时智能体
        if(current && current.index === stack.index && !agentContext.agent!.isFake) {
            // 处理结果消息
            await this.handleStackForFunctionCall(current, this.context!, agentAnswerMessage);
            stacks.pop();
        }
    
        return agentAnswerMessage;
    }



    /**
     * 终止会话
     */
    public async terminate() : Promise<void> {
        this.state = WorkflowState.Terminated;
        if(this.model) {
            this.model.abort();
        }
    }
    
      /**
     * 处理用户消息
     * @param userMessage 用户消息
     * @param agentContext 智能体上下文
     * @returns 是否处理成功
     */
    private async handleCommandMessage(userMessage: string, agentContext: IAgentBuildMessageContext) : Promise<boolean> {
        try {
            // 调用消息处理函数
            const isHandleMessage = await this.commandMessageHandle?.onInputCommandMessage(userMessage, agentContext);
            return isHandleMessage || false;
        } catch (error) {
            this.logger?.error(`[MessageEngineContext] 处理用户命令消息时出错: ${error}`);
            // 发送错误消息到消息通道
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.Error>(this.sessionId!, ChannelMessageType.Error, {
                error: `处理用户命令消息时出错: ${JSON.stringify(error)}`,
                agentName: agentContext.agent!.name
            });
            return true;
        }
    }

    /**
     * 调用函数 执行工具调用
     * @param agentContext 智能体上下文
     * @param assistant 助手消息
     * @returns 是否有工具调用
     */
    private async callFunctions(
        agentContext: IAgentBuildMessageContext,
        assistant: AssistantMessage
    ): Promise<boolean> {
        if(assistant.toolCalls && assistant.toolCalls.length > 0) {
            this.logger?.debug(`[MessageEngineContext] 开始执行工具调用，工具数量: ${assistant.toolCalls.length}`);
            // 并行调用工具函数
            for (const toolCall of assistant.toolCalls) {
                await this.callFunction(agentContext, toolCall);
            }
            return true;
        }
        return false;
    }


    /**
     * 调用工具函数
     * @param agentContext 智能体上下文
     * @param assistant 智能体回复消息
     * @param toolCall 工具调用
     */
    private async callFunction(
        agentContext: IAgentBuildMessageContext,
        toolCall: CallFunction
    ) {
        try {
            // 解析工具参数
            const args = JSON.parse(toolCall.arguments) as Record<string, any>;
 
            // 推送"调用前"事件
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.ToolCallBefore>(
                this.sessionId!,
                ChannelMessageType.ToolCallBefore,
                {
                    toolName: toolCall.name,
                    agentName: agentContext.agent!.name,
                    args: truncateValue(args, this.config!.chatSettings!.toolCallEventMaxChars)
                }
            );

            // 调用工具
            this.logger?.debug(`[MessageEngineContext] 开始调用工具: ${toolCall.name}`);
            const toolResult = await agentContext.callTool(toolCall.name, toolCall.id, args);
            agentContext.toolUsage?.addSuccess(toolCall.name);
            this.logger?.debug(`[MessageEngineContext] 工具调用成功，结果: `, toolResult.substring(0, Math.min(toolResult.length, 100)));

            // 推送"成功"事件
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.ToolCallSuccess>(
                this.sessionId!,
                ChannelMessageType.ToolCallSuccess,
                {
                    toolName: toolCall.name,
                    agentName: agentContext.agent!.name,
                    result: truncateText(toolResult, this.config!.chatSettings!.toolCallEventMaxChars),
                }
            );

            // 创建工具结果消息
            const toolMessage = new ToolResultMessage(toolCall.id, toolResult, true);
            agentContext.appendMessage(toolMessage);
        } catch (error : any) {
            agentContext.toolUsage?.addFail(toolCall.name);
            const errorMessage = error instanceof Error ? error.message : JSON.stringify(error);
            this.logger?.error(`[MessageEngineContext] 工具 ${toolCall.name} 执行失败: ${errorMessage}`);

            // 推送"失败"事件
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.ToolCallFailed>(
                this.sessionId!,
                ChannelMessageType.ToolCallFailed,
                {
                    toolName: toolCall.name,
                    agentName: agentContext.agent!.name,
                    error: truncateText(errorMessage, this.config!.chatSettings!.toolCallEventMaxChars),
                }
            );

            // 创建错误消息
            const toolMessage = new ToolResultMessage(toolCall.id, "Error: " + errorMessage, false);
            agentContext.appendMessage(toolMessage);

            // 收集错误信息
            agentContext.appendErrorMessage(`工具 ${toolCall.name} 执行失败: ${errorMessage}`);
        }
    }

    /**
     * 处理时询问用户的异常
     * @param ask 询问用户的异常
     * @param agentContext 智能体上下文
     * @param stack 工作流堆栈
     * @param toolCall 工具调用
     */
    private async handleAskForUserMessage(ask : WorkflowActionRunAskUserMessage, agentContext : IAgentBuildMessageContext) {
        const askMessageContent = 
`
${ask.askMessage}\n\n
${ask.items?.join("\n\n") || ""}
`;
        agentContext.appendMessage(new AskUserMessage(askMessageContent, agentContext.agent!.name));
        await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AskUserMessage>(
            this.sessionId!,
            ChannelMessageType.AskUserMessage,
            ask
        );
    }
}