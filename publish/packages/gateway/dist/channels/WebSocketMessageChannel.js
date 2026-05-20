import { agentRuntimeId, loggerId, workflowPromptContextManagerId, messageMiddlewareId, userManagerId, powerClawConfigId, RunAgentType } from "@xyxandwxx/common";
import { standaloneService } from "@xyxandwxx/autofac";
import { verifyToken } from '../utils/auth.js';
import { WebTransportServer } from "./transport/WsTransport.js";
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
/**
 * WebSocket 消息通道
 */
export class WebSocketMessageChannel {
    /**
     * 消息通道唯一标识
     */
    id;
    /**
     * WebSocket 传输通道
     */
    transport;
    /**
     * 会话 ID
     */
    sessionId;
    /**
     * 日志记录器
     */
    logger;
    /**
     * 消息引擎上下文
     */
    agentRuntime;
    /**
     * 消息引擎中间件
     */
    messageMiddleware;
    /**
     * 上下文管理器
     */
    contextManager;
    /**
     * 用户管理器
     */
    userManager;
    /**
     * 用户信息
     */
    user;
    /**
     * 访问令牌
     */
    accessToken;
    /**
     * 配置
     */
    config;
    constructor(ws, token, sessionId) {
        this.id = uuidv4();
        this.logger = standaloneService.get(loggerId);
        this.agentRuntime = standaloneService.get(agentRuntimeId);
        this.messageMiddleware = standaloneService.get(messageMiddlewareId);
        this.contextManager = standaloneService.get(workflowPromptContextManagerId);
        this.userManager = standaloneService.get(userManagerId);
        this.config = standaloneService.get(powerClawConfigId);
        this.sessionId = sessionId;
        // 创建 transport 并注册控制器
        this.transport = new WebTransportServer('WebSocketChannel', ws);
        this.transport.registerHandleMethodWithThis('messageChannel/handleAuth', this.handleAuth, this);
        this.transport.registerHandleMethodWithThis('messageChannel/fromWebUserMessage', this.fromWebUserMessage, this);
        this.transport.registerHandleMethodWithThis('messageChannel/onPong', this.onPong, this);
        this.transport.registerHandleMethodWithThis('messageChannel/startNewSession', this.startNewSession, this);
        this.transport.registerHandleMethodWithThis('messageChannel/startChannel', this.startChannel, this);
        this.transport.registerHandleMethodWithThis('onWeb/terminateSession', this.terminateSession, this);
        this.transport.registerHandleMethodWithThis('messageChannel/switchToHistory', this.switchToHistory, this);
        this.transport.showLog = false;
        this.transport.onCloseEvent = () => {
            this.logger?.info(`[WebSocketChannel] ${this.id} 连接关闭`);
            if (this.sessionId) {
                this.messageMiddleware?.unregisterMessageChannel(this.sessionId);
            }
        };
        this.accessToken = token;
        this.transport.start();
    }
    // ==================== Transport 方法注册 ====================
    /**
     * 从 WebSocket 接收用户消息
     * 前端通过 transport.request('messageChannel/fromWebUserMessage', [userMessage, agent?, documents?]) 调用
     * @param message 用户消息
     * @param agent 目标智能体名称或 RunAgentInfo 对象
     * @param documents 附件 DocumentInfo 列表
     */
    async fromWebUserMessage(message, agent, documents = []) {
        if (!this.user) {
            this.logger?.warn('[WebSocketChannel] 接受消息前未认证');
            throw new Error('未认证');
        }
        // 解析 agent 参数，构建 runAgent
        let runAgent;
        let agentName;
        if (typeof agent === 'string') {
            agentName = agent;
            runAgent = {
                name: agent,
                type: RunAgentType.Agent
            };
        }
        else if (agent) {
            runAgent = agent;
            agentName = agent.name;
        }
        else {
            // 使用用户默认智能体
            agentName = this.user.agent || 'main';
            runAgent = {
                name: this.user.agent || 'main',
                type: RunAgentType.Agent
            };
        }
        if (!agentName) {
            this.logger?.warn('[WebSocketChannel] 接受消息前未指定智能体');
            throw new Error('未指定智能体');
        }
        if (!this.sessionId) {
            this.logger?.warn('[WebSocketChannel] 接受消息前未指定会话ID');
            throw new Error('未指定会话ID');
        }
        this.logger?.debug(`[WebSocketChannel] 接受用户消息: ${message}, 附件数: ${documents.length}`);
        // 解析文件路径（将 DocumentInfo 转换为完整的 DocumentInfo，补全 localPath）
        let resolvedDocuments = [];
        try {
            resolvedDocuments = this.resolveDocuments(documents);
        }
        catch (error) {
            this.logger?.error('[WebSocketChannel] 文件路径解析失败:', error);
            throw error;
        }
        // 先发送用户消息确认给前端（from='user' 表示这是用户发送的消息，不是agent间消息）
        await this.sendNotification('onWeb/userMessage', 'user', message, agentName);
        // 创建会话对象
        const session = {
            sessionId: this.sessionId,
            newMessage: message,
            documents: resolvedDocuments,
            from: 'websocketChannel',
            messageId: `${this.sessionId}-${Date.now()}`,
            runAgent: runAgent,
            user: this.user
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
    async onPong() {
        return true;
    }
    /**
     * 开始新会话
     * 前端通过 transport.request('messageChannel/startNewSession') 调用
     */
    async startNewSession() {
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
            const session = {
                sessionId: this.sessionId,
                newMessage: '',
                documents: [],
                from: 'websocketChannel',
                messageId: `${this.sessionId}-${Date.now()}`,
                runAgent: {
                    name: this.user.agent || 'main',
                    type: RunAgentType.Agent
                },
                user: this.user
            };
            const context = await this.contextManager.createContext(session);
            await this.contextManager.saveContext(context);
            await this.messageMiddleware.registerMessageChannel(this.sessionId, this);
            this.logger?.info(`[WebSocketChannel] Created and saved new context for session: ${this.sessionId}, register session middleware`);
            return {
                success: true,
                sessionId: this.sessionId,
                message: '新的会话已成功创建'
            };
        }
        catch (error) {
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
    async handleAuth(accessToken) {
        try {
            if (!accessToken) {
                this.logger?.error('[WebSocketChannel] Access token is required');
                return { success: false, sessionId: this.sessionId, message: '必须传入访问令牌', code: 'TOKEN_MISSING' };
            }
            // 验证 JWT token
            const payload = verifyToken(accessToken);
            this.user = await this.userManager.getUser(payload.username);
            // 获取或者创建工作流会话
            await this.getOrCreateWorkflowSession();
            this.logger?.info(`[WebSocketChannel] User authenticated: ${this.user?.username}, sessionId: ${this.sessionId}, register session middleware, id: ${this.id}`);
            return {
                success: true,
                sessionId: this.sessionId,
                message: 'Authentication successful'
            };
        }
        catch (error) {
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
    async getOrCreateWorkflowSession() {
        if (!this.sessionId) {
            this.sessionId = await this.contextManager.getUserLatestSession(this.user.username);
        }
        // 如果还是没有sessionId, 则创建新会话
        if (!this.sessionId) {
            this.sessionId = this.generateSessionId();
            const context = await this.contextManager.createContext({
                sessionId: this.sessionId,
                newMessage: '',
                documents: [],
                from: 'websocketChannel',
                messageId: `${this.sessionId}-${Date.now()}`,
                runAgent: {
                    name: this.user.agent || 'main',
                    type: RunAgentType.Agent
                },
                user: this.user
            });
            await this.contextManager.saveContext(context);
        }
    }
    // ==================== IMessageChannel 接口实现 ====================
    /**
     * 启动消息通道
     */
    async startChannel() {
        await this.messageMiddleware.registerMessageChannel(this.sessionId, this);
        this.logger?.info(`[WebSocketChannel] ${this.id} 启动消息通道, sessionId: ${this.sessionId}`);
    }
    /**
     * AI 一次回答结束
     * @param agentName 智能体名称
     */
    async onceDone(agentName) {
        await this.sendNotification('onWeb/agentDone', agentName);
    }
    /**
     * 发送用户消息到前端
     * @param userMessage 消息内容
     */
    async userMessage(userMessage) {
        await this.sendNotification('onWeb/userMessage', userMessage);
    }
    /**
     * 发送智能体间消息到前端
     * @param message 消息内容
     * @param fromAgent 来源智能体名称
     * @param toAgent 目标智能体名称
     * @param agent 当前处理智能体
     */
    async askAgentMessage(message, fromAgent, toAgent) {
        await this.sendNotification('onWeb/askAgentMessage', message, fromAgent, toAgent);
    }
    /**
     * 发送智能体询问用户消息到前端
     * @param message 消息内容
     * @param agentName 智能体名称
     */
    async askUserMessage(message, agentName) {
        await this.sendNotification('onWeb/askUserMessage', message, agentName);
    }
    /**
     * 发送用户回答智能体消息到前端
     * @param agentName 智能体名称
     * @param userAnswer 用户回答内容
     */
    async userAnswer(agentName, userAnswer) {
        await this.sendNotification('onWeb/userAnswer', agentName, userAnswer);
    }
    /**
     * 发送助手消息到前端
     * @param message 消息内容
     * @param agentName 智能体名称
     */
    async assistantMessage(message, agentName) {
        await this.sendNotification('onWeb/assistantMessage', message.toString(), agentName);
    }
    /**
     * 发送错误消息到前端
     * @param error 错误内容
     */
    async error(error) {
        await this.sendNotification('onWeb/errorMessage', error.toString());
    }
    /**
     * 发送完成消息到前端
     */
    async done() {
        await this.sendNotification('onWeb/done');
    }
    /**
     * 工具调用前事件
     * @param agentName 智能体名称
     * @param toolName 工具名称
     * @param args 工具参数（已截断）
     */
    async toolCallBefore(agentName, toolName, args) {
        await this.sendNotification('onWeb/toolCallBefore', agentName, toolName, args);
    }
    /**
     * 工具调用成功事件
     * @param agentName 智能体名称
     * @param toolName 工具名称
     * @param result 工具执行结果（已截断）
     */
    async toolCallSuccess(agentName, toolName, result) {
        await this.sendNotification('onWeb/toolCallSuccess', agentName, toolName, result);
    }
    /**
     * 工具调用失败事件
     * @param agentName 智能体名称
     * @param toolName 工具名称
     * @param error 错误信息（已截断）
     */
    async toolCallFailed(agentName, toolName, error) {
        await this.sendNotification('onWeb/toolCallFailed', agentName, toolName, error);
    }
    // ==================== 私有辅助方法 ====================
    /**
     * 发送通知消息到前端
     * 使用 request 调用前端的处理方法
     * @param method 方法路径
     * @param args 参数列表
     */
    async sendNotification(method, ...args) {
        try {
            // 使用 request 方式调用前端注册的处理方法
            await this.transport.request(method, args);
        }
        catch (err) {
            // 前端可能没有注册对应的处理器，记录日志但不抛出错误
            this.logger?.debug(`[WebSocketChannel] Failed to send notification to ${method}:`, err);
        }
    }
    /**
     * 生成 sessionId
     * 格式：<username><timestamp>
     * @returns sessionId
     */
    generateSessionId() {
        return `${this.user.username}${Date.now()}`;
    }
    /**
     * 解析文档信息
     * 验证前端传来的 DocumentInfo 是否有效
     * @param documents 文档信息列表
     * @returns 验证后的 DocumentInfo 列表
     */
    resolveDocuments(documents) {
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
    isActive() {
        return !this.transport.disposed;
    }
    // ==================== 会话终止 ====================
    /**
     * 终止当前会话
     */
    async terminateSession() {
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
    async switchToHistory(targetSessionId) {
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
            return {
                success: true,
                sessionId: this.sessionId,
                message: '切换会话成功'
            };
        }
        catch (error) {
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
    extractUsernameFromSessionId(sessionId) {
        const match = sessionId.match(/^(.+?)(\d+)$/);
        return match ? match[1] : sessionId;
    }
}
