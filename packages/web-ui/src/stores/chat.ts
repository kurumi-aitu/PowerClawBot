import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { useUserStore } from './user';
import { WebSocketTransport } from '@xyxandwxx/transport';

// ==================== 类型定义 ====================

export type MessageType = 'user' | 'assistant' | 'system' | 'error';

export interface ChatMessage {
    id: string;
    type: MessageType;
    content: string;
    agent: string;
    timestamp: string;
    isStreaming?: boolean; // 是否正在流式接收中
}

export type AuthErrorCode = 'TOKEN_EXPIRED' | 'TOKEN_INVALID' | 'TOKEN_MISSING' | 'AUTH_FAILED';

export interface AuthResult {
    success: boolean;
    sessionId: string;
    username?: string;
    message?: string;
    code?: AuthErrorCode;
}

export interface Agent {
    name: string;
    description: string;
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
    useModels?: Array<{
        id: string;
        temperature?: number;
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
        useModels?: Array<{
            id: string;
            temperature?: number;
        }>;
        messagesCount: number;
        toolUsage?: CallUsageData;
        skillUsage?: CallUsageData;
    }>;
}

// ==================== 配置常量 ====================

const WS_CONFIG = {
    HOST: import.meta.env.VITE_WS_HOST || 'localhost',
    PORT: parseInt(import.meta.env.VITE_WS_PORT || '3000'),
    PATH: import.meta.env.VITE_WS_PATH || 'ws',
    RECONNECT_DELAY: 5000,
    HEALTH_CHECK_INTERVAL: 10000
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
    const agents = ref<Agent[]>([{ name: 'main', description: 'Default agent' }]); // 当前会话的 agents 列表
    const sessionOverview = ref<SessionOverview | null>(null); // 当前会话概览数据
    const sessionOverviewLoading = ref(false); // 会话概览加载状态

    // Transport 实例 - 具备自动重连功能
    let transport: WebSocketTransport | null = null;

    // 是否已认证
    let isAuthenticated = false;

    // 当前正在接收的AI消息索引
    let currentAssistantMessageState: Record<string, number | null> = {};

    // ------------------ Agent 管理 ------------------
    const addAgent = (agent: Agent) => {
        // 检查是否已存在
        if (!agents.value.find(a => a.name === agent.name)) {
            agents.value.push(agent);
            console.log('[Chat] New agent added:', agent.name);
        }
    };

    const setAgents = (newAgents: Agent[]) => {
        agents.value = newAgents;
        // 确保 main agent 存在
        if (!agents.value.find(a => a.name === 'main')) {
            agents.value.unshift({ name: 'main', description: 'Default agent' });
        }
        console.log('[Chat] Agents list updated:', agents.value.map(a => a.name));
    };

    const clearAgents = () => {
        agents.value = [{ name: 'main', description: 'Default agent' }];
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
    const initTransport = () => {
        if (transport) {
            transport.dispose();
        }

        const userStore = useUserStore();
        const token = userStore.accessToken;

        // 构建 WebSocket URL
        const wsPath = `${WS_CONFIG.PATH}?token=${token}${sessionId.value ? '&sessionId=' + sessionId.value : ''}`;
        const url = new URL(window.location.href);
        transport = new WebSocketTransport(
            'fromWeb',
            url.hostname,
            WS_CONFIG.PORT,
            wsPath,
            WS_CONFIG.RECONNECT_DELAY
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
        transport.registerHandleMethod('onWeb/userMessage', (message: string, agentName: string) => {
            console.log('[Chat] User message confirmed:', message, 'agent:', agentName);
            // 更新最后一条用户消息的 agent 字段，以匹配后端实际处理的 agent
            if (agentName) {
                const lastMessage = messages.value[messages.value.length - 1];
                if (lastMessage && lastMessage.type === 'user') {
                    lastMessage.agent = agentName;
                    console.log('[Chat] Updated user message agent to:', agentName);
                }

                // 确保该 agent 已添加到列表中
                addAgent({ name: agentName, description: '' });
            }
        });

        // 处理助手消息（流式接收）
        transport.registerHandleMethod('onWeb/assistantMessage', (message: string, agentName: string) => {
            // console.log('[Chat] Assistant message chunk:', message);

            if (currentAssistantMessageIndex === null) {
                // 开始新的助手消息
                const newMessage: ChatMessage = {
                    id: `${sessionId.value}-${Date.now()}`,
                    type: 'assistant',
                    content: message,
                    agent: agentName || currentAgent.value,
                    timestamp: new Date().toISOString(),
                    isStreaming: true
                };
                messages.value.push(newMessage);
                currentAssistantMessageIndex = messages.value.length - 1;
            } else {
                // 追加到现有消息
                const msg = messages.value[currentAssistantMessageIndex];
                if (msg) {
                    msg.content += message;
                }
            }
        });

        // 处理错误消息
        transport.registerHandleMethod('onWeb/errorMessage', (error: string) => {
            console.error('[Chat] Error message:', error);
            messages.value.push({
                id: `${sessionId.value}-${Date.now()}`,
                type: 'error',
                content: error,
                agent: currentAgent.value,
                timestamp: new Date().toISOString()
            });
            isLoading.value = false;
            currentAssistantMessageIndex = null;
        });

        // 处理所有AI回答完成
        transport.registerHandleMethod('onWeb/done', () => {
            console.log('[Chat] All responses completed');
            isLoading.value = false;
            // 结束当前流式消息
            if (currentAssistantMessageIndex !== null) {
                const msg = messages.value[currentAssistantMessageIndex];
                if (msg) {
                    msg.isStreaming = false;
                }
                currentAssistantMessageIndex = null;
            }
        });

        // 处理特定智能体回答完成
        transport.registerHandleMethod('onWeb/agentDone', (agentName: string, agentDescription?: string) => {
            console.log(`[Chat] Agent ${agentName} completed`);
            // 如果是当前正在等待的agent完成，可以更新状态

            // 如果是一个新的 agent，添加到列表
            addAgent({ name: agentName, description: agentDescription || '' });
        });

        // 处理会话历史消息（认证成功后加载）
        transport.registerHandleMethod('onWeb/sessionHistory', (historyMessages: Array<{
            role: string;
            content: string;
            agent: string;
            timestamp: number;
        }>, historyAgents?: Array<{
            name: string;
            description: string;
        }>) => {
            console.log(`[Chat] Received ${historyMessages.length} history messages, ${historyAgents?.length || 0} agents`);

            // 清空现有消息
            clearMessages();

            // 将历史消息转换为 ChatMessage 格式并添加
            for (const msg of historyMessages) {
                const chatMessage: ChatMessage = {
                    id: `${sessionId.value}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                    type: msg.role as MessageType,
                    content: msg.content,
                    agent: msg.agent || currentAgent.value,
                    timestamp: new Date(msg.timestamp).toISOString(),
                    isStreaming: false
                };
                messages.value.push(chatMessage);
            }

            // 更新 agents 列表
            if (historyAgents && historyAgents.length > 0) {
                setAgents(historyAgents.map(a => ({ name: a.name, description: a.description })));
            } else {
                // 如果没有历史 agents，确保至少有 main
                clearAgents();
            }

            // 如果当前选中的智能体不在列表中，切换到 main
            if (!agents.value.find(a => a.name === currentAgent.value)) {
                currentAgent.value = 'main';
            }

            console.log('[Chat] History messages loaded, current agents:', agents.value.map(a => a.name));
        });

        return transport;
    };

    // ------------------ 消息管理 ------------------
    const addMessage = (message: ChatMessage) => {
        messages.value.push(message);
    };

    const clearMessages = () => {
        messages.value = [];
        currentAssistantMessageIndex = null;
    };

    // ------------------ 连接生命周期 ------------------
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

    const disconnect = () => {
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

    const authenticate = async (accessToken: string) => {
        if (!transport) return;

        try {
            const result = await transport.request<AuthResult>('messageChannel/auth', [accessToken, sessionId.value || undefined]);

            if (result.success) {
                isAuthenticated = true;
                authErrorCode.value = null;
                sessionId.value = result.sessionId;
                connectionError.value = null;
                console.log('[Chat] Authenticated successfully:', result.username);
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

    // ------------------ 发送消息 ------------------

    const sendMessage = async (content: string, agent: string = 'main', documents: unknown[] = []) => {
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
            messages.value.push(userMessage);

            // 设置加载状态
            isLoading.value = true;
            currentAgent.value = agent;

            // 使用 transport 发送消息到后端
            await transport!.request('messageChannel/fromWebUserMessage', [content.trim()]);

            console.log('[Chat] Message sent successfully');
        } catch (error) {
            console.error('[Chat] Failed to send message:', error);
            connectionError.value = '发送消息失败: ' + (error as Error).message;
            isLoading.value = false;

            // 添加错误消息
            messages.value.push({
                id: `${sessionId.value}-${Date.now()}`,
                type: 'error',
                content: '发送消息失败: ' + (error as Error).message,
                agent: agent,
                timestamp: new Date().toISOString()
            });
        }
    };

    // ------------------ 获取会话概览 ------------------
    const fetchSessionOverview = async (): Promise<boolean> => {
        if (!isConnected.value || !isAuthenticated) {
            console.error('[Chat] Not connected or not authenticated');
            return false;
        }

        sessionOverviewLoading.value = true;
        try {
            const result = await transport!.request<{ success: boolean; data: SessionOverview | null; message?: string }>(
                'messageChannel/getSessionOverview',
                []
            );

            if (result.success) {
                sessionOverview.value = result.data;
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

    const clearSessionOverview = () => {
        sessionOverview.value = null;
    };

    // ------------------ 开始新会话 ------------------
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
                currentAgent.value = 'main';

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

        // Computed
        currentMessages,
        isTokenExpired,

        // Actions
        connect,
        disconnect,
        sendMessage,
        clearMessages,
        startNewSession,
        addMessage,
        addAgent,
        setAgents,
        clearAgents,
        fetchSessionOverview,
        clearSessionOverview
    };
});
