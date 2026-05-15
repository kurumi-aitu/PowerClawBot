import { standaloneService } from "@xyxandwxx/autofac";
import { agentMemorySystemId, AskAgentMessage, AskUserMessage, ChannelMessageType, commandMessageHandleId, IAgentBuildMessageContext, IAgentMemorySystem, IHandleCommandMessage, ILogger, IMessageOrientedMiddleware, IModel, IPowerClawConfig, IUserWorkflowSessionContext, IWorkflowPromptContextManager, IWorkflowStack, loggerId, messageMiddlewareId, MessageSession, modelId, powerClawConfigId, pushToWorkflowStackMessage, UserAnswer, UserMessage, WorkflowAction, WorkflowActionRunAgentMessage, WorkflowActionRunAskUserMessage, workflowPromptContextManagerId, WorkflowState } from "@xyxandwxx/common";
import { handleCommandMessage } from "./handles/HandleCommandHandle.js";
import { createTitleHandle } from "./handles/CreateTitleHandle.js";
import { callFunctions } from "./handles/FunctionCallHandle.js";



export class Runner {

    /**
     * 模型
     */
    private model: IModel;
    /**
     * 状态
     */
    private state: WorkflowState = WorkflowState.Running;
    /**
     * 消息中间件
     */
    public messageMiddleware: IMessageOrientedMiddleware;
    /**
     *  命令消息处理器
     */
    public commandMessageHandle : IHandleCommandMessage;
    /**
     * 配置
     */
    public config: IPowerClawConfig;

    /**
     * 工作流上下文管理器
     */
    public workflowContextManager: IWorkflowPromptContextManager;
    /**
     * 系统记忆系统
     */
    public agentMemorySystem : IAgentMemorySystem;
    /**
     * 日志
     */
    public logger: ILogger;


