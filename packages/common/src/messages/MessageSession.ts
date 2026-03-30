

export interface MessageSession {

    /**
     * 消息会话ID
     */
    sessionId : string;

    /**
     * 新消息
     */
    newMessage : string;
    
    /**
     * 文档列表
     */
    documents: string[];

    /**
     * 发送者
     */
    from : string;

    /**
     * 消息ID
     */
    messageId : string;

    /**
     * 智能体名称
     */
    agentName? : string;
}

