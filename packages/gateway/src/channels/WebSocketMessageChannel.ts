import { IAgent, IMessageChannel, IMessageEngineContext, ILogger, messageEngineContextId, loggerId, MessageSession, IWorkflowPromptContextManager, workflowPromptContextManagerId } from "@xyxandwxx/common";
import { WebSocket } from 'ws';
import { standaloneService } from "@xyxandwxx/autofac";
import { verifyToken } from '../utils/auth';
import { WebTransportServer } from "./transport/WsTransport";
import { BaseController, RequestAttribute } from "@xyxandwxx/transport";

export class WebSocketMessageChannel extends BaseController implements IMessageChannel {
    /**
     * WebSocket 传输通道
     */
    private transport: WebTransportServer;

    /**
     * 会话 ID
     */
    private sessionId: string;

    /**
     * 日志记录器
     */
    private logger: ILogger | undefined;

    /**
     * 消息引擎上下文
     */
    private messageEngineContext: IMessageEngineContext | undefined;

    /**
     * 上下文管理器
     */
    private contextManager: IWorkflowPromptContextManager | undefined;

    /**
     * 是否已认证
     */
    private authenticated: boolean = false;

    /**
     * 用户名
     */
    private username: string | undefined;

    /**
     * 用户 ID
     */
    private userId: string | undefined;

    /**
     * 认证成功后的回调
     */
    private onAuthSuccess: (() => void) | undefined;

    constructor(ws: WebSocket, token: string, sessionId?: string) {
        super('messageChannel');

        this.logger = standaloneService.get<ILogger>(loggerId);
        this.messageEngineContext = standaloneService.get<IMessageEngineContext>(messageEngineContextId);
        this.contextManager = standaloneService.get<IWorkflowPromptContextManager>(workflowPromptContextManagerId);

        // 尝试从 token 或 sessionId 获取用户名
        this.username = this.getUserNameByToken(token) || (sessionId && this.extractUsernameFromSessionId(sessionId)) || 'anonymous';
        this.sessionId = sessionId || this.generateSessionId(this.username);

        // 创建 transport 并注册控制器
        this.transport = new WebTransportServer(this.username, ws as any);
        this.transport.registerController(this);
        this.transport.showLog = false;
    }

    // ==================== Transport 方法注册 ====================

    /**
     * 从 WebSocket 接收用户消息
     * 前端通过 transport.request('messageChannel/fromWebUserMessage', [userMessage]) 调用
     * @param message 用户消息
     */
    @RequestAttribute('messageChannel', 'fromWebUserMessage')
    public async fromWebUserMessage(message: string): Promise<void> {
        if (!this.authenticated) {
            this.logger?.warn('[WebSocketChannel] Received message before authentication');
            throw new Error('Not authenticated');
        }

        this.logger?.debug(`[WebSocketChannel] Received user message: ${message}`);

        // 创建会话对象
        const session: MessageSession = {
            sessionId: this.sessionId,
            newMessage: message,
            agentName: 'main',
            documents: [],
            from: 'websocketChannel',
            messageId: `${this.sessionId}-${Date.now()}`
        };

        // 通过消息引擎处理
        await this.messageEngineContext?.run(session, this);
    }

    /**
     * 处理 Pong 消息（心跳响应）
     * 前端通过 transport.request('messageChannel/onPong') 或 transport.send('messageChannel/onPong') 调用
     */
    @RequestAttribute('messageChannel', 'onPong')
    public async onPong(): Promise<boolean> {
        // this.logger?.debug('[WebSocketChannel] Pong received');
        return true;
    }

