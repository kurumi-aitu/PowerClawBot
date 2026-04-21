import { AssistantMessage, BaseMessage, CallFunction, ChannelMessageType, IAgentBuildMessageContext, ILogger, IMessageOrientedMiddleware, MessageRole, ToolResultMessage, UseModelContext } from "@xyxandwxx/common";

/**
 * 错误处理结果状态
 */
export enum ErrorHandleStatus {
    /**
     * 错误未处理，抛出异常
     */
    Unhandled = "unhandled",
    /**
     * 错误已处理，需要重试
     */
    Retry = "retry",
    /**
     * 错误已处理，但不应重试（已发送错误消息给用户）
     */
    HandledNoRetry = "handled_no_retry"
}

/**
 * 错误处理结果
 */
export interface ErrorHandleResult {
    /**
     * 处理状态
     */
    status: ErrorHandleStatus;
    /**
     * 错误信息（当 status 为 Unhandled 时使用）
     */
    error?: string;
}

/**
 * 错误处理状态（记录之前的处理情况）
 */
export interface ErrorHandleState {
    /**
     * 工具调用匹配错误是否已经重试过
     */
    toolCallMismatchRetried: boolean;
}

/**
 * 模型错误处理器
 * 统一处理各种模型调用错误
 */
export class ModelErrorHandler {
    constructor(
        private logger?: ILogger,
        private messageMiddleware?: IMessageOrientedMiddleware
    ) {}

    /**
     * 处理模型调用错误
     * @param error 错误对象
     * @param messages 消息列表
     * @param handleState 错误处理状态
     * @param context 智能体构建消息上下文
     * @returns 错误处理结果
     */
    async handleError(
        error: Error | string,
        messages: BaseMessage[],
        handleState: ErrorHandleState,
        context: IAgentBuildMessageContext
    ): Promise<ErrorHandleResult> {
        const errorMessage = typeof error === 'string' ? error : error.message;

        // 检测是否是工具调用匹配错误
        if (this.isToolCallMismatchError(errorMessage) && !handleState.toolCallMismatchRetried) {
            const res = await this.handleToolCallMismatchError(messages);
            handleState.toolCallMismatchRetried = true;
            return res;
        }

        // 其他未处理的错误
        return {
            status: ErrorHandleStatus.Unhandled,
            error: errorMessage
        };
    }

