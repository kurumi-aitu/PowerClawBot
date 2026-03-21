

export interface IMessageHandle {

    /**
     * 处理用户消息
     * @param message 用户消息内容
     */
    onUserMessage(message : String) : Promise<void>;
    
    /**
     * 处理助手消息
     * @param message 助手消息内容
     */
    onAssistantMessage(message : String) : Promise<void>;

    /**
     * 处理调用工具消息
     * @param message 调用工具消息内容
     */
    onCallToolResultMessage(message : String) : Promise<void>;
}

