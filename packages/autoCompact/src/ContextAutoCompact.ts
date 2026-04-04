import { autoWired } from "@xyxandwxx/autofac";
import {
    IContextAutoCompact,
    IAgentBuildMessageContext,
    ContextCompactStrategyConfig,
    ContextCompactStrategy,
    BaseMessage,
    MessageRole,
    AssistantMessage,
    getStaticModelInfo,
    PowerClawConfig,
    powerClawConfigId
} from "@xyxandwxx/common";

/**
 * 上下文压缩结果
 */
export interface CompactResult {
    /**
     * 是否成功压缩
     */
    compacted: boolean;
    /**
     * 压缩前的 token 数
     */
    beforeTokens: number;
    /**
     * 压缩后的 token 数
     */
    afterTokens: number;
    /**
     * 使用的策略
     */
    strategy?: ContextCompactStrategy;
    /**
     * 未压缩的原因（如果未压缩）
     */
    reason?: string;
}

/**
 * 上下文自动压缩实现类
 */
export class ContextAutoCompact implements IContextAutoCompact {

    /**
     * 配置
     */
    @autoWired(powerClawConfigId)
    private config: PowerClawConfig | undefined;

    /**
     * 默认摘要提示词
     */
    private readonly defaultSummaryPrompt = `请对以下对话历史进行摘要总结，保留关键信息和上下文：
{messages}
请生成一个简洁的摘要，包含：
1. 对话的主要主题和目的
2. 已完成的关键步骤和决策
3. 当前的状态和待处理事项
4. 任何重要的上下文信息`;

    /**
     * 获取压缩策略配置
     */
    private get compactConfig(): ContextCompactStrategyConfig | undefined {
        return this.config?.contextCompactStrategyConfig;
    }

    /**
     * 自动压缩上下文
     * 内部会自行判断是否需要压缩，根据配置的阈值和模型最大上下文长度
     * @param context 智能体构建消息上下文
     * @returns 压缩结果，包含是否压缩及压缩前后的 token 数
     */
    async autoCompact(context: IAgentBuildMessageContext): Promise<CompactResult> {
        const compactConfig = this.compactConfig;

        // 检查是否启用压缩
        if (compactConfig?.enabled === false) {
            return {
                compacted: false,
                beforeTokens: this.estimateTokens(context.messages),
                afterTokens: this.estimateTokens(context.messages),
                reason: '自动压缩已禁用'
            };
        }

        const messages = context.messages;
        if (!messages || messages.length === 0) {
            return {
                compacted: false,
                beforeTokens: 0,
                afterTokens: 0,
                reason: '消息列表为空'
            };
        }

        // 获取模型最大上下文长度
        const modelMaxTokens = this.getModelMaxContextLength(context);

        // 计算当前消息的总 token 数
        const currentTokens = this.estimateTokens(messages);

        // 判断是否触发压缩
        const shouldCompact = this.checkShouldCompact(currentTokens, modelMaxTokens);

        if (!shouldCompact.should) {
            return {
                compacted: false,
                beforeTokens: currentTokens,
                afterTokens: currentTokens,
                reason: shouldCompact.reason
            };
        }

        // 根据策略执行压缩
        const strategy = compactConfig?.strategy || ContextCompactStrategy.Summarize;
        let compacted = false;

        switch (strategy) {
            case ContextCompactStrategy.Summarize:
                compacted = await this.summarizeCompact(context);
                break;
            case ContextCompactStrategy.Truncate:
                compacted = this.truncateCompact(context);
                break;
            case ContextCompactStrategy.SlidingWindow:
                compacted = this.slidingWindowCompact(context);
                break;
            default:
                compacted = await this.summarizeCompact(context);
        }

        const afterTokens = this.estimateTokens(context.messages);

        return {
            compacted,
            beforeTokens: currentTokens,
            afterTokens,
            strategy: compacted ? strategy : undefined,
            reason: compacted ? undefined : '压缩条件不满足（消息数不足或其他原因）'
        };
    }

    /**
     * 检查是否应该压缩上下文
     * @param currentTokens 当前 token 数
     * @param modelMaxTokens 模型最大上下文长度
     * @returns 是否应该压缩及原因
     */
    private checkShouldCompact(currentTokens: number, modelMaxTokens: number): { should: boolean; reason?: string } {
        const compactConfig = this.compactConfig;

        // 优先使用百分比阈值
        if (compactConfig?.percentageThreshold !== undefined) {
            const threshold = modelMaxTokens * compactConfig.percentageThreshold;
            if (currentTokens < threshold) {
                return {
                    should: false,
                    reason: `当前 Token 数 ${currentTokens} 小于百分比阈值 ${compactConfig.percentageThreshold * 100}% (${Math.floor(threshold)})`
                };
            }
            return { should: true };
        }

        // 其次使用固定 token 阈值
        if (compactConfig?.thresholdTokens !== undefined) {
            if (currentTokens < compactConfig.thresholdTokens) {
                return {
                    should: false,
                    reason: `当前 Token 数 ${currentTokens} 小于阈值 ${compactConfig.thresholdTokens}`
                };
            }
            return { should: true };
        }

        // 默认使用 80% 阈值
        const defaultThreshold = modelMaxTokens * 0.8;
        if (currentTokens < defaultThreshold) {
            return {
                should: false,
                reason: `当前 Token 数 ${currentTokens} 小于默认阈值 80% (${Math.floor(defaultThreshold)})`
            };
        }

        return { should: true };
    }