    /**
     * 检测是否是工具调用匹配错误
     * @param errorMessage 错误信息
     * @returns 是否是工具调用匹配错误
     */
    private isToolCallMismatchError(errorMessage: string): boolean {
        // 匹配多种可能的错误格式
        const patterns = [
            /messages with role ['"]tool['"] must be a response to a preceding message with ['"]tool_calls['"]/i,
            /messages with role "tool" must be a response to a preceeding message with "tool_calls"/i,
            /400.*tool.*tool_calls/i,
        ];

        return patterns.some(pattern => pattern.test(errorMessage));
    }

    /**
     * 处理工具调用匹配错误
     * @param messages 消息列表
     * @param handleState 错误处理状态
     * @param context 智能体构建消息上下文
     * @returns 错误处理结果
     */
    private async handleToolCallMismatchError(
        messages: BaseMessage[],
    ): Promise<ErrorHandleResult> {
        this.logger?.warn(`[ModelErrorHandler] 检测到工具调用匹配错误`);

        // 尝试清理未匹配的工具调用
        const cleaned = this.cleanUnmatchedToolCalls(messages);

        if (cleaned) {
            this.logger?.info(`[ModelErrorHandler] 已清理未匹配的工具调用，建议重试`);
            return {
                status: ErrorHandleStatus.Retry
            };
        } else {
            this.logger?.warn(`[ModelErrorHandler] 未找到可清理的未匹配工具调用`);
            return {
                status: ErrorHandleStatus.Unhandled,
                error: "未找到可清理的未匹配工具调用"
            };
        }
    }

    /**
     * 清理未匹配的工具调用
     * 从最近的 AssistantMessage 中删除没有对应 ToolResultMessage 的 toolCalls
     * @param messages 消息列表
     * @returns 是否进行了清理
     */
    private cleanUnmatchedToolCalls(messages: BaseMessage[]): boolean {
        this.logger?.debug(`[ModelErrorHandler] 开始检测并清理未匹配的工具调用`);

        // 找到最后一个 AssistantMessage
        let lastAssistantMessageIndex = -1;
        for (let i = messages.length - 1; i >= 0; i--) {
            if (messages[i].role === MessageRole.Assistant) {
                lastAssistantMessageIndex = i;
                break;
            }
        }

        if (lastAssistantMessageIndex === -1) {
            this.logger?.debug(`[ModelErrorHandler] 未找到 AssistantMessage`);
            return false;
        }

        const assistantMessage = messages[lastAssistantMessageIndex] as AssistantMessage;
        if (!assistantMessage.toolCalls || assistantMessage.toolCalls.length === 0) {
            this.logger?.debug(`[ModelErrorHandler] AssistantMessage 没有 toolCalls`);
            return false;
        }

        this.logger?.debug(`[ModelErrorHandler] 找到 AssistantMessage，位于索引 ${lastAssistantMessageIndex}，包含 ${assistantMessage.toolCalls.length} 个工具调用`);

        // 收集从该 AssistantMessage 之后的所有 ToolResultMessage 的 callId
        const toolResultCallIds = new Set<string>();
        for (let i = lastAssistantMessageIndex + 1; i < messages.length; i++) {
            if (messages[i].role === MessageRole.ToolResult) {
                const toolResult = messages[i] as ToolResultMessage;
                toolResultCallIds.add(toolResult.callId);
            }
        }

        this.logger?.debug(`[ModelErrorHandler] 找到 ${toolResultCallIds.size} 个 ToolResultMessage: [${Array.from(toolResultCallIds).join(', ')}]`);

        // 找出未匹配的 toolCalls
        const originalToolCalls = [...assistantMessage.toolCalls];
        const unmatchedToolCalls: CallFunction[] = [];
        const matchedToolCalls: CallFunction[] = [];

        for (const toolCall of originalToolCalls) {
            if (!toolResultCallIds.has(toolCall.id)) {
                unmatchedToolCalls.push(toolCall);
            } else {
                matchedToolCalls.push(toolCall);
            }
        }

        if (unmatchedToolCalls.length === 0) {
            this.logger?.debug(`[ModelErrorHandler] 所有工具调用都已匹配，无需清理`);
            return false;
        }

        // 记录被删除的工具调用
        this.logger?.warn(`[ModelErrorHandler] 发现 ${unmatchedToolCalls.length} 个未匹配的工具调用，将被删除:`);
        for (const toolCall of unmatchedToolCalls) {
            this.logger?.warn(`[ModelErrorHandler]   - ID: ${toolCall.id}, Name: ${toolCall.name}, Args: ${toolCall.arguments.substring(0, 100)}${toolCall.arguments.length > 100 ? '...' : ''}`);
        }

        // 更新 AssistantMessage 的 toolCalls
        if (matchedToolCalls.length > 0) {
            assistantMessage.toolCalls = matchedToolCalls;
            this.logger?.info(`[ModelErrorHandler] 保留 ${matchedToolCalls.length} 个匹配的工具调用`);
        } else {
            // 如果所有工具调用都未匹配，则清空 toolCalls
            assistantMessage.toolCalls = undefined;
            this.logger?.info(`[ModelErrorHandler] 所有工具调用都未匹配，已清空 toolCalls`);
        }

        return true;
    }

    /**
     * 格式化错误信息列表
     * @param errors 错误信息列表
     * @param modelsToUse 使用的模型列表
     * @returns 格式化后的错误信息
     */
    formatErrors(errors: Array<{ modelId: string; keyIndex: number; error: string }>, modelsToUse: UseModelContext[]): string {
        const totalModels = modelsToUse.length;
        const totalKeys = modelsToUse.reduce((sum, m) => sum + m.apiKeys.length, 0);

        let errorDetails = `所有模型调用都失败了 - 共尝试了 ${totalModels} 个模型, ${totalKeys} 个API Key\n\n`;
        errorDetails += '错误详情:\n';

        // 按模型分组显示错误
        const errorsByModel = new Map<string, Array<{ keyIndex: number; error: string }>>();
        for (const error of errors) {
            if (!errorsByModel.has(error.modelId)) {
                errorsByModel.set(error.modelId, []);
            }
            errorsByModel.get(error.modelId)!.push({
                keyIndex: error.keyIndex,
                error: error.error
            });
        }

        for (const [modelId, modelErrors] of errorsByModel) {
            errorDetails += `\n模型 ${modelId}:\n`;
            for (const err of modelErrors) {
                errorDetails += `  - API Key ${err.keyIndex}: ${err.error}\n`;
            }
        }

        return errorDetails;
    }

    /**
     * 发送错误消息给用户
     * @param errorMessage 错误信息
     * @param context 智能体构建消息上下文
     */
    async sendErrorMessage(errorMessage: string, context: IAgentBuildMessageContext): Promise<void> {
        await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.Error>(
            context.workflowPromptContext!.session!.sessionId,
            ChannelMessageType.Error,
            {
                error: errorMessage,
                agentName: context.agent!.name
            }
        );
    }
}
