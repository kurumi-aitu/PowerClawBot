import { IMessageChannel, ILogger, agentRuntimeId, loggerId, MessageSession, IWorkflowPromptContextManager, workflowPromptContextManagerId, IAgentRuntime, messageMiddlewareId, userManagerId, IUserManager, IUser } from "@xyxandwxx/common";
import { WebSocket } from 'ws';
import { autoWired, standaloneService } from "@xyxandwxx/autofac";
import { verifyToken } from '../utils/auth.js';
import { WebTransportServer } from "./transport/WsTransport.js";
import { MessageOrientedMiddleware } from "@xyxandwxx/execute";
import { UserManager } from "@/managers/UserManager.js";
import { v4 as uuidv4 } from 'uuid';

/**
 * WebSocket 消息通道
 */
export class WebSocketMessageChannel implements IMessageChannel {
    /**
     * 消息通道唯一标识
     */
    id: string;

    /**
     * WebSocket 传输通道
     */
    private transport: WebTransportServer;

    /**
     * 会话 ID
     */
    private sessionId?: string;

    /**
     * 日志记录器
     */
    private logger: ILogger;

    /**
     * 消息引擎上下文
     */
    private agentRuntime: IAgentRuntime;

    /**
     * 消息引擎中间件
     */
    private messageMiddleware: MessageOrientedMiddleware;

    /**
     * 上下文管理器
     */
    private contextManager: IWorkflowPromptContextManager;
    /**
     * 用户管理器
     */
    private userManager: IUserManager;
    /**
     * 用户信息
     */
    private user : IUser | undefined;
    /**
     * 访问令牌
     */
    private accessToken: string;

    constructor(ws: WebSocket, token: string, sessionId?: string) {
        this.id = uuidv4();
        this.logger = standaloneService.get<ILogger>(loggerId);
        this.agentRuntime = standaloneService.get<IAgentRuntime>(agentRuntimeId);
        this.messageMiddleware = standaloneService.get<MessageOrientedMiddleware>(messageMiddlewareId);
        this.contextManager = standaloneService.get<IWorkflowPromptContextManager>(workflowPromptContextManagerId);
        this.userManager = standaloneService.get<IUserManager>(userManagerId);

        this.sessionId = sessionId;
        // 创建 transport 并注册控制器
        this.transport = new WebTransportServer('WebSocketChannel', ws as any);
        this.transport.registerHandleMethodWithThis('messageChannel/handleAuth', this.handleAuth, this);
        this.transport.registerHandleMethodWithThis('messageChannel/fromWebUserMessage', this.fromWebUserMessage, this);
        this.transport.registerHandleMethodWithThis('messageChannel/onPong', this.onPong, this);
        this.transport.registerHandleMethodWithThis('messageChannel/startNewSession', this.startNewSession, this);
        this.transport.registerHandleMethodWithThis('messageChannel/startChannel', this.startChannel, this);
        this.transport.registerHandleMethodWithThis('onWeb/terminateSession', this.terminateSession, this);
        this.transport.registerHandleMethodWithThis('messageChannel/switchToHistory', this.switchToHistory, this);
        this.transport.registerHandleMethodWithThis('messageChannel/getUserHistorySessions', this.getUserHistorySessions, this);
        this.transport.showLog = false;

        this.transport.onCloseEvent = () => {
            this.logger?.info(`[WebSocketChannel] ${this.id} 连接关闭`);
            if(this.sessionId) {
                this.messageMiddleware?.unregisterMessageChannel(this.sessionId);
            }   
        };
        this.accessToken = token;
        this.transport.start();
    }

    // ==================== Transport 方法注册 ====================

    /**
     * 从 WebSocket 接收用户消息
     * 前端通过 transport.request('messageChannel/fromWebUserMessage', [userMessage, agentName?]) 调用
     * @param message 用户消息
     */
    public async fromWebUserMessage(message: string, agentName?: string): Promise<void> {
        if (!this.user) {
            this.logger?.warn('[WebSocketChannel] 接受消息前未认证');
            throw new Error('未认证');
        }

        if(!this.user.agent && !agentName) {
            this.logger?.warn('[WebSocketChannel] 接受消息前未指定智能体');
            throw new Error('未指定智能体');
        }
        agentName = agentName || this.user.agent;

        if(!this.sessionId) {
            this.logger?.warn('[WebSocketChannel] 接受消息前未指定会话ID');
            throw new Error('未指定会话ID');
        }

        this.logger?.debug(`[WebSocketChannel] 接受用户消息: ${message}`);

        // 先发送用户消息确认给前端（from='user' 表示这是用户发送的消息，不是agent间消息）
        await this.sendNotification('onWeb/userMessage', 'user', message, agentName || 'main');

        // 创建会话对象
        const session: MessageSession = {
            sessionId: this.sessionId!,
            newMessage: message,
            agentName: agentName || 'main',
            documents: [],
            from: 'websocketChannel',
            messageId: `${this.sessionId}-${Date.now()}`
        };

        // 通过消息引擎处理（不等待完成，让处理在后台进行）
        // 前端会通过 done() 回调判断对话是否结束
        this.agentRuntime?.run(session).catch((error) => {
            this.logger?.error('[WebSocketChannel] Message processing error:', error);
            this.error(`Message processing failed: ${error instanceof Error ? error.message : String(error)}`).catch(err => {
                this.logger?.error('[WebSocketChannel] Failed to send error message:', err);
            });
        });
    }

