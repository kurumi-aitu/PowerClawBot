import { ChannelMessageType, } from "@xyxandwxx/common";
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
export class MessageOrientedMiddleware {
    /** 会话消息池映射表 */
    sessions = new Map();
    /** 消息队列最大长度 */
    MAX_QUEUE_SIZE = 50;
    /**
     * 获取或创建会话消息池（带线程安全保护）
     * @param sessionId 会话 ID
     * @returns 消息池状态
     */
    getOrCreatePool(sessionId) {
        let pool = this.sessions.get(sessionId);
        if (!pool) {
            pool = {
                channels: new Map(),
                messageQueue: [],
                isRunning: true,
                shouldStop: false,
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
     * 启动或恢复会话消息池
     * 如果消息池存在且已标记停止，则清除停止信号；如果不存在则创建新的
     * @param sessionId 会话 ID
     */
    async startSession(sessionId) {
        let pool = this.sessions.get(sessionId);
        if (pool) {
            // 如果消息池已存在，清除停止信号
            await this.withLock(pool, async () => {
                pool.shouldStop = false;
            });
        }
        else {
            // 如果不存在，创建新的消息池
            this.getOrCreatePool(sessionId);
        }
    }
    /**
     * 执行带锁的异步操作
     * @param pool 消息池状态
     * @param operation 需要执行的操作
     */
    async withLock(pool, operation) {
        const currentLock = pool.lock;
        let resolveLock;
        // 创建新的锁
        pool.lock = new Promise((resolve) => {
            resolveLock = resolve;
        });
        try {
            // 等待之前的操作完成
            await currentLock;
            // 执行当前操作
            return await operation();
        }
        finally {
            // 释放锁
            resolveLock();
        }
    }
    /**
     * 启动消费线程
     * 独立线程循环从消息队列中取出消息并分发给所有注册的通道
     * @param sessionId 会话 ID
     * @param pool 消息池状态
     */
    async startConsumerThread(sessionId, pool) {
        while (pool.isRunning) {
            try {
                // 等待一小段时间，避免空转消耗CPU
                await new Promise((resolve) => setTimeout(resolve, 10));
                let shouldCleanup = false;
                let event;
                await this.withLock(pool, async () => {
                    // 检查是否应该清理消息池
                    // 条件：收到停止信号 && 没有注册的通道 && 队列为空
                    if (pool.shouldStop && pool.channels.size === 0 && pool.messageQueue.length === 0) {
                        shouldCleanup = true;
                        pool.isRunning = false;
                        return;
                    }
                    // 如果没有注册的通道，不分发消息但继续运行（等待重新注册或停止）
                    if (pool.channels.size === 0) {
                        return;
                    }
                    // 从队列中取出消息
                    if (pool.messageQueue.length > 0) {
                        event = pool.messageQueue.shift();
                    }
                });
                // 如果需要清理，从缓存中移除消息池
                if (shouldCleanup) {
                    this.sessions.delete(sessionId);
                    console.log(`[MessageOrientedMiddleware] Session ${sessionId} pool cleaned up`);
                    break;
                }
                // 如果有消息且有通道，分发给所有通道
                if (event) {
                    const channels = Array.from(pool.channels.values());
                    const dispatchPromises = channels.map((channel) => this.dispatchEvent(channel, event).catch((error) => {
                        console.error(`Failed to dispatch message to channel:`, error);
                    }));
                    await Promise.all(dispatchPromises);
                }
            }
            catch (error) {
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
    async registerMessageChannel(sessionId, messageChannel) {
        const pool = this.getOrCreatePool(sessionId);
        return await this.withLock(pool, async () => {
            pool.channels.set(messageChannel.id, messageChannel);
            return 0;
        });
    }
    /**
     * 注销消息通道（线程安全）
     * 从指定会话的消息池中移除 IMessageChannel 实例
     * @param sessionId 会话 ID
     * @param messageChannel 要注销的消息通道（如果不指定，则清空所有通道）
     */
    async unregisterMessageChannel(sessionId, messageChannel) {
        const pool = this.sessions.get(sessionId);
        if (!pool) {
            return;
        }
        await this.withLock(pool, async () => {
            if (messageChannel) {
                pool.channels.delete(messageChannel.id);
            }
            else {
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
    async sendMessageEvent(sessionId, type, messageEvent) {
        // 获取或创建消息池（会自动启动消费线程）
        const pool = this.getOrCreatePool(sessionId);
        const event = {
            type,
            timestamp: Date.now(),
            data: messageEvent,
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
    async dispatchEvent(channel, event) {
        switch (event.type) {
            case ChannelMessageType.ChannelStart:
                await channel.startChannel();
                break;
            case ChannelMessageType.OnceDone:
                await channel.onceDone(event.data.agentName);
                break;
            case ChannelMessageType.UserMessage: {
                const data = event.data;
                await channel.userMessage(data);
                break;
            }
            case ChannelMessageType.AssistantMessage: {
                const data = event.data;
                await channel.assistantMessage(data.message, data.agentName);
                break;
            }
            case ChannelMessageType.AskAgentMessage: {
                const data = event.data;
                const msg = data.message;
                await channel.askAgentMessage(msg.content, msg.fromAgent, msg.toAgent);
                break;
            }
            case ChannelMessageType.AskUserMessage: {
                const data = event.data;
                await channel.askUserMessage(`
${data.askMessage}\n\n
${data.items?.join("\n\n") || ""}
`, data.agent);
                break;
            }
            case ChannelMessageType.Error: {
                const data = event.data;
                await channel.error(data.error);
                break;
            }
            case ChannelMessageType.Done:
                await channel.done();
                break;
            case ChannelMessageType.ToolCallBefore: {
                const data = event.data;
                await channel.toolCallBefore(data.agentName, data.toolName, data.args);
                break;
            }
            case ChannelMessageType.ToolCallSuccess: {
                const data = event.data;
                await channel.toolCallSuccess(data.agentName, data.toolName, data.result);
                break;
            }
            case ChannelMessageType.ToolCallFailed: {
                const data = event.data;
                await channel.toolCallFailed(data.agentName, data.toolName, data.error);
                break;
            }
            case ChannelMessageType.UserAnswer: {
                const data = event.data;
                await channel.userAnswer(data.agentName, data.userAnswer);
                break;
            }
        }
    }
    /**
     * 清理指定会话的消息池（优雅关闭）
     * 发送停止信号，消费线程会在队列清空且无通道注册时自动清理
     * @param sessionId 会话 ID
     */
    async clearSessionMessages(sessionId) {
        const pool = this.sessions.get(sessionId);
        if (!pool) {
            return;
        }
        // 设置停止信号
        await this.withLock(pool, async () => {
            pool.shouldStop = true;
        });
        console.log(`[MessageOrientedMiddleware] Session ${sessionId} received stop signal`);
    }
    /**
     * 检查指定会话是否存在
     * @param sessionId 会话 ID
     * @returns 会话是否存在
     */
    hasSession(sessionId) {
        return this.sessions.has(sessionId);
    }
    /**
     * 获取指定会话注册的通道数量
     * @param sessionId 会话 ID
     * @returns 注册的通道数量
     */
    getChannelCount(sessionId) {
        const pool = this.sessions.get(sessionId);
        return pool ? pool.channels.size : 0;
    }
    /**
     * 获取所有活跃的会话 ID 列表
     * @returns 会话 ID 数组
     */
    getActiveSessions() {
        return Array.from(this.sessions.keys());
    }
}
