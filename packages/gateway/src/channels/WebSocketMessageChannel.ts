import { IAgent, IMessageChannel, IMessageEngineContext, ILogger, messageEngineContextId, loggerId, MessageSession } from "@xyxandwxx/common";
import { WebSocket } from 'ws';
import { standaloneService } from "@xyxandwxx/autofac";

export class WebSocketMessageChannel implements IMessageChannel {
    private ws: WebSocket;
    private sessionId: string;
    private logger: ILogger | undefined;
    private messageEngineContext: IMessageEngineContext | undefined;

    constructor(ws: WebSocket, sessionId: string) {
        this.ws = ws;
        this.sessionId = sessionId;
        this.logger = standaloneService.get<ILogger>(loggerId);
        this.messageEngineContext = standaloneService.get<IMessageEngineContext>(messageEngineContextId);
    }

    /**
     * 启动消息通道
     */
    public async startChannel(): Promise<void> {
        this.logger?.debug(`[WebSocketChannel] Starting channel for session ${this.sessionId}`);

        // 发送欢迎消息
        this.ws.send(JSON.stringify({
            type: 'system',
            message: 'Connected to Power Claw Bot',
            sessionId: this.sessionId,
            timestamp: new Date().toISOString()
        }));

        // 监听客户端消息
        this.ws.on('message', async (data: Buffer) => {
            try {
                const message = JSON.parse(data.toString());
                await this.handleClientMessage(message);
            } catch (error) {
                this.logger?.error('[WebSocketChannel] Error handling message:', error);
                await this.error('Failed to process message');
            }
        });

        // 监听连接关闭
        this.ws.on('close', () => {
            this.logger?.debug(`[WebSocketChannel] Connection closed for session ${this.sessionId}`);
        });

        // 监听错误
        this.ws.on('error', (error) => {
            this.logger?.error('[WebSocketChannel] WebSocket error:', error);
        });
    }

    /**
     * 处理客户端消息
     */
    private async handleClientMessage(message: any): Promise<void> {
        const { type, content, agentName = 'main', documents = [] } = message;

        if (type === 'user_message') {
            // 创建会话对象
            const session: MessageSession = {
                sessionId: this.sessionId,
                newMessage: content,
                agentName,
                documents,
                from: 'websocketChannel',
                messageId: `${this.sessionId}-${Date.now()}`
            };

            // 通过消息引擎处理
            await this.messageEngineContext?.run(session, this);
        }
    }

    /**
     * AI 一次回答结束
     */
    public async onceDone(agent: IAgent): Promise<void> {
        this.ws.send(JSON.stringify({
            type: 'agent_done',
            agent: agent.name,
            timestamp: new Date().toISOString()
        }));
    }

    /**
     * 发送用户消息
     */
    public async userMessage(message: String, agent: IAgent): Promise<void> {
        this.ws.send(JSON.stringify({
            type: 'user_message',
            message: message.toString(),
            agent: agent.name,
            timestamp: new Date().toISOString()
        }));
    }

    /**
     * 发送助手消息
     */
    public async assistantMessage(message: String, agent: IAgent): Promise<void> {
        this.ws.send(JSON.stringify({
            type: 'assistant_message',
            message: message.toString(),
            agent: agent.name,
            timestamp: new Date().toISOString()
        }));
    }

    /**
     * 发送错误消息
     */
    public async error(error: String): Promise<void> {
        this.ws.send(JSON.stringify({
            type: 'error',
            message: error.toString(),
            timestamp: new Date().toISOString()
        }));
    }

    /**
     * 发送完成消息
     */
    public async done(): Promise<void> {
        this.ws.send(JSON.stringify({
            type: 'done',
            timestamp: new Date().toISOString()
        }));
    }

    /**
     * 检查连接是否活跃
     */
    public isActive(): boolean {
        return this.ws.readyState === WebSocket.OPEN;
    }
}
