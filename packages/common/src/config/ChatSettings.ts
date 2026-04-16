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
    toolCallEventMaxChars?: number;

    /**
     * 聊天界面默认加载的消息数量
     * 用于控制历史消息的初始加载量，减少加载时间
     * @default 50
     */
    defaultMessageLimit?: number;
}

/**
 * 默认聊天设置
 */
export const defaultChatSettings: ChatSettings = {
    showThinking: true,
    showToolCallLog: true,
    toolCallEventMaxChars: 500,
    defaultMessageLimit: 50
};
