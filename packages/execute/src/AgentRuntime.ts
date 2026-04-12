import 'reflect-metadata';
import {
    agentManagerId,
    AssistantMessage,
    BaseMessage,
    CommandMessage,
    contextAutoCompactId,
    IAgent,
    IAgentBuildMessageContext,
    IAgentManager,
    IContextAutoCompact,
    ILogger,
    IMessageChannel,
    IAgentRuntime,
    IModel,
    IWorkflowPromptContext,
    IWorkflowPromptContextManager,
    loggerId,
    MessageSession,
    modelId,
    PowerClawConfig,
    powerClawConfigId,
    ToolResultMessage,
    UserMessage,
    workflowPromptContextManagerId,
    IHandleCommandMessage,
    commandMessageHandleId
} from "@xyxandwxx/common";
import { autoWired, standaloneService } from "@xyxandwxx/autofac";
import path from "node:path";
import { truncateText, truncateValue } from './utils/textUtils.js';

export class AgentRuntime implements IAgentRuntime {
    /**
     * 配置
     */
    @autoWired(powerClawConfigId)
    private config : PowerClawConfig | undefined;
    /**
     * 工作流上下文管理器
     */
    @autoWired(workflowPromptContextManagerId)
    private workflowContextManager : IWorkflowPromptContextManager | undefined;

    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    private logger : ILogger | undefined;

    /**
     * 上下文自动压缩器
     */
    @autoWired(contextAutoCompactId)
    private contextAutoCompact: IContextAutoCompact | undefined;

    /**
     * 命令消息处理函数
     */
    @autoWired(commandMessageHandleId)
    private commandMessageHandle : IHandleCommandMessage | undefined;

