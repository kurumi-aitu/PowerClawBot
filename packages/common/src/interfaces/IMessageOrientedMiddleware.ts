import { IMessageChannel } from "./IMessageChannel";
import { IAgent } from "./IAgent.js";
import { ChannelMessageType } from "../enums/index.js";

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
     * 消息来源
     */
    from: 'user' | 'agent';
    /**
     * 消息内容
     */
    message: string;
    /**
     * 智能体
     */
    agent: IAgent;
    /**
     * 消息来源智能体（如果 from 为 'agent'）
     */
    fromAgent?: IAgent;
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
    error: string;
}

/**
 * 完成消息事件数据
 */
export interface DoneEventData {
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
 * 消息中间件接口
 * 负责连接执行引擎和消息通道，管理消息的发送、接收和恢复
 */
export interface IMessageOrientedMiddleware {

    /**
     * 注册消息通道
     * 如果是首次注册，则创建新会话；如果会话已存在，则自动从上次消费位置恢复消息传递
     * @param sessionId 会话 ID
     * @param messageChannel 消息通道
     * @returns 恢复传递的消息数量（首次注册返回 0）
     */
    registerMessageChannel(sessionId: string, messageChannel: IMessageChannel): Promise<number>;

    /**
     * 注销消息通道
     * @param sessionId 会话 ID
     */
    unregisterMessageChannel(sessionId: string): void;

    /**
     * 向指定会话发送消息事件
     * @param sessionId 会话 ID
     * @param messageEvent 消息事件对象
     * @returns 消息事件是否成功发送
     */
    sendMessageEvent(sessionId: string, messageEvent: ChannelMessageEvent): Promise<boolean>;

    /**
     * 批量向指定会话发送消息事件
     * @param sessionId 会话 ID
     * @param messageEvents 消息事件对象数组
     * @returns 成功发送的消息事件数量
     */
    sendMessageEvents(sessionId: string, messageEvents: ChannelMessageEvent[]): Promise<number>;

    /**
     * 获取指定会话的消息消费位置
     * @param sessionId 会话 ID
     * @returns 消费位置信息，如果会话不存在则返回 undefined
     */
    getConsumePosition(sessionId: string): MessageConsumePosition | undefined;

    /**
     * 更新指定会话的消息消费位置
     * @param sessionId 会话 ID
     * @param position 新的消费位置
     */
    updateConsumePosition(sessionId: string, position: number): void;

    /**
     * 获取指定会话未消费的消息事件列表
     * @param sessionId 会话 ID
     * @returns 未消费的消息事件数组
     */
    getUnconsumedMessageEvents(sessionId: string): ChannelMessageEvent[];

    /**
     * 清理指定会话的消息历史
     * @param sessionId 会话 ID
     * @param keepRecentCount 保留最近的消息数量，默认为 0（全部清理）
     */
    clearSessionMessages(sessionId: string, keepRecentCount?: number): void;

    /**
     * 检查指定会话是否存在
     * @param sessionId 会话 ID
     * @returns 会话是否存在
     */
    hasSession(sessionId: string): boolean;

    /**
     * 获取所有活跃的会话 ID 列表
     * @returns 会话 ID 数组
     */
    getActiveSessions(): string[];
}

