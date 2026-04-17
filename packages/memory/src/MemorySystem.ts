import { AssistantMessage, ChannelMessageEvent, ChannelMessageType, IMessageOrientedMiddleware, messageMiddlewareId } from '@xyxandwxx/common';
import { autoWired } from '@xyxandwxx/autofac';
import { contextAutoCompactId, IAgentBuildMessageContext, IAgentMemorySystem, IContextAutoCompact, ILogger, loggerId } from '@xyxandwxx/common';

export class MemorySystem implements IAgentMemorySystem {
    
    /**
     * 代理内存提示
     */
    public agentMemoryPrompt?: string;

       /**
     * 上下文自动压缩器
     */
    @autoWired(contextAutoCompactId)
    private contextAutoCompact: IContextAutoCompact | undefined;
    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    private logger: ILogger | undefined;

    /**
     * 消息中间件
     */
    @autoWired(messageMiddlewareId)
    private messageMiddleware? : IMessageOrientedMiddleware;

    /**
     * 自动压缩上下文
     * @param agentContext 智能体上下文
     */
    public async autoAgentMemoryAfterMessage(agentContext: IAgentBuildMessageContext): Promise<void> {
        await this.checkAndCompactContext(agentContext);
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
                await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AssistantMessage>(
                    agentContext.workflowPromptContext!.session!.sessionId,
                    ChannelMessageType.AssistantMessage,
                    {
                        message: `\n\n> 📝 **上下文已自动压缩**\n> 原消息: ${result.beforeTokens} tokens → 压缩后: ${result.afterTokens} tokens\n> 策略: ${result.strategy || 'summarize'}\n`,
                        agentName: agentContext.agent!.name
                    }
                );
            } else {
                this.logger?.debug(`[MessageEngineContext] 上下文未压缩，原因: ${result.reason}`);
            }
        } catch (error) {
            this.logger?.error(`[MessageEngineContext] 上下文压缩失败: ${error}`);
            // 压缩失败不阻断主流程
        }
    }
}