    /**
     * 运行消息引擎
     * @param session 会话上下文
     * @param messageChannel 消息通道
     * @returns 消息引擎运行结果
     */
    async run(session : MessageSession, messageChannel : IMessageChannel) : Promise<void> {
        this.logger?.debug(`[MessageEngineContext] 开始运行消息引擎，sessionId: ${session.sessionId}, from: ${session.from}`);

        // 获取工作流上下文管理器
        const workflowContext : IWorkflowPromptContext = await this.workflowContextManager!.createContext(session, messageChannel);

        // 注册终止回调 - 设置 workflowContext 的终止标志
        messageChannel.registerOnTerminateSession(() => {
            this.logger?.info(`[MessageEngineContext] 收到终止会话信号`);
            workflowContext.terminated = true;
        });

        const agentContext = await workflowContext.loadAgentContext(session.agentName);

        this.logger?.debug(`[MessageEngineContext, ${agentContext.agent?.name}] channel -> ${agentContext.messageChannel === undefined}`);
        // 处理命令消息
        if(!await this.handleCommandMessage(session.newMessage, agentContext)){
            // 执行智能体循环
            await this.runAgent(agentContext, session.newMessage);
        }

        // 如果会话被终止，发送终止通知
        if (workflowContext.terminated) {
            await messageChannel.assistantMessage('\n\n> ⚠️ **对话已被用户终止**', agentContext.agent!);
        }

        // 保存上下文
        this.logger?.debug(`[MessageEngineContext] 开始保存工作流上下文`);
        await this.workflowContextManager?.saveContext(workflowContext);
        this.logger?.debug(`[MessageEngineContext] 工作流上下文保存完成，消息引擎运行结束`);
        // 发送完成消息
        await messageChannel.done();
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
            this.logger?.error(`[MessageEngineContext] 处理用户消息时出错: ${error}`);
            // 发送错误消息到消息通道
            await agentContext.messageChannel?.assistantMessage(`处理用户消息时出错: ${JSON.stringify(error)}`, agentContext.agent!);
            return true;
        }
    }

    /**
     * 检查并压缩上下文
     * 委托给 contextAutoCompact 处理所有逻辑，包括判断是否压缩和执行压缩
     * @param agentContext 智能体上下文
     */
    private async checkAndCompactContext(agentContext: IAgentBuildMessageContext): Promise<void> {
        if (!this.contextAutoCompact) {
            return;
        }

        try {
            // 调用自动压缩，内部自行判断是否压缩以及执行压缩
            const result = await this.contextAutoCompact.autoCompact(agentContext);

            if (result.compacted) {
                this.logger?.debug(`[MessageEngineContext] 上下文压缩完成，压缩前: ${result.beforeTokens} tokens, 压缩后: ${result.afterTokens} tokens`);

                // 发送提示消息到消息通道
                await agentContext.messageChannel?.assistantMessage(
                    `\n\n> 📝 **上下文已自动压缩**\n> 原消息: ${result.beforeTokens} tokens → 压缩后: ${result.afterTokens} tokens\n> 策略: ${result.strategy || 'summarize'}\n`,
                    agentContext.agent!
                );
            } else {
                this.logger?.debug(`[MessageEngineContext] 上下文未压缩，原因: ${result.reason}`);
            }
        } catch (error) {
            this.logger?.error(`[MessageEngineContext] 上下文压缩失败: ${error}`);
            // 压缩失败不阻断主流程
        }
    }

    public async runAgent(
        agentContext: IAgentBuildMessageContext,
        userMessage: string,
        fromAgent? : IAgent
    ): Promise<BaseMessage> {
        try {
            // 获取模型
            const model : IModel = standaloneService.get(modelId);
            this.logger?.debug(`[MessageEngineContext] 添加用户消息: ${userMessage}`);

            const from = fromAgent ? 'agent' : 'user';
            agentContext.appendMessage(new UserMessage(userMessage, undefined, from, fromAgent?.name));

            // 发送用户消息到消息通道
            await agentContext.messageChannel?.userMessage(from, userMessage, agentContext.agent!, fromAgent);

            let loopCount = 0;
            while (true) {
                // 检查是否被终止（从 workflowContext 获取标志）
                if (agentContext.workflowPromptContext?.terminated) {
                    this.logger?.info(`[MessageEngineContext] 对话循环被用户终止`);
                    break;
                }

                loopCount++;
                this.logger?.debug(`[MessageEngineContext] 开始第 ${loopCount} 次对话循环`);

                // 在执行模型预测前检查并压缩上下文
                await this.checkAndCompactContext(agentContext);

                // 调用模型进行单次对话
                const assistant = await model.chat(agentContext);
                agentContext.appendMessage(assistant);
                // this.logger?.debug(`[MessageEngineContext] API调用完成，助手响应长度: ${assistant.content?.length || 0}`);

                // 处理工具调用
                // this.logger?.debug(`[MessageEngineContext] 检查是否有工具调用，工具数量: ${assistant.toolCalls?.length || 0}`);
                const hasToolCalls = await this.callFunctions(agentContext, assistant);
                agentContext.messageChannel?.onceDone(agentContext.agent!);
                if (!hasToolCalls) {
                    // this.logger?.debug(`[MessageEngineContext] 没有工具调用，退出对话循环`);
                    break;
                }
            }

            return agentContext.messages[agentContext.messages.length - 1];
        } catch (error) {
            this.logger?.error(`[runAgent] 处理用户消息时出错: `, error);
            const errorMessage = error instanceof Error ? error.message : JSON.stringify(error);
            // 收集错误信息
            agentContext.appendErrorMessage(`处理用户消息时出错: ${errorMessage}`);
            // 发送错误消息到消息通道
            await agentContext.messageChannel?.assistantMessage(`处理用户消息时出错: ${JSON.stringify(error)}`, agentContext.agent!);
            return new AssistantMessage(`处理用户消息时出错: ${JSON.stringify(error)}`);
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
            // 获取配置的字符截断阈值
            const maxChars = this.config?.chatSettings?.toolCallEventMaxChars ?? 500;

            this.logger?.debug(`[MessageEngineContext] 开始执行工具调用，工具数量: ${assistant.toolCalls.length}`);

            for (let i = 0; i < assistant.toolCalls.length; i++) {
                // 检查是否被终止（从 workflowContext 获取标志）
                if (agentContext.workflowPromptContext?.terminated) {
                    this.logger?.info(`[MessageEngineContext] 对话循环被用户终止`);
                    break;
                }

                const toolCall = assistant.toolCalls[i];
                try {
                    // 解析工具参数
                    const args = JSON.parse(toolCall.arguments);
                    const argsMap = new Map<string, any>();
                    for (const [key, value] of Object.entries(args)) {
                        argsMap.set(key, value);
                    }

                    // 推送"调用前"事件
                    try {
                        const argsText = truncateValue(args, maxChars);
                        await agentContext.messageChannel?.toolCallBefore(
                            agentContext.agent!,
                            toolCall.name,
                            argsText
                        );
                    } catch (error) {
                        this.logger?.debug(`[MessageEngineContext] Failed to send toolCallBefore event: ${error}`);
                    }

                    // 调用工具
                    this.logger?.debug(`[MessageEngineContext] 开始调用工具: ${toolCall.name}`);
                    const toolResult = await agentContext.callTool(toolCall.name, argsMap);
                    agentContext.toolUsage?.addSuccess(toolCall.name);
                    this.logger?.debug(`[MessageEngineContext] 工具调用成功，结果: `, toolResult.substring(0, Math.min(toolResult.length, 100)));

                    // 推送"成功"事件
                    try {
                        const resultText = truncateText(toolResult, maxChars);
                        await agentContext.messageChannel?.toolCallSuccess(
                            agentContext.agent!,
                            toolCall.name,
                            resultText
                        );
                    } catch (error) {
                        this.logger?.debug(`[MessageEngineContext] Failed to send toolCallSuccess event: ${error}`);
                    }

                    // 创建工具结果消息
                    const toolMessage = new ToolResultMessage(toolCall.id, toolResult);
                    agentContext.appendMessage(toolMessage);
                } catch (error : any) {
                    agentContext.toolUsage?.addFail(toolCall.name);
                    const errorMessage = error instanceof Error ? error.message : JSON.stringify(error);
                    this.logger?.error(`[MessageEngineContext] 工具 ${toolCall.name} 执行失败: ${errorMessage}`);

                    // 推送"失败"事件
                    try {
                        const errorText = truncateText(errorMessage, maxChars);
                        await agentContext.messageChannel?.toolCallFailed(
                            agentContext.agent!,
                            toolCall.name,
                            errorText
                        );
                    } catch (err) {
                        this.logger?.debug(`[MessageEngineContext] Failed to send toolCallFailed event: ${err}`);
                    }

                    // 创建错误消息
                    const toolMessage = new ToolResultMessage(toolCall.id, "Error: " + errorMessage);
                    agentContext.appendMessage(toolMessage);

                    // 收集错误信息
                    agentContext.appendErrorMessage(`工具 ${toolCall.name} 执行失败: ${errorMessage}`);
                }
            }
            return true;
        }
        return false;
    }

}
