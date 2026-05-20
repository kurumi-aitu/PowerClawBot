import { ChannelMessageType } from "@/enums/index.js";
import { AskAgentMessage, AssistantMessage, ErrorMessage, UserMessage } from "@/messages/message.js";
import { WorkflowActionRunAskUserMessage } from "@/messages/WorkflowMessage.js";


/**
 * 消息消费位置信息
 */
export interface MessageConsumePosition {
    /**
     * 已消费的消息索引位置
     */
    lastConsumedIndex: number;
    /**
     * 最后消费时间戳
     */
    lastConsumeTime: number;
}

/**
 * 通道启动事件数据
 */
export interface ChannelStartEventData {
}

/**
 * AI 回答完成事件数据
 */
export interface OnceDoneEventData {
    /**
     * 智能体名称
     */
    agentName: string;
}


/**
 * 助手消息事件数据
 */
export interface AssistantMessageEventData {
    /**
     * 消息内容
     */
    message: string;
    /**
     * 智能体名称
     */
    agentName: string;
}

/**
 * 错误消息事件数据
 */
export interface ErrorEventData {
    /**
     * 错误内容
     */
    error: string;
    /**
     * 智能体名称
     */
    agentName : string;
}

/**
 * 完成消息事件数据
 */
export interface DoneEventData {
    /**
     * 会话 ID
     */
    sessionId : string;
}

/**
 * 工具调用前事件数据
 */
export interface ToolCallBeforeEventData {
    /**
     * 智能体名称
     */
    agentName: string;
    /**
     * 工具名称
     */
    toolName: string;
    /**
     * 工具参数（已截断）
     */
    args: string;
}

/**
 * 工具调用成功事件数据
 */
export interface ToolCallSuccessEventData {
    /**
     * 智能体名称
     */
    agentName: string;
    /**
     * 工具名称
     */
    toolName: string;
    /**
     * 工具执行结果（已截断）
     */
    result: string;
}

/**
 * 工具调用失败事件数据
 */
export interface ToolCallFailedEventData {
    /**
     * 智能体名称
     */
    agentName: string;
    /**
     * 工具名称
     */
    toolName: string;
    /**
     * 错误信息（已截断）
     */
    error: string;
}

/**
 * 智能体间消息事件数据
 */
export interface AskAgentMessageEventData {
    /**
     * 智能体间消息
     */
    message: AskAgentMessage;
}

/**
 * 用户回答事件数据
 */
export interface UserAnswerEventData {
    /**
     * 智能体名称
     */
    agentName: string;
    /**
     * 用户回答内容
     */
    userAnswer: string;
}

/**
 * 问题看板回答事件数据
 */
export interface IssueBoardRelpyMessageEventData {
    /**
     * 问题看板ID
     */
    issueBoardId: string;

    /**
     * 消息内容
     */
    message: string;
}

/**
 * 通道消息事件数据类型映射
 * 键为消息类型，值为对应事件数据类型
 */
export interface ChannelMessageDataType {
    [ChannelMessageType.ChannelStart]: ChannelStartEventData;
    [ChannelMessageType.OnceDone]: OnceDoneEventData;
    [ChannelMessageType.UserMessage]: UserMessage;
    [ChannelMessageType.AssistantMessage]: AssistantMessageEventData;
    [ChannelMessageType.Error]: ErrorEventData;
    [ChannelMessageType.Done]: DoneEventData;
    [ChannelMessageType.ToolCallBefore]: ToolCallBeforeEventData;
    [ChannelMessageType.ToolCallSuccess]: ToolCallSuccessEventData;
    [ChannelMessageType.ToolCallFailed]: ToolCallFailedEventData;
    [ChannelMessageType.AskUserMessage]: WorkflowActionRunAskUserMessage;
    [ChannelMessageType.AskAgentMessage]: AskAgentMessageEventData;
    [ChannelMessageType.UserAnswer]: UserAnswerEventData;
    [ChannelMessageType.IssueBoardReplyMessage]: IssueBoardRelpyMessageEventData;
}

/**
 * 统一的通道消息事件
 */
export interface ChannelMessageEvent {
    /**
     * 消息的session id
     */
    sessionId: string;

    /**
     * 消息事件类型
     */
    type: ChannelMessageType;

    /**
     * 消息时间戳
     */
    timestamp: number;

    /**
     * 事件数据（根据 type 不同而不同）
     */
    data: | ChannelStartEventData
        | OnceDoneEventData
        | UserMessage
        | AssistantMessageEventData
        | ErrorEventData
        | DoneEventData
        | ToolCallBeforeEventData
        | ToolCallSuccessEventData
        | ToolCallFailedEventData
        | WorkflowActionRunAskUserMessage
        | AskAgentMessageEventData
        | UserAnswerEventData
        | IssueBoardRelpyMessageEventData
        ;
}