    constructor(public context: IUserWorkflowSessionContext) {
        this.model = standaloneService.get<IModel>(modelId);
        this.messageMiddleware = standaloneService.get<IMessageOrientedMiddleware>(messageMiddlewareId);
        this.logger = standaloneService.get<ILogger>(loggerId);
        this.commandMessageHandle = standaloneService.get<IHandleCommandMessage>(commandMessageHandleId);
        this.config = standaloneService.get<IPowerClawConfig>(powerClawConfigId);
        this.workflowContextManager = standaloneService.get<IWorkflowPromptContextManager>(workflowPromptContextManagerId);
        this.agentMemorySystem = standaloneService.get<IAgentMemorySystem>(agentMemorySystemId);

        this.logger?.debug(`[Runner] ${this.context === undefined ? "无" : "有"} 初始化`);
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


    public async run(stacks: IWorkflowStack[], session: MessageSession, agentName: string) : Promise<void> {
        try{
            this.state = WorkflowState.Running;

            let current : IWorkflowStack | undefined = stacks[stacks.length - 1];
            // 获取入口智能体上下文
            let agentContext = await this.context!.loadAgentContext(current ? current.message.agent : agentName);

            // 处理命令消息
            if(await handleCommandMessage(this, session.newMessage, agentContext)){
                // 命令消息处理成功，结束会话
                return;
            }

            // 如果执行堆栈为空，则创建初始堆栈
            if(stacks.length == 0) {
                // 添加运行用户堆栈和消息
                pushToWorkflowStackMessage<WorkflowAction.runUser>(stacks, WorkflowAction.runUser, {
                    message: session.newMessage!,
                    agent: agentName!,
                    fromStackIndex: 0
                });
                const newUserMessage = new UserMessage(session.newMessage!, agentContext.agent!.name, session.documents);
                agentContext.appendMessage(newUserMessage);
                // 发送用户消息到消息通道
                await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.UserMessage>(this.context?.sessionId, ChannelMessageType.UserMessage, newUserMessage);
            } else if(current && current.action === WorkflowAction.runAskUser) {
                await this.handleStackForFunctionCall(stacks[stacks.length - 1], this.context!, session.newMessage);
                await agentContext.appendMessage(new UserAnswer(session.newMessage));
                await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.UserAnswer>(this.context?.sessionId, ChannelMessageType.UserAnswer, {
                    agentName: agentContext.agent!.name,
                    userAnswer: session.newMessage,
                });
            }

            // 启动或恢复消息池
            await this.messageMiddleware?.startSession(this.context.sessionId!);

            // 尝试创建新的标题
            this.logger?.debug(`[MessageEngineContext] title : ${this.context?.title}, newMessage: ${session.newMessage}`);
            if(this.context!.title === undefined) {
                this.logger?.debug(`[MessageEngineContext] 尝试创建新的标题`);
                if(session.newMessage) {
                    this.context!.title = await createTitleHandle(this, session, agentContext);
                }
            }

            // 执行总体循环
            while (this.state === WorkflowState.Running
                && stacks.length > 0) {
                let current = stacks[stacks.length - 1];
                agentContext = await this.context!.loadAgentContext(current?.message.agent);    
                if(!agentContext) {
                    throw new Error(`智能体 ${current?.message.agent} 不存在`);
                }
                current = stacks[stacks.length - 1];
                // 运行智能体
                await this.runAgent(stacks, current!, agentContext);
                current = stacks[stacks.length - 1];
                // 如果需要询问用户则先退出
                if(current && current.action === WorkflowAction.runAskUser) {
                    // 处理用户询问消息
                    await this.handleAskForUserMessage(current.message as WorkflowActionRunAskUserMessage, agentContext);
                    break;
                }
            }

        } finally {
            // 发送执行结束
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.Done>(this.context?.sessionId, ChannelMessageType.Done, {
                sessionId: this.context?.sessionId,
            });
            this.messageMiddleware?.clearSessionMessages(this.context.sessionId!);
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
     * @param stacks 当前工作流堆栈数组 
     * @param stack 执行堆栈
     * @param agentContext 智能体上下文
     * @param userMessage 用户消息
     */
    public async runAgent(stacks : IWorkflowStack[], stack : IWorkflowStack, agentContext : IAgentBuildMessageContext) : Promise<string> {
        let agentAnswerMessage : string = '';
        try {
            agentContext.currentRunStackIndex = stack.index;
            // 获取模型
            // 如果不是单纯的回复消息, 并且不是工具调用的回复 (stack.isStart === false 是保证相同的堆栈消息再次进入的时候，只处理一次)
            if((stack.action === WorkflowAction.runUser || stack.action === WorkflowAction.runAgent) && !stack.isStart) {
                const workflowMessage = stack.message as any;
                const newUserMessage = workflowMessage.message as string;

                if(stack.action === WorkflowAction.runAgent) {
                    const askAgentMessage = new AskAgentMessage(newUserMessage!, workflowMessage.fromAgent, workflowMessage.agent);
                    agentContext.appendMessage(askAgentMessage);
                    // 发送智能体间消息到消息通道
                    await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AskAgentMessage>(this.context?.sessionId, ChannelMessageType.AskAgentMessage, {
                        message: askAgentMessage,
                    });
                } 
            }

            let loopCount = 0;
            while (this.state !== WorkflowState.Terminated) {
                loopCount++;
                this.logger?.debug(`[MessageEngineContext] 开始第 ${loopCount} 次对话循环`);

                const assistant = await this.model.chat(agentContext);
                this.logger.debug(`[runAgent] 智能体 回复消息 : `, assistant.content);
                agentContext.appendMessage(assistant);
                // 判断是否还有工具调用
                const hasToolCalls = await callFunctions(stacks, this, agentContext, assistant);
                // 发送工具调用完成消息到消息通道
                this.messageMiddleware?.sendMessageEvent<ChannelMessageType.OnceDone>(this.context?.sessionId, ChannelMessageType.OnceDone, {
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
            this.logger.debug(`[runAgent] 智能体 消息数量 : ${agentContext.messages.length}, 最后的消息 : `, agentContext.messages[agentContext.messages.length - 1]);
            agentAnswerMessage = agentContext.messages[agentContext.messages.length - 1].content;
        } catch (error) {
            this.logger?.error(`[runAgent] 处理用户消息时出错: `, error);
            const errorMessage = error instanceof Error ? error.message : JSON.stringify(error);
            // 收集错误信息
            agentContext.appendErrorMessage(`处理用户消息时出错: ${errorMessage}`);
            // 发送错误消息到消息通道
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.Error>(this.context?.sessionId, ChannelMessageType.Error, {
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
            this.context?.sessionId,
            ChannelMessageType.AskUserMessage,
            ask
        );
    }
}

