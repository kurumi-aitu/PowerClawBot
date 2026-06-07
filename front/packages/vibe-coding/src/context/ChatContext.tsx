import { createContext, useContext, useState, useRef, useCallback, ReactNode } from 'react';
import { WebSocketTransport } from '@xyxandwxx/transport';
import { getWebSocketConfig } from '@xyxandwxx/api-gateway/config/websocket';
import { messagesApi, usersApi } from '@/services';
import { MessageRole } from '@xyxandwxx/api-gateway/enums';
import type { HistoryMessage, Agent, SessionOverview, RunAgentInfo } from '@xyxandwxx/api-gateway';
import {
  DocumentInfo, UserMessage, RunAgentType,
  AssistantMessageEventData, ErrorEventData, OnceDoneEventData,
  UserAnswerEventData, AskAgentMessageEventData,
  ToolCallBeforeEventData, ToolCallSuccessEventData, ToolCallFailedEventData,
  WorkflowActionRunAskUserMessage, UpdateAgentTokensEventData,
  ThinkingMessageEventData, ThinkingDoneEventData
} from '@xyxandwxx/api-gateway';

// ==================== 类型定义 ====================

export type AuthErrorCode = 'TOKEN_EXPIRED' | 'TOKEN_INVALID' | 'TOKEN_MISSING' | 'AUTH_FAILED';

export interface AuthResult {
  success: boolean;
  sessionId: string;
  message?: string;
  code?: AuthErrorCode;
}

// ==================== 配置常量 ====================

const MESSAGE_BATCH_CONFIG = {
  BATCH_INTERVAL: 16, // ms - 约 60fps 的批处理间隔
  MAX_BATCH_SIZE: 5   // 超过此数量强制刷新
} as const;

// Token 存储键
const TOKEN_KEY = 'power_claw_access_token';

// ==================== Context 类型定义 ====================

interface ChatContextType {
  // 状态
  messages: Record<string, HistoryMessage[]>;
  isConnected: boolean;
  currentAgent: string;
  sessionId: string;
  isLoading: boolean;
  connectionError: string | null;
  authErrorCode: AuthErrorCode | null;
  agents: Agent[];
  sessionOverview: SessionOverview | null;
  sessionOverviewLoading: boolean;
  sessionTitle: string;
  showToolCallLog: boolean;
  messageLimit: number;
  hasMoreMessages: Record<string, boolean>;
  isLoadingMore: boolean;
  currentMention: { type: 'agent' | 'group'; name: string } | null;
  sessionAgentGroups: string[];
  agentTokens: Record<string, number>;

  // 计算属性
  currentMessages: HistoryMessage[];
  isTokenExpired: boolean;

  // 操作方法
  connect: (accessToken?: string) => Promise<void>;
  disconnect: () => void;
  sendMessage: (content: string, documents?: DocumentInfo[]) => Promise<void>;
  clearMessages: () => void;
  reloadHistory: () => Promise<void>;
  startNewSession: () => Promise<void>;
  switchSession: (sessionId: string) => Promise<void>;
  terminateSession: () => Promise<void>;
  addMessage: (message: HistoryMessage) => void;
  addAgent: (agent: Agent) => void;
  setAgents: (agents: Agent[]) => void;
  clearAgents: () => void;
  fetchSessionOverview: () => Promise<boolean>;
  clearSessionOverview: () => void;
  loadMoreMessages: (agent?: string) => Promise<boolean>;
  getTransport: () => WebSocketTransport | null;
  setCurrentAgent: (agent: string) => void;
  setShowToolCallLog: (show: boolean) => void;
  setSessionTitle: (title: string) => void;
  setCurrentMention: (mention: { type: 'agent' | 'group'; name: string } | null) => void;
  setSessionAgentGroups: (groups: string[]) => void;
  deleteMessage: (messageId: string, agentName: string) => Promise<void>;
}

const ChatContext = createContext<ChatContextType | undefined>(undefined);

// ==================== Provider ====================

