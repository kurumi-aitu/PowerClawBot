import {
    IMessageOrientedMiddleware,
    IMessageChannel,
    ChannelMessageType,
    ChannelMessageDataType,
    ChannelMessageEvent,
    MessageConsumePosition,
    IAgent,
} from "@xyxandwxx/common";

interface SessionState {
    messageChannel?: IMessageChannel;
    messages: ChannelMessageEvent[];
    consumePosition: MessageConsumePosition;
}

/**
 * 消息面向对象中间件
 * 负责连接执行引擎和消息通道，管理消息的发送、接收和恢复
 */
export class MessageOrientedMiddleware implements IMessageOrientedMiddleware {
    private sessions: Map<string, SessionState> = new Map();

    /**
     * 注册消息通道
     * 如果是首次注册，则创建新会话；如果会话已存在，则自动从上次消费位置恢复消息传递
     * @param sessionId 会话 ID
     * @param messageChannel 消息通道
     * @returns 恢复传递的消息数量（首次注册返回 0）
     */
    async registerMessageChannel(sessionId: string, messageChannel: IMessageChannel): Promise<number> {
        let session = this.sessions.get(sessionId);
        if (!session) {
            this.sessions.set(sessionId, {
                messageChannel,
                messages: [],
                consumePosition: {
                    lastConsumedIndex: -1,
                    lastConsumeTime: Date.now(),
                },
            });
            return 0;
        }

        session.messageChannel = messageChannel;
        const startIndex = session.consumePosition.lastConsumedIndex + 1;
        const unconsumedMessages = session.messages.slice(startIndex);

        for (const message of unconsumedMessages) {
            await this.dispatchEvent(messageChannel, message);
            session.consumePosition.lastConsumedIndex++;
            session.consumePosition.lastConsumeTime = Date.now();
        }

        return unconsumedMessages.length;
    }

    /**
     * 注销消息通道
     * @param sessionId 会话 ID
     */
    unregisterMessageChannel(sessionId: string): void {
        const session = this.sessions.get(sessionId);
        if (session) {
            session.messageChannel = undefined;
        }
    }

    /**
     * 向指定会话发送消息事件
     * @param sessionId 会话 ID
     * @param messageEvent 消息事件对象
     */
    async sendMessageEvent<T extends ChannelMessageType>(
        sessionId: string,
        messageEvent: ChannelMessageDataType[T]
    ): Promise<void> {
        const type = this.inferMessageType(messageEvent);
        const event: ChannelMessageEvent = {
            type,
            timestamp: Date.now(),
            data: messageEvent as ChannelMessageEvent["data"],
        };

        let session = this.sessions.get(sessionId);
        if (!session) {
            session = {
                messages: [],
                consumePosition: {
                    lastConsumedIndex: -1,
                    lastConsumeTime: Date.now(),
                },
            };
            this.sessions.set(sessionId, session);
        }

        session.messages.push(event);

        if (session.messageChannel) {
            await this.dispatchEvent(session.messageChannel, event);
            session.consumePosition.lastConsumedIndex = session.messages.length - 1;
            session.consumePosition.lastConsumeTime = Date.now();
        }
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
                await channel.onceDone((event.data as any).agent);
                break;
            case ChannelMessageType.UserMessage: {
                const data = event.data as any;
                const msg = data.message;
                const fromAgent: IAgent | undefined = msg.fromAgent
                    ? { name: msg.fromAgent, describe: "", systemPrompt: "" }
                    : undefined;
                await channel.userMessage(msg.from || "user", msg.content, data.agent, fromAgent);
                break;
            }
            case ChannelMessageType.AssistantMessage: {
                const data = event.data as any;
                await channel.assistantMessage(data.message.content, data.agent);
                break;
            }
            case ChannelMessageType.Error: {
                const data = event.data as any;
                await channel.error(data.error.content);
                break;
            }
            case ChannelMessageType.Done:
                await channel.done();
                break;
            case ChannelMessageType.ToolCallBefore: {
                const data = event.data as any;
                await channel.toolCallBefore(data.agent, data.toolName, data.args);
                break;
            }
            case ChannelMessageType.ToolCallSuccess: {
                const data = event.data as any;
                await channel.toolCallSuccess(data.agent, data.toolName, data.result);
                break;
            }
            case ChannelMessageType.ToolCallFailed: {
                const data = event.data as any;
                await channel.toolCallFailed(data.agent, data.toolName, data.error);
                break;
            }
        }
    }

    /**
     * 获取指定会话的消息消费位置
     * @param sessionId 会话 ID
     * @returns 消费位置信息，如果会话不存在则返回 undefined
     */
    getConsumePosition(sessionId: string): MessageConsumePosition | undefined {
        return this.sessions.get(sessionId)?.consumePosition;
    }

    /**
     * 更新指定会话的消息消费位置
     * @param sessionId 会话 ID
     * @param position 新的消费位置
     */
    updateConsumePosition(sessionId: string, position: number): void {
        const session = this.sessions.get(sessionId);
        if (session) {
            session.consumePosition.lastConsumedIndex = position;
            session.consumePosition.lastConsumeTime = Date.now();
        }
    }

    /**
     * 获取指定会话未消费的消息事件列表
     * @param sessionId 会话 ID
     * @returns 未消费的消息事件数组
     */
    getUnconsumedMessageEvents(sessionId: string): ChannelMessageEvent[] {
        const session = this.sessions.get(sessionId);
        if (!session) {
            return [];
        }
        const startIndex = session.consumePosition.lastConsumedIndex + 1;
        return session.messages.slice(startIndex);
    }

    /**
     * 清理指定会话的消息历史
     * @param sessionId 会话 ID
     * @param keepRecentCount 保留最近的消息数量，默认为 0（全部清理）
     */
    clearSessionMessages(sessionId: string, keepRecentCount: number = 0): void {
        const session = this.sessions.get(sessionId);
        if (!session) {
            return;
        }

        if (keepRecentCount <= 0) {
            session.messages = [];
            session.consumePosition.lastConsumedIndex = -1;
        } else {
            const startIndex = Math.max(0, session.messages.length - keepRecentCount);
            session.messages = session.messages.slice(startIndex);
            session.consumePosition.lastConsumedIndex = Math.min(
                session.consumePosition.lastConsumedIndex,
                session.messages.length - 1
            );
        }
        session.consumePosition.lastConsumeTime = Date.now();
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
     * 获取所有活跃的会话 ID 列表
     * @returns 会话 ID 数组
     */
    getActiveSessions(): string[] {
        return Array.from(this.sessions.keys());
    }
}
