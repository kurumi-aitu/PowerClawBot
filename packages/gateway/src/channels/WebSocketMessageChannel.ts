import { IAgent, IMessageChannel, ILogger, agentRuntimeId, loggerId, MessageSession, IWorkflowPromptContextManager, workflowPromptContextManagerId, IAgentRuntime, messageMiddlewareId, User, userManagerId, IUserManager, IUser } from "@xyxandwxx/common";
import { WebSocket } from 'ws';
import { autoWired, standaloneService } from "@xyxandwxx/autofac";
import { verifyToken } from '../utils/auth.js';
import { WebTransportServer } from "./transport/WsTransport.js";
import { MessageOrientedMiddleware } from "@xyxandwxx/execute";
import { UserManager } from "@/managers/UserManager.js";

/**
 * WebSocket 消息通道
 */
export class WebSocketMessageChannel implements IMessageChannel {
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
    private logger: ILogger | undefined;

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
    private contextManager: IWorkflowPromptContextManager | undefined;
    /**
     * 用户管理器
     */
    @autoWired(userManagerId)
    private userManager: IUserManager | undefined;
    /**
     * 用户信息
     */
    private user : IUser | undefined;
    /**
     * 访问令牌
     */
    private accessToken: string;

    constructor(ws: WebSocket, token: string, sessionId?: string) {
        this.logger = standaloneService.get<ILogger>(loggerId);
        this.agentRuntime = standaloneService.get<IAgentRuntime>(agentRuntimeId);
        this.messageMiddleware = standaloneService.get<MessageOrientedMiddleware>(messageMiddlewareId);
        this.contextManager = standaloneService.get<IWorkflowPromptContextManager>(workflowPromptContextManagerId);

        this.sessionId = sessionId;
        // 创建 transport 并注册控制器
        this.transport = new WebTransportServer('WebSocketChannel', ws as any);
        this.transport.registerHandleMethodWithThis('messageChannel/initChannel', this.initChannel, this);
        this.transport.registerHandleMethodWithThis('messageChannel/fromWebUserMessage', this.fromWebUserMessage, this);
        this.transport.registerHandleMethodWithThis('messageChannel/onPong', this.onPong, this);
        this.transport.registerHandleMethodWithThis('messageChannel/getSessionOverview', this.getSessionOverview, this);
        this.transport.registerHandleMethodWithThis('messageChannel/startNewSession', this.startNewSession, this);
        this.transport.registerHandleMethodWithThis('onWeb/terminateSession', this.terminateSession, this);
        this.transport.showLog = false;

        this.transport.onCloseEvent = () => {
            this.logger?.info('[WebSocketChannel] 连接关闭');
            if(this.sessionId) {
                this.messageMiddleware?.unregisterMessageChannel(this.sessionId);
            }   
        };
        this.accessToken = token;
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

        await this.messageMiddleware.registerMessageChannel(this.sessionId, this);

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
            

            this.logger?.info(`[WebSocketChannel] Created and saved new context for session: ${this.sessionId}`);

            return {
                success: true,
                sessionId: this.sessionId,
                message: 'New session created successfully'
            };

        } catch (error) {
            this.logger?.error('[WebSocketChannel] Failed to start new session:', error);
            return {
                success: false,
                sessionId: this.sessionId || '',
                message: 'Failed to start new session: ' + (error instanceof Error ? error.message : String(error))
            };
        }
    }

    /**
     * 获取当前会话概览数据
     * 前端通过 transport.request('messageChannel/getSessionOverview') 调用
     */
    public async getSessionOverview(): Promise<{ success: boolean; data: any; message?: string }> {
        if (!this.authenticated) {
            this.logger?.warn('[WebSocketChannel] Get session overview before authentication');
            return { success: false, data: null, message: 'Not authenticated' };
        }

        try {
            // 加载当前 session 的上下文
            const context = await this.contextManager?.getContext(this.sessionId);

            if (!context) {
                this.logger?.debug(`[WebSocketChannel] No context found for session: ${this.sessionId}`);
                return { success: true, data: null, message: 'No active session' };
            }

            // 构建会话概览数据
            const overview = {
                tokens: context.tokens,
                startTime: context.startTime,
                endTime: context.endTime,
                usedModels: Array.from(context.usedModels.entries()).map(([modelId, usage]) => ({
                    modelId,
                    tokensUsage: usage
                })),
                workspaceDir: context.workspaceDir,
                agentContexts: context.agentContexts?.map(agentCtx => ({
                    agent: agentCtx.agent ? {
                        name: agentCtx.agent.name,
                        describe: agentCtx.agent.describe
                    } : null,
                    tokens: agentCtx.tokens,
                    tokensUsage: agentCtx.tokensUsage,
                    startTime: agentCtx.startTime,
                    endTime: agentCtx.endTime,
                    messagesCount: agentCtx.messages?.length || 0,
                    toolUsage: agentCtx.toolUsage ? {
                        totals: agentCtx.toolUsage.totals,
                        success: Object.fromEntries(agentCtx.toolUsage.success),
                        fail: Object.fromEntries(agentCtx.toolUsage.fail)
                    } : undefined,
                    skillUsage: agentCtx.skillUsage ? {
                        totals: agentCtx.skillUsage.totals,
                        success: Object.fromEntries(agentCtx.skillUsage.success),
                        fail: Object.fromEntries(agentCtx.skillUsage.fail)
                    } : undefined
                })) || []
            };

            this.logger?.debug(`[WebSocketChannel] Session overview sent for: ${this.sessionId}`);
            return { success: true, data: overview };

        } catch (error) {
            this.logger?.error('[WebSocketChannel] Failed to get session overview:', error);
            return {
                success: false,
                data: null,
                message: 'Failed to get session overview: ' + (error instanceof Error ? error.message : String(error))
            };
        }
    }

    /**
     * 处理认证请求
     * 前端通过 transport.request('messageChannel/auth', [accessToken, sessionId]) 调用
     * @param accessToken 访问令牌
     */
    public async initChannel(accessToken: string): Promise<{ success: boolean; message?: string, sessionId? : string, code?: string }> {
        try {
            if (!accessToken) {
                this.logger?.error('[WebSocketChannel] Access token is required');
                return { success: false, sessionId: this.sessionId, message: 'Access token is required', code: 'TOKEN_MISSING' };
            }

            // 验证 JWT token
            const payload = verifyToken(accessToken);
            this.user = await this.userManager!.getUser(payload.username);

            // 获取或者创建工作流会话
            await this.getOrCreateWorkflowSession();

            this.logger?.info(`[WebSocketChannel] User authenticated: ${this.user?.username}, sessionId: ${this.sessionId}`);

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
                    message: 'Token has expired, please login again'
                };
            }

            // 检测 JWT 无效错误
            if (errorMessage.includes('invalid') || errorMessage.includes('signature')) {
                return {
                    success: false,
                    sessionId: this.sessionId,
                    code: 'TOKEN_INVALID',
                    message: 'Token is invalid, please login again'
                };
            }

            return {
                success: false,
                sessionId: this.sessionId,
                code: 'AUTH_FAILED',
                message: 'Authentication failed: ' + errorMessage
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
        await this.transport.start();
        this.logger?.debug(`[WebSocketChannel] 会话 ${this.sessionId}, 用户: ${this.user!.username} 启动消息通道`);
    }

    /**
     * AI 一次回答结束
     * @param agent 智能体
     */
    public async onceDone(agent: IAgent): Promise<void> {
        await this.sendNotification('onWeb/agentDone', agent.name, agent.describe);
    }

    /**
     * 发送用户消息到前端
     * @param from 消息来源(用户 | 智能体)
     * @param message 消息内容
     * @param agent 智能体
     * @param fromAgent 消息来源的智能体 假如 from 为 agent, 则 fromAgent 为 agent 的名称, 否则这个字段为undefined
     */
    public async userMessage(from : 'user' | 'agent', message: string, agent: IAgent, fromAgent? : IAgent): Promise<void> {
        await this.sendNotification('onWeb/userMessage', from, message, agent.name, fromAgent?.name);
    }

    /**
     * 发送助手消息到前端
     * @param message 消息内容
     * @param agent 智能体
     */
    public async assistantMessage(message: String, agent: IAgent): Promise<void> {
        await this.sendNotification('onWeb/assistantMessage', message.toString(), agent.name);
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
     * @param agent 智能体
     * @param toolName 工具名称
     * @param args 工具参数（已截断）
     */
    public async toolCallBefore(agent: IAgent, toolName: string, args: string): Promise<void> {
        await this.sendNotification('onWeb/toolCallBefore', agent.name, toolName, args);
    }

    /**
     * 工具调用成功事件
     * @param agent 智能体
     * @param toolName 工具名称
     * @param result 工具执行结果（已截断）
     */
    public async toolCallSuccess(agent: IAgent, toolName: string, result: string): Promise<void> {
        await this.sendNotification('onWeb/toolCallSuccess', agent.name, toolName, result);
    }

    /**
     * 工具调用失败事件
     * @param agent 智能体
     * @param toolName 工具名称
     * @param error 错误信息（已截断）
     */
    public async toolCallFailed(agent: IAgent, toolName: string, error: string): Promise<void> {
        await this.sendNotification('onWeb/toolCallFailed', agent.name, toolName, error);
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
        await this.agentRuntime.terminate(this.sessionId);
    }


}
