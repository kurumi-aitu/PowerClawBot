import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { useUserStore } from './user.js';
import { WebSocketTransport } from '@xyxandwxx/transport';
import { MessageRole } from '@xyxandwxx/api-gateway/enums';
import { type Agent, type HistoryMessage, type SessionOverview } from '@xyxandwxx/api-gateway';
import { messagesApi } from '@xyxandwxx/api-gateway/api';
import type { DocumentInfo, UserMessage, RunAgentInfo } from '@xyxandwxx/api-gateway';
import { RunAgentType } from '@xyxandwxx/api-gateway';
import type {
    AssistantMessageEventData, ErrorEventData, OnceDoneEventData,
    UserAnswerEventData, AskAgentMessageEventData,
    ToolCallBeforeEventData, ToolCallSuccessEventData, ToolCallFailedEventData,
    WorkflowActionRunAskUserMessage, UpdateAgentTokensEventData,
    IssueBoardRelpyMessageEventData, ThinkingMessageEventData, ThinkingDoneEventData
} from '@xyxandwxx/api-gateway';
import { getWebSocketConfig as getLocalWebSocketConfig } from '../config.js';
import { sleep } from '@/utils/index.js';
import type { SpecialEventData } from '../constants/events.js';

// ==================== 类型定义 ====================

export type AuthErrorCode = 'TOKEN_EXPIRED' | 'TOKEN_INVALID' | 'TOKEN_MISSING' | 'AUTH_FAILED' | 'USER_NOT_FOUND' | 'SESSION_ERROR' | 'SERVICE_ERROR';

export interface AuthResult {
    success: boolean;
    sessionId?: string;  // 认证成功时返回，失败时可能不存在
    message?: string;
    code?: AuthErrorCode;
}

// 会话变更类型：init=首次加载, new=新建会话, switch=切换会话
export type SessionChangeType = 'init' | 'new' | 'switch';

// ==================== 配置常量 ====================

const MESSAGE_BATCH_CONFIG = {
    BATCH_INTERVAL: 50, // ms - collect messages for 50ms before updating
    MAX_BATCH_SIZE: 10   // max messages to batch before forcing update
} as const;

// ==================== Store 定义 ====================

