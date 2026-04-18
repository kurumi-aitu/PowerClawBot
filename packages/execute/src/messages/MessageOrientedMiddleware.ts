import { autoWired } from "@xyxandwxx/autofac";
import {
    IMessageOrientedMiddleware,
    IMessageChannel,
    ChannelMessageType,
    ChannelMessageDataType,
    ChannelMessageEvent,
    MessageConsumePosition,
} from "@xyxandwxx/common";

/**
 * 消息池状态
 * 针对每个 sessionId 维护一个消息池，支持多个 IMessageChannel 实例
 */
interface MessagePoolState {
    /** 注册的消息通道集合 */
    channels: Set<IMessageChannel>;
    /** 消息队列 */
    messageQueue: ChannelMessageEvent[];
    /** 消费线程运行标志 */
    isRunning: boolean;
    /** 消费线程 Promise */
    consumerThread: Promise<void> | null;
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
 * - 基于生产者-消费者模型：sendMessageEvent 生产消息，独立线程消费并分发
 * - 消息队列最多保存 50 条消息，超过则移除最旧消息
 * - 线程安全的操作保护
 * - 消息池销毁时自动清理消费线程
 */
export class MessageOrientedMiddleware implements IMessageOrientedMiddleware {
    /** 会话消息池映射表 */
    private sessions: Map<string, MessagePoolState> = new Map();
    /** 消息队列最大长度 */
    private readonly MAX_QUEUE_SIZE = 50;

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
                messageQueue: [],
                isRunning: true,
                consumerThread: null,
                lock: Promise.resolve(),
            };
            this.sessions.set(sessionId, pool);
            // 启动消费线程
            pool.consumerThread = this.startConsumerThread(sessionId, pool);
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
     * 启动消费线程
     * 独立线程循环从消息队列中取出消息并分发给所有注册的通道
     * @param sessionId 会话 ID
     * @param pool 消息池状态
     */
    private async startConsumerThread(sessionId: string, pool: MessagePoolState): Promise<void> {
        while (pool.isRunning) {
            try {
                // 等待一小段时间，避免空转消耗CPU
                await new Promise((resolve) => setTimeout(resolve, 10));

                // 检查队列是否有消息
                let event: ChannelMessageEvent | undefined;

                await this.withLock(pool, async () => {
                    if (pool.messageQueue.length > 0) {
                        event = pool.messageQueue.shift();
                    }
                });

                // 如果有消息，分发给所有通道
                if (event) {
                    const channels = Array.from(pool.channels);
                    if (channels.length > 0) {
                        const dispatchPromises = channels.map((channel) =>
                            this.dispatchEvent(channel, event!).catch((error) => {
                                console.error(`Failed to dispatch message to channel:`, error);
                            })
                        );
                        await Promise.all(dispatchPromises);
                    }
                }
            } catch (error) {
                console.error(`Consumer thread error for session ${sessionId}:`, error);
            }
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
     * 向指定会话发送消息事件（生产者）
     * 将消息加入到消息队列中，由消费线程负责分发
     * 如果队列已满，移除最旧的消息
     * @param sessionId 会话 ID
     * @param type 消息类型
     * @param messageEvent 消息事件对象
     */
    async sendMessageEvent<T extends ChannelMessageType>(
        sessionId: string,
        type: T,
        messageEvent: ChannelMessageDataType[T]
    ): Promise<void> {
        // 获取或创建消息池（会自动启动消费线程）
        const pool = this.getOrCreatePool(sessionId);

        const event: ChannelMessageEvent = {
            type,
            timestamp: Date.now(),
            data: messageEvent as ChannelMessageEvent["data"],
        };

        // 将消息加入队列
        await this.withLock(pool, async () => {
            // 如果队列已满，移除最旧的消息
            if (pool.messageQueue.length >= this.MAX_QUEUE_SIZE) {
                pool.messageQueue.shift();
            }
            pool.messageQueue.push(event);
        });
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
                await channel.onceDone((event.data as ChannelMessageDataType[ChannelMessageType.OnceDone]).agentName);
                break;
            case ChannelMessageType.UserMessage: {
                const data = event.data as ChannelMessageDataType[ChannelMessageType.UserMessage];
                const msg = data.message;

                await channel.userMessage(data.from, msg.content, data.agentName, data.fromAgent);
                break;
            }
            case ChannelMessageType.AssistantMessage: {
                const data = event.data as ChannelMessageDataType[ChannelMessageType.AssistantMessage];
                await channel.assistantMessage(data.message, data.agentName);
                break;
            }
            case ChannelMessageType.AskAgentMessage: {
                const data = event.data as ChannelMessageDataType[ChannelMessageType.AskAgentMessage];
                const msg = data.message;
                await channel.askAgentMessage(msg.content, msg.fromAgent, msg.toAgent);
                break;
            }
            case ChannelMessageType.AskUserMessage: {
                const data = event.data as ChannelMessageDataType[ChannelMessageType.AskUserMessage];
                await channel.askUserMessage(
`
${data.askMessage}\n\n
${data.items?.join("\n\n") || ""}
`, data.agent);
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
                await channel.toolCallBefore(data.agentName, data.toolName, data.args);
                break;
            }
            case ChannelMessageType.ToolCallSuccess: {
                const data = event.data as ChannelMessageDataType[ChannelMessageType.ToolCallSuccess];
                await channel.toolCallSuccess(data.agentName, data.toolName, data.result);
                break;
            }
            case ChannelMessageType.ToolCallFailed: {
                const data = event.data as ChannelMessageDataType[ChannelMessageType.ToolCallFailed];
                await channel.toolCallFailed(data.agentName, data.toolName, data.error);
                break;
            }
        }
    }

    /**
     * 清理指定会话的消息池（线程安全）
     * 停止消费线程，注销所有已注册的通道并移除会话
     * @param sessionId 会话 ID
     */
    public async clearSessionMessages(sessionId: string): Promise<void> {
        const pool = this.sessions.get(sessionId);
        if (!pool) {
            return;
        }

        // 停止消费线程
        pool.isRunning = false;

        // 等待消费线程结束
        if (pool.consumerThread) {
            await pool.consumerThread.catch((error) => {
                console.error(`Error waiting for consumer thread to stop:`, error);
            });
        }

        await this.withLock(pool, async () => {
            pool.channels.clear();
            pool.messageQueue = [];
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
