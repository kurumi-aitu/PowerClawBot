import { autoWired } from "@xyxandwxx/autofac";
import {
    IMessageOrientedMiddleware,
    IMessageChannel,
    ChannelMessageType,
    ChannelMessageDataType,
    ChannelMessageEvent,
    MessageConsumePosition,
    IAgent,
    IAgentManager,
    agentManagerId,
} from "@xyxandwxx/common";

/**
 * 消息池状态
 * 针对每个 sessionId 维护一个消息池，支持多个 IMessageChannel 实例
 */
interface MessagePoolState {
    /** 注册的消息通道集合 */
    channels: Set<IMessageChannel>;
    /** 操作锁，保证线程安全 */
    lock: Promise<void>;
}

/**
 * 消息面向对象中间件
 * 负责连接执行引擎和消息通道，管理消息的发送和分发
 *
 * 核心特性：
 * - 针对每个 sessionId 维护一个消息池
 * - 支持注册多个 IMessageChannel 实例
 * - 消息实时分发给所有注册的通道
 * - 不维护消息历史记录
 * - 线程安全的操作保护
 */
export class MessageOrientedMiddleware implements IMessageOrientedMiddleware {
    /**
     * 代理管理器
     */
    @autoWired(agentManagerId)
    private agentManager? : IAgentManager;

    /** 会话消息池映射表 */
    private sessions: Map<string, MessagePoolState> = new Map();

    /**
     * 获取或创建会话消息池（带线程安全保护）
     * @param sessionId 会话 ID
     * @returns 消息池状态
     */
    private getOrCreatePool(sessionId: string): MessagePoolState {
        let pool = this.sessions.get(sessionId);
        if (!pool) {
            pool = {
                channels: new Set<IMessageChannel>(),
                lock: Promise.resolve(),
            };
            this.sessions.set(sessionId, pool);
        }
        return pool;
    }

    /**
     * 执行带锁的异步操作
     * @param pool 消息池状态
     * @param operation 需要执行的操作
     */
    private async withLock<T>(pool: MessagePoolState, operation: () => Promise<T>): Promise<T> {
        const currentLock = pool.lock;
        let resolveLock: () => void;

        // 创建新的锁
        pool.lock = new Promise<void>((resolve) => {
            resolveLock = resolve;
        });

        try {
            // 等待之前的操作完成
            await currentLock;
            // 执行当前操作
            return await operation();
        } finally {
            // 释放锁
            resolveLock!();
        }
    }

    /**
     * 注册消息通道（线程安全）
     * 将 IMessageChannel 实例注册到指定会话的消息池中
     * @param sessionId 会话 ID
     * @param messageChannel 消息通道
     * @returns 始终返回 0（不再支持消息恢复）
     */
    async registerMessageChannel(sessionId: string, messageChannel: IMessageChannel): Promise<number> {
        const pool = this.getOrCreatePool(sessionId);

        return await this.withLock(pool, async () => {
            pool.channels.add(messageChannel);
            return 0;
        });
    }

    /**
     * 注销消息通道（线程安全）
     * 从指定会话的消息池中移除 IMessageChannel 实例
     * @param sessionId 会话 ID
     * @param messageChannel 要注销的消息通道（如果不指定，则清空所有通道）
     */
    async unregisterMessageChannel(sessionId: string, messageChannel?: IMessageChannel): Promise<void> {
        const pool = this.sessions.get(sessionId);
        if (!pool) {
            return;
        }

        await this.withLock(pool, async () => {
            if (messageChannel) {
                pool.channels.delete(messageChannel);
            } else {
                pool.channels.clear();
            }
        });
    }

    /**
     * 向指定会话发送消息事件（线程安全）
     * 消息会实时分发给所有注册的 IMessageChannel 实例
     * 如果没有注册的通道，消息将被直接丢弃
     * @param sessionId 会话 ID
     * @param messageEvent 消息事件对象
     */
    async sendMessageEvent<T extends ChannelMessageType>(
        sessionId: string,
        messageEvent: ChannelMessageDataType[T]
    ): Promise<void> {
        const pool = this.sessions.get(sessionId);

        // 如果会话不存在或没有注册的通道，直接丢弃消息
        if (!pool || pool.channels.size === 0) {
            return;
        }

        const type = this.inferMessageType(messageEvent);
        const event: ChannelMessageEvent = {
            type,
            timestamp: Date.now(),
            data: messageEvent as ChannelMessageEvent["data"],
        };

        // 带锁地分发消息到所有注册的通道
        await this.withLock(pool, async () => {
            // 并行分发消息到所有通道
            const dispatchPromises = Array.from(pool.channels).map((channel) =>
                this.dispatchEvent(channel, event).catch((error) => {
                    console.error(`Failed to dispatch message to channel:`, error);
                })
            );

            await Promise.all(dispatchPromises);
        });
    }

