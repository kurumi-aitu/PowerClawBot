import { IMessageChannel, ILogger, loggerId, MessageSession, IWorkflowPromptContextManager,
    workflowPromptContextManagerId, messageMiddlewareId, userManagerId, IUserManager, IUser,
    UserMessage, powerClawConfigId, IPowerClawConfig, RunAgentInfo, RunAgentType, DocumentInfo,
    MessageFromChannelType,
    ChannelMessageEvent,
    ChannelMessageType,
    IMessageRunner,
    messageRunnerId,
    AgentOrGroupSessionMessage,
    IIssueBoardSessionMessage} from "@xyxandwxx/common";
import { WebSocket } from 'ws';
import { autoWired, standaloneService } from "@xyxandwxx/autofac";
import { verifyToken } from '../utils/auth.js';
import { WebTransportServer } from "./transport/WsTransport.js";
import { MessageOrientedMiddleware } from "@xyxandwxx/execute";
import { UserManager } from "@/managers/UserManager.js";
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import fs from 'fs';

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
    private messageRunner: IMessageRunner;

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
    /**
     * 配置
     */
    private config: IPowerClawConfig;

    constructor(ws: WebSocket, token: string, sessionId?: string) {
        this.id = uuidv4();
        this.logger = standaloneService.get<ILogger>(loggerId);
        this.messageRunner = standaloneService.get<IMessageRunner>(messageRunnerId);
        this.messageMiddleware = standaloneService.get<MessageOrientedMiddleware>(messageMiddlewareId);
        this.contextManager = standaloneService.get<IWorkflowPromptContextManager>(workflowPromptContextManagerId);
        this.userManager = standaloneService.get<IUserManager>(userManagerId);
        this.config = standaloneService.get<IPowerClawConfig>(powerClawConfigId);

        this.sessionId = sessionId;
        // 创建 transport 并注册控制器
        this.transport = new WebTransportServer('WebSocketChannel', ws as any);
        this.transport.registerHandleMethodWithThis('messageChannel/handleAuth', this.handleAuth, this);
        this.transport.registerHandleMethodWithThis('messageChannel/fromWebUserMessage', this.fromWebUserMessage, this);
        this.transport.registerHandleMethodWithThis('messageChannel/fromIssueBoardMessage', this.fromIssueBoardMessage, this);
        this.transport.registerHandleMethodWithThis('messageChannel/onPong', this.onPong, this);
        this.transport.registerHandleMethodWithThis('messageChannel/startNewSession', this.startNewSession, this);
        this.transport.registerHandleMethodWithThis('messageChannel/startChannel', this.startChannel, this);
        this.transport.registerHandleMethodWithThis('onWeb/terminateSession', this.terminateSession, this);
        this.transport.registerHandleMethodWithThis('onWeb/terminateIssueBoard', this.terminateIssueBoard, this);
        this.transport.registerHandleMethodWithThis('onWeb/terminateAgentOrGroup', this.terminateAgentOrGroup, this);
        this.transport.registerHandleMethodWithThis('messageChannel/switchToHistory', this.switchToHistory, this);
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
     * 从问题看板接收消息
     * @param message 问题看板消息
     * @param issueBoardId 问题看板 ID
     * @param documents 附件 DocumentInfo 列表
     */
    public async fromIssueBoardMessage(message: string, issueBoardId: string, documents: DocumentInfo[] = []) {
        this.logger?.debug(`[WebSocketChannel] 接受问题看板消息: ${message}, 问题看板ID: ${issueBoardId}, 附件数: ${documents.length}`);

        if (!this.user) {
            this.logger?.warn('[WebSocketChannel] 接受问题看板消息前未认证');
            throw new Error('未认证');
        }

        if (!this.sessionId) {
            this.logger?.warn('[WebSocketChannel] 接受问题看板消息前未指定会话ID');
            throw new Error('未指定会话ID');
        }

        if (!issueBoardId || typeof issueBoardId !== 'string' || !issueBoardId.trim()) {
            this.logger?.warn('[WebSocketChannel] 问题看板ID无效');
            throw new Error('问题看板ID无效');
        }

        // 验证问题看板是否存在
        const sessionRuntime = await this.messageRunner.getSessionRuntime(this.user.username, this.sessionId);
        if (!sessionRuntime?.context) {
            this.logger?.warn('[WebSocketChannel] 会话运行时或上下文不存在');
            throw new Error('会话未初始化');
        }
        const boardExists = sessionRuntime.context.issureBoards.some(b => b.issueBoardId === issueBoardId);
        if (!boardExists) {
            this.logger?.warn(`[WebSocketChannel] 问题看板不存在: ${issueBoardId}`);
            throw new Error(`问题看板不存在: ${issueBoardId}`);
        }

        // 验证并解析文档
        let resolvedDocuments: DocumentInfo[] = [];
        try {
            resolvedDocuments = this.resolveDocuments(documents);
        } catch (error) {
            this.logger?.error('[WebSocketChannel] 文件路径解析失败:', error);
            throw error;
        }

        const session: IIssueBoardSessionMessage = {
            sessionId: this.sessionId,
            newMessage: message,
            documents: resolvedDocuments,
            from: MessageFromChannelType.MessageBoard,
            messageId: `${this.sessionId}-${Date.now()}`,
            issueBoardId,
            user: this.user,
            createTime: Date.now(),
            runTime: Date.now()
        };

        this.messageRunner?.runSessionMessage(session).catch((error) => {
            this.logger?.error('[WebSocketChannel] Issue board message processing error:', error);
        });
    }

    /**
     * 从 WebSocket 接收用户消息
     * 前端通过 transport.request('messageChannel/fromWebUserMessage', [userMessage, agent?, documents?]) 调用
     * @param message 用户消息
     * @param agent 目标智能体名称或 RunAgentInfo 对象
     * @param documents 附件 DocumentInfo 列表
     */
    public async fromWebUserMessage(message: string, agent?: string | RunAgentInfo, documents: DocumentInfo[] = []): Promise<void> {
        if (!this.user) {
            this.logger?.warn('[WebSocketChannel] 接受消息前未认证');
            throw new Error('未认证');
        }

        // 解析 agent 参数，构建 runAgent
        let runAgent: RunAgentInfo;
        let agentName: string;

        if (typeof agent === 'string') {
            agentName = agent;
            runAgent = {
                name: agent,
                type: RunAgentType.Agent
            };
        } else if (agent) {
            runAgent = agent;
            agentName = agent.name;
        } else {
            // 使用用户默认智能体
            agentName = this.user.agent || 'main';
            runAgent = {
                name: this.user.agent || 'main',
                type: RunAgentType.Agent
            };
        }

        if(!agentName) {
            this.logger?.warn('[WebSocketChannel] 接受消息前未指定智能体');
            throw new Error('未指定智能体');
        }

        if(!this.sessionId) {
            this.logger?.warn('[WebSocketChannel] 接受消息前未指定会话ID');
            throw new Error('未指定会话ID');
        }

        this.logger?.debug(`[WebSocketChannel] 接受用户消息: ${message}, 附件数: ${documents.length}`);

        // 解析文件路径（将 DocumentInfo 转换为完整的 DocumentInfo，补全 localPath）
        let resolvedDocuments: DocumentInfo[] = [];
        try {
            resolvedDocuments = this.resolveDocuments(documents);
        } catch (error) {
            this.logger?.error('[WebSocketChannel] 文件路径解析失败:', error);
            throw error;
        }

        // 先发送用户消息确认给前端（from='user' 表示这是用户发送的消息，不是agent间消息）
        await this.sendNotification('onWeb/userMessage', 'user', message, agentName);

        // 创建会话对象
        const session: AgentOrGroupSessionMessage = {
            sessionId: this.sessionId!,
            newMessage: message,
            documents: resolvedDocuments,
            from: MessageFromChannelType.Web,
            messageId: `${this.sessionId}-${Date.now()}`,
            runAgentInfo: runAgent,
            user: this.user,
            createTime: Date.now()
        };

        // 通过消息引擎处理（不等待完成，让处理在后台进行）
        // 前端会通过 done() 回调判断对话是否结束
        this.messageRunner?.runSessionMessage(session).catch((error) => {
            this.logger?.error('[WebSocketChannel] Message processing error:', error);
            this.sendNotification('onWeb/error', 'error', `Message processing failed: ${error instanceof Error ? error.message : String(error)}`).catch(err => {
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
            const oldSessionId = this.sessionId || '';
            this.logger?.info(`[WebSocketChannel] Starting new session for user: ${this.user.username}, old session: ${oldSessionId}, new session: ${this.sessionId}`);

            const context = await this.contextManager!.createContext(this.user!.username);
            await this.contextManager!.saveContext(context);
            this.sessionId = context.sessionId;
            await this.messageMiddleware.registerMessageChannel(this.sessionId!, this);
            this.logger?.info(`[WebSocketChannel] Created and saved new context for session: ${this.sessionId}, register session middleware`);
            // 注销老的消息通道
            this.messageMiddleware.unregisterMessageChannel(oldSessionId, this);

            // 停止旧会话服务，启动新会话服务
            if (oldSessionId) {
                this.messageRunner.stopSessionService(this.user.username, oldSessionId).catch(err => {
                    this.logger?.error(`[WebSocketChannel] 停止旧会话服务失败:`, err);
                });
            }
            await this.messageRunner.startSessionService(this.user.username, this.sessionId);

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

            // 启动会话服务
            await this.messageRunner.startSessionService(this.user!.username, this.sessionId!);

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
        this.logger?.debug(`[WebSocketChannel] ${this.id} 获取会话ID: ${this.sessionId}`);
        // 如果还是没有sessionId, 则创建新会话
        if(!this.sessionId) {
            const context = await this.contextManager!.createContext(this.user!.username);
            await this.contextManager!.saveContext(context);
            this.sessionId = context.sessionId;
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

    public async onEvent(event: ChannelMessageEvent): Promise<void> {
        switch(event.type) {
            case ChannelMessageType.UserMessage:
                await this.sendNotification('onWeb/userMessage', event.data);
                break;
            case ChannelMessageType.AskAgentMessage:
                await this.sendNotification('onWeb/askAgentMessage', event.data);
                break;
            case ChannelMessageType.AskUserMessage:
                await this.sendNotification('onWeb/askUserMessage', event.data);
                break;
            case ChannelMessageType.UserAnswer:
                await this.sendNotification('onWeb/userAnswer', event.data);
                break;
            case ChannelMessageType.AssistantMessage:
                await this.sendNotification('onWeb/assistantMessage', event.data);
                break;
            case ChannelMessageType.Done:
                await this.sendNotification('onWeb/done', event.data);
                break;
            case ChannelMessageType.Error:
                await this.sendNotification('onWeb/error', event.data);
                break;
            case ChannelMessageType.IssueBoardReplyMessage:
                await this.sendNotification('onWeb/issueBoardReplyMessage', event.data);
                break;
            case ChannelMessageType.OnceDone:
                await this.sendNotification('onWeb/agentDone', event.data);
                break;
            case ChannelMessageType.ToolCallBefore:
                await this.sendNotification('onWeb/toolCallBefore', event.data);
                break;
            case ChannelMessageType.ToolCallFailed:
                await this.sendNotification('onWeb/toolCallFailed', event.data);
                break;
            case ChannelMessageType.ToolCallSuccess:
                await this.sendNotification('onWeb/toolCallSuccess', event.data);
                break;
        }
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
     * 解析文档信息
     * 验证前端传来的 DocumentInfo 是否有效
     * @param documents 文档信息列表
     * @returns 验证后的 DocumentInfo 列表
     */
    private resolveDocuments(documents: DocumentInfo[]): DocumentInfo[] {
        if (!documents || documents.length === 0) {
            return [];
        }

        // 验证每个文档的路径是否存在
        for (const doc of documents) {
            if (!fs.existsSync(doc.localPath)) {
                this.logger?.error(`[WebSocketChannel] 文件不存在: ${doc.fileName} (${doc.localPath})`);
                throw new Error(`文件不存在: ${doc.fileName}`);
            }
        }

        // 直接返回文档列表，路径已经由前端提供
        return documents;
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
            // (await this.messageRunner.getSessionRuntime(this.user!.username, this.sessionId))?.terminateAgentOrGroup();
            this.messageRunner.stopSessionService(this.user!.username, this.sessionId!);
        }
    }

    public async terminateIssueBoard(issureBoardId: string): Promise<void> {
        this.logger?.info(`[WebSocketChannel] Terminating issue board: ${issureBoardId}`);
        // 尝试终止运行
        if (issureBoardId) {
            (await this.messageRunner.getSessionRuntime(this.user!.username, this.sessionId!))?.terminateIssueBoard(issureBoardId);
        }
    }

    public async terminateAgentOrGroup(): Promise<void> {
        this.logger?.info(`[WebSocketChannel] Terminating agent or group: ${this.sessionId}`);
        // 尝试终止运行
        if (this.sessionId) {
            (await this.messageRunner.getSessionRuntime(this.user!.username, this.sessionId))?.terminateAgentOrGroup();
        }
    }

    /**
     * 切换到历史会话
     * 前端通过 transport.request('messageChannel/switchToHistory', [sessionId]) 调用
     * @param targetSessionId 目标会话ID
     */
    public async switchToHistory(targetSessionId: string): Promise<{ success: boolean; message?: string; sessionId?: string }> {
        if (!this.user) {
            this.logger?.warn('[WebSocketChannel] 切换到历史会话前未认证');
            return { success: false, message: '未认证' };
        }

        if (!targetSessionId) {
            this.logger?.warn('[WebSocketChannel] 目标会话ID不能为空');
            return { success: false, message: '目标会话ID不能为空' };
        }

        try {
            const oldSessionId = this.sessionId || '';

            this.logger?.info(`[WebSocketChannel] 切换会话 ${oldSessionId} 到 ${targetSessionId} 为用户 ${this.user.username}`);    

            // 验证目标会话是否存在
            const targetContext = await this.contextManager.getContext(targetSessionId);
            if (!targetContext) {
                this.logger?.warn(`[WebSocketChannel] 目标会话不存在: ${targetSessionId}`);
                return {
                    success: false,
                    message: '目标会话不存在'
                };
            }

            // 验证目标会话是否属于当前用户
            const targetUsername = targetContext.username || this.extractUsernameFromSessionId(targetSessionId);
            if (targetUsername !== this.user.username) {
                this.logger?.warn(`[WebSocketChannel] 用户 ${this.user.username} 尝试切换会话 ${targetSessionId}，但该会话属于 ${targetUsername}`);
                return {
                    success: false,
                    message: '无权访问该会话'
                };
            }

            // 注销旧会话的消息通道
            if (oldSessionId) {
                await this.messageMiddleware.unregisterMessageChannel(oldSessionId);
                this.logger?.debug(`[WebSocketChannel] 注销旧会话的消息通道: ${oldSessionId}`);
            }

            // 更新当前 sessionId
            this.sessionId = targetSessionId;

            // 注册新会话的消息通道
            await this.messageMiddleware.registerMessageChannel(this.sessionId, this);
            this.logger?.info(`[WebSocketChannel] 注册新会话的消息通道: ${this.sessionId}`);

            // 停止旧会话服务，启动新会话服务
            if (oldSessionId) {
                this.messageRunner.stopSessionService(this.user.username, oldSessionId).catch(err => {
                    this.logger?.error(`[WebSocketChannel] 停止旧会话服务失败:`, err);
                });
            }
            await this.messageRunner.startSessionService(this.user.username, this.sessionId);

            return {
                success: true,
                sessionId: this.sessionId,
                message: '切换会话成功'
            };

        } catch (error) {
            this.logger?.error(`[WebSocketChannel] 切换到历史会话失败:`, error);
            return {
                success: false,
                message: '切换会话失败: ' + (error instanceof Error ? error.message : String(error))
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
