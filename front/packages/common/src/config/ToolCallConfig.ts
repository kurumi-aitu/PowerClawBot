

/**
 * 工具调用配置
 * 用于配置工具调用结果持久化等参数
 */
export interface ToolCallConfig {

    /**
     * 是否启用工具结果持久化
     */
    enablePersistResults?: boolean;

    /**
     * 工具结果持久化字符数,如果工具调用结果超过该字符数,则会持久化到本地文件
     */
    persistResultSizeChars?: number;

}

/**
 * 工具调用配置的默认值
 */
export const defaultToolCallConfig: ToolCallConfig = {
    /**
     * 默认启用工具结果持久化
     */
    enablePersistResults: false,
    /**
     * 默认工具结果持久化字符数为 200
     */
    persistResultSizeChars: 200
};