    /**
     * 推断消息事件类型
     * @param data 消息事件数据
     * @returns 消息类型
     */
    private inferMessageType(data: any): ChannelMessageType {
        if (!data || typeof data !== "object") {
            return ChannelMessageType.ChannelStart;
        }

        const keys = Object.keys(data);

        // DoneEventData: { sessionId }
        if ("sessionId" in data && keys.length === 1) {
            return ChannelMessageType.Done;
        }

        // 有 message 和 agent 的
        if ("message" in data && "agent" in data) {
            const msg = data.message;
            // UserMessage 有 from 字段
            if (msg && "from" in msg) {
                return ChannelMessageType.UserMessage;
            }
            return ChannelMessageType.AssistantMessage;
        }

        // 有 error 和 agent 的
        if ("error" in data && "agent" in data) {
            // ToolCallFailed 的 error 是 string，Error 的 error 是 ErrorMessage 对象
            if (typeof data.error === "string") {
                return ChannelMessageType.ToolCallFailed;
            }
            return ChannelMessageType.Error;
        }

        // 有 toolName 和 agent 的
        if ("toolName" in data && "agent" in data) {
            if ("args" in data) {
                return ChannelMessageType.ToolCallBefore;
            }
            if ("result" in data) {
                return ChannelMessageType.ToolCallSuccess;
            }
        }

        // OnceDoneEventData: { agent }
        if ("agent" in data && keys.length === 1) {
            return ChannelMessageType.OnceDone;
        }

        return ChannelMessageType.ChannelStart;
    }

    /**
     * 将消息事件分派到消息通道
     * @param channel 消息通道
     * @param event 消息事件
     */
    private async dispatchEvent(channel: IMessageChannel, event: ChannelMessageEvent): Promise<void> {
        switch (event.type) {
            case ChannelMessageType.ChannelStart:
                await channel.startChannel();
                break;
            case ChannelMessageType.OnceDone:
                await channel.onceDone((event.data as ChannelMessageDataType[ChannelMessageType.OnceDone]).agent);
                break;
            case ChannelMessageType.UserMessage: {
                const data = event.data as ChannelMessageDataType[ChannelMessageType.UserMessage];
                const msg = data.message;

                await channel.userMessage(msg.from, msg.content, data.agent, msg.fromAgent ? await this.agentManager?.getAgent(msg.fromAgent) : undefined);
                break;
            }
            case ChannelMessageType.AssistantMessage: {
                const data = event.data as ChannelMessageDataType[ChannelMessageType.AssistantMessage];
                await channel.assistantMessage(data.message, data.agent);
                break;
            }
            case ChannelMessageType.Error: {
                const data = event.data as ChannelMessageDataType[ChannelMessageType.Error];
                await channel.error(data.error);
                break;
            }
            case ChannelMessageType.Done:
                await channel.done();
                break;
            case ChannelMessageType.ToolCallBefore: {
                const data = event.data as ChannelMessageDataType[ChannelMessageType.ToolCallBefore];
                await channel.toolCallBefore(data.agent, data.toolName, data.args);
                break;
            }
            case ChannelMessageType.ToolCallSuccess: {
                const data = event.data as ChannelMessageDataType[ChannelMessageType.ToolCallSuccess];
                await channel.toolCallSuccess(data.agent, data.toolName, data.result);
                break;
            }
            case ChannelMessageType.ToolCallFailed: {
                const data = event.data as ChannelMessageDataType[ChannelMessageType.ToolCallFailed];
                await channel.toolCallFailed(data.agent, data.toolName, data.error);
                break;
            }
        }
    }

    /**
     * 清理指定会话的消息池（线程安全） 
     * 注销所有已注册的通道并移除会话
     * @param sessionId 会话 ID
     */
    public async clearSessionMessages(sessionId: string): Promise<void> {
        const pool = this.sessions.get(sessionId);
        if (!pool) {
            return;
        }

        await this.withLock(pool, async () => {
            pool.channels.clear();
        });

        // 移除会话
        this.sessions.delete(sessionId);
    }

    /**
     * 检查指定会话是否存在
     * @param sessionId 会话 ID
     * @returns 会话是否存在
     */
    hasSession(sessionId: string): boolean {
        return this.sessions.has(sessionId);
    }

    /**
     * 获取指定会话注册的通道数量
     * @param sessionId 会话 ID
     * @returns 注册的通道数量
     */
    getChannelCount(sessionId: string): number {
        const pool = this.sessions.get(sessionId);
        return pool ? pool.channels.size : 0;
    }

    /**
     * 获取所有活跃的会话 ID 列表
     * @returns 会话 ID 数组
     */
    getActiveSessions(): string[] {
        return Array.from(this.sessions.keys());
    }
}