    /**
     * 获取目标 Token 数
     * @param modelMaxTokens 模型最大上下文长度
     * @returns 目标 token 数
     */
    private getTargetTokens(modelMaxTokens: number): number {
        const compactConfig = this.compactConfig;

        // 优先使用目标百分比
        if (compactConfig?.targetPercentage !== undefined) {
            return Math.floor(modelMaxTokens * compactConfig.targetPercentage);
        }

        // 其次使用固定目标 token 数
        if (compactConfig?.targetTokens !== undefined) {
            return compactConfig.targetTokens;
        }

        // 默认使用 40%
        return Math.floor(modelMaxTokens * 0.4);
    }

    /**
     * 估计消息的 token 数量
     * 使用简化计算：中文每个字符约1个token，英文每4个字符约1个token
     * @param messages 消息列表
     * @returns 估计的 token 数量
     */
    estimateTokens(messages: BaseMessage[]): number {
        let totalTokens = 0;
        for (const message of messages) {
            const content = message.content || '';
            // 中文字符
            const chineseChars = (content.match(/[\u4e00-\u9fa5]/g) || []).length;
            // 非中文字符
            const nonChineseChars = content.length - chineseChars;
            // 估算：中文字符 1:1，非中文字符 4:1
            totalTokens += chineseChars + Math.ceil(nonChineseChars / 4);
            // 添加消息格式开销
            totalTokens += 4;
        }
        return totalTokens;
    }

    /**
     * 获取当前 Agent 使用的模型的最大上下文长度
     * @param context 智能体上下文
     * @returns 最大上下文长度，如果无法获取则返回默认值
     */
    private getModelMaxContextLength(context: IAgentBuildMessageContext): number {
        const agent = context.agent;
        if (!agent || !agent.models || agent.models.length === 0) {
            return 128000; // 默认 128K
        }

        // 获取第一个使用的模型
        const modelId = agent.models[0];
        const modelInfo = getStaticModelInfo(modelId);

        if (modelInfo) {
            return modelInfo.maxContextTokenLength;
        }

        return 128000; // 默认 128K
    }

    /**
     * 摘要压缩策略
     * 将旧消息生成摘要，替换原始消息
     * @param context 智能体构建消息上下文
     * @returns 是否成功压缩
     */
    private async summarizeCompact(context: IAgentBuildMessageContext): Promise<boolean> {
        const messages = context.messages;
        const compactConfig = this.compactConfig;
        const reserveCount = compactConfig?.reserveRecentMessages || 4;
        const preserveSystem = compactConfig?.preserveSystemMessage !== false;
        const minMessages = compactConfig?.minMessagesToCompact || 2;

        // 确定可压缩的消息范围
        let startIndex = 0;

        // 如果保留系统消息，找到第一个非系统消息
        if (preserveSystem) {
            while (startIndex < messages.length && messages[startIndex].role === MessageRole.System) {
                startIndex++;
            }
        }

        // 计算需要保留的最近消息的起始索引
        const reserveStartIndex = Math.max(startIndex, messages.length - reserveCount);

        // 检查是否有足够的消息进行压缩
        if (reserveStartIndex - startIndex < minMessages) {
            return false;
        }

        // 获取需要压缩的消息
        const messagesToCompact = messages.slice(startIndex, reserveStartIndex);

        // 生成摘要
        const summary = await this.generateSummary(messagesToCompact);

        // 创建摘要消息
        const summaryMessage = new AssistantMessage(`[历史对话摘要]\n${summary}`);
        summaryMessage.role = MessageRole.System;

        // 构建新的消息列表
        const newMessages: BaseMessage[] = [];

        // 保留系统消息（如果需要）
        if (preserveSystem && startIndex > 0) {
            newMessages.push(...messages.slice(0, startIndex));
        }

        // 添加摘要消息
        newMessages.push(summaryMessage);

        // 保留最近的消息
        newMessages.push(...messages.slice(reserveStartIndex));

        // 更新上下文中的消息
        context.messages.length = 0;
        context.messages.push(...newMessages);

        return true;
    }

