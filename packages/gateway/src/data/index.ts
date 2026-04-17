import { MessageRole } from "@xyxandwxx/common/enums";

/**
 * 历史消息, 不需要展示 CommandMessage 和 OptionMessage 消息
 */
export interface HistoryMessage {
    /**
     * 消息角色
     */
    role: MessageRole;
    /**
     * 消息内容
     */
    content: string;
    /**
     * 推理的消息内容
     */
    reasonContent?: string;
    /**
     * 消息时间戳
     */
    timestamp: number;
    /**
     * 消息ID
     */
    id: string;
    /**
     * 当 role = MessageRole.AskAgent 时，该字段是`询问智能体`
     */
    fromAgent?: string;
    /**
     * 当 role = MessageRole.AskAgent 时，该字段是`被询问智能体`
     */
    toAgent?: string;
    /**
     * 函数调用列表, 当 role = MessageRole.Assistant 时，该字段是函数调用列表
     */
    callFunctions?: Array<{
        /**
         * 函数名称
         */
        name: string;
        /**
         * 函数参数
         */
        arguments: string;
        /**
         * 是否成功调用函数
         */
        success: boolean;
        /**
         * 函数调用结果
         */
        result?: string;
    }>;
    /**
     * 当 role = MessageRole.Assistant 时，该字段是`智能体的名称`, 如果是 AskUser 则是表示哪个`智能体` 来询问用户的
     */
    agent?: string;
    /**
     * 仅用作前端判断使用
     */
    isStreaming?: boolean; // 是否正在流式接收中
}