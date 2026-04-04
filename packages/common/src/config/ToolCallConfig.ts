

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
