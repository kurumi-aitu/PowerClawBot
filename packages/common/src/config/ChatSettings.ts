/**
 * 聊天设置配置
 */
export interface ChatSettings {
    /**
     * 是否展示思考过程
     * 默认为 true
     */
    showThinking: boolean;

    /**
     * 是否展示工具调用日志
     * 默认为 true
     */
    showToolCallLog: boolean;

    /**
     * 工具调用事件推送时的字符截断阈值
     * 超过此阈值的参数和结果将被截断并添加省略号
     * @default 500
     */
    toolCallEventMaxChars: number;

    /**
     * 聊天界面默认加载的消息数量
     * 用于控制历史消息的初始加载量，减少加载时间
     * @default 50
     */
    defaultMessageLimit?: number;

    /**
     * 图片处理策略
     * - 'latest-only': 只在最新一条用户消息中包含图片，历史消息移除图片（节省 token）
     * - 'all': 所有消息都包含图片（完整上下文，但消耗更多 token）
     * - 'recent-n': 只保留最近 N 条消息的图片（平衡上下文和 token）
     * @default 'latest-only'
     */
    imageStrategy?: 'latest-only' | 'all' | 'recent-n';

    /**
     * 当 imageStrategy 为 'recent-n' 时，保留最近几条消息的图片
     * @default 3
     */
    imageRecentCount?: number;

    /**
     * rememory 时提取的相关记忆片段数量
     * @default 5
     */
    memoryExtractCount?: number;

    /**
     * 是否开启记忆精炼
     * 开启后，rememory 查询到的记忆会通过 LLM 筛选，只保留对用户当前问题最有用的信息
     * @default false
     */
    memoryRefineEnabled?: boolean;

    /**
     * 中短期记忆自动归档阈值
     * 重要性 = 召回次数 / 创建天数，超过此阈值则归档到长期记忆
     * @default 3.0
     */
    memoryArchiveThreshold?: number;

    /**
     * 长期记忆遗忘阈值
     * 重要性 = 召回次数 / 创建天数，低于此阈值且存在超过7天的长期记忆将被自动遗忘
     * @default 0.1
     */
    memoryForgetThreshold?: number;
}

/**
 * 默认聊天设置
 */
export const defaultChatSettings: ChatSettings = {
    showThinking: true,
    showToolCallLog: true,
    toolCallEventMaxChars:200,
    defaultMessageLimit: 50,
    imageStrategy: 'latest-only',
    imageRecentCount: 3,
    memoryExtractCount: 5,
    memoryRefineEnabled: true,
    memoryArchiveThreshold: 3.0,
    memoryForgetThreshold: 0.1,
};
