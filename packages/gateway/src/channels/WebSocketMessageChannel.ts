import { IAgent, IMessageChannel, IMessageEngineContext, ILogger, messageEngineContextId, loggerId, MessageSession, IWorkflowPromptContextManager, workflowPromptContextManagerId } from "@xyxandwxx/common";
import { WebSocket } from 'ws';
import { standaloneService } from "@xyxandwxx/autofac";
import { verifyToken } from '../utils/auth';

export class WebSocketMessageChannel implements IMessageChannel {
    private ws: WebSocket;
    private sessionId: string;
    private logger: ILogger | undefined;
    private messageEngineContext: IMessageEngineContext | undefined;

    /** 是否已认证 */
    private authenticated: boolean = false;

    /** 用户名 */
    private username: string | undefined;

    /** 用户 ID */
    private userId: string | undefined;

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
        this.logger?.debug(`[WebSocketChannel] Starting channel, waiting for authentication...`);

        // 不立即发送欢迎消息，等待认证

        // 监听客户端消息
        this.ws.on('message', async (data: Buffer) => {
            try {
                const message = JSON.parse(data.toString());

                // 未认证时只接受认证消息
                if (!this.authenticated) {
                    if (message.type === 'auth') {
                        await this.handleAuth(message);
                    } else {
                        this.ws.send(JSON.stringify({
                            type: 'auth_error',
                            message: 'Authentication required',
                            timestamp: new Date().toISOString()
                        }));
                    }
                    return;
                }

                // 已认证，处理正常消息
                if (message.type === 'ping') {
                    // 回复 pong
                    this.ws.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
                    return;
                }
                await this.handleClientMessage(message);
            } catch (error) {
                this.logger?.error('[WebSocketChannel] Error handling message:', error);
                await this.error('Failed to process message');
            }
        });

        // 监听连接关闭
        this.ws.on('close', () => {
            this.logger?.debug(`[WebSocketChannel] Connection closed for session ${this.sessionId}, user: ${this.username}`);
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

    /**
     * 处理认证消息
     * @param message 认证消息
     */
    private async handleAuth(message: any): Promise<void> {
        try {
            const { accessToken, sessionId } = message;

            if (!accessToken) {
                this.ws.send(JSON.stringify({
                    type: 'auth_error',
                    message: 'Access token is required',
                    timestamp: new Date().toISOString()
                }));
                this.logger?.error('[WebSocketChannel] Access token is required');
                this.ws.close();
                return;
            }

            // 验证 JWT token
            const payload = verifyToken(accessToken);
            this.username = payload.username;
            this.userId = payload.userId;

            // 恢复或创建 sessionId
            const contextManager = standaloneService.get<IWorkflowPromptContextManager>(workflowPromptContextManagerId);
            let isNewSession = false;

            if (sessionId) {
                // 验证 sessionId 是否属于该用户
                const extractedUser = this.extractUsernameFromSessionId(sessionId);
                if (extractedUser !== this.username) {
                    this.ws.send(JSON.stringify({
                        type: 'auth_error',
                        message: 'Invalid sessionId for this user',
                        timestamp: new Date().toISOString()
                    }));
                    this.logger?.error('[WebSocketChannel] Invalid sessionId for this user');
                    this.ws.close();
                    return;
                }
                this.sessionId = sessionId;
            } else {
                // 获取最新会话或创建新会话
                const latestSession = await contextManager?.getUserLatestSession(this.username);
                if (latestSession) {
                    this.sessionId = latestSession;
                } else {
                    // 没有现有会话，创建新会话
                    this.sessionId = this.generateSessionId(this.username);
                    isNewSession = true;
                }
            }

            // 如果是新会话，创建并保存上下文
            if (isNewSession && contextManager) {
                const session: MessageSession = {
                    sessionId: this.sessionId,
                    newMessage: '',
                    agentName: 'main',
                    documents: [],
                    from: 'websocketChannel',
                    messageId: `${this.sessionId}-${Date.now()}`
                };
                const context = await contextManager.createContext(session, this);
                await contextManager.saveContext(context);
                this.logger?.debug(`[WebSocketChannel] Created and saved new context for session: ${this.sessionId}`);
            }

            this.authenticated = true;

            // 发送认证成功消息
            this.ws.send(JSON.stringify({
                type: 'auth_success',
                sessionId: this.sessionId,
                username: this.username,
                message: 'Authentication successful',
                timestamp: new Date().toISOString()
            }));

            this.logger?.info(`[WebSocketChannel] User authenticated: ${this.username}, sessionId: ${this.sessionId}`);

        } catch (error) {
            this.logger?.error('[WebSocketChannel] Authentication failed:', error);
            this.ws.send(JSON.stringify({
                type: 'auth_error',
                message: 'Authentication failed: Invalid or expired token',
                timestamp: new Date().toISOString()
            }));
            this.logger?.error('[WebSocketChannel] Authentication failed: Invalid or expired token');
            this.ws.close();
        }
    }

    /**
     * 生成 sessionId
     * 格式：<username><timestamp>
     * @param username 用户名
     * @returns sessionId
     * @private
     */
    private generateSessionId(username: string): string {
        return `${username}${Date.now()}`;
    }

    /**
     * 从 sessionId 中提取用户名
     * @param sessionId 会话 ID
     * @returns 用户名
     * @private
     */
    private extractUsernameFromSessionId(sessionId: string): string {
        const match = sessionId.match(/^(.+?)(\d+)$/);
        return match ? match[1] : '';
    }
}
