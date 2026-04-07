import { BaseMessage } from "@/messages/message.js";

/**
 * 上下文压缩策略
 */
export enum ContextCompactStrategy {
    /**
     * 摘要压缩：将旧消息生成摘要替换
     */
    Summarize = "summarize",
    /**
     * 截断丢弃：直接移除超出阈值的历史消息
     */
    Truncate = "truncate",
    /**
     * 滑动窗口：只保留最近 N 条消息
     */
    SlidingWindow = "slidingWindow",
}

/**
 * 上下文压缩策略配置
 *
 * 用于配置当对话上下文超过 Token 阈值时，如何自动压缩历史消息
 * 以释放上下文窗口空间，参考 Claude Code 的上下文管理机制
 */
export interface ContextCompactStrategyConfig {

    /**
     * 是否启用上下文自动压缩（默认 true）
     */
    enabled?: boolean;

    /**
     * 触发压缩的 Token 阈值
     * 当上下文总 Token 数超过该值时启动压缩
     */
    thresholdTokens?: number;

    /**
     * 触发压缩的百分比阈值（相对于模型最大上下文长度）
     * 例如：0.8 表示当上下文超过模型最大长度的 80% 时触发压缩
     * 如果同时设置了 thresholdTokens，优先使用 percentageThreshold
     */
    percentageThreshold?: number;

    /**
     * 压缩后目标 Token 数
     * 压缩算法会尝试将上下文缩减到该值以下
     */
    targetTokens?: number;

    /**
     * 压缩后目标百分比（相对于模型最大上下文长度）
     * 例如：0.4 表示压缩到模型最大长度的 40%
     * 如果同时设置了 targetTokens，优先使用 targetPercentage
     */
    targetPercentage?: number;

    /**
     * 压缩策略（默认 Summarize）
     */
    strategy?: ContextCompactStrategy;

    /**
     * 保留的最近消息数量（不参与压缩）
     * 例如保留最近 4 轮对话
     */
    reserveRecentMessages?: number;

    /**
     * 生成摘要时使用的自定义提示词
     * 如果未提供，使用默认摘要提示词
     */
    summaryPrompt?: string;

    /**
     * 单次压缩的最少消息数
     * 避免对太少的历史消息进行无意义压缩
     */
    minMessagesToCompact?: number;

}

/**
 * 上下文压缩策略配置的默认值
 */
export const defaultContextCompactStrategyConfig: ContextCompactStrategyConfig = {
    /**
     * 默认启用上下文自动压缩
     */
    enabled: true,
    /**
     * 默认触发压缩的 Token 阈值
     */
    thresholdTokens: 4096,
    /**
     * 默认触发压缩的百分比阈值
     */
    percentageThreshold: 0.8,
    /**
     * 默认压缩后目标 Token 数
     */
    targetTokens: 4096,
    /**
     * 默认压缩后目标百分比
     */
    targetPercentage: 0.4,
    /**
     * 默认压缩策略
     */
    strategy: ContextCompactStrategy.Summarize,
    /**
     * 默认保留的最近消息数量
     */
    reserveRecentMessages: 4,
    /**
     * 默认压缩的最少消息数
     */
    minMessagesToCompact: 2
};
