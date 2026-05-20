/**
 * 上下文压缩策略
 */
export var ContextCompactStrategy;
(function (ContextCompactStrategy) {
    /**
     * 摘要压缩：将旧消息生成摘要替换
     */
    ContextCompactStrategy["Summarize"] = "summarize";
    /**
     * 截断丢弃：直接移除超出阈值的历史消息
     */
    ContextCompactStrategy["Truncate"] = "truncate";
    /**
     * 滑动窗口：只保留最近 N 条消息
     */
    ContextCompactStrategy["SlidingWindow"] = "slidingWindow";
})(ContextCompactStrategy || (ContextCompactStrategy = {}));
/**
 * 上下文压缩策略配置的默认值
 */
export const defaultContextCompactStrategyConfig = {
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