    /**
     * 生成消息摘要
     * @param messages 需要摘要的消息列表
     * @returns 摘要文本
     */
    private async generateSummary(messages: BaseMessage[]): Promise<string> {
        const compactConfig = this.compactConfig;

        // 构建消息文本
        const messagesText = messages.map(msg => {
            const roleLabel = this.getRoleLabel(msg.role);
            return `${roleLabel}: ${msg.content}`;
        }).join('\n\n');

        // 使用自定义提示词或默认提示词
        const prompt = (compactConfig?.summaryPrompt || this.defaultSummaryPrompt)
            .replace('{messages}', messagesText);

        // 这里简化处理，实际应该调用模型生成摘要
        // 由于当前上下文没有直接访问模型的方式，返回一个基于消息数量的简化摘要
        return this.generateSimplifiedSummary(messages);
    }

    /**
     * 生成简化摘要（当无法调用模型时使用）
     * @param messages 消息列表
     * @returns 简化摘要
     */
    private generateSimplifiedSummary(messages: BaseMessage[]): string {
        const userMessages = messages.filter(m => m.role === MessageRole.User);
        const assistantMessages = messages.filter(m => m.role === MessageRole.Assistant);

        let summary = `此对话包含 ${messages.length} 条消息`;

        if (userMessages.length > 0) {
            summary += `，其中用户发送了 ${userMessages.length} 条消息`;
        }

        if (assistantMessages.length > 0) {
            summary += `，助手回复了 ${assistantMessages.length} 条消息`;
        }

        // 提取最后几条用户消息的主题
        const recentTopics = userMessages
            .slice(-3)
            .map(m => m.content.substring(0, 50) + (m.content.length > 50 ? '...' : ''));

        if (recentTopics.length > 0) {
            summary += `。近期讨论主题包括：${recentTopics.join('；')}`;
        }

        return summary;
    }

    /**
     * 获取角色标签
     * @param role 消息角色
     * @returns 角色标签文本
     */
    private getRoleLabel(role: MessageRole): string {
        switch (role) {
            case MessageRole.User:
                return '用户';
            case MessageRole.Assistant:
                return '助手';
            case MessageRole.System:
                return '系统';
            case MessageRole.ToolResult:
                return '工具结果';
            default:
                return '未知';
        }
    }

    /**
     * 截断丢弃策略
     * 直接移除超出阈值的历史消息
     * @param context 智能体构建消息上下文
     * @returns 是否成功压缩
     */
    private truncateCompact(context: IAgentBuildMessageContext): boolean {
        const messages = context.messages;
        const compactConfig = this.compactConfig;
        const reserveCount = compactConfig?.reserveRecentMessages || 4;
        const preserveSystem = compactConfig?.preserveSystemMessage !== false;
        const minMessages = compactConfig?.minMessagesToCompact || 2;

        let startIndex = 0;

        // 如果保留系统消息，找到第一个非系统消息
        if (preserveSystem) {
            while (startIndex < messages.length && messages[startIndex].role === MessageRole.System) {
                startIndex++;
            }
        }

        // 计算需要保留的最近消息的起始索引
        const reserveStartIndex = Math.max(startIndex, messages.length - reserveCount);

        // 检查是否有足够的消息进行压缩
        if (reserveStartIndex - startIndex < minMessages) {
            return false;
        }

        // 构建新的消息列表
        const newMessages: BaseMessage[] = [];

        // 保留系统消息（如果需要）
        if (preserveSystem && startIndex > 0) {
            newMessages.push(...messages.slice(0, startIndex));
        }

        // 保留最近的消息
        newMessages.push(...messages.slice(reserveStartIndex));

        // 更新上下文中的消息
        context.messages.length = 0;
        context.messages.push(...newMessages);

        return true;
    }

    /**
     * 滑动窗口策略
     * 只保留最近 N 条消息
     * @param context 智能体构建消息上下文
     * @returns 是否成功压缩
     */
    private slidingWindowCompact(context: IAgentBuildMessageContext): boolean {
        const messages = context.messages;
        const compactConfig = this.compactConfig;
        const windowSize = compactConfig?.reserveRecentMessages || 10;
        const preserveSystem = compactConfig?.preserveSystemMessage !== false;

        // 收集系统消息
        const systemMessages: BaseMessage[] = [];
        let startIndex = 0;

        if (preserveSystem) {
            while (startIndex < messages.length && messages[startIndex].role === MessageRole.System) {
                systemMessages.push(messages[startIndex]);
                startIndex++;
            }
        }

        // 计算滑动窗口起始位置
        const windowStart = Math.max(startIndex, messages.length - windowSize);

        // 如果不需要压缩
        if (windowStart <= startIndex) {
            return false;
        }

        // 构建新的消息列表
        const newMessages: BaseMessage[] = [...systemMessages];

        // 添加窗口内的消息
        newMessages.push(...messages.slice(windowStart));

        // 更新上下文中的消息
        context.messages.length = 0;
        context.messages.push(...newMessages);

        return true;
    }
}
