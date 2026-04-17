import { autoWired, standaloneService } from "@xyxandwxx/autofac";
import { agentMemorySystemId, AskAgentMessage, AskForUserInputTerminate, AskUserMessage, AssistantMessage, BaseMessage, CallFunction, ChannelMessageType, commandMessageHandleId, ErrorMessage, IAgentBuildMessageContext, IAgentMemorySystem, IHandleCommandMessage, ILogger, IMessageOrientedMiddleware, IModel, ISessionRuntime, IWorkflowPromptContext, IWorkflowPromptContextManager, IWorkflowStack, loggerId, messageMiddlewareId, modelId, PowerClawConfig, powerClawConfigId, ToolResultMessage, truncateText, truncateValue, UserMessage, workflowPromptContextManagerId, WorkflowState } from "@xyxandwxx/common";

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
    public context?: IWorkflowPromptContext;
    /**
     * 配置
     */
    @autoWired(powerClawConfigId)
    private config : PowerClawConfig | undefined;

    /**
     * 消息中间件
     */
    @autoWired(messageMiddlewareId)
    public messageMiddleware: IMessageOrientedMiddleware | undefined;
    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    public logger?: ILogger;

    /**
     * 工作流上下文管理器
     */
    @autoWired(workflowPromptContextManagerId)
    public workflowContextManager?: IWorkflowPromptContextManager;
    
   /**
    * 命令消息处理函数
    */
    @autoWired(commandMessageHandleId)
    private commandMessageHandle? : IHandleCommandMessage;
    /**
     * 智能体记忆系统
     */
    @autoWired(agentMemorySystemId)
    private agentMemorySystem? : IAgentMemorySystem;
    /**
     * 获取会话状态
     */
    private state: WorkflowState = WorkflowState.Terminated;
    /**
     * 获取会话状态
     */
    getState(): WorkflowState {
        return this.state;
    }


    public async run() : Promise<void> {
        try{
            const session = this.context!.session!;
            this.logger?.debug(`[MessageEngineContext] 开始运行消息引擎，sessionId: ${session.sessionId}, from: ${session.from}`);

            // 获取工作流上下文管理器
            const workflowContext : IWorkflowPromptContext = await this.workflowContextManager!.createContext(session);
            this.state = WorkflowState.Running;
            
            // 检查是否指定了智能体名称
            if(!session.agentName) {
                this.logger?.error(`[MessageEngineContext] 会话 ${session.sessionId} 没有指定智能体名称`);
                throw new Error(`会话 ${session.sessionId} 没有指定智能体名称`);
            }

            // 获取入口智能体上下文
            const agentContext = await workflowContext.loadAgentContext(session.agentName);

            // 处理命令消息
            if(await this.handleCommandMessage(session.newMessage, agentContext)){
                // 命令消息处理成功，结束会话
                return;
            }

            let userMessage : string = this.context!.session!.newMessage;
            // 如果执行堆栈为空，则创建初始堆栈
            if(this.context!.stack!.length == 0) {
                this.context!.stack.push({
                    agent: session.agentName,
                    newMessage: userMessage,
                });
            } 
            // 如果需要用户回复或堆栈不为空，则继续执行
            else if(this.context!.askUserData || this.context!.stack!.length > 0) {
                const current = this.context!.peekAgentStack();
                current!.newMessage = userMessage;
                // 重置
                this.context!.askUserData = undefined;
            }
            // 执行总体循环
            while (this.state === WorkflowState.Running
                && this.context!.stack.length > 0 
                && !this.context!.askUserData) {
                const current = this.context!.peekAgentStack();
                const agentContext = await this.context!.loadAgentContext(current?.agent);    
                if(!agentContext) {
                    throw new Error(`智能体 ${current?.agent} 不存在`);
                }
                // 运行智能体
                await this.runAgent(current!, agentContext);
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
     * 运行智能体
     * @param stack 执行堆栈
     * @param agentContext 智能体上下文
     * @param userMessage 用户消息
     */
    public async runAgent(stack : IWorkflowStack, agentContext : IAgentBuildMessageContext) : Promise<string> {
        const from = this.context!.askUserData ? 'user' : stack.fromAgent ? 'agent' : 'user';
        // 是否是用户回复的消息
        const isUserAnswer = this.context!.askUserData !== undefined;
        let agentAnswerMessage : string = '';
        // this.logger?.debug(`[MessageEngineContext] 运行智能体 ${agentContext.agent?.name}，消息来源: ${from}，是否用户回复: ${isUserAnswer}, 消息内容: ${stack.newMessage}`);
        try {
            // 获取模型
            const model : IModel = standaloneService.get(modelId);
            // 如果不是单纯的回复消息, 并且不是工具调用的回复
            if(!isUserAnswer && !stack.functionCallId) {
                const newUserMessage = stack.newMessage;
                // this.logger?.debug(`[MessageEngineContext] 添加用户消息: ${newUserMessage}`);

                if(stack.fromAgent) {
                    const askAgentMessage = new AskAgentMessage(newUserMessage!, stack.fromAgent, agentContext.agent!.name);
                    agentContext.appendMessage(askAgentMessage);
                    // 发送智能体间消息到消息通道
                    await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AskAgentMessage>(this.sessionId!, ChannelMessageType.AskAgentMessage, {
                        message: askAgentMessage,
                    });
                } else {
                    const userMessage = new UserMessage(newUserMessage!);
                    agentContext.appendMessage(userMessage);
                    // 发送用户消息到消息通道
                    await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.UserMessage>(this.sessionId!, ChannelMessageType.UserMessage, {
                        message: userMessage,
                        agent : agentContext.agent!,
                        from: 'user',
                    });
                }
            } else {
                const functionCallId = this.context!.askUserData?.functionCallId || stack.functionCallId;
                const toolMessage = this.context!.askUserData?.askMessage || stack.newMessage;
                const tooCallResultMessage = await agentContext.findToolResultMessage(functionCallId!);
                if(!tooCallResultMessage) {
                    throw new Error(`未找到之前智能体 : ${agentContext.agent?.name} 的工具调用结果消息, callId : ${functionCallId}`);
                }
                // this.logger?.debug(`[MessageEngineContext] 找到工具调用结果消息工具名称 : ${tooCallResultMessage.callId}, 消息内容: ${toolMessage}`);
                tooCallResultMessage.content = toolMessage!;
            }

            let loopCount = 0;
            while (this.state !== WorkflowState.Terminated) {
                loopCount++;
                this.logger?.debug(`[MessageEngineContext] 开始第 ${loopCount} 次对话循环`);

                // 调用模型进行单次对话
                const assistant = await model.chat(agentContext);
                agentContext.appendMessage(assistant);
                // 判断是否还有工具调用
                const hasToolCalls = await this.callFunctions(agentContext, stack, assistant);
                // 发送工具调用完成消息到消息通道
                this.messageMiddleware?.sendMessageEvent<ChannelMessageType.OnceDone>(this.sessionId!, ChannelMessageType.OnceDone, {
                    agent: agentContext.agent!,
                })
                // 自动整理智能体单次会话中的消息后记忆上下文
                await this.agentMemorySystem!.autoAgentMemoryAfterMessage(agentContext);
                // 如果没有工具调用，结束对话循环 // 如果有询问用户数据，则需要保留当前堆栈进行回退
                if (!hasToolCalls || this.context!.askUserData || this.isSwitchToOtherAgent(stack, agentContext.workflowPromptContext!)) {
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
                agent: agentContext.agent!,
            });
            
            // 如果来自智能体调用，则表明是工具调用需要抛出异常
            if(from === 'agent') {
                throw error;
            }
            agentAnswerMessage = `处理用户消息时出错: ${JSON.stringify(error)}`;
        } 

        // 如果不是有用户数据，也不是因为切换到其他智能体，则退出当前堆栈
        // fake 智能体不能使用 runAgent 的工具，所以不能产生堆栈
        if(!agentContext.agent?.isFake && 
            !this.context!.askUserData && 
            !this.isSwitchToOtherAgent(stack, agentContext.workflowPromptContext!)) {
            // 退出当前智能体的执行堆栈
            const popOut = agentContext.workflowPromptContext!.popAgentStack();
            this.logger?.debug(`[MessageEngineContext] 退出智能体 ${popOut?.agent} 的执行堆栈`);
            const upStack = agentContext.workflowPromptContext!.peekAgentStack();
            this.logger?.debug(`[MessageEngineContext] 当前智能体 ${agentContext.agent?.name} 的上层智能体堆栈信息: ${upStack ? upStack.agent : '无'}`);
            if(upStack) {
                upStack.newMessage = agentAnswerMessage;
                this.logger?.debug(`[MessageEngineContext] 将智能体 ${agentContext.agent?.name} 的回复消息设置到上层智能体 ${upStack.agent} 的堆栈中，消息内容: ${agentAnswerMessage}`);
            }
        }
        return agentAnswerMessage;
    }

    /**
     * 判断是否切换到其他智能体
     * @param current 当前堆栈
     * @param context 工作流上下文
     * @returns 是否切换到其他智能体
     */
    private isSwitchToOtherAgent(current : IWorkflowStack, context : IWorkflowPromptContext) {
        const topStack = context.peekAgentStack();
        if(topStack && topStack.agent !== current.agent) {
            return true;
        }
        if(!topStack) {
            throw new Error(`当前智能体执行堆栈为空， 并且当前正在执行的堆栈信息为 : ${current.agent || '未知智能体'}`);
        } else {
            return false;
        }
    }

    /**
     * 终止会话
     */
    public async terminate() : Promise<void> {
        this.state = WorkflowState.Terminated;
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
                agent: agentContext.agent!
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
        stack: IWorkflowStack,
        assistant: AssistantMessage
    ): Promise<boolean> {
        if(assistant.toolCalls && assistant.toolCalls.length > 0) {
            this.logger?.debug(`[MessageEngineContext] 开始执行工具调用，工具数量: ${assistant.toolCalls.length}`);
            // 并行调用工具函数
            await Promise.all(assistant.toolCalls.map(toolCall => this.callFunction(agentContext, stack, toolCall)));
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
        stack: IWorkflowStack,
        toolCall: CallFunction
    ) {
        try {
            // 解析工具参数
            const args = JSON.parse(toolCall.arguments) as Record<string, any>;
            // 推送"调用前"事件
            try {
                const argsText = truncateValue(args, this.config!.chatSettings!.toolCallEventMaxChars);
                // 推送"调用前"事件
                await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.ToolCallBefore>(
                    this.sessionId!,
                    ChannelMessageType.ToolCallBefore,
                    {
                        toolName: toolCall.name,
                        agent: agentContext.agent!,
                        args: argsText
                    }
                );
            } catch (error) {
                this.logger?.debug(`[MessageEngineContext] Failed to send toolCallBefore event: ${error}`);
            }

            // 调用工具
            this.logger?.debug(`[MessageEngineContext] 开始调用工具: ${toolCall.name}`);
            const toolResult = await agentContext.callTool(toolCall.name, toolCall.id, args);
            agentContext.toolUsage?.addSuccess(toolCall.name);
            this.logger?.debug(`[MessageEngineContext] 工具调用成功，结果: `, toolResult.substring(0, Math.min(toolResult.length, 100)));

            // 推送"成功"事件
            try {
                const resultText = truncateText(toolResult, this.config!.chatSettings!.toolCallEventMaxChars);
                // 推送"成功"事件
                await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.ToolCallSuccess>(
                    this.sessionId!,
                    ChannelMessageType.ToolCallSuccess,
                    {
                        toolName: toolCall.name,
                        agent: agentContext.agent!,
                        result: resultText,
                    }
                );
            } catch (error) {
                this.logger?.debug(`[MessageEngineContext] Failed to send toolCallSuccess event: ${error}`);
            }

            // 创建工具结果消息
            const toolMessage = new ToolResultMessage(toolCall.id, toolResult, true);
            agentContext.appendMessage(toolMessage);
        } catch (error : any) {
            // 处理时询问用户的异常
            if(error instanceof AskForUserInputTerminate) {
                await this.handleAskForUserMessage(error as AskForUserInputTerminate, agentContext, stack, toolCall);
                return;
            }

            agentContext.toolUsage?.addFail(toolCall.name);
            const errorMessage = error instanceof Error ? error.message : JSON.stringify(error);
            this.logger?.error(`[MessageEngineContext] 工具 ${toolCall.name} 执行失败: ${errorMessage}`);

            // 推送"失败"事件
            try {
                const errorText = truncateText(errorMessage, this.config!.chatSettings!.toolCallEventMaxChars);
                // 推送"失败"事件
                await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.ToolCallFailed>(
                    this.sessionId!,
                    ChannelMessageType.ToolCallFailed,
                    {
                        toolName: toolCall.name,
                        agent: agentContext.agent!,
                        error: errorText,
                    }
                );
            } catch (err) {
                this.logger?.debug(`[MessageEngineContext] Failed to send toolCallFailed event: ${err}`);
            }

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
    private async handleAskForUserMessage(ask : AskForUserInputTerminate, agentContext : IAgentBuildMessageContext
        , stack : IWorkflowStack, toolCall : CallFunction
    ) {
        const toolMessage = new ToolResultMessage(toolCall.id, '', true);
        agentContext.appendMessage(toolMessage);
        agentContext.appendMessage(new AskUserMessage(ask.askMessage, agentContext.agent!.name));
        // 推送"成功"事件
        await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.ToolCallSuccess>(
            this.sessionId!,
            ChannelMessageType.ToolCallSuccess,
            {
                toolName: toolCall.name,
                agent: agentContext.agent!,
                result: ask.askMessage,
            }
        );
        await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AskUserMessage>(
            this.sessionId!,
            ChannelMessageType.AskUserMessage,
            {
                message: ask.askMessage,
                agent: agentContext.agent!,
            }
        );
    }
}