    /**
     * 处理 Pong 消息（心跳响应）
     * 前端通过 transport.request('messageChannel/onPong') 或 transport.send('messageChannel/onPong') 调用
     */
    public async onPong(): Promise<boolean> {
        return true;
    }

    /**
     * 开始新会话
     * 前端通过 transport.request('messageChannel/startNewSession') 调用
     */
    public async startNewSession(): Promise<{ success: boolean; sessionId: string; message?: string }> {
        if (!this.user) {
            this.logger?.warn('[WebSocketChannel] Start new session before authentication');
            return { success: false, sessionId: this.sessionId || '', message: '未认证' };
        }

        try {
            // 生成新的 sessionId
            const newSessionId = this.generateSessionId();
            const oldSessionId = this.sessionId || '';

            this.logger?.info(`[WebSocketChannel] Starting new session for user: ${this.user.username}, old session: ${oldSessionId}, new session: ${newSessionId}`);

            // 更新当前 sessionId
            this.sessionId = newSessionId;
            // 注销旧会话
            await this.messageMiddleware.unregisterMessageChannel(oldSessionId);

            // 创建新的上下文
            const session: MessageSession = {
                sessionId: this.sessionId!,
                newMessage: '',
                agentName: 'main',
                documents: [],
                from: 'websocketChannel',
                messageId: `${this.sessionId}-${Date.now()}`
            };

            const context = await this.contextManager!.createContext(session);
            await this.contextManager!.saveContext(context);
            
            await this.messageMiddleware.registerMessageChannel(this.sessionId, this);
            this.logger?.info(`[WebSocketChannel] Created and saved new context for session: ${this.sessionId}, register session middleware`);

            return {
                success: true,
                sessionId: this.sessionId,
                message: '新的会话已成功创建'
            };

        } catch (error) {
            this.logger?.error(`[WebSocketChannel] ${this.id} 创建新会话失败:`, error);
            return {
                success: false,
                sessionId: this.sessionId || '',
                message: '创建新会话失败: ' + (error instanceof Error ? error.message : String(error))
            };
        }
    }

    /**
     * 处理认证请求
     * 前端通过 transport.request('messageChannel/auth', [accessToken, sessionId]) 调用
     * @param accessToken 访问令牌
     */
    public async handleAuth(accessToken: string): Promise<{ success: boolean; message?: string, sessionId? : string, code?: string }> {
        try {
            if (!accessToken) {
                this.logger?.error('[WebSocketChannel] Access token is required');
                return { success: false, sessionId: this.sessionId, message: '必须传入访问令牌', code: 'TOKEN_MISSING' };
            }

            // 验证 JWT token
            const payload = verifyToken(accessToken);
            this.user = await this.userManager!.getUser(payload.username);

            // 获取或者创建工作流会话
            await this.getOrCreateWorkflowSession();
            
            this.logger?.info(`[WebSocketChannel] User authenticated: ${this.user?.username}, sessionId: ${this.sessionId}, register session middleware, id: ${this.id}`);

            return {
                success: true,
                sessionId: this.sessionId,
                message: 'Authentication successful'
            };

        } catch (error) {
            this.logger?.error('[WebSocketChannel] Authentication failed:', error);

            // 检测 JWT 过期错误
            const errorMessage = error instanceof Error ? error.message : String(error);
            if (errorMessage.includes('jwt expired') || errorMessage.includes('expired')) {
                return {
                    success: false,
                    sessionId: this.sessionId,
                    code: 'TOKEN_EXPIRED',
                    message: '令牌已过期，请重新登录'
                };
            }

            // 检测 JWT 无效错误
            if (errorMessage.includes('invalid') || errorMessage.includes('signature')) {
                return {
                    success: false,
                    sessionId: this.sessionId,
                    code: 'TOKEN_INVALID',
                    message: '令牌无效，请重新登录'
                };
            }

            return {
                success: false,
                sessionId: this.sessionId,
                code: 'AUTH_FAILED',
                message: '认证失败: ' + errorMessage
            };
        }
    }

