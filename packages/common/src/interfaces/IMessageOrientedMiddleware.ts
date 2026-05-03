import { ChannelMessageDataType, ChannelMessageEvent, MessageConsumePosition } from "@/datastructs/index.js";
import { IMessageChannel } from "./IMessageChannel";
import { ChannelMessageType } from "@/enums/index.js";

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
     * @param type 消息类型
     * @param messageEvent 消息事件对象
     * @returns 消息事件是否成功发送
     */
    sendMessageEvent<T extends ChannelMessageType>(sessionId: string | undefined, type: T, messageEvent: ChannelMessageDataType[T]): Promise<void>;

    /**
     * 启动或恢复会话消息池
     * 如果消息池存在且已标记停止，则清除停止信号；如果不存在则创建新的
     * @param sessionId 会话 ID
     */
    startSession(sessionId: string): Promise<void>;

    /**
     * 清理指定会话的消息历史
     * @param sessionId 会话 ID
     */
    clearSessionMessages(sessionId: string): void;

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