export function ChatProvider({ children }: { children: ReactNode }) {
  // ------------------ 状态 ------------------
  const [messages, setMessages] = useState<Record<string, HistoryMessage[]>>({ main: [] });
  const [isConnected, setIsConnected] = useState(false);
  const [currentAgent, setCurrentAgent] = useState('main');
  const [sessionId, setSessionId] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<AuthErrorCode | null>(null);
  const [agents, setAgentsState] = useState<Agent[]>([]);
  const [sessionOverview, setSessionOverview] = useState<SessionOverview | null>(null);
  const [sessionOverviewLoading, setSessionOverviewLoading] = useState(false);
  const [sessionTitle, setSessionTitle] = useState('');
  const [showToolCallLog, setShowToolCallLog] = useState<boolean>(true);
  const [currentMention, setCurrentMention] = useState<{ type: 'agent' | 'group'; name: string } | null>(null);
  const [sessionAgentGroups, setSessionAgentGroups] = useState<string[]>([]);
  const [agentTokens, setAgentTokens] = useState<Record<string, number>>({});

  // 消息分页相关状态
  const [messageLimit] = useState<number>(50);
  const [hasMoreMessages, setHasMoreMessages] = useState<Record<string, boolean>>({});
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);

  // 记录每个 agent 的消息边界时间戳，用于加载更多和内存管理
  const messageBoundariesRef = useRef<Record<string, {
    oldestTimestamp?: number;
    newestTimestamp?: number;
    loadCount: number;
  }>>({});

  // Refs
  const transportRef = useRef<WebSocketTransport | null>(null);
  const isAuthenticatedRef = useRef(false);
  // 待连接成功后使用的 token（connect 传入的 accessToken 优先于 localStorage）
  const pendingAuthTokenRef = useRef<string | null>(null);
  // 缓存用户绑定的默认智能体名称，认证成功后通过接口获取
  const defaultAgentRef = useRef<string>('main');
  const currentAssistantMessageStateRef = useRef<Record<string, number | null>>({});
  const messageBatchTimersRef = useRef<Record<string, ReturnType<typeof setTimeout> | null>>({});
  const messageBatchQueueRef = useRef<Record<string, string>>({});

  // 思考消息状态
  const currentThinkingMessageStateRef = useRef<Record<string, number | null>>({});
  const thinkingBatchTimersRef = useRef<Record<string, ReturnType<typeof setTimeout> | null>>({});
  const thinkingBatchQueueRef = useRef<Record<string, string>>({});

  // ------------------ 计算属性 ------------------
  const currentMessages = messages[currentAgent] || [];
  const isTokenExpired = authErrorCode === 'TOKEN_EXPIRED' || authErrorCode === 'TOKEN_INVALID';

  // ------------------ 工具函数 ------------------

  const flushMessageBatch = useCallback((agent: string) => {
    const batchContent = messageBatchQueueRef.current[agent];
    if (batchContent) {
      const msgIndex = currentAssistantMessageStateRef.current[agent];
      if (msgIndex !== null && msgIndex !== undefined) {
        setMessages(prev => {
          const agentMessages = [...(prev[agent] || [])];
          if (agentMessages[msgIndex]) {
            const oldContent = agentMessages[msgIndex].content || '';
            agentMessages[msgIndex] = {
              ...agentMessages[msgIndex],
              content: oldContent + batchContent
            };
            return { ...prev, [agent]: agentMessages };
          }
          return prev;
        });
      }
      messageBatchQueueRef.current[agent] = '';
    }
    if (messageBatchTimersRef.current[agent]) {
      clearTimeout(messageBatchTimersRef.current[agent]!);
      messageBatchTimersRef.current[agent] = null;
    }
  }, []);

  const flushThinkingBatch = useCallback((agent: string) => {
    const batchContent = thinkingBatchQueueRef.current[agent];
    if (batchContent) {
      const msgIndex = currentThinkingMessageStateRef.current[agent];
      if (msgIndex !== null && msgIndex !== undefined) {
        setMessages(prev => {
          const agentMessages = [...(prev[agent] || [])];
          if (agentMessages[msgIndex]) {
            const oldReasonContent = agentMessages[msgIndex].reasonContent || '';
            agentMessages[msgIndex] = {
              ...agentMessages[msgIndex],
              reasonContent: oldReasonContent + batchContent
            };
            return { ...prev, [agent]: agentMessages };
          }
          return prev;
        });
      }
      thinkingBatchQueueRef.current[agent] = '';
    }
    if (thinkingBatchTimersRef.current[agent]) {
      clearTimeout(thinkingBatchTimersRef.current[agent]!);
      thinkingBatchTimersRef.current[agent] = null;
    }
  }, []);

  const getDefaultAgent = useCallback(() => {
    return defaultAgentRef.current;
  }, []);

  // ------------------ Agent 管理 ------------------

  const addAgent = useCallback((agent: Agent) => {
    setAgentsState(prev => {
      if (!prev.find(a => a.name === agent.name)) {
        console.log('[Chat] 新增智能体:', agent.name);
        return [...prev, agent];
      }
      return prev;
    });
  }, []);

  const setAgents = useCallback((newAgents: Agent[]) => {
    setAgentsState(newAgents);
    console.log('[Chat] 智能体列表更新:', newAgents.map(a => a.name));
  }, []);

  const clearAgents = useCallback(() => {
    setAgentsState([]);
  }, []);

  // ------------------ 消息管理 ------------------

  const addMessage = useCallback((message: HistoryMessage) => {
    const agent = message.agent || 'main';
    setMessages(prev => {
      const agentMessages = [...(prev[agent] || [])];
      agentMessages.push(message);
      return { ...prev, [agent]: agentMessages };
    });
  }, []);

  const clearMessages = useCallback(() => {
    setMessages({ main: [] });
    currentAssistantMessageStateRef.current = {};
    messageBatchTimersRef.current = {};
    messageBatchQueueRef.current = {};
    currentThinkingMessageStateRef.current = {};
    thinkingBatchTimersRef.current = {};
    thinkingBatchQueueRef.current = {};
    messageBoundariesRef.current = {};
    setAgentTokens({});
  }, []);

  // ------------------ WebSocket Transport 初始化 ------------------

  const authenticate = useCallback(async (token: string) => {
    if (!transportRef.current) return;

    try {
      const result = await transportRef.current.request<AuthResult>('messageChannel/handleAuth', [token]);

      if (result.success) {
        isAuthenticatedRef.current = true;
        setAuthErrorCode(null);
        setSessionId(result.sessionId);
        setConnectionError(null);

        // 获取当前用户绑定的默认智能体
        try {
          const userRes = await usersApi.getCurrentUser();
          if (userRes.success && userRes.data?.agent) {
            defaultAgentRef.current = userRes.data.agent;
            console.log('[Chat] 用户默认智能体:', defaultAgentRef.current);
          }
        } catch {
          console.warn('[Chat] 获取用户信息失败，使用默认智能体 main');
        }

        await loadInitialHistory(result.sessionId);

        await transportRef.current.request('messageChannel/startChannel', []);
        console.log('[Chat] 消息通道已启动');
      } else {
        setAuthErrorCode(result.code || 'AUTH_FAILED');
        isAuthenticatedRef.current = false;

        switch (result.code) {
          case 'TOKEN_EXPIRED':
            setConnectionError('登录已过期，请重新登录');
            break;
          case 'TOKEN_INVALID':
            setConnectionError('登录凭证无效，请重新登录');
            break;
          case 'TOKEN_MISSING':
            setConnectionError('缺少登录凭证，请重新登录');
            break;
          default:
            setConnectionError('认证失败: ' + (result.message || '未知错误'));
        }

        console.error('[Chat] 认证失败:', result.code, result.message);
      }
    } catch (error) {
      console.error('[Chat] 认证错误:', error);
      setAuthErrorCode('AUTH_FAILED');
      setConnectionError('认证错误: ' + (error as Error).message);
    }
  }, []);

  const registerMessageHandlers = (transport: WebSocketTransport) => {
    // 用户消息（仅日志，实际发送时已直接添加到队列）
    transport.registerHandleMethod('onWeb/userMessage', (userMessage: UserMessage) => {
      console.log('[Chat] UserMessage:', userMessage);
    });

    // 处理智能体间消息
    transport.registerHandleMethod('onWeb/askAgentMessage', (data: AskAgentMessageEventData) => {
      const { content, fromAgent, toAgent } = data.message;
      const askAgentMessage: HistoryMessage = {
        id: `${sessionId}-${Date.now()}-ask-agent`,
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

    // 处理智能体询问用户
    transport.registerHandleMethod('onWeb/askUserMessage', (data: WorkflowActionRunAskUserMessage) => {
      const askUserMessage: HistoryMessage = {
        id: `${sessionId}-${Date.now()}-ask-user`,
        role: MessageRole.AskUser,
        content: data.askMessage,
        agent: data.agent,
        timestamp: Date.now()
      };
      addMessage(askUserMessage);
      addAgent({ name: data.agent, description: '' });
    });

    // 处理用户回答
    transport.registerHandleMethod('onWeb/userAnswer', (data: UserAnswerEventData) => {
      const userAnswerMessage: HistoryMessage = {
        id: `${sessionId}-${Date.now()}-user-answer`,
        role: MessageRole.UserAnswer,
        content: data.userAnswer,
        agent: data.agentName,
        timestamp: Date.now()
      };
      addMessage(userAnswerMessage);
      addAgent({ name: data.agentName, description: '' });
    });

    // 处理助手消息（流式）
    transport.registerHandleMethod('onWeb/assistantMessage', (data: AssistantMessageEventData) => {
      const { message, agentName } = data;
      const agent = agentName || currentAgent;

      addAgent({ name: agent, description: '' });

      // 批处理后续消息块
      if (currentAssistantMessageStateRef.current[agent] !== null && currentAssistantMessageStateRef.current[agent] !== undefined) {
        messageBatchQueueRef.current[agent] = (messageBatchQueueRef.current[agent] || '') + message;

        if (messageBatchQueueRef.current[agent].length >= MESSAGE_BATCH_CONFIG.MAX_BATCH_SIZE) {
          flushMessageBatch(agent);
        } else {
          if (messageBatchTimersRef.current[agent]) {
            clearTimeout(messageBatchTimersRef.current[agent]!);
          }
          messageBatchTimersRef.current[agent] = setTimeout(() => {
            flushMessageBatch(agent);
          }, MESSAGE_BATCH_CONFIG.BATCH_INTERVAL);
        }
        return;
      }

      // 开始新的流式消息
      setMessages(prev => {
        const agentMessages = [...(prev[agent] || [])];
        const newMessage: HistoryMessage = {
          id: `${sessionId}-${Date.now()}`,
          role: MessageRole.Assistant,
          content: message,
          agent: agent,
          timestamp: Date.now(),
          isStreaming: true
        };
        agentMessages.push(newMessage);
        currentAssistantMessageStateRef.current[agent] = agentMessages.length - 1;
        messageBatchQueueRef.current[agent] = '';
        return { ...prev, [agent]: agentMessages };
      });
    });

    // 处理错误消息
    transport.registerHandleMethod('onWeb/error', (data: ErrorEventData) => {
      const { error, agentName } = data;
      console.error('[Chat] 错误消息:', error);
      const agent = agentName || currentAgent;

      if (agentName) {
        flushMessageBatch(agentName);
      }

      addMessage({
        id: `${sessionId}-${Date.now()}`,
        role: MessageRole.Error,
        content: error,
        agent: agent,
        timestamp: Date.now()
      });
      setIsLoading(false);

      if (agentName) {
        currentAssistantMessageStateRef.current[agentName] = null;
      }
    });

    // 处理所有 AI 回答完成
    transport.registerHandleMethod('onWeb/done', () => {
      console.log('[Chat] 所有响应已完成');
      setIsLoading(false);

      // 合并所有待处理的批次并结束流式消息
      setMessages(prev => {
        const updated = { ...prev };
        for (const agent in currentAssistantMessageStateRef.current) {
          const msgIndex = currentAssistantMessageStateRef.current[agent];
          const batchContent = messageBatchQueueRef.current[agent];

          if (msgIndex !== null && msgIndex !== undefined && updated[agent] && updated[agent][msgIndex]) {
            const agentMessages = [...updated[agent]];
            const oldContent = agentMessages[msgIndex].content || '';
            const finalContent = batchContent ? oldContent + batchContent : oldContent;
            agentMessages[msgIndex] = {
              ...agentMessages[msgIndex],
              content: finalContent,
              isStreaming: false
            };
            updated[agent] = agentMessages;
          }

          currentAssistantMessageStateRef.current[agent] = null;
          messageBatchQueueRef.current[agent] = '';
          if (messageBatchTimersRef.current[agent]) {
            clearTimeout(messageBatchTimersRef.current[agent]!);
            messageBatchTimersRef.current[agent] = null;
          }
        }
        return updated;
      });
    });

    // 处理特定智能体完成
    transport.registerHandleMethod('onWeb/agentDone', (data: OnceDoneEventData) => {
      const { agentName } = data;
      console.log(`[Chat] 智能体 ${agentName} 已完成`);

      const msgIndex = currentAssistantMessageStateRef.current[agentName];
      const batchContent = messageBatchQueueRef.current[agentName];

      if (batchContent && msgIndex !== null && msgIndex !== undefined) {
        setMessages(prev => {
          const agentMessages = [...(prev[agentName] || [])];
          if (agentMessages[msgIndex]) {
            const oldContent = agentMessages[msgIndex].content || '';
            agentMessages[msgIndex] = {
              ...agentMessages[msgIndex],
              content: oldContent + batchContent,
              isStreaming: false
            };
          }
          return { ...prev, [agentName]: agentMessages };
        });
        messageBatchQueueRef.current[agentName] = '';
      } else if (msgIndex !== null && msgIndex !== undefined) {
        setMessages(prev => {
          const agentMessages = [...(prev[agentName] || [])];
          if (agentMessages[msgIndex]) {
            agentMessages[msgIndex] = { ...agentMessages[msgIndex], isStreaming: false };
          }
          return { ...prev, [agentName]: agentMessages };
        });
      }

      if (messageBatchTimersRef.current[agentName]) {
        clearTimeout(messageBatchTimersRef.current[agentName]!);
        messageBatchTimersRef.current[agentName] = null;
      }
      currentAssistantMessageStateRef.current[agentName] = null;

      addAgent({ name: agentName, description: '' });
    });

    // 工具调用开始
    transport.registerHandleMethod('onWeb/toolCallBefore', (data: ToolCallBeforeEventData) => {
      const { agentName, toolName, args } = data;
      setMessages(prev => {
        const agentMessages = [...(prev[agentName] || [])];
        let lastAssistantMsg: HistoryMessage | null = null;
        let lastIndex = -1;

        for (let i = agentMessages.length - 1; i >= 0; i--) {
          if (
            agentMessages[i].role === MessageRole.Assistant ||
            agentMessages[i].role === MessageRole.ToolResult ||
            agentMessages[i].role === MessageRole.Command ||
            agentMessages[i].role === MessageRole.Option
          ) {
            lastAssistantMsg = agentMessages[i];
            lastIndex = i;
            break;
          }
        }

        if (lastAssistantMsg && lastIndex >= 0) {
          agentMessages[lastIndex] = {
            ...lastAssistantMsg,
            toolCalls: [
              ...(lastAssistantMsg.toolCalls || []),
              { toolName, args, status: 'pending', timestamp: Date.now() }
            ]
          };
        } else {
          agentMessages.push({
            id: `${sessionId}-${Date.now()}-tool`,
            role: MessageRole.Assistant,
            content: '',
            agent: agentName,
            timestamp: Date.now(),
            isStreaming: false,
            toolCalls: [{ toolName, args, status: 'pending', timestamp: Date.now() }]
          });
        }

        return { ...prev, [agentName]: agentMessages };
      });

      addAgent({ name: agentName, description: '' });
    });

    // 工具调用成功
    transport.registerHandleMethod('onWeb/toolCallSuccess', (data: ToolCallSuccessEventData) => {
      const { agentName, toolName, result } = data;
      setMessages(prev => {
        const agentMessages = [...(prev[agentName] || [])];
        for (let i = agentMessages.length - 1; i >= 0; i--) {
          const msg = agentMessages[i];
          if (msg.role === MessageRole.Assistant && msg.toolCalls) {
            const toolCallIndex = msg.toolCalls.findIndex(tc => tc.toolName === toolName && tc.status === 'pending');
            if (toolCallIndex >= 0) {
              const updatedToolCalls = [...msg.toolCalls];
              updatedToolCalls[toolCallIndex] = { ...updatedToolCalls[toolCallIndex], status: 'success', result };
              agentMessages[i] = { ...msg, toolCalls: updatedToolCalls };
              break;
            }
          }
        }
        return { ...prev, [agentName]: agentMessages };
      });
    });

    // 工具调用失败
    transport.registerHandleMethod('onWeb/toolCallFailed', (data: ToolCallFailedEventData) => {
      const { agentName, toolName, error } = data;
      setMessages(prev => {
        const agentMessages = [...(prev[agentName] || [])];
        for (let i = agentMessages.length - 1; i >= 0; i--) {
          const msg = agentMessages[i];
          if (msg.role === MessageRole.Assistant && msg.toolCalls) {
            const toolCallIndex = msg.toolCalls.findIndex(tc => tc.toolName === toolName && tc.status === 'pending');
            if (toolCallIndex >= 0) {
              const updatedToolCalls = [...msg.toolCalls];
              updatedToolCalls[toolCallIndex] = { ...updatedToolCalls[toolCallIndex], status: 'failed', error };
              agentMessages[i] = { ...msg, toolCalls: updatedToolCalls };
              break;
            }
          }
        }
        return { ...prev, [agentName]: agentMessages };
      });
    });

    // 智能体上下文 token 数量更新
    transport.registerHandleMethod('onWeb/updateAgentTokens', (data: UpdateAgentTokensEventData) => {
      const { agentName, tokens } = data;
      setAgentTokens(prev => ({ ...prev, [agentName]: tokens }));
    });

    // 处理智能体思考消息（流式接收）
    transport.registerHandleMethod('onWeb/thinkingMessage', (data: ThinkingMessageEventData) => {
      const { message, agentName } = data;
      const agent = agentName || currentAgent;

      addAgent({ name: agent, description: '' });

      if (currentThinkingMessageStateRef.current[agent] !== null && currentThinkingMessageStateRef.current[agent] !== undefined) {
        // 批处理后续思考内容
        thinkingBatchQueueRef.current[agent] = (thinkingBatchQueueRef.current[agent] || '') + message;

        if (thinkingBatchQueueRef.current[agent].length >= MESSAGE_BATCH_CONFIG.MAX_BATCH_SIZE) {
          flushThinkingBatch(agent);
        } else {
          if (thinkingBatchTimersRef.current[agent]) {
            clearTimeout(thinkingBatchTimersRef.current[agent]!);
          }
          thinkingBatchTimersRef.current[agent] = setTimeout(() => {
            flushThinkingBatch(agent);
          }, MESSAGE_BATCH_CONFIG.BATCH_INTERVAL);
        }
        return;
      }

      // 开始新的思考消息
      setMessages(prev => {
        const agentMessages = [...(prev[agent] || [])];
        const newMessage: HistoryMessage = {
          id: `${sessionId}-${Date.now()}-think`,
          role: MessageRole.Assistant,
          content: '',
          reasonContent: message,
          agent: agent,
          timestamp: Date.now(),
          isStreaming: true
        };
        agentMessages.push(newMessage);
        currentThinkingMessageStateRef.current[agent] = agentMessages.length - 1;
        thinkingBatchQueueRef.current[agent] = '';
        return { ...prev, [agent]: agentMessages };
      });
    });

    // 处理智能体思考结束
    transport.registerHandleMethod('onWeb/thinkingDone', (data: ThinkingDoneEventData) => {
      const { agentName } = data;
      const agent = agentName || currentAgent;
      console.log(`[Chat] Thinking done for agent: ${agent}`);

      // 刷新剩余的批处理内容
      flushThinkingBatch(agent);

      // 标记思考消息完成
      const msgIndex = currentThinkingMessageStateRef.current[agent];
      if (msgIndex !== null && msgIndex !== undefined) {
        setMessages(prev => {
          const agentMessages = [...(prev[agent] || [])];
          if (agentMessages[msgIndex]) {
            agentMessages[msgIndex] = { ...agentMessages[msgIndex], isStreaming: false };
          }
          return { ...prev, [agent]: agentMessages };
        });
      }

      // 重置思考消息状态
      currentThinkingMessageStateRef.current[agent] = null;
    });
  };

  const initTransport = useCallback(() => {
    if (transportRef.current) {
      transportRef.current.dispose();
    }

    const token = localStorage.getItem(TOKEN_KEY);
    const wsConfig = getWebSocketConfig();

    const wsPath = `${wsConfig.path}?token=${token}${sessionId ? '&sessionId=' + sessionId : ''}`;
    const url = typeof window !== 'undefined' ? new URL(window.location.href) : { hostname: wsConfig.host };
    const hostname = url.hostname || wsConfig.host;

    const transport = new WebSocketTransport(
      'fromWeb',
      hostname,
      wsConfig.port,
      wsPath,
      wsConfig.reconnectDelay
    );
    transport.showLog = false;
    transport.timeout = -1;

    transport.onConnectedEvent = () => {
      console.log('[Chat] WebSocket 已连接');
      setIsConnected(true);
      setConnectionError(null);

      // 优先使用 connect() 传入的 accessToken，否则用 localStorage 的 token
      const authToken = pendingAuthTokenRef.current || token;
      pendingAuthTokenRef.current = null;
      if (authToken && !isAuthenticatedRef.current) {
        authenticate(authToken);
      }
    };

    transport.onDisconnectedEvent = () => {
      console.log('[Chat] WebSocket 已断开');
      setIsConnected(false);
      isAuthenticatedRef.current = false;
    };

    transport.onReconnectedEvent = () => {
      console.log('[Chat] WebSocket 已重连');
      isAuthenticatedRef.current = false;
      const authToken = pendingAuthTokenRef.current || token;
      pendingAuthTokenRef.current = null;
      if (authToken) {
        authenticate(authToken);
      }
    };

    registerMessageHandlers(transport);

    transportRef.current = transport;
    return transport;
  }, [sessionId, authenticate]);

  // ------------------ 加载历史消息 ------------------

  const loadInitialHistory = async (sid?: string) => {
    const currentSessionId = sid || sessionId;
    if (!currentSessionId) {
      console.warn('[Chat] 无法加载初始历史消息: 会话ID为空');
      return;
    }

    try {
      console.log('[Chat] 正在加载初始历史消息，会话ID:', currentSessionId);

      const response = await messagesApi.getMessages(currentSessionId, {
        limit: messageLimit
      });

      if (response.success && response.data) {
        const { messages: historyMessages, agents: historyAgents, title: historyTitle, agentGroups: historyAgentGroups } = response.data;
        clearMessages();
        setSessionTitle(historyTitle || '');
        setSessionAgentGroups(historyAgentGroups || []);

        for (const msg of historyMessages) {
          if (msg.agent === undefined) {
            msg.agent = currentAgent;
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
        if (Object.keys(tokensMap).length > 0) {
          setAgentTokens(tokensMap);
        }

        const groupSet = new Set(historyAgentGroups || []);
        const agentList = (historyAgents || []).map(a => ({
          name: a.agent.name,
          description: a.agent.description,
          type: groupSet.has(a.agent.name) ? RunAgentType.Group : undefined
        }));

        // 将不在 agents 列表中的组也添加为虚拟 Agent
        for (const groupName of groupSet) {
          if (!agentList.find((a: { name: unknown; }) => a.name === groupName)) {
            agentList.push({ name: groupName, description: '', type: RunAgentType.Group });
          }
        }

        if (agentList.length > 0) {
          setAgents(agentList);
        } else {
          clearAgents();
        }

        console.log('[Chat] 历史消息加载成功:', historyMessages.length, '条消息,', historyAgents.length, '个智能体');
      } else {
        console.error('[Chat] 无法加载历史消息:', response.message);
      }
    } catch (error) {
      console.error('[Chat] 加载历史消息失败:', error);
    }
  };

  // ------------------ 连接生命周期 ------------------

  const connect = async (accessToken?: string) => {
    if (isConnected && isAuthenticatedRef.current) return;

    console.log('[Chat] 正在连接...');
    setConnectionError(null);
    setAuthErrorCode(null);

    try {
      if (!transportRef.current) {
        initTransport();
      }

      const transport = transportRef.current!;

      // 记录待认证 token，onConnectedEvent / onReconnectedEvent 触发时使用
      if (accessToken) {
        pendingAuthTokenRef.current = accessToken;
      }

      // 如果 WebSocket 已连接（OPEN 状态），直接认证
      if (transport.isConnected()) {
        setIsConnected(true);
        const token = accessToken || localStorage.getItem(TOKEN_KEY) || undefined;
        if (token && !isAuthenticatedRef.current) {
          pendingAuthTokenRef.current = null;
          await authenticate(token);
        }
        return;
      }

      // start() 第一次调用时：内部循环直到 WebSocket onopen 触发后才返回，确保连接已就绪
      // 后续调用（isStarting=true）直接返回，认证由 onConnectedEvent 回调处理
      await transport.start();

      // start() 首次完成时 WebSocket 一定已 OPEN，直接认证
      if (transport.isConnected()) {
        setIsConnected(true);
        console.log('[Chat] 已连接');
        const token = accessToken || localStorage.getItem(TOKEN_KEY) || undefined;
        if (token && !isAuthenticatedRef.current) {
          pendingAuthTokenRef.current = null;
          await authenticate(token);
        }
      }
      // 否则说明正在重连中，等待 onConnectedEvent 触发认证
    } catch (error) {
      console.error('[Chat] 连接错误:', error);
      setConnectionError('连接错误: ' + (error as Error).message);
    }
  };

  const disconnect = () => {
    for (const agent in messageBatchTimersRef.current) {
      if (messageBatchTimersRef.current[agent]) {
        clearTimeout(messageBatchTimersRef.current[agent]!);
      }
    }
    messageBatchTimersRef.current = {};
    messageBatchQueueRef.current = {};

    for (const agent in thinkingBatchTimersRef.current) {
      if (thinkingBatchTimersRef.current[agent]) {
        clearTimeout(thinkingBatchTimersRef.current[agent]!);
      }
    }
    thinkingBatchTimersRef.current = {};
    thinkingBatchQueueRef.current = {};

    if (transportRef.current) {
      transportRef.current.dispose();
      transportRef.current = null;
    }
    setIsConnected(false);
    isAuthenticatedRef.current = false;
    setAuthErrorCode(null);
    console.log('[Chat] 已断开连接');
  };

  const reloadHistory = async () => {
    try {
      clearMessages();
      clearAgents();
      await loadInitialHistory();
    } catch (error) {
      console.error('[Chat] 重新加载历史消息失败，错误:', error);
      throw error;
    }
  };

  // ------------------ 发送消息 ------------------

  const sendMessage = async (content: string, documents: DocumentInfo[] = []) => {
    const agentName = getDefaultAgent();

    if (!isConnected || !isAuthenticatedRef.current) {
      console.error('[Chat] 未连接或未认证，请先登录');
      setConnectionError('未连接或未认证，请先登录');
      return;
    }

    if (!content.trim() && documents.length === 0) {
      return;
    }

    try {
      console.log('[Chat] 发送消息:', content.trim(), '智能体:', agentName);
      const userMessage: HistoryMessage = {
        id: `${sessionId}-${Date.now()}`,
        role: MessageRole.User,
        content: content.trim(),
        agent: agentName,
        timestamp: Date.now()
      };
      addMessage(userMessage);
      addAgent({ name: agentName, description: '' });

      setIsLoading(true);
      setCurrentAgent(agentName);

      const runAgentInfo : RunAgentInfo = {
        name: agentName,
        type: RunAgentType.Agent
      };
      await transportRef.current!.request('messageChannel/fromWebUserMessage', [content.trim(), runAgentInfo, documents]);
    } catch (error) {
      console.error('[Chat] 发送消息失败:', error);
      setConnectionError('发送消息失败: ' + (error as Error).message);
      setIsLoading(false);

      addMessage({
        id: `${sessionId}-${Date.now()}`,
        role: MessageRole.Error,
        content: '发送消息失败: ' + (error as Error).message,
        agent: agentName,
        timestamp: Date.now()
      });
    }
  };

  // ------------------ 会话管理 ------------------

  const startNewSession = async () => {
    if (!isConnected || !isAuthenticatedRef.current) {
      throw new Error('未连接或未认证，请先登录');
    }

    try {
      const result = await transportRef.current!.request<{ success: boolean; sessionId: string; message?: string }>(
        'messageChannel/startNewSession',
        []
      );

      if (result.success) {
        setSessionId(result.sessionId);
        clearMessages();
        clearAgents();
        clearSessionOverview();
        setSessionTitle('');
        setCurrentMention(null);
        setSessionAgentGroups([]);
        setCurrentAgent(getDefaultAgent());
        console.log('[Chat] 新会话创建成功:', result.sessionId);
      } else {
        throw new Error(result.message || '创建新会话失败');
      }
    } catch (error) {
      console.error('[Chat] 创建新会话失败:', error);
      throw error;
    }
  };

  const switchSession = async (newSessionId: string) => {
    if (newSessionId === sessionId) return;

    if (!isConnected || !isAuthenticatedRef.current) {
      throw new Error('未连接或未认证');
    }

    if (!transportRef.current) {
      throw new Error('Transport 不可用');
    }

    try {
      console.log('[Chat] 切换会话，从:', sessionId, '到:', newSessionId);

      const response = await transportRef.current.request<{ success: boolean; message?: string; sessionId?: string }>(
        'messageChannel/switchToHistory',
        [newSessionId]
      );

      if (response.success) {
        setSessionId(newSessionId);
        clearMessages();
        clearAgents();
        clearSessionOverview();
        setCurrentMention(null);
        setCurrentAgent(getDefaultAgent());

        await loadInitialHistory(newSessionId);
        console.log('[Chat] 会话切换成功:', newSessionId);
      } else {
        throw new Error(response.message || '切换会话失败');
      }
    } catch (error) {
      console.error('[Chat] 切换会话失败:', error);
      throw error;
    }
  };

  const terminateSession = async () => {
    if (!isConnected || !isAuthenticatedRef.current) return;

    try {
      console.log('[Chat] 正在终止当前会话:', sessionId);
      await transportRef.current!.request('onWeb/terminateSession', []);
    } catch (error) {
      console.error('[Chat] 会话终止失败:', error);
      throw error;
    }
  };

  // ------------------ 会话概览 ------------------

  const fetchSessionOverview = async (): Promise<boolean> => {
    if (!sessionId) return false;

    setSessionOverviewLoading(true);
    try {
      const result = await messagesApi.getSessionOverview(sessionId);

      if (result.success) {
        setSessionOverview(result.data || null);
        return true;
      } else {
        console.error('[Chat] 无法获取会话概览:', result.message);
        return false;
      }
    } catch (error) {
      console.error('[Chat] 会话概览加载失败:', error);
      return false;
    } finally {
      setSessionOverviewLoading(false);
    }
  };

  const clearSessionOverview = () => {
    setSessionOverview(null);
  };

  // ------------------ 加载更多消息 ------------------

  const loadMoreMessages = async (agent?: string): Promise<boolean> => {
    if (isLoadingMore || !sessionId) return false;

    setIsLoadingMore(true);

    try {
      let earliestTimestamp: number | undefined;
      const targetAgent = agent || '__global__';

      if (agent) {
        const agentMessages = messages[agent];
        if (agentMessages && agentMessages.length > 0) {
          earliestTimestamp = agentMessages[0].timestamp;
        }
      } else {
        for (const agentName in messages) {
          const agentMessages = messages[agentName];
          if (agentMessages && agentMessages.length > 0) {
            const firstTimestamp = agentMessages[0].timestamp;
            if (!earliestTimestamp || firstTimestamp < earliestTimestamp) {
              earliestTimestamp = firstTimestamp;
            }
          }
        }
      }

      const response = await messagesApi.getMessages(sessionId, {
        limit: messageLimit,
        beforeTimestamp: earliestTimestamp
      });

      if (response.success && response.data) {
        const { messages: newMessages, agents: newAgents, pagination, title: moreTitle, agentGroups: moreAgentGroups } = response.data;

        if (moreTitle && !sessionTitle) {
          setSessionTitle(moreTitle);
        }
        if (moreAgentGroups && moreAgentGroups.length > 0) {
          setSessionAgentGroups(moreAgentGroups);
        }

        setMessages(prev => {
          const updated = { ...prev };

          // 将新消息添加到头部
          for (const msg of newMessages) {
            const agentName = msg.agent || 'main';
            if (!updated[agentName]) {
              updated[agentName] = [];
            }
            updated[agentName] = [msg, ...updated[agentName]];
          }

          // 内存限制：保留最多 2 * messageLimit 条消息
          for (const agentName in updated) {
            const agentMessages = updated[agentName];

            if (!messageBoundariesRef.current[agentName]) {
              messageBoundariesRef.current[agentName] = { loadCount: 0 };
            }

            const boundary = messageBoundariesRef.current[agentName];
            boundary.loadCount++;

            if (agentMessages.length > 2 * messageLimit) {
              const excessCount = agentMessages.length - 2 * messageLimit;
              updated[agentName] = agentMessages.slice(0, -excessCount);
            }

            if (updated[agentName].length > 0) {
              boundary.oldestTimestamp = updated[agentName][0].timestamp;
              boundary.newestTimestamp = updated[agentName][updated[agentName].length - 1].timestamp;
            }
          }

          return updated;
        });

        if (newAgents && newAgents.length > 0) {
          const groupSet = new Set(moreAgentGroups || sessionAgentGroups || []);
          for (const ag of newAgents) {
            addAgent({ name: ag.agent.name, description: ag.agent.description, type: groupSet.has(ag.agent.name) ? RunAgentType.Group : undefined });
            if (ag.agent?.name) {
              setAgentTokens(prev => ({ ...prev, [ag.agent.name]: ag.tokens ?? 0 }));
            }
          }
          for (const groupName of groupSet) {
            addAgent({ name: groupName, description: '', type: RunAgentType.Group });
          }
        }

        setHasMoreMessages(prev => ({ ...prev, [targetAgent]: pagination.hasMore }));
        console.log(`[Chat] 已加载 ${newMessages.length} 条更多消息，hasMore: ${pagination.hasMore}`);
        return true;
      } else {
        console.error('[Chat] 加载更多消息失败:', response.message);
        return false;
      }
    } catch (error) {
      console.error('[Chat] 加载更多消息出错:', error);
      return false;
    } finally {
      setIsLoadingMore(false);
    }
  };

  const getTransport = () => {
    return transportRef.current;
  };

  // ------------------ 删除消息 ------------------

  const deleteMessage = async (messageId: string, agentName: string) => {
    if (!sessionId) {
      throw new Error('会话ID为空');
    }

    try {
      const response = await messagesApi.deleteMessage(sessionId, messageId, agentName);

      if (response.success) {
        setMessages(prev => {
          const updated = { ...prev };
          for (const agent in updated) {
            updated[agent] = updated[agent].filter(msg => msg.id !== messageId);
          }
          return updated;
        });
        console.log('[Chat] 消息删除成功:', messageId);
      } else {
        throw new Error(response.message || '删除消息失败');
      }
    } catch (error) {
      console.error('[Chat] 删除消息失败:', error);
      throw error;
    }
  };

  // ------------------ Provider Value ------------------

  const value: ChatContextType = {
    // 状态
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
    sessionTitle,
    showToolCallLog,
    messageLimit,
    hasMoreMessages,
    isLoadingMore,
    currentMention,
    sessionAgentGroups,
    agentTokens,

    // 计算属性
    currentMessages,
    isTokenExpired,

    // 操作方法
    connect,
    disconnect,
    sendMessage,
    clearMessages,
    reloadHistory,
    startNewSession,
    switchSession,
    terminateSession,
    addMessage,
    addAgent,
    setAgents,
    clearAgents,
    fetchSessionOverview,
    clearSessionOverview,
    loadMoreMessages,
    getTransport,
    setCurrentAgent,
    setShowToolCallLog,
    setSessionTitle,
    setCurrentMention,
    setSessionAgentGroups,
    deleteMessage
  };

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat(): ChatContextType {
  const context = useContext(ChatContext);
  if (context === undefined) {
    throw new Error('useChat must be used within a ChatProvider');
  }
  return context;
}