    /**
     * 获取或者创建工作流会话
     */
    private async getOrCreateWorkflowSession() {
        if(!this.sessionId) {
            this.sessionId = await this.contextManager!.getUserLatestSession(this.user!.username);
        }
        // 如果还是没有sessionId, 则创建新会话
        if(!this.sessionId) {
            this.sessionId = this.generateSessionId();
            const context = await this.contextManager!.createContext({
                sessionId: this.sessionId,
                newMessage: '',
                agentName: this.user!.agent,
                documents: [],
                from: 'websocketChannel',
                messageId: `${this.sessionId}-${Date.now()}`
            });
            await this.contextManager!.saveContext(context);
        }
    }

    // ==================== IMessageChannel 接口实现 ====================

    /**
     * 启动消息通道
     */
    public async startChannel(): Promise<void> {
        await this.messageMiddleware.registerMessageChannel(this.sessionId!, this);
        this.logger?.info(`[WebSocketChannel] ${this.id} 启动消息通道, sessionId: ${this.sessionId}`);
    }

    /**
     * AI 一次回答结束
     * @param agentName 智能体名称
     */
    public async onceDone(agentName: string): Promise<void> {
        await this.sendNotification('onWeb/agentDone', agentName);
    }

    /**
     * 发送用户消息到前端
     * @param from 消息来源(用户 | 智能体)
     * @param message 消息内容
     * @param agentName 智能体名称
     * @param fromAgentName 消息来源的智能体名称
     */
    public async userMessage(from : 'user' | 'agent', message: string, agentName: string, fromAgentName? : string): Promise<void> {
        await this.sendNotification('onWeb/userMessage', from, message, agentName, fromAgentName);
    }

    /**
     * 发送智能体间消息到前端
     * @param message 消息内容
     * @param fromAgent 来源智能体名称
     * @param toAgent 目标智能体名称
     * @param agent 当前处理智能体
     */
    public async askAgentMessage(message: string, fromAgent: string, toAgent: string): Promise<void> {
        await this.sendNotification('onWeb/askAgentMessage', message, fromAgent, toAgent);
    }

    /**
     * 发送智能体询问用户消息到前端
     * @param message 消息内容
     * @param agentName 智能体名称
     */
    public async askUserMessage(message: string, agentName: string): Promise<void> {
        await this.sendNotification('onWeb/askUserMessage', message, agentName);
    }

    /**
     * 发送用户回答智能体消息到前端
     * @param agentName 智能体名称
     * @param userAnswer 用户回答内容
     */
    public async userAnswer(agentName: string, userAnswer: string): Promise<void> {
        await this.sendNotification('onWeb/userAnswer', agentName, userAnswer);
    }

    /**
     * 发送助手消息到前端
     * @param message 消息内容
     * @param agentName 智能体名称
     */
    public async assistantMessage(message: String, agentName: string): Promise<void> {
        await this.sendNotification('onWeb/assistantMessage', message.toString(), agentName);
    }

    /**
     * 发送错误消息到前端
     * @param error 错误内容
     */
    public async error(error: String): Promise<void> {
        await this.sendNotification('onWeb/errorMessage', error.toString());
    }

    /**
     * 发送完成消息到前端
     */
    public async done(): Promise<void> {
        await this.sendNotification('onWeb/done');
    }

    /**
     * 工具调用前事件
     * @param agentName 智能体名称
     * @param toolName 工具名称
     * @param args 工具参数（已截断）
     */
    public async toolCallBefore(agentName: string, toolName: string, args: string): Promise<void> {
        await this.sendNotification('onWeb/toolCallBefore', agentName, toolName, args);
    }

    /**
     * 工具调用成功事件
     * @param agentName 智能体名称
     * @param toolName 工具名称
     * @param result 工具执行结果（已截断）
     */
    public async toolCallSuccess(agentName: string, toolName: string, result: string): Promise<void> {
        await this.sendNotification('onWeb/toolCallSuccess', agentName, toolName, result);
    }

    /**
     * 工具调用失败事件
     * @param agentName 智能体名称
     * @param toolName 工具名称
     * @param error 错误信息（已截断）
     */
    public async toolCallFailed(agentName: string, toolName: string, error: string): Promise<void> {
        await this.sendNotification('onWeb/toolCallFailed', agentName, toolName, error);
    }

    // ==================== 私有辅助方法 ====================

