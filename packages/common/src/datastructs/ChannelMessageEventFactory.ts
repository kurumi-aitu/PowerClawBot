import { IAgent } from "../interfaces/IAgent.js";
import { ChannelMessageType } from "../enums/index.js";
import { AssistantMessage, ErrorMessage, UserMessage } from "@/messages/message.js";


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
     * 智能体
     */
    agent: IAgent;
}

/**
 * 用户消息事件数据
 */
export interface UserMessageEventData {
    /**
     * 智能体
     */
    agent: IAgent;
    /**
     * 用户消息
     */
    message : UserMessage;
}

/**
 * 助手消息事件数据
 */
export interface AssistantMessageEventData {
    /**
     * 消息内容
     */
    message: AssistantMessage;
    /**
     * 智能体
     */
    agent: IAgent;
}

/**
 * 错误消息事件数据
 */
export interface ErrorEventData {
    /**
     * 错误内容
     */
    error: ErrorMessage;
    /**
     * 智能体
     */
    agent : IAgent;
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
     * 智能体
     */
    agent: IAgent;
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
     * 智能体
     */
    agent: IAgent;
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
     * 智能体
     */
    agent: IAgent;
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
 * 统一的通道消息事件
 */
export interface ChannelMessageEvent {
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
    data:
        | ChannelStartEventData
        | OnceDoneEventData
        | UserMessageEventData
        | AssistantMessageEventData
        | ErrorEventData
        | DoneEventData
        | ToolCallBeforeEventData
        | ToolCallSuccessEventData
        | ToolCallFailedEventData;
}


/**
 * 消息事件工厂类
 * 提供创建各种类型消息事件的便捷方法
 */
export class ChannelMessageEventFactory {

    /**
     * 创建通道启动事件
     */
    static createChannelStartEvent(): ChannelMessageEvent {
        return {
            type: ChannelMessageType.ChannelStart,
            timestamp: Date.now(),
            data: {} as ChannelStartEventData,
        };
    }

    /**
     * 创建 AI 回答完成事件
     */
    static createOnceDoneEvent(agent: IAgent): ChannelMessageEvent {
        return {
            type: ChannelMessageType.OnceDone,
            timestamp: Date.now(),
            data: { agent } as OnceDoneEventData,
        };
    }

    /**
     * 创建用户消息事件
     */
    static createUserMessageEvent(
        message: UserMessage,
        agent: IAgent
    ): ChannelMessageEvent {
        return {
            type: ChannelMessageType.UserMessage,
            timestamp: Date.now(),
            data: {
                agent,
                message,
            } as UserMessageEventData,
        };
    }

    /**
     * 创建助手消息事件
     */
    static createAssistantMessageEvent(
        message: AssistantMessage,
        agent: IAgent
    ): ChannelMessageEvent {
        return {
            type: ChannelMessageType.AssistantMessage,
            timestamp: Date.now(),
            data: {
                message,
                agent,
            } as AssistantMessageEventData,
        };
    }

    /**
     * 创建错误消息事件
     */
    static createErrorEvent(
        error: ErrorMessage,
        agent: IAgent
    ): ChannelMessageEvent {
        return {
            type: ChannelMessageType.Error,
            timestamp: Date.now(),
            data: { error, agent } as ErrorEventData,
        };
    }

    /**
     * 创建完成消息事件
     */
    static createDoneEvent(
        sessionId: string
    ): ChannelMessageEvent {
        return {
            type: ChannelMessageType.Done,
            timestamp: Date.now(),
            data: { sessionId } as DoneEventData,
        };
    }

    /**
     * 创建工具调用前事件
     */
    static createToolCallBeforeEvent(
        agent: IAgent,
        toolName: string,
        args: string
    ): ChannelMessageEvent {
        return {
            type: ChannelMessageType.ToolCallBefore,
            timestamp: Date.now(),
            data: {
                agent,
                toolName,
                args,
            } as ToolCallBeforeEventData,
        };
    }

    /**
     * 创建工具调用成功事件
     */
    static createToolCallSuccessEvent(
        agent: IAgent,
        toolName: string,
        result: string
    ): ChannelMessageEvent {
        return {
            type: ChannelMessageType.ToolCallSuccess,
            timestamp: Date.now(),
            data: {
                agent,
                toolName,
                result,
            } as ToolCallSuccessEventData,
        };
    }

    /**
     * 创建工具调用失败事件
     */
    static createToolCallFailedEvent(
        agent: IAgent,
        toolName: string,
        error: string
    ): ChannelMessageEvent {
        return {
            type: ChannelMessageType.ToolCallFailed,
            timestamp: Date.now(),
            data: {
                agent,
                toolName,
                error,
            } as ToolCallFailedEventData,
        };
    }
}
