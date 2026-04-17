import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { useUserStore } from './user.js';
import { WebSocketTransport } from '@xyxandwxx/transport';
import { SERVER_CONFIG } from '../config/index.js';
import { messagesApi } from '../api/messages.js';
import { MessageRole } from '@xyxandwxx/common';

// ==================== 类型定义 ====================

export type MessageType = 'user' | 'assistant' | 'system' | 'error' | 'ask_agent' | 'ask_user';

export interface ChatMessage {
    id: string;
    type: MessageType;
    content: string;
    agent: string;
    timestamp: string;
    isStreaming?: boolean; // 是否正在流式接收中
    from?: 'user' | 'agent'; // 消息来源类型
    fromAgent?: string; // 如果 from 为 'agent'，表示来源智能体名称
    toolCalls?: Array<{ // 工具调用记录（一条消息可能有多个工具调用）
        toolName: string;
        args: string; // 已截断的参数字符串
        result?: string; // 已截断的结果字符串
        error?: string; // 已截断的错误信息
        status: 'pending' | 'success' | 'failed'; // 执行状态
        timestamp: string;
    }>;
}

export type AuthErrorCode = 'TOKEN_EXPIRED' | 'TOKEN_INVALID' | 'TOKEN_MISSING' | 'AUTH_FAILED';

export interface AuthResult {
    success: boolean;
    sessionId: string;
    message?: string;
    code?: AuthErrorCode;
}

export interface Agent {
    name: string;
    description: string;
    avatar?: string; // 头像 URL 或 emoji
}

export interface CallUsageData {
    totals: number;
    success: Record<string, number>;
    fail: Record<string, number>;
}

export interface SessionOverview {
    tokens?: number;
    startTime: number;
    endTime: number;
    usedModels?: Array<{
        modelId: string;
        tokensUsage: {
            promptTokens: number;
            completionTokens: number;
            totalTokens: number;
        };
    }>;
    workspaceDir?: string;
    agentContexts: Array<{
        agent: {
            name: string;
            describe: string;
        } | null;
        tokens?: number;
        tokensUsage?: {
            promptTokens: number;
            completionTokens: number;
            totalTokens: number;
        };
        startTime?: number;
        endTime?: number;
        messagesCount: number;
        toolUsage?: CallUsageData;
        skillUsage?: CallUsageData;
    }>;
}

// ==================== 配置常量 ====================

const MESSAGE_BATCH_CONFIG = {
    BATCH_INTERVAL: 50, // ms - collect messages for 50ms before updating
    MAX_BATCH_SIZE: 10   // max messages to batch before forcing update
} as const;

// ==================== Store 定义 ====================

