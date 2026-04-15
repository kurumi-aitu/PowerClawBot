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
}

/**
 * 默认聊天设置
 */
export const defaultChatSettings: ChatSettings = {
    showThinking: true,
    showToolCallLog: true,
    toolCallEventMaxChars: 500
};
