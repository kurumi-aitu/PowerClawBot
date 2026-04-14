import { IAgent } from "./IAgent.js";
import { ChannelMessageType } from "../enums/index.js";
import {
    ChannelMessageEvent,
    ChannelStartEventData,
    OnceDoneEventData,
    UserMessageEventData,
    AssistantMessageEventData,
    ErrorEventData,
    DoneEventData,
    ToolCallBeforeEventData,
    ToolCallSuccessEventData,
    ToolCallFailedEventData,
} from "./IMessageOrientedMiddleware.js";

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
        from: 'user' | 'agent',
        message: string,
        agent: IAgent,
        fromAgent?: IAgent
    ): ChannelMessageEvent {
        return {
            type: ChannelMessageType.UserMessage,
            timestamp: Date.now(),
            data: {
                from,
                message,
                agent,
                fromAgent,
            } as UserMessageEventData,
        };
    }

    /**
     * 创建助手消息事件
     */
    static createAssistantMessageEvent(
        message: string,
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
    static createErrorEvent(error: string): ChannelMessageEvent {
        return {
            type: ChannelMessageType.Error,
            timestamp: Date.now(),
            data: { error } as ErrorEventData,
        };
    }

    /**
     * 创建完成消息事件
     */
    static createDoneEvent(): ChannelMessageEvent {
        return {
            type: ChannelMessageType.Done,
            timestamp: Date.now(),
            data: {} as DoneEventData,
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