export const useChatStore = defineStore('chat', () => {
    // ------------------ State ------------------
    const messages = ref<Record<string, HistoryMessage[]>>({ main: [] });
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
    const agentTokens = ref<Record<string, number>>({}); // 每个智能体的上下文窗口 token 数量

    // SpecialEvent 事件回调列表
    const specialEventCallbacks = ref<Array<(event: SpecialEventData) => void>>([]);

    // 会话切换事件回调列表
    const sessionSwitchCallbacks = ref<Array<(sessionId: string) => void>>([]);

    // 消息分页相关状态
    const messageLimit = ref<number>(50); // 消息展示上限
    const hasMoreMessages = ref<Record<string, boolean>>({}); // 是否有更多消息（按agent）
    const isLoadingMore = ref<boolean>(false); // 是否正在加载更多

    // Transport 实例 - 具备自动重连功能
    let transport: WebSocketTransport | null = null;

    // 是否已认证
    let isAuthenticated = false;

    // 连接代数计数器：每次 connect/disconnect 递增，用于检测过期的连接操作
    let connectionGeneration = 0;

    // 当前进行中的连接 Promise（防止并发 connect 产生重复操作）
    let connectingPromise: Promise<boolean> | null = null;

    // 指定的会话 ID（连接时可选传入）
    let pendingSessionId: string | null = null;

    // 会话变更回调
    let onSessionChangedCallback: ((sessionId: string, type: SessionChangeType) => void) | null = null;

    /**
     * 设置 Token 异常时的回调
     * 委托给 userStore 管理，统一处理 HTTP 401/403 和 WebSocket 认证失败
     * @param callback 回调函数，接收错误码和错误信息
     */
    const setOnTokenExpired = (callback: (code: AuthErrorCode, message: string) => void) => {
        useUserStore().setOnTokenExpiredCallback(callback);
    };

    /**
     * 设置会话变更回调
     * 当会话首次加载、新建或切换成功时触发
     * @param callback 回调函数，接收 sessionId 和变更类型
     */
    const setOnSessionChanged = (callback: (sessionId: string, type: SessionChangeType) => void) => {
        onSessionChangedCallback = callback;
    };

    // 当前正在接收的AI消息索引
    let currentAssistantMessageState: Record<string, number | null> = {};

    // 当前正在接收的思考消息索引
    let currentThinkingMessageState: Record<string, number | null> = {};

    // 思考消息批处理
    let thinkingBatchTimers: Record<string, ReturnType<typeof setTimeout> | null> = {};
    let thinkingBatchQueue: Record<string, string> = {};

    // Message batching for performance
    let messageBatchTimers: Record<string, ReturnType<typeof setTimeout> | null> = {};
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

    /**
     * 刷新指定 agent 的思考消息批处理队列
     * 将累积的思考内容添加到当前正在接收的思考消息的 reasonContent 中
     */
    const flushThinkingBatch = (agent: string) => {
        if (thinkingBatchQueue[agent]) {
            const msgIndex = currentThinkingMessageState[agent];
            if (msgIndex !== null && messages.value[agent] && messages.value[agent][msgIndex]) {
                messages.value[agent][msgIndex].reasonContent = (messages.value[agent][msgIndex].reasonContent || '') + thinkingBatchQueue[agent];
            }
            thinkingBatchQueue[agent] = '';
        }
        if (thinkingBatchTimers[agent]) {
            clearTimeout(thinkingBatchTimers[agent]!);
            thinkingBatchTimers[agent] = null;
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
     * 如果用户绑定了智能体或智能体组，则初始化为绑定的智能体；否则为空数组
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

    // ------------------ SpecialEvent 事件处理 ------------------

    /**
     * 处理 SpecialEvent 事件
     * 根据事件名称分发到对应的处理器
     */
    const handleSpecialEvent = (data: SpecialEventData) => {
        if (!data || !data.name) {
            console.warn('[Chat] Invalid SpecialEvent data:', data);
            return;
        }
        console.log('[Chat] SpecialEvent:', data.name, data.data);

        // 触发所有注册的回调（由外部组件处理具体逻辑）
        specialEventCallbacks.value.forEach(cb => cb(data));
    };

    /**
     * 注册 SpecialEvent 事件回调
     * 可以监听所有特殊事件
     */
    const onSpecialEvent = (callback: (event: SpecialEventData) => void) => {
        specialEventCallbacks.value.push(callback);
        return () => {
            const index = specialEventCallbacks.value.indexOf(callback);
            if (index > -1) {
                specialEventCallbacks.value.splice(index, 1);
            }
        };
    };

    // ------------------ 会话切换事件处理 ------------------

    /**
     * 触发会话切换事件
     * @param newSessionId 新的会话ID
     */
    const emitSessionSwitch = (newSessionId: string) => {
        console.log('[Chat] Session switched to:', newSessionId);
        sessionSwitchCallbacks.value.forEach(cb => cb(newSessionId));
    };

    /**
     * 注册会话切换事件回调
     * 当会话切换成功时触发
     */
    const onSessionSwitch = (callback: (sessionId: string) => void) => {
        sessionSwitchCallbacks.value.push(callback);
        return () => {
            const index = sessionSwitchCallbacks.value.indexOf(callback);
            if (index > -1) {
                sessionSwitchCallbacks.value.splice(index, 1);
            }
        };
    };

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
        const token = userStore.token;
        const wsConfig = getLocalWebSocketConfig();
        console.log('[Chat] initTransport wsConfig:', wsConfig, 'token:', token ? token.substring(0, 10) + '...' : 'null');

        // 构建 WebSocket URL
        const wsPath = `${wsConfig.path}?token=${token}${sessionId.value ? '&sessionId=' + sessionId.value : ''}`;
        transport = new WebSocketTransport(
            'fromWeb',
            wsConfig.host,
            wsConfig.port,
            wsPath,
            wsConfig.reconnectDelay
        );
        transport.showLog = false;
        transport.timeout = -1;

        // 设置连接事件
        transport.onConnectedEvent = () => {
            console.log('[Chat] WebSocket connected');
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
        transport.registerHandleMethod('onWeb/userMessage', (userMessage: UserMessage) => {
            console.log('[Chat] UserMessage:', userMessage);
        });

        // 处理智能体间消息
        transport.registerHandleMethod('onWeb/askAgentMessage', (data: AskAgentMessageEventData) => {
            const { content, fromAgent, toAgent } = data.message;
            console.log('[Chat] AskAgentMessage:', fromAgent, '->', toAgent, content);
            const askAgentMessage: HistoryMessage = {
                id: `${sessionId.value}-${Date.now()}-ask-agent`,
                role: MessageRole.AskAgent,
                content,
                agent: toAgent,
                fromAgent,
                timestamp: Date.now()
            };
            addMessage(askAgentMessage);
            addAgent({ name: fromAgent, description: '' });
            addAgent({ name: toAgent, description: '' });
        });

        // 处理智能体询问用户消息
        transport.registerHandleMethod('onWeb/askUserMessage', (data: WorkflowActionRunAskUserMessage) => {
            console.log('[Chat] AskUserMessage from', data.agent, data.askMessage);
            const askUserMessage: HistoryMessage = {
                id: `${sessionId.value}-${Date.now()}-ask-user`,
                role: MessageRole.AskUser,
                content: data.askMessage + '\n\n' + data.items?.join('\n\n') || '',
                agent: data.agent,
                timestamp: Date.now()
            };
            addMessage(askUserMessage);
            addAgent({ name: data.agent, description: '' });
        });

        // 处理用户回答智能体消息
        transport.registerHandleMethod('onWeb/userAnswer', (data: UserAnswerEventData) => {
            console.log('[Chat] UserAnswer to', data.agentName, data.userAnswer);
            const userAnswerMessage: HistoryMessage = {
                id: `${sessionId.value}-${Date.now()}-user-answer`,
                role: MessageRole.UserAnswer,
                content: data.userAnswer,
                agent: data.agentName,
                timestamp: Date.now()
            };
            addMessage(userAnswerMessage);
            addAgent({ name: data.agentName, description: '' });
        });

        // 处理助手消息（流式接收）
        transport.registerHandleMethod('onWeb/assistantMessage', (data: AssistantMessageEventData) => {
            const { message, agentName } = data;
            // console.log(`[Chat] Assistant message chunk: ${message} agent : ${agentName}`);
            const agent = agentName || currentAgent.value;

            // 确保该 agent 的消息数组存在
            if (!messages.value[agent]) {
                messages.value[agent] = [];
            }

            if (currentAssistantMessageState[agent] === null || currentAssistantMessageState[agent] === undefined) {
                // 开始新的助手消息
                const newMessage: HistoryMessage = {
                    id: `${sessionId.value}-${Date.now()}`,
                    role: MessageRole.Assistant,
                    content: message,
                    agent: agent,
                    timestamp: Date.now(),
                    isStreaming: true
                };
                messages.value[agent].push(newMessage);
                currentAssistantMessageState[agent] = messages.value[agent].length - 1;

                // 初始化批处理队列
                messageBatchQueue[agent] = '';

                // 确保该 agent 已添加到列表中
                addAgent({ name: agent, description: '' });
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
        transport.registerHandleMethod('onWeb/error', (data: ErrorEventData) => {
            const { error, agentName } = data;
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
                role: MessageRole.Error,
                content: error,
                agent: agent,
                timestamp: Date.now()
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
        transport.registerHandleMethod('onWeb/agentDone', (data: OnceDoneEventData) => {
            const { agentName } = data;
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
            addAgent({ name: agentName, description: '' });
        });

        // 工具调用前事件
        transport.registerHandleMethod('onWeb/toolCallBefore', (data: ToolCallBeforeEventData) => {
            const { agentName, toolName, args } = data;
            // console.log(`[Chat] Tool call before: ${toolName} from ${agentName}`);

            if (!messages.value[agentName]) {
                messages.value[agentName] = [];
            }

            // 获取该 agent 最后一条 assistant 消息
            const agentMessages = messages.value[agentName];
            let lastAssistantMsg: HistoryMessage | null = null;
            for (let i = agentMessages.length - 1; i >= 0; i--) {
                if (agentMessages[i].role === MessageRole.Assistant || agentMessages[i].role === MessageRole.ToolResult || agentMessages[i].role === MessageRole.Command || agentMessages[i].role === MessageRole.Option) {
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
                    timestamp: Date.now()
                });
            } else {
                // 如果没有 assistant 消息，创建一个新的
                const toolCallMessage: HistoryMessage = {
                    id: `${sessionId.value}-${Date.now()}-tool`,
                    role: MessageRole.Assistant,
                    content: '',
                    agent: agentName,
                    timestamp: Date.now(),
                    isStreaming: false,
                    toolCalls: [{
                        toolName,
                        args,
                        status: 'pending',
                        timestamp: Date.now()
                    }]
                };
                messages.value[agentName].push(toolCallMessage);
            }

            addAgent({ name: agentName, description: '' });
        });

        // 工具调用成功事件
        transport.registerHandleMethod('onWeb/toolCallSuccess', (data: ToolCallSuccessEventData) => {
            const { agentName, toolName, result } = data;
            // console.log(`[Chat] Tool call success: ${toolName} from ${agentName}`);

            // 查找对应的 pending 工具调用并更新
            const agentMessages = messages.value[agentName];
            if (!agentMessages) return;

            for (let i = agentMessages.length - 1; i >= 0; i--) {
                const msg = agentMessages[i];
                if (msg.role === MessageRole.Assistant && msg.toolCalls) {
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
        transport.registerHandleMethod('onWeb/toolCallFailed', (data: ToolCallFailedEventData) => {
            const { agentName, toolName, error } = data;
            // console.log(`[Chat] Tool call failed: ${toolName} from ${agentName}`, error);

            // 查找对应的 pending 工具调用并更新
            const agentMessages = messages.value[agentName];
            if (!agentMessages) return;

            for (let i = agentMessages.length - 1; i >= 0; i--) {
                const msg = agentMessages[i];
                if (msg.role === MessageRole.Assistant && msg.toolCalls) {
                    const toolCall = msg.toolCalls.find(tc => tc.toolName === toolName && tc.status === 'pending');
                    if (toolCall) {
                        toolCall.status = 'failed';
                        toolCall.error = error;
                        break;
                    }
                }
            }
        });

        // 处理智能体上下文窗口 token 数量更新
        transport.registerHandleMethod('onWeb/updateAgentTokens', function(data: UpdateAgentTokensEventData) {
            const { agentName, tokens } = data;
            agentTokens.value[agentName] = tokens;
        });

        // 处理问题看板回复消息
        transport.registerHandleMethod('onWeb/issueBoardReplyMessage', (data: IssueBoardRelpyMessageEventData) => {
            // 暂时不处理
        });

        // 处理智能体思考消息（流式接收）
        transport.registerHandleMethod('onWeb/thinkingMessage', (data: ThinkingMessageEventData) => {
            const { message, agentName } = data;
            const agent = agentName || currentAgent.value;

            // 确保该 agent 的消息数组存在
            if (!messages.value[agent]) {
                messages.value[agent] = [];
            }

            if (currentThinkingMessageState[agent] === null || currentThinkingMessageState[agent] === undefined) {
                // 开始新的思考消息
                const newMessage: HistoryMessage = {
                    id: `${sessionId.value}-${Date.now()}-think`,
                    role: MessageRole.Assistant,
                    content: '',
                    reasonContent: message,
                    agent: agent,
                    timestamp: Date.now(),
                    isStreaming: true
                };
                messages.value[agent].push(newMessage);
                currentThinkingMessageState[agent] = messages.value[agent].length - 1;

                // 初始化批处理队列
                thinkingBatchQueue[agent] = '';

                // 确保该 agent 已添加到列表中
                addAgent({ name: agent, description: '' });
            } else {
                // 批处理后续思考内容
                thinkingBatchQueue[agent] = (thinkingBatchQueue[agent] || '') + message;

                // 如果达到最大批处理大小，立即刷新
                if (thinkingBatchQueue[agent].length >= MESSAGE_BATCH_CONFIG.MAX_BATCH_SIZE) {
                    flushThinkingBatch(agent);
                } else {
                    // 设置或重置批处理定时器
                    if (thinkingBatchTimers[agent]) {
                        clearTimeout(thinkingBatchTimers[agent]!);
                    }
                    thinkingBatchTimers[agent] = setTimeout(() => {
                        flushThinkingBatch(agent);
                    }, MESSAGE_BATCH_CONFIG.BATCH_INTERVAL);
                }
            }
        });

        // 处理智能体思考结束
        transport.registerHandleMethod('onWeb/thinkingDone', (data: ThinkingDoneEventData) => {
            const { agentName } = data;
            const agent = agentName || currentAgent.value;
            console.log(`[Chat] Thinking done for agent: ${agent}`);

            // 刷新剩余的批处理内容
            flushThinkingBatch(agent);

            // 标记思考消息完成
            const msgIndex = currentThinkingMessageState[agent];
            if (msgIndex !== null && messages.value[agent] && messages.value[agent][msgIndex]) {
                messages.value[agent][msgIndex].isStreaming = false;
            }

            // 重置思考消息状态
            currentThinkingMessageState[agent] = null;
        });

        // 处理特殊事件（包括 A2UI 事件）
        transport.registerHandleMethod('onWeb/specialEvent', (data: SpecialEventData) => {
            handleSpecialEvent(data);
        });

        return transport;
    };

    // ------------------ 消息管理 ------------------

    /**
     * 添加消息到指定 agent 的消息列表
     * 如果该 agent 的消息列表不存在则自动创建
     */
    const addMessage = (message: HistoryMessage) => {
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
        currentThinkingMessageState = {};
        messageBatchTimers = {};
        messageBatchQueue = {};
        thinkingBatchTimers = {};
        thinkingBatchQueue = {};
        agentTokens.value = {};
    };

    // ------------------ 连接生命周期 ------------------

    /**
     * 连接到 WebSocket 服务器并进行认证
     * 内置防重入：并发调用会等待同一个 Promise，不会产生重复连接
     * 调用前必须确保已登录（userStore.isLoggedIn === true）
     * @param sessionId 可选的会话 ID，如果提供则连接后直接使用该会话
     */
    const connect = async (sessionId?: string | null): Promise<boolean> => {
        // 已连接且已认证，直接返回
        if (isConnected.value && isAuthenticated) return true;

        // 已有正在进行的连接，等待其完成并返回结果
        if (connectingPromise) {
            return connectingPromise;
        }

        // 从 userStore 读取 token
        const userStore = useUserStore();
        const accessToken = userStore.token;

        if (!accessToken) {
            console.error('[Chat] Cannot connect: not logged in');
            connectionError.value = '未登录，请先登录';
            return false;
        }

        // 记录当前代数，用于检测 connect 过程中是否被 disconnect
        const gen = ++connectionGeneration;
        pendingSessionId = sessionId || null;

        console.log('[Chat] Connecting...', pendingSessionId ? `with sessionId: ${pendingSessionId}` : '');
        connectionError.value = null;
        authErrorCode.value = null;

        // 创建连接 Promise，后续并发调用会复用此 Promise
        connectingPromise = (async (): Promise<boolean> => {
            try {
                // 初始化 transport
                if (!transport) {
                    initTransport();
                }

                // 检查是否已被 disconnect（代数不匹配）
                if (gen !== connectionGeneration) {
                    console.log('[Chat] Connect aborted: superseded by newer connect/disconnect');
                    return false;
                }

                // 启动 transport（自动重连已内置）
                await transport!.start();

                // 等待连接建立
                const connected = await transport!.waitForConnect(5000);

                // 再次检查代数
                if (gen !== connectionGeneration) {
                    console.log('[Chat] Connect aborted: superseded during waitForConnect');
                    return false;
                }

                if (!connected) {
                    console.error('[Chat] Failed to connect');
                    connectionError.value = '连接失败，正在尝试重连...';
                    return false;
                }

                isConnected.value = true;
                console.log('[Chat] Connected');

                // 发送认证请求
                await authenticate(accessToken);
                return true;
            } catch (error) {
                console.error('[Chat] Connection error:', error);
                connectionError.value = '连接错误: ' + (error as Error).message;
                return false;
            } finally {
                // 只有当前代数的 connect 完成时才清除 Promise
                if (gen === connectionGeneration) {
                    connectingPromise = null;
                }
            }
        })();

        return connectingPromise;
    };

    /**
     * 断开 WebSocket 连接
     * 递增代数使进行中的 connect 自动作废，清理所有定时器和连接状态
     */
    const disconnect = () => {
        // 递增代数，使进行中的 connect 操作自动作废
        connectionGeneration++;
        connectingPromise = null;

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
     * 重新加载历史消息
     * 用于切换会话后重新加载新会话的历史消息
     */
    const reloadHistory = async () => {
        try {
            // 清空现有消息和智能体列表
            clearMessages();
            clearAgents();

            // 加载历史消息
            await loadInitialHistory();
        } catch (error) {
            console.error('[Chat] Failed to reload history:', error);
            throw error;
        }
    };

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

                // 将历史消息添加到列表
                for (const msg of historyMessages) {
                    if (msg.agent === undefined) {
                        msg.agent = currentAgent.value;
                    }
                    addMessage(msg);
                }

                // 提取每个智能体的 tokens 初始值
                const tokensMap: Record<string, number> = {};
                for (const a of historyAgents || []) {
                    if (a.agent?.name) {
                        tokensMap[a.agent.name] = a.tokens ?? 0;
                    }
                }
                agentTokens.value = tokensMap;

                // 更新 agents 列表
                if (historyAgents && historyAgents.length > 0) {
                    setAgents(historyAgents.map(a => ({ name: a.agent.name, description: a.agent.description })));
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
            // 构建认证参数，将 pendingSessionId 传递给后端
            // 如果 pendingSessionId 为 undefined、null 或 ""，都传入 "" 字符串
            const sessionIdParam = pendingSessionId || '';

            // 调用 handleAuth 进行认证（后端会自动获取或创建会话）
            // console.log('[Chat] Authenticating with token:', accessToken);
            const result = await transport.request<AuthResult>('messageChannel/handleAuth', [accessToken, sessionIdParam]);

            // 清除 pendingSessionId（已传递给后端）
            pendingSessionId = null;
            if (result.success && result.sessionId) {
                isAuthenticated = true;
                authErrorCode.value = null;
                // 更新 sessionId（使用后端返回的 sessionId）
                sessionId.value = result.sessionId;
                connectionError.value = null;
                // 认证成功后，加载历史消息
                await loadInitialHistory();

                // 历史消息加载完成后，启动消息通道（避免消息顺序混乱）
                await transport!.request('messageChannel/startChannel', []);
                console.log('[Chat] Message channel started');

                // 触发会话变更回调（首次加载）
                onSessionChangedCallback?.(sessionId.value, 'init');
                isConnected.value = true;
            } else {
                // 认证失败，记录错误码
                authErrorCode.value = result.code || 'AUTH_FAILED';
                isAuthenticated = false;
                connectionError.value = result.message || '认证失败';

                // 认证相关错误时触发 userStore 的 token 异常处理（排除 SESSION_ERROR、SERVICE_ERROR）
                // USER_NOT_FOUND 表示用户账号不存在，也需要重新登录
                if (result.code &&
                    (
                        result.code === 'TOKEN_EXPIRED' ||
                        result.code === 'TOKEN_INVALID' ||
                        result.code === 'TOKEN_MISSING' ||
                        result.code === 'AUTH_FAILED' ||
                        result.code === 'USER_NOT_FOUND'
                    )) {
                    useUserStore().triggerTokenExpired(result.code, result.message || '认证失败');
                }

                console.error('[Chat] Authentication failed:', result.code, result.message);
            }
        } catch (error) {
            if(error instanceof Error) {
                const errorMessage = error.message;
                if (errorMessage.includes('还未开始，无法进行请求')) {
                    await sleep(200);
                    await authenticate(accessToken);
                    return;
                }
            }
            console.error('[Chat] 认证错误:', error);
            authErrorCode.value = 'AUTH_FAILED';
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
     * @param documents 附加文档列表
     * @param targetAgent 目标智能体信息
     */
    const sendMessage = async (content: string, documents: DocumentInfo[] = [], targetAgent?: RunAgentInfo, knowledgeIds?: string[]) => {
        const agentName = targetAgent?.name || getDefaultAgent();
        if (!isConnected.value || !isAuthenticated) {
            console.error('[Chat] Not connected or not authenticated');
            connectionError.value = '未连接或未认证，请先登录';
            return;
        }

        if (!content.trim()) {
            return;
        }

        // 检查是否正在加载中
        if (isLoading.value) {
            return;
        }

        // 先添加用户消息到列表
        const userMessageHistory: HistoryMessage = {
            id: `${sessionId.value}-${Date.now()}`,
            role: MessageRole.User,
            content: content,
            agent: agentName,
            timestamp: Date.now()
        };
        addMessage(userMessageHistory);

        try {
            // 确保该 agent 已添加到列表中
            addAgent({ name: agentName, description: '' });

            // 设置加载状态
            isLoading.value = true;
            currentAgent.value = agentName;

            await transport!.request('messageChannel/fromWebUserMessage', [content.trim(), targetAgent || { name: getDefaultAgent(), type: RunAgentType.Agent }, documents, knowledgeIds]);

            // console.log('[Chat] Message sent successfully to agent:', agent);
        } catch (error) {
            console.error('[Chat] Failed to send message:', error);
            connectionError.value = '发送消息失败: ' + (error as Error).message;
            isLoading.value = false;

            // 添加错误消息
            addMessage({
                id: `${sessionId.value}-${Date.now()}`,
                role: MessageRole.Error,
                content: '发送消息失败: ' + (error as Error).message,
                agent: agentName,
                timestamp: Date.now()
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
                sessionOverview.value = result.data || null;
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

                // 触发会话变更回调（新建会话）
                onSessionChangedCallback?.(sessionId.value, 'new');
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
                    earliestTimestamp = agentMessages[0].timestamp;
                }
            } else {
                // 所有消息中最早的
                for (const agentName in messages.value) {
                    const agentMessages = messages.value[agentName];
                    if (agentMessages && agentMessages.length > 0) {
                        const firstTimestamp = agentMessages[0].timestamp;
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

                for (const msg of newMessages) {
                    const agentName = msg.agent || 'main';
                    if (!messages.value[agentName]) {
                        messages.value[agentName] = [];
                    }

                    // 插入到数组开头
                    messages.value[agentName].unshift(msg);
                }

                // 更新 agents 列表
                if (newAgents && newAgents.length > 0) {
                    for (const ag of newAgents) {
                        addAgent({ name: ag.agent.name, description: ag.agent.description });
                        if (ag.agent?.name) {
                            agentTokens.value[ag.agent.name] = ag.tokens ?? 0;
                        }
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

    // ------------------ 会话管理（外部调用） ------------------

    /**
     * 新建会话（供外部组件调用）
     * 创建新的会话并清空当前消息
     */
    const newSession = async (): Promise<void> => {
        await startNewSession();
    };

    /**
     * 切换会话历史（供外部组件调用）
     * @param targetSessionId 目标会话 ID
     */
    const changeSession = async (targetSessionId: string): Promise<void> => {
        if (!isConnected.value || !isAuthenticated) {
            console.error('[Chat] Not connected or not authenticated');
            throw new Error('未连接或未认证');
        }

        if (!targetSessionId) {
            throw new Error('目标会话 ID 不能为空');
        }

        try {
            console.log('[Chat] Switching to session:', targetSessionId);

            // 调用后端切换会话
            const result = await switchToHistory(targetSessionId);
            if (!result.success) {
                throw new Error(result.message || '切换会话失败');
            }

            // 更新 sessionId
            sessionId.value = result.sessionId || targetSessionId;

            // 清空现有消息
            clearMessages();

            // 清空 agents 列表
            clearAgents();

            // 清空会话概览
            clearSessionOverview();

            // 重新加载历史消息
            await loadInitialHistory();

            console.log('[Chat] Session switched successfully to:', targetSessionId);

            // 触发会话切换事件
            emitSessionSwitch(sessionId.value);

            // 触发会话变更回调（切换会话）
            onSessionChangedCallback?.(sessionId.value, 'switch');
        } catch (error) {
            console.error('[Chat] Failed to switch session:', error);
            throw error;
        }
    };

    /**
     * 切换到历史会话（调用后端接口）
     * @param targetSessionId 目标会话 ID
     * @returns 后端返回结果
     */
    const switchToHistory = async (targetSessionId: string): Promise<{ success: boolean; sessionId?: string; message?: string }> => {
        if (!transport) {
            throw new Error('Transport 未初始化');
        }
        return await transport.request<{ success: boolean; sessionId?: string; message?: string }>(
            'messageChannel/switchToHistory',
            [targetSessionId]
        );
    };

    // ------------------ 暴露的 API ------------------

    return {
        // State（只读状态，供外部观察）
        messages,
        isConnected,
        currentAgent,
        sessionId,
        isLoading,
        connectionError,
        agents,
        agentTokens,
        showToolCallLog,
        hasMoreMessages,
        isLoadingMore,

        // Actions（供外部调用的方法）
        connect,
        disconnect,
        sendMessage,
        newSession,
        changeSession,
        switchToHistory,
        terminateSession,
        loadMoreMessages,
        setOnTokenExpired,
        setOnSessionChanged,
        onSpecialEvent,
        onSessionSwitch
    };
});