    /**
     * 处理认证请求
     * 前端通过 transport.request('messageChannel/auth', [accessToken, sessionId]) 调用
     * @param accessToken 访问令牌
     * @param clientSessionId 客户端传来的 sessionId（可选）
     */
    @RequestAttribute('messageChannel', 'auth')
    public async handleAuth(accessToken: string, clientSessionId?: string): Promise<{ success: boolean; sessionId: string; username?: string; message?: string }> {
        try {
            if (!accessToken) {
                this.logger?.error('[WebSocketChannel] Access token is required');
                return { success: false, sessionId: this.sessionId, message: 'Access token is required' };
            }

            // 验证 JWT token
            const payload = verifyToken(accessToken);
            this.username = payload.username;
            this.userId = payload.userId;

            // 恢复或创建 sessionId
            let isNewSession = false;

            if (clientSessionId) {
                // 验证 sessionId 是否属于该用户
                const extractedUser = this.extractUsernameFromSessionId(clientSessionId);
                if (extractedUser !== this.username) {
                    this.logger?.error('[WebSocketChannel] Invalid sessionId for this user');
                    return { success: false, sessionId: this.sessionId, message: 'Invalid sessionId for this user' };
                }
                this.sessionId = clientSessionId;
            } else {
                // 获取最新会话或创建新会话
                const latestSession = await this.contextManager?.getUserLatestSession(this.username);
                if (latestSession) {
                    this.sessionId = latestSession;
                } else {
                    // 没有现有会话，创建新会话
                    this.sessionId = this.generateSessionId(this.username);
                    isNewSession = true;
                }
            }

            // 如果是新会话，创建并保存上下文
            if (isNewSession && this.contextManager) {
                const session: MessageSession = {
                    sessionId: this.sessionId,
                    newMessage: '',
                    agentName: 'main',
                    documents: [],
                    from: 'websocketChannel',
                    messageId: `${this.sessionId}-${Date.now()}`
                };
                const context = await this.contextManager.createContext(session, this);
                await this.contextManager.saveContext(context);
                this.logger?.debug(`[WebSocketChannel] Created and saved new context for session: ${this.sessionId}`);
            }

            this.authenticated = true;

            this.logger?.info(`[WebSocketChannel] User authenticated: ${this.username}, sessionId: ${this.sessionId}`);

            // 触发认证成功回调
            this.onAuthSuccess?.();

            return {
                success: true,
                sessionId: this.sessionId,
                username: this.username,
                message: 'Authentication successful'
            };

        } catch (error) {
            this.logger?.error('[WebSocketChannel] Authentication failed:', error);
            return {
                success: false,
                sessionId: this.sessionId,
                message: 'Authentication failed: Invalid or expired token'
            };
        }
    }

    // ==================== IMessageChannel 接口实现 ====================

    /**
     * 启动消息通道
     */
    public async startChannel(): Promise<void> {
        this.logger?.debug(`[WebSocketChannel] Starting channel, waiting for authentication...`);

        // 启动 transport（开始监听 WebSocket 消息）
        await this.transport.start();

        this.logger?.debug(`[WebSocketChannel] Channel started for session ${this.sessionId}, user: ${this.username}`);
    }

    /**
     * AI 一次回答结束
     * @param agent 智能体
     */
    public async onceDone(agent: IAgent): Promise<void> {
        await this.sendNotification('agent_done', {
            agent: agent.name,
            timestamp: new Date().toISOString()
        });
    }

    /**
     * 发送用户消息到前端
     * @param message 消息内容
     * @param agent 智能体
     */
    public async userMessage(message: String, agent: IAgent): Promise<void> {
        await this.sendNotification('user_message', {
            message: message.toString(),
            agent: agent.name,
            timestamp: new Date().toISOString()
        });
    }

    /**
     * 发送助手消息到前端
     * @param message 消息内容
     * @param agent 智能体
     */
    public async assistantMessage(message: String, agent: IAgent): Promise<void> {
        await this.sendNotification('assistant_message', {
            message: message.toString(),
            agent: agent.name,
            timestamp: new Date().toISOString()
        });
    }

    /**
     * 发送错误消息到前端
     * @param error 错误内容
     */
    public async error(error: String): Promise<void> {
        await this.sendNotification('error', {
            message: error.toString(),
            timestamp: new Date().toISOString()
        });
    }

    /**
     * 发送完成消息到前端
     */
    public async done(): Promise<void> {
        await this.sendNotification('done', {
            timestamp: new Date().toISOString()
        });
    }

    // ==================== 私有辅助方法 ====================

    /**
     * 发送通知消息到前端
     * @param type 消息类型
     * @param data 消息数据
     */
    private async sendNotification(type: string, data: Record<string, any>): Promise<void> {
        try {
            // 使用 request 方式发送消息，或者使用底层的 postMessage
            // 这里我们使用 request 调用前端的处理方法（如果前端有注册）
            // 或者使用自定义的消息格式通过 transport 发送
            const message = JSON.stringify({ type, ...data });
            (this.transport as any).middler?.postMessage(message);
        } catch (err) {
            this.logger?.error('[WebSocketChannel] Failed to send notification:', err);
        }
    }

    /**
     * 从 token 获取用户名（不验证，仅解码）
     * @param token JWT token
     * @returns 用户名
     */
    private getUserNameByToken(token: string): string | undefined {
        try {
            const payload = verifyToken(token);
            return payload.username;
        } catch {
            return undefined;
        }
    }

    /**
     * 生成 sessionId
     * 格式：<username><timestamp>
     * @param username 用户名
     * @returns sessionId
     */
    private generateSessionId(username: string): string {
        return `${username}${Date.now()}`;
    }

    /**
     * 从 sessionId 中提取用户名
     * @param sessionId 会话 ID
     * @returns 用户名
     */
    private extractUsernameFromSessionId(sessionId: string): string {
        const match = sessionId.match(/^(.+?)(\d+)$/);
        return match ? match[1] : '';
    }

    /**
     * 检查连接是否活跃
     */
    public isActive(): boolean {
        return !this.transport.disposed;
    }
}
