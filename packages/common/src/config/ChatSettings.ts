/**
 * 聊天设置配置
 */
export interface ChatSettings {
    /**
     * 是否展示工具调用日志
     * 默认为 true
     */
    showToolCallLog: boolean;
}

/**
 * 默认聊天设置
 */
export const defaultChatSettings: ChatSettings = {
    showToolCallLog: true
};