export const useChatStore = defineStore('chat', () => {
    // ------------------ State ------------------
    const messages = ref<Record<string, ChatMessage[]>>({ main: [] });
    const isConnected = ref(false);
    const currentAgent = ref('main');
    const sessionId = ref('');
    const isLoading = ref(false); // 是否正在等待AI回复
    const connectionError = ref<string | null>(null);
    const authErrorCode = ref<AuthErrorCode | null>(null); // 认证错误码
    const agents = ref<Agent[]>([]); // 当前会话的 agents 列表
    const sessionOverview = ref<SessionOverview | null>(null); // 当前会话概览数据
    const sessionOverviewLoading = ref(false); // 会话概览加载状态
    const showToolCallLog = ref<boolean>(true); // 是否展示工具调用日志

    // 消息分页相关状态
    const messageLimit = ref<number>(50); // 消息展示上限
    const hasMoreMessages = ref<Record<string, boolean>>({}); // 是否有更多消息（按agent）
    const isLoadingMore = ref<boolean>(false); // 是否正在加载更多

    // Transport 实例 - 具备自动重连功能
    let transport: WebSocketTransport | null = null;

    // 是否已认证
    let isAuthenticated = false;

    // 当前正在接收的AI消息索引
    let currentAssistantMessageState: Record<string, number | null> = {};

    // Message batching for performance
    let messageBatchTimers: Record<string, number | null> = {};
    let messageBatchQueue: Record<string, string> = {};

    /**
     * 刷新指定 agent 的消息批处理队列
     * 将累积的消息内容添加到当前正在接收的消息中
     */
    const flushMessageBatch = (agent: string) => {
        if (messageBatchQueue[agent]) {
            const msgIndex = currentAssistantMessageState[agent];
            if (msgIndex !== null && messages.value[agent] && messages.value[agent][msgIndex]) {
                messages.value[agent][msgIndex].content += messageBatchQueue[agent];
            }
            messageBatchQueue[agent] = '';
        }
        if (messageBatchTimers[agent]) {
            clearTimeout(messageBatchTimers[agent]!);
            messageBatchTimers[agent] = null;
        }
    };

    // ------------------ Agent 管理 ------------------

    /**
     * 添加新的 agent 到列表
     * 如果 agent 已存在则不重复添加
     */
    const addAgent = (agent: Agent) => {
        // 检查是否已存在
        if (!agents.value.find(a => a.name === agent.name)) {
            agents.value.push(agent);
            console.log('[Chat] New agent added:', agent.name);
        }
    };

    /**
     * 设置完整的 agents 列表
     * 直接使用后端返回的智能体列表，不自动添加任何默认智能体
     */
    const setAgents = (newAgents: Agent[]) => {
        agents.value = newAgents;
        console.log('[Chat] Agents list updated:', agents.value.map(a => a.name));
    };

    /**
     * 清空 agents 列表
     * 如果用户绑定了智能体，则初始化为绑定的智能体；否则为空数组
     */
    const clearAgents = () => {
        const user = useUserStore().user;
        if (user && user.agent) {
            agents.value = [{ name: user.agent, description: '' }];
        } else {
            agents.value = [];
        }
    };

    // ------------------ 计算属性 ------------------
    const currentMessages = computed(() => {
        const agent = currentAgent.value || 'main';
        return messages.value[agent] || [];
    });

    const isTokenExpired = computed(() => {
        return authErrorCode.value === 'TOKEN_EXPIRED' || authErrorCode.value === 'TOKEN_INVALID';
    });

    // ------------------ 初始化 Transport ------------------

    /**
     * 初始化 WebSocket Transport
     * 配置连接参数、事件处理器和消息处理器
     */
    const initTransport = () => {
        if (transport) {
            transport.dispose();
        }

        const userStore = useUserStore();
        const token = userStore.accessToken;

        // 构建 WebSocket URL
        const wsPath = `${SERVER_CONFIG.PATH}?token=${token}${sessionId.value ? '&sessionId=' + sessionId.value : ''}`;
        const url = new URL(window.location.href);
        transport = new WebSocketTransport(
            'fromWeb',
            url.hostname,
            SERVER_CONFIG.PORT,
            wsPath,
            SERVER_CONFIG.RECONNECT_DELAY
        );
        transport.showLog = false;
        transport.timeout = -1;

        // 设置连接事件
        transport.onConnectedEvent = () => {
            console.log('[Chat] WebSocket connected');
            isConnected.value = true;
            connectionError.value = null;

            // 重新认证
            if (token && !isAuthenticated) {
                authenticate(token);
            }
        };

        transport.onDisconnectedEvent = () => {
            console.log('[Chat] WebSocket disconnected');
            isConnected.value = false;
            isAuthenticated = false;
        };

        transport.onReconnectedEvent = () => {
            console.log('[Chat] WebSocket reconnected');
            // 重连后需要重新认证
            isAuthenticated = false;
            if (token) {
                authenticate(token);
            }
        };

        // ------------------ 注册消息处理器 ------------------

        // 处理用户消息确认（后端已接收）
        // 参数：from ('user' | 'agent'), message, agentName, fromAgentName
        transport.registerHandleMethod('onWeb/userMessage', (from: 'user' | 'agent', message: string, agentName: string, fromAgentName?: string | null) => {
            console.log('[Chat] User message confirmed:', 'from:', from, 'message:', message, 'agent:', agentName, 'fromAgent:', fromAgentName);

            // 将 null 转换为 undefined，保持类型一致性
            const normalizedFromAgent = fromAgentName ?? undefined;

            if (!agentName) return;

            if (from === 'agent') {
                // Agent 转发消息：创建新消息，不修改原有用户消息
                const forwardMessage: ChatMessage = {
                    id: `${sessionId.value}-${Date.now()}-forward`,
                    type: 'user',
                    content: message,
                    agent: agentName,
                    from: 'agent',
                    fromAgent: normalizedFromAgent,
                    timestamp: new Date().toISOString()
                };
                addMessage(forwardMessage);
                console.log('[Chat] Added agent forward message:', { agent: agentName, fromAgent: normalizedFromAgent });
            } else {
                // 用户原始消息：查找并更新最后一条用户消息
                let lastUserMessage: ChatMessage | null = null;
                let lastTimestamp = 0;

                for (const agent in messages.value) {
                    const agentMessages = messages.value[agent];
                    for (let i = agentMessages.length - 1; i >= 0; i--) {
                        const msg = agentMessages[i];
                        if (msg.type === 'user' && msg.from !== 'agent') {
                            const msgTime = new Date(msg.timestamp).getTime();
                            if (msgTime > lastTimestamp) {
                                lastTimestamp = msgTime;
                                lastUserMessage = msg;
                            }
                            break;
                        }
                    }
                }

                if (lastUserMessage) {
                    lastUserMessage.agent = agentName;
                    lastUserMessage.from = from;
                    lastUserMessage.fromAgent = normalizedFromAgent;
                    console.log('[Chat] Updated user message:', { agent: agentName, from, fromAgent: normalizedFromAgent });
                }
            }

            // 确保该 agent 已添加到列表中
            addAgent({ name: agentName, description: '' });

            // 如果有 fromAgent，也确保它在列表中
            if (normalizedFromAgent) {
                addAgent({ name: normalizedFromAgent, description: '' });
            }
        });

        // 处理智能体间消息
        transport.registerHandleMethod('onWeb/askAgentMessage', (message: string, fromAgent: string, toAgent: string) => {
            console.log('[Chat] AskAgentMessage:', fromAgent, '->', toAgent, message);
            const askAgentMessage: ChatMessage = {
                id: `${sessionId.value}-${Date.now()}-ask-agent`,
                type: 'ask_agent',
                content: message,
                agent: toAgent,
                from: 'agent',
                fromAgent: fromAgent,
                timestamp: new Date().toISOString()
            };
            addMessage(askAgentMessage);
            addAgent({ name: fromAgent, description: '' });
            addAgent({ name: toAgent, description: '' });
        });

        // 处理智能体询问用户消息
        transport.registerHandleMethod('onWeb/askUserMessage', (message: string, agentName: string) => {
            console.log('[Chat] AskUserMessage from', agentName, message);
            const askUserMessage: ChatMessage = {
                id: `${sessionId.value}-${Date.now()}-ask-user`,
                type: 'ask_user',
                content: message,
                agent: agentName,
                timestamp: new Date().toISOString()
            };
            addMessage(askUserMessage);
            addAgent({ name: agentName, description: '' });
        });

        // 处理助手消息（流式接收）
        transport.registerHandleMethod('onWeb/assistantMessage', (message: string, agentName: string) => {
            // console.log('[Chat] Assistant message chunk:', message);
            const agent = agentName || currentAgent.value;

            // 确保该 agent 的消息数组存在
            if (!messages.value[agent]) {
                messages.value[agent] = [];
            }

            if (currentAssistantMessageState[agent] === null || currentAssistantMessageState[agent] === undefined) {
                // 开始新的助手消息
                const newMessage: ChatMessage = {
                    id: `${sessionId.value}-${Date.now()}`,
                    type: 'assistant',
                    content: message,
                    agent: agent,
                    timestamp: new Date().toISOString(),
                    isStreaming: true
                };
                messages.value[agent].push(newMessage);
                currentAssistantMessageState[agent] = messages.value[agent].length - 1;

                // 初始化批处理队列
                messageBatchQueue[agent] = '';
            } else {
                // 批处理后续消息块
                messageBatchQueue[agent] = (messageBatchQueue[agent] || '') + message;

                // 如果达到最大批处理大小，立即刷新
                if (messageBatchQueue[agent].length >= MESSAGE_BATCH_CONFIG.MAX_BATCH_SIZE) {
                    flushMessageBatch(agent);
                } else {
                    // 设置或重置批处理定时器
                    if (messageBatchTimers[agent]) {
                        clearTimeout(messageBatchTimers[agent]!);
                    }
                    messageBatchTimers[agent] = setTimeout(() => {
                        flushMessageBatch(agent);
                    }, MESSAGE_BATCH_CONFIG.BATCH_INTERVAL);
                }
            }
        });

        // 处理错误消息
        transport.registerHandleMethod('onWeb/errorMessage', (error: string, agentName?: string) => {
            console.error('[Chat] Error message:', error);
            const agent = agentName || currentAgent.value;

            // 确保该 agent 的消息数组存在
            if (!messages.value[agent]) {
                messages.value[agent] = [];
            }

            // 先刷新该 agent 的批处理消息
            if (agentName) {
                flushMessageBatch(agentName);
            }

            messages.value[agent].push({
                id: `${sessionId.value}-${Date.now()}`,
                type: 'error',
                content: error,
                agent: agent,
                timestamp: new Date().toISOString()
            });
            isLoading.value = false;

            // 重置该 agent 的状态
            if (agentName) {
                currentAssistantMessageState[agentName] = null;
            }
        });

        // 处理所有AI回答完成
        transport.registerHandleMethod('onWeb/done', () => {
            console.log('[Chat] All responses completed');
            isLoading.value = false;

            // 刷新所有待处理的批次
            for (const agent in messageBatchQueue) {
                flushMessageBatch(agent);
            }

            // 结束所有流式消息
            for (const agent in currentAssistantMessageState) {
                const msgIndex = currentAssistantMessageState[agent];
                if (msgIndex !== null && messages.value[agent] && messages.value[agent][msgIndex]) {
                    messages.value[agent][msgIndex].isStreaming = false;
                }
                currentAssistantMessageState[agent] = null;
            }
        });

        // 处理特定智能体回答完成
        transport.registerHandleMethod('onWeb/agentDone', (agentName: string, agentDescription?: string) => {
            console.log(`[Chat] Agent ${agentName} completed`);

            // 刷新该 agent 的批处理消息
            flushMessageBatch(agentName);

            // 结束该 agent 的流式消息
            const msgIndex = currentAssistantMessageState[agentName];
            if (msgIndex !== null && messages.value[agentName] && messages.value[agentName][msgIndex]) {
                messages.value[agentName][msgIndex].isStreaming = false;
            }
            currentAssistantMessageState[agentName] = null;

            // 如果是一个新的 agent，添加到列表
            addAgent({ name: agentName, description: agentDescription || '' });
        });

        // 工具调用前事件
        transport.registerHandleMethod('onWeb/toolCallBefore', (agentName: string, toolName: string, args: string) => {
            // console.log(`[Chat] Tool call before: ${toolName} from ${agentName}`);

            if (!messages.value[agentName]) {
                messages.value[agentName] = [];
            }

            // 获取该 agent 最后一条 assistant 消息
            const agentMessages = messages.value[agentName];
            let lastAssistantMsg: ChatMessage | null = null;
            for (let i = agentMessages.length - 1; i >= 0; i--) {
                if (agentMessages[i].type === 'assistant') {
                    lastAssistantMsg = agentMessages[i];
                    break;
                }
            }

            // 添加新的工具调用记录（pending 状态）
            if (lastAssistantMsg) {
                if (!lastAssistantMsg.toolCalls) {
                    lastAssistantMsg.toolCalls = [];
                }
                lastAssistantMsg.toolCalls.push({
                    toolName,
                    args,
                    status: 'pending',
                    timestamp: new Date().toISOString()
                });
            } else {
                // 如果没有 assistant 消息，创建一个新的
                const toolCallMessage: ChatMessage = {
                    id: `${sessionId.value}-${Date.now()}-tool`,
                    type: 'assistant',
                    content: '',
                    agent: agentName,
                    timestamp: new Date().toISOString(),
                    isStreaming: false,
                    toolCalls: [{
                        toolName,
                        args,
                        status: 'pending',
                        timestamp: new Date().toISOString()
                    }]
                };
                messages.value[agentName].push(toolCallMessage);
            }

            addAgent({ name: agentName, description: '' });
        });

        // 工具调用成功事件
        transport.registerHandleMethod('onWeb/toolCallSuccess', (agentName: string, toolName: string, result: string) => {
            // console.log(`[Chat] Tool call success: ${toolName} from ${agentName}`);

            // 查找对应的 pending 工具调用并更新
            const agentMessages = messages.value[agentName];
            if (!agentMessages) return;

            for (let i = agentMessages.length - 1; i >= 0; i--) {
                const msg = agentMessages[i];
                if (msg.type === 'assistant' && msg.toolCalls) {
                    const toolCall = msg.toolCalls.find(tc => tc.toolName === toolName && tc.status === 'pending');
                    if (toolCall) {
                        toolCall.status = 'success';
                        toolCall.result = result;
                        break;
                    }
                }
            }
        });

        // 工具调用失败事件
        transport.registerHandleMethod('onWeb/toolCallFailed', (agentName: string, toolName: string, error: string) => {
            // console.log(`[Chat] Tool call failed: ${toolName} from ${agentName}`, error);

            // 查找对应的 pending 工具调用并更新
            const agentMessages = messages.value[agentName];
            if (!agentMessages) return;

            for (let i = agentMessages.length - 1; i >= 0; i--) {
                const msg = agentMessages[i];
                if (msg.type === 'assistant' && msg.toolCalls) {
                    const toolCall = msg.toolCalls.find(tc => tc.toolName === toolName && tc.status === 'pending');
                    if (toolCall) {
                        toolCall.status = 'failed';
                        toolCall.error = error;
                        break;
                    }
                }
            }
        });


        return transport;
    };

    // ------------------ 消息管理 ------------------

    /**
     * 添加消息到指定 agent 的消息列表
     * 如果该 agent 的消息列表不存在则自动创建
     */
    const addMessage = (message: ChatMessage) => {
        const agent = message.agent || 'main';
        if (!messages.value[agent]) {
            messages.value[agent] = [];
        }
        messages.value[agent].push(message);
    };

    /**
     * 清空所有消息和相关状态
     * 重置为初始状态（只保留 main 的空消息列表）
     */
    const clearMessages = () => {
        messages.value = { main: [] };
        currentAssistantMessageState = {};
        messageBatchTimers = {};
        messageBatchQueue = {};
    };

    // ------------------ 连接生命周期 ------------------

    /**
     * 连接到 WebSocket 服务器并进行认证
     * @param accessToken 可选的访问令牌，如果不提供则使用 userStore 中的 token
     */
    const connect = async (accessToken?: string) => {
        // 避免重复连接
        if (isConnected.value && isAuthenticated) return;

        console.log('[Chat] Connecting...');
        connectionError.value = null;
        authErrorCode.value = null;

        try {
            // 初始化 transport
            if (!transport) {
                initTransport();
            }

            // 启动 transport（自动重连已内置）
            await transport!.start();

            // 等待连接建立
            const connected = await transport!.waitForConnect(5000);
            if (!connected) {
                console.error('[Chat] Failed to connect');
                connectionError.value = '连接失败，正在尝试重连...';
                return;
            }

            isConnected.value = true;
            console.log('[Chat] Connected');

            // 发送认证请求
            const token = accessToken || useUserStore().accessToken;
            if (token) {
                await authenticate(token);
            }
        } catch (error) {
            console.error('[Chat] Connection error:', error);
            connectionError.value = '连接错误: ' + (error as Error).message;
        }
    };

    /**
     * 断开 WebSocket 连接
     * 清理所有定时器和连接状态
     */
    const disconnect = () => {
        // 清理批处理定时器
        for (const agent in messageBatchTimers) {
            if (messageBatchTimers[agent]) {
                clearTimeout(messageBatchTimers[agent]!);
            }
        }
        messageBatchTimers = {};
        messageBatchQueue = {};

        if (transport) {
            transport.dispose();
            transport = null;
        }
        isConnected.value = false;
        isAuthenticated = false;
        authErrorCode.value = null;
        console.log('[Chat] Disconnected');
    };

    // ------------------ 认证 ------------------

    /**
     * 加载初始历史消息（认证成功后调用）
     */
    const loadInitialHistory = async () => {
        if (!sessionId.value) {
            console.warn('[Chat] Cannot load history: sessionId is empty');
            return;
        }

        try {
            console.log('[Chat] Loading initial history for session:', sessionId.value);

            // 调用 HTTP API 获取历史消息
            const response = await messagesApi.getMessages(sessionId.value, {
                limit: messageLimit.value
            });

            if (response.success && response.data) {
                const { messages: historyMessages, agents: historyAgents } = response.data;

                // 清空现有消息
                clearMessages();

                // 将历史消息转换为 ChatMessage 格式并添加
                const roleMap: Record<MessageRole, MessageType> = {
                    [MessageRole.System]: 'system',
                    [MessageRole.User]: 'user',
                    [MessageRole.Assistant]: 'assistant',
                    [MessageRole.ToolResult]: 'assistant',
                    [MessageRole.Command]: 'assistant',
                    [MessageRole.Error]: 'error',
                    [MessageRole.Option]: 'assistant',
                    [MessageRole.AskUser]: 'ask_user',
                    [MessageRole.UserAnswer]: 'user',
                    [MessageRole.AskAgent]: 'ask_agent'
                };

                for (const msg of historyMessages) {
                    const type = roleMap[msg.role] || 'assistant';
                    const chatMessage: ChatMessage = {
                        id: msg.id,
                        type,
                        content: msg.content,
                        agent: msg.agent || currentAgent.value,
                        timestamp: new Date(msg.timestamp).toISOString(),
                        isStreaming: false
                    };

                    if (msg.callFunctions && msg.callFunctions.length > 0) {
                        chatMessage.toolCalls = msg.callFunctions.map(cf => ({
                            toolName: cf.name,
                            args: cf.arguments,
                            result: cf.success ? cf.result : undefined,
                            error: !cf.success ? cf.result : undefined,
                            status: cf.success ? 'success' : 'failed',
                            timestamp: new Date(msg.timestamp).toISOString()
                        }));
                    }

                    if (msg.fromAgent) {
                        chatMessage.fromAgent = msg.fromAgent;
                        chatMessage.from = 'agent';
                    }

                    addMessage(chatMessage);
                }

                // 更新 agents 列表
                if (historyAgents && historyAgents.length > 0) {
                    setAgents(historyAgents.map(a => ({ name: a.name, description: a.description })));
                } else {
                    // 如果没有历史 agents，使用清空逻辑
                    clearAgents();
                }

                // 如果当前选中的智能体不在列表中，切换到默认智能体
                if (!agents.value.find(a => a.name === currentAgent.value)) {
                    currentAgent.value = getDefaultAgent();
                }

                console.log('[Chat] History loaded:', historyMessages.length, 'messages,', historyAgents.length, 'agents');
            } else {
                console.error('[Chat] Failed to load history:', response.message);
            }
        } catch (error) {
            console.error('[Chat] Error loading history:', error);
            // 加载历史消息失败不影响聊天功能
        }
    };

    /**
     * 使用访问令牌进行身份认证
     * @param accessToken 访问令牌
     */
    const authenticate = async (accessToken: string) => {
        if (!transport) return;

        try {
            // 调用 handleAuth 进行认证（后端会自动获取或创建会话）
            const result = await transport.request<AuthResult>('messageChannel/handleAuth', [accessToken]);

            if (result.success) {
                isAuthenticated = true;
                authErrorCode.value = null;
                // 更新 sessionId（使用后端返回的 sessionId）
                sessionId.value = result.sessionId;
                connectionError.value = null;

                // 认证成功后，加载历史消息
                await loadInitialHistory();
            } else {
                // 认证失败，记录错误码
                authErrorCode.value = result.code || 'AUTH_FAILED';
                isAuthenticated = false;

                // 根据错误码处理
                switch (result.code) {
                    case 'TOKEN_EXPIRED':
                        connectionError.value = '登录已过期，请重新登录';
                        break;
                    case 'TOKEN_INVALID':
                        connectionError.value = '登录凭证无效，请重新登录';
                        break;
                    case 'TOKEN_MISSING':
                        connectionError.value = '缺少登录凭证，请重新登录';
                        break;
                    default:
                        connectionError.value = '认证失败: ' + (result.message || '未知错误');
                }

                console.error('[Chat] Authentication failed:', result.code, result.message);
            }
        } catch (error) {
            console.error('[Chat] Authentication error:', error);
            authErrorCode.value = 'AUTH_FAILED';
            connectionError.value = '认证错误: ' + (error as Error).message;
        }
    };

    /**
     * 获取默认的 agent 名称
     * @returns 默认智能体名称
     */
    const getDefaultAgent = () => {
        return useUserStore().user?.agent || 'main';
    };

    // ------------------ 发送消息 ------------------

    /**
     * 发送消息到指定的 agent
     * @param content 消息内容
     * @param documents 附加文档列表（暂未使用）
     */
    const sendMessage = async (content: string, documents: unknown[] = []) => {
        const agent = getDefaultAgent();
        if (!isConnected.value || !isAuthenticated) {
            console.error('[Chat] Not connected or not authenticated');
            connectionError.value = '未连接或未认证，请先登录';
            return;
        }

        if (!content.trim()) {
            return;
        }

        try {
            // 先添加用户消息到列表
            const userMessage: ChatMessage = {
                id: `${sessionId.value}-${Date.now()}`,
                type: 'user',
                content: content.trim(),
                agent: agent,
                timestamp: new Date().toISOString()
            };
            addMessage(userMessage);

            // 设置加载状态
            isLoading.value = true;
            currentAgent.value = agent;

            await transport!.request('messageChannel/fromWebUserMessage', [content.trim(), agent]);

            // console.log('[Chat] Message sent successfully');
        } catch (error) {
            console.error('[Chat] Failed to send message:', error);
            connectionError.value = '发送消息失败: ' + (error as Error).message;
            isLoading.value = false;

            // 添加错误消息
            addMessage({
                id: `${sessionId.value}-${Date.now()}`,
                type: 'error',
                content: '发送消息失败: ' + (error as Error).message,
                agent: agent,
                timestamp: new Date().toISOString()
            });
        }
    };

    // ------------------ 获取会话概览 ------------------

    /**
     * 获取当前会话的概览数据
     * 包括 token 使用量、模型信息、工具调用统计等
     * @returns 成功返回 true，失败返回 false
     */
    const fetchSessionOverview = async (): Promise<boolean> => {
        if (!sessionId.value) {
            console.error('[Chat] Cannot fetch overview: sessionId is empty');
            return false;
        }

        sessionOverviewLoading.value = true;
        try {
            const result = await messagesApi.getSessionOverview(sessionId.value);

            if (result.success) {
                sessionOverview.value = result.data as SessionOverview | null;
                console.log('[Chat] Session overview loaded:', result.data);
                return true;
            } else {
                console.error('[Chat] Failed to get session overview:', result.message);
                return false;
            }
        } catch (error) {
            console.error('[Chat] Error fetching session overview:', error);
            return false;
        } finally {
            sessionOverviewLoading.value = false;
        }
    };

    /**
     * 清空会话概览数据
     */
    const clearSessionOverview = () => {
        sessionOverview.value = null;
    };

    // ------------------ 开始新会话 ------------------

    /**
     * 开始新的会话
     * 创建新的 sessionId，清空所有消息和状态
     */
    const startNewSession = async () => {
        if (!isConnected.value || !isAuthenticated) {
            console.error('[Chat] Not connected or not authenticated');
            throw new Error('未连接或未认证');
        }

        try {
            const oldSessionId = sessionId.value;

            // 调用后端创建新会话
            const result = await transport!.request<{ success: boolean; sessionId: string; message?: string }>(
                'messageChannel/startNewSession',
                []
            );

            if (result.success) {
                // 更新 sessionId
                sessionId.value = result.sessionId;

                // 清空消息
                clearMessages();

                // 清空 agents 列表（重置为只有 main）
                clearAgents();

                // 清空会话概览
                clearSessionOverview();

                // 重置当前智能体为 main
                currentAgent.value = getDefaultAgent();

                console.log('[Chat] New session started successfully, old session:', oldSessionId, 'new session:', sessionId.value);
            } else {
                console.error('[Chat] Failed to start new session:', result.message);
                throw new Error(result.message || '创建新会话失败');
            }
        } catch (error) {
            console.error('[Chat] Error starting new session:', error);
            throw error;
        }
    };

    // ------------------ 终止会话 ------------------

    /**
     * 终止当前会话
     * 发送终止信号到后端，停止当前的对话流程
     */
    const terminateSession = async () => {
        if (!isConnected.value || !isAuthenticated) {
            console.error('[Chat] Not connected or not authenticated');
            return;
        }

        try {
            console.log('[Chat] Terminating current session:', sessionId.value);
            await transport!.request('onWeb/terminateSession', []);
            console.log('[Chat] Session termination request sent');
        } catch (error) {
            console.error('[Chat] Failed to terminate session:', error);
            throw error;
        }
    };

    // ------------------ 加载更多消息 ------------------

    /**
     * 加载指定智能体的更多历史消息
     * @param agent 智能体名称（可选，默认使用所有智能体）
     */
    const loadMoreMessages = async (agent?: string): Promise<boolean> => {
        if (isLoadingMore.value || !sessionId.value) {
            return false;
        }

        isLoadingMore.value = true;

        try {
            // 获取当前最早的消息时间戳
            let earliestTimestamp: number | undefined;
            if (agent) {
                // 特定智能体的最早消息
                const agentMessages = messages.value[agent];
                if (agentMessages && agentMessages.length > 0) {
                    earliestTimestamp = new Date(agentMessages[0].timestamp).getTime();
                }
            } else {
                // 所有消息中最早的
                for (const agentName in messages.value) {
                    const agentMessages = messages.value[agentName];
                    if (agentMessages && agentMessages.length > 0) {
                        const firstTimestamp = new Date(agentMessages[0].timestamp).getTime();
                        if (!earliestTimestamp || firstTimestamp < earliestTimestamp) {
                            earliestTimestamp = firstTimestamp;
                        }
                    }
                }
            }

            // 调用 API 获取更早的消息
            const response = await messagesApi.getMessages(sessionId.value, {
                limit: messageLimit.value,
                beforeTimestamp: earliestTimestamp
            });

            if (response.success && response.data) {
                const { messages: newMessages, agents: newAgents, pagination } = response.data;

                // 将新消息插入到现有消息数组前面
                const loadMoreRoleMap: Record<MessageRole, MessageType> = {
                    [MessageRole.System]: 'system',
                    [MessageRole.User]: 'user',
                    [MessageRole.Assistant]: 'assistant',
                    [MessageRole.ToolResult]: 'assistant',
                    [MessageRole.Command]: 'assistant',
                    [MessageRole.Error]: 'error',
                    [MessageRole.Option]: 'assistant',
                    [MessageRole.AskUser]: 'ask_user',
                    [MessageRole.UserAnswer]: 'user',
                    [MessageRole.AskAgent]: 'ask_agent'
                };

                for (const msg of newMessages) {
                    const agentName = msg.agent || 'main';
                    if (!messages.value[agentName]) {
                        messages.value[agentName] = [];
                    }

                    // 创建 ChatMessage 对象
                    const type = loadMoreRoleMap[msg.role] || 'assistant';
                    const chatMessage: ChatMessage = {
                        id: msg.id,
                        type,
                        content: msg.content,
                        agent: agentName,
                        timestamp: new Date(msg.timestamp).toISOString(),
                        isStreaming: false
                    };
                    if (msg.callFunctions && msg.callFunctions.length > 0) {
                        chatMessage.toolCalls = msg.callFunctions.map(cf => ({
                            toolName: cf.name,
                            args: cf.arguments,
                            result: cf.success ? cf.result : undefined,
                            error: !cf.success ? cf.result : undefined,
                            status: cf.success ? 'success' : 'failed',
                            timestamp: new Date(msg.timestamp).toISOString()
                        }));
                    }

                    if (msg.fromAgent) {
                        chatMessage.fromAgent = msg.fromAgent;
                        chatMessage.from = 'agent';
                    }

                    // 插入到数组开头
                    messages.value[agentName].unshift(chatMessage);
                }

                // 更新 agents 列表
                if (newAgents && newAgents.length > 0) {
                    for (const agent of newAgents) {
                        addAgent({ name: agent.name, description: agent.description });
                    }
                }

                // 更新是否还有更多消息
                if (agent) {
                    hasMoreMessages.value[agent] = pagination.hasMore;
                } else {
                    // 全局标记
                    hasMoreMessages.value['__global__'] = pagination.hasMore;
                }

                console.log(`[Chat] Loaded ${newMessages.length} more messages, hasMore: ${pagination.hasMore}`);
                return true;
            } else {
                console.error('[Chat] Failed to load more messages:', response.message);
                return false;
            }
        } catch (error) {
            console.error('[Chat] Error loading more messages:', error);
            return false;
        } finally {
            isLoadingMore.value = false;
        }
    };

    // ------------------ 暴露的 API ------------------

    return {
        // State
        messages,
        isConnected,
        currentAgent,
        sessionId,
        isLoading,
        connectionError,
        authErrorCode,
        agents,
        sessionOverview,
        sessionOverviewLoading,
        showToolCallLog,
        messageLimit,
        hasMoreMessages,
        isLoadingMore,

        // Computed
        currentMessages,
        isTokenExpired,

        // Actions
        connect,
        disconnect,
        sendMessage,
        clearMessages,
        startNewSession,
        terminateSession,
        addMessage,
        addAgent,
        setAgents,
        clearAgents,
        fetchSessionOverview,
        clearSessionOverview,
        loadMoreMessages
    };
});