    /**
     * 发送通知消息到前端
     * 使用 request 调用前端的处理方法
     * @param method 方法路径
     * @param args 参数列表
     */
    private async sendNotification(method: string, ...args: any[]): Promise<void> {
        try {
            // 使用 request 方式调用前端注册的处理方法
            await this.transport.request(method, args);
        } catch (err) {
            // 前端可能没有注册对应的处理器，记录日志但不抛出错误
            this.logger?.debug(`[WebSocketChannel] Failed to send notification to ${method}:`, err);
        }
    }

 

    /**
     * 生成 sessionId
     * 格式：<username><timestamp>
     * @returns sessionId
     */
    private generateSessionId(): string {
        return `${this.user!.username}${Date.now()}`;
    }


    /**
     * 检查连接是否活跃
     */
    public isActive(): boolean {
        return !this.transport.disposed;
    }

    // ==================== 会话终止 ====================


    /**
     * 终止当前会话
     */
    public async terminateSession(): Promise<void> {
        this.logger?.info(`[WebSocketChannel] Terminating session: ${this.sessionId}`);
        // 尝试终止运行
        if (this.sessionId) {
            await this.agentRuntime.terminate(this.sessionId);
        }
    }

    /**
     * 切换到历史会话
     * 前端通过 transport.request('messageChannel/switchToHistory', [sessionId]) 调用
     * @param targetSessionId 目标会话ID
     */
    public async switchToHistory(targetSessionId: string): Promise<{ success: boolean; message?: string; sessionId?: string }> {
        if (!this.user) {
            this.logger?.warn('[WebSocketChannel] Switch to history before authentication');
            return { success: false, message: '未认证' };
        }

        if (!targetSessionId) {
            this.logger?.warn('[WebSocketChannel] Target sessionId is required');
            return { success: false, message: '目标会话ID不能为空' };
        }

        try {
            const oldSessionId = this.sessionId || '';

            this.logger?.info(`[WebSocketChannel] Switching session from ${oldSessionId} to ${targetSessionId} for user: ${this.user.username}`);

            // 验证目标会话是否存在
            const targetContext = await this.contextManager.getContext(targetSessionId);
            if (!targetContext) {
                this.logger?.warn(`[WebSocketChannel] Target session not found: ${targetSessionId}`);
                return {
                    success: false,
                    message: '目标会话不存在'
                };
            }

            // 验证目标会话是否属于当前用户
            const targetUsername = targetContext.username || this.extractUsernameFromSessionId(targetSessionId);
            if (targetUsername !== this.user.username) {
                this.logger?.warn(`[WebSocketChannel] User ${this.user.username} attempted to switch to session ${targetSessionId} owned by ${targetUsername}`);
                return {
                    success: false,
                    message: '无权访问该会话'
                };
            }

            // 注销旧会话的消息通道
            if (oldSessionId) {
                await this.messageMiddleware.unregisterMessageChannel(oldSessionId);
                this.logger?.debug(`[WebSocketChannel] Unregistered message channel for old session: ${oldSessionId}`);
            }

            // 更新当前 sessionId
            this.sessionId = targetSessionId;

            // 注册新会话的消息通道
            await this.messageMiddleware.registerMessageChannel(this.sessionId, this);
            this.logger?.info(`[WebSocketChannel] Registered message channel for new session: ${this.sessionId}`);

            return {
                success: true,
                sessionId: this.sessionId,
                message: '切换会话成功'
            };

        } catch (error) {
            this.logger?.error(`[WebSocketChannel] Failed to switch to history session:`, error);
            return {
                success: false,
                message: '切换会话失败: ' + (error instanceof Error ? error.message : String(error))
            };
        }
    }

    /**
     * 获取用户的会话历史列表
     * 前端通过 transport.request('messageChannel/getUserHistorySessions') 调用
     */
    public async getUserHistorySessions(): Promise<{ success: boolean; sessions?: any[]; message?: string }> {
        if (!this.user) {
            this.logger?.warn('[WebSocketChannel] Get user history sessions before authentication');
            return { success: false, message: '未认证' };
        }

        try {
            const sessions = await this.contextManager.getUserHistorySessions(this.user.username);
            this.logger?.debug(`[WebSocketChannel] Retrieved ${sessions.length} history sessions for user: ${this.user.username}`);

            return {
                success: true,
                sessions: sessions
            };
        } catch (error) {
            this.logger?.error(`[WebSocketChannel] Failed to get user history sessions:`, error);
            return {
                success: false,
                message: '获取会话历史失败: ' + (error instanceof Error ? error.message : String(error))
            };
        }
    }

    /**
     * 从 sessionId 中提取用户名（辅助方法）
     * @param sessionId 会话ID
     * @returns 用户名
     */
    private extractUsernameFromSessionId(sessionId: string): string {
        const match = sessionId.match(/^(.+?)(\d+)$/);
        return match ? match[1] : sessionId;
    }


}
