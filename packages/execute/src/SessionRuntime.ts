import { ChannelMessageType, IMessageOrientedMiddleware, IWorkflowPromptContext } from "@xyxandwxx/common";


export class SessionRuntime {
    /**
     * 会话 ID
     */
    public sessionId: string;

    /**
     * 工作流上下文
     */
    public context: IWorkflowPromptContext;

    /**
     * 消息中间件
     */
    public messageMiddleware: IMessageOrientedMiddleware;
    
    /**
     * 构造函数
     * @param sessionId 会话 ID
     */
    constructor(sessionId: string, context : IWorkflowPromptContext, messageMiddleware: IMessageOrientedMiddleware) {
        this.sessionId = sessionId;
        this.context = context;
        this.messageMiddleware = messageMiddleware;
    }



    
    public run() {
        let userMessage : string = this.context.session!.newMessage;
        // 处理用户消息
        this.messageMiddleware.sendMessageEvent(this.sessionId, {
            type: ChannelMessageType.UserMessage,
            timestamp: Date.now(),
            data: userMessage,
        });

        while (!this.context.terminated) {
            
        }
    }
}