import React, { createContext, useContext, useState, useRef, useEffect, useCallback, ReactNode } from 'react';
import { useUser } from './UserContext';
import { WebSocketTransport } from '@xyxandwxx/transport';
import { getWebSocketConfig } from '@xyxandwxx/api-gateway/config/websocket';
import { messagesApi } from '@/services';
import { MessageRole } from '@xyxandwxx/api-gateway/enums';
import type { HistoryMessage, Agent, SessionOverview } from '@/services';
import { DocumentInfo, UserMessage, RunAgentInfo, RunAgentType,
  AssistantMessageEventData, ErrorEventData, OnceDoneEventData,
  UserAnswerEventData, AskAgentMessageEventData,
  ToolCallBeforeEventData, ToolCallSuccessEventData, ToolCallFailedEventData,
  WorkflowActionRunAskUserMessage, UpdateAgentTokensEventData
} from '@xyxandwxx/api-gateway';
import { getCurrentWindow } from '@/background/Window';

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
  BATCH_INTERVAL: 16, // ms - collect messages for ~60fps update rate
  MAX_BATCH_SIZE: 5   // max messages to batch before forcing update
} as const;

// ==================== Context 类型定义 ====================

interface ChatContextType {
  // State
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

  // Computed
  currentMessages: HistoryMessage[];
  isTokenExpired: boolean;

  // Actions
  connect: (accessToken?: string) => Promise<void>;
  disconnect: () => void;
  sendMessage: (content: string, documents?: DocumentInfo[], targetAgent?: string | RunAgentInfo, knowledgeIds?: string[]) => Promise<void>;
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
  const { user, accessToken } = useUser();

  // ------------------ State ------------------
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
    loadCount: number; // 记录已加载的批次数量
  }>>({});

  // Refs
  const transportRef = useRef<WebSocketTransport | null>(null);
  const isAuthenticatedRef = useRef(false);
  const currentAssistantMessageStateRef = useRef<Record<string, number | null>>({});
  const messageBatchTimersRef = useRef<Record<string, ReturnType<typeof setTimeout> | null>>({});
  const messageBatchQueueRef = useRef<Record<string, string>>({});

  // Live2D 模型窗口消息转发
  const live2dWindowIdRef = useRef<number | null>(null);
  const live2dAgentNameRef = useRef<string | null>(null);
  const live2dInfoLoadedRef = useRef(false);

  /** 获取模型窗口信息（懒加载，缓存结果） */
  const getLive2dInfo = async (): Promise<{ windowId: number | null; agentName: string | null }> => {
    if (live2dInfoLoadedRef.current) {
      return { windowId: live2dWindowIdRef.current, agentName: live2dAgentNameRef.current };
    }
    try {
      const win = await getCurrentWindow();
      const [windowId, agentName] = await Promise.all([
        win.request<number | null>('live2d/getCurrentWindowId', []),
        win.request<string>('live2d/getAgentName', []),
      ]);
      live2dWindowIdRef.current = windowId;
      live2dAgentNameRef.current = agentName;
      live2dInfoLoadedRef.current = true;
      return { windowId, agentName };
    } catch {
      return { windowId: null, agentName: null };
    }
  };

  /** 转发消息到模型窗口 */
  const forwardToLive2d = async (msg: { id: string; role: string; content: string; isStreaming?: boolean }) => {
    try {
      const { windowId, agentName } = await getLive2dInfo();
      if (!windowId || !agentName) return;
      const win = await getCurrentWindow();
      await win.requestToWindow(windowId, 'live2d/onChatMessage', [msg]);
    } catch {
      // 模型窗口不可用，重置缓存以便下次重试
      live2dInfoLoadedRef.current = false;
      live2dWindowIdRef.current = null;
    }
  };

  // ------------------ Computed ------------------
  const currentMessages = messages[currentAgent] || [];
  const isTokenExpired = authErrorCode === 'TOKEN_EXPIRED' || authErrorCode === 'TOKEN_INVALID';

  // ------------------ 工具函数 ------------------

  const flushMessageBatch = useCallback((agent: string) => {
    const batchContent = messageBatchQueueRef.current[agent];
    if (batchContent) {
      const msgIndex = currentAssistantMessageStateRef.current[agent];
      // console.log('[Chat] Flushing batch for agent:', agent, 'length:', batchContent.length, 'msgIndex:', msgIndex);
      if (msgIndex !== null && msgIndex !== undefined) {
        setMessages(prev => {
          const agentMessages = [...(prev[agent] || [])];
          if (agentMessages[msgIndex]) {
            const oldContent = agentMessages[msgIndex].content || '';
            const updatedMessage = {
              ...agentMessages[msgIndex],
              content: oldContent + batchContent
            };
            agentMessages[msgIndex] = updatedMessage;
            // console.log('[Chat] Updated message content length:', updatedMessage.content.length);

            // 转发完整内容到 Live2D 模型窗口
            getLive2dInfo().then(({ windowId, agentName: boundAgent }) => {
              if (windowId && boundAgent && agent === boundAgent) {
                forwardToLive2d({
                  id: updatedMessage.id,
                  role: 'assistant',
                  content: updatedMessage.content,
                  isStreaming: true,
                });
              }
            });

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

  const getDefaultAgent = useCallback(() => {
    return user?.agent || 'main';
  }, [user]);

  // ------------------ Agent 管理 ------------------

  const addAgent = useCallback((agent: Agent) => {
    setAgentsState(prev => {
      if (!prev.find(a => a.name === agent.name)) {
        console.log('[Chat] New agent added:', agent.name);
        return [...prev, agent];
      }
      return prev;
    });
  }, []);

  const setAgents = useCallback((newAgents: Agent[]) => {
    setAgentsState(newAgents);
    console.log('[Chat] Agents list updated:', newAgents.map(a => a.name));
  }, []);

  const clearAgents = useCallback(() => {
    if (user && user.agent) {
      setAgentsState([{ name: user.agent, description: '' }]);
    } else {
      setAgentsState([]);
    }
  }, [user]);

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
    messageBoundariesRef.current = {};
    setAgentTokens({});
  }, []);

  // ------------------ WebSocket Transport 初始化 ------------------

  // 声明 authenticate 为 useCallback
  const authenticate = useCallback(async (token: string) => {
    if (!transportRef.current) return;

    try {
      const result = await transportRef.current.request<AuthResult>('messageChannel/handleAuth', [token]);

      if (result.success) {
        isAuthenticatedRef.current = true;
        setAuthErrorCode(null);
        setSessionId(result.sessionId);
        setConnectionError(null);

        await loadInitialHistory(result.sessionId);

        await transportRef.current.request('messageChannel/startChannel', []);
        console.log('[Chat] Message channel started');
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

        console.error('[Chat] Authentication failed:', result.code, result.message);
      }
    } catch (error) {
      console.error('[Chat] 认证错误:', error);
      setAuthErrorCode('AUTH_FAILED');
      setConnectionError('认证错误: ' + (error as Error).message);
    }
  }, []);

  const initTransport = useCallback(() => {
    if (transportRef.current) {
      transportRef.current.dispose();
    }

    const token = accessToken;
    const wsConfig = getWebSocketConfig();

    const wsPath = `${wsConfig.path}?token=${token}${sessionId ? '&sessionId=' + sessionId : ''}`;
    const url = typeof window !== 'undefined' ? new URL(window.location.href) : { hostname: wsConfig.host };
    // 生产环境（Electron file:// 协议）下 hostname 为空，回退到配置中的 host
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

    // 连接事件
    transport.onConnectedEvent = () => {
      console.log('[Chat] WebSocket connected');
      setIsConnected(true);
      setConnectionError(null);

      if (token && !isAuthenticatedRef.current) {
        authenticate(token);
      }
    };

    transport.onDisconnectedEvent = () => {
      console.log('[Chat] WebSocket disconnected');
      setIsConnected(false);
      isAuthenticatedRef.current = false;
    };

    transport.onReconnectedEvent = () => {
      console.log('[Chat] WebSocket reconnected');
      isAuthenticatedRef.current = false;
      if (token) {
        authenticate(token);
      }
    };

    // 注册消息处理器
    registerMessageHandlers(transport);

    transportRef.current = transport;
    return transport;
  }, [accessToken, sessionId, authenticate]);

  const registerMessageHandlers = (transport: WebSocketTransport) => {
    // 注意：不再处理 onWeb/userMessage，用户消息在发送时直接添加到消息队列
    transport.registerHandleMethod('onWeb/userMessage', (userMessage: UserMessage) => {
        console.log('[Chat] UserMessage:', userMessage);
        // addMessage(userMessage);
    });

    // 处理智能体间消息
    transport.registerHandleMethod('onWeb/askAgentMessage', (data: AskAgentMessageEventData) => {
      const { content, fromAgent, toAgent } = data.message;
      // console.log('[Chat] AskAgentMessage:', fromAgent, '->', toAgent, content);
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
      // console.log('[Chat] AskUserMessage from', data.agent, data.askMessage);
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
      // console.log('[Chat] UserAnswer to', data.agentName, data.userAnswer);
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
      // console.log('[Chat] Received assistant message chunk:', { agent, length: message.length, chunk: message.substring(0, 50) });

      // 确保该 agent 已添加到列表中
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

      // 开始新消息
      const newMsgId = `${sessionId}-${Date.now()}`;
      setMessages(prev => {
        const agentMessages = [...(prev[agent] || [])];
        const newMessage: HistoryMessage = {
          id: newMsgId,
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

      // 转发助手消息到 Live2D 模型窗口
      getLive2dInfo().then(({ windowId, agentName: boundAgent }) => {
        if (windowId && boundAgent && agent === boundAgent) {
          forwardToLive2d({
            id: newMsgId,
            role: 'assistant',
            content: message,
            isStreaming: true,
          });
        }
      });
    });

    // 处理错误消息
    transport.registerHandleMethod('onWeb/error', (data: ErrorEventData) => {
      const { error, agentName } = data;
      console.error('[Chat] Error message:', error);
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

    // 处理所有AI回答完成
    transport.registerHandleMethod('onWeb/done', () => {
      console.log('[Chat] All responses completed');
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
            console.log('[Chat] Finalized message for agent:', agent, 'length:', agentMessages[msgIndex].content.length);

            // 转发最终消息到 Live2D 模型窗口
            getLive2dInfo().then(({ windowId, agentName: boundAgent }) => {
              if (windowId && boundAgent && agent === boundAgent) {
                forwardToLive2d({
                  id: agentMessages[msgIndex].id,
                  role: 'assistant',
                  content: finalContent,
                  isStreaming: false,
                });
              }
            });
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
      console.log(`[Chat] Agent ${agentName} completed`);

      // 先刷新批处理，再标记流式结束
      const msgIndex = currentAssistantMessageStateRef.current[agentName];
      const batchContent = messageBatchQueueRef.current[agentName];

      if (batchContent && msgIndex !== null && msgIndex !== undefined) {
        // 合并批处理内容和结束流式状态到一次更新
        setMessages(prev => {
          const agentMessages = [...(prev[agentName] || [])];
          if (agentMessages[msgIndex]) {
            const oldContent = agentMessages[msgIndex].content || '';
            const finalContent = oldContent + batchContent;
            agentMessages[msgIndex] = {
              ...agentMessages[msgIndex],
              content: finalContent,
              isStreaming: false
            };
            console.log('[Chat] Agent completed, final message length:', agentMessages[msgIndex].content.length);

            // 转发最终完整消息到 Live2D 模型窗口
            getLive2dInfo().then(({ windowId, agentName: boundAgent }) => {
              if (windowId && boundAgent && agentName === boundAgent) {
                forwardToLive2d({
                  id: agentMessages[msgIndex].id,
                  role: 'assistant',
                  content: finalContent,
                  isStreaming: false,
                });
              }
            });
          }
          return { ...prev, [agentName]: agentMessages };
        });
        messageBatchQueueRef.current[agentName] = '';
      } else if (msgIndex !== null && msgIndex !== undefined) {
        // 只需要标记流式结束
        setMessages(prev => {
          const agentMessages = [...(prev[agentName] || [])];
          if (agentMessages[msgIndex]) {
            const finalContent = agentMessages[msgIndex].content || '';
            agentMessages[msgIndex] = { ...agentMessages[msgIndex], isStreaming: false };

            // 转发最终消息到 Live2D 模型窗口
            getLive2dInfo().then(({ windowId, agentName: boundAgent }) => {
              if (windowId && boundAgent && agentName === boundAgent) {
                forwardToLive2d({
                  id: agentMessages[msgIndex].id,
                  role: 'assistant',
                  content: finalContent,
                  isStreaming: false,
                });
              }
            });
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

    // 工具调用处理器
    transport.registerHandleMethod('onWeb/toolCallBefore', (data: ToolCallBeforeEventData) => {
      const { agentName, toolName, args } = data;
      setMessages(prev => {
        const agentMessages = [...(prev[agentName] || [])];
        let lastAssistantMsg: HistoryMessage | null = null;
        let lastIndex = -1;

        for (let i = agentMessages.length - 1; i >= 0; i--) {
          if (agentMessages[i].role === MessageRole.Assistant || agentMessages[i].role === MessageRole.ToolResult || agentMessages[i].role === MessageRole.Command || agentMessages[i].role === MessageRole.Option) {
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
              {
                toolName,
                args,
                status: 'pending',
                timestamp: Date.now()
              }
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
            toolCalls: [{
              toolName,
              args,
              status: 'pending',
              timestamp: Date.now()
            }]
          });
        }

        return { ...prev, [agentName]: agentMessages };
      });

      addAgent({ name: agentName, description: '' });
    });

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
              updatedToolCalls[toolCallIndex] = {
                ...updatedToolCalls[toolCallIndex],
                status: 'success',
                result
              };
              agentMessages[i] = { ...msg, toolCalls: updatedToolCalls };
              break;
            }
          }
        }
        return { ...prev, [agentName]: agentMessages };
      });
    });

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
              updatedToolCalls[toolCallIndex] = {
                ...updatedToolCalls[toolCallIndex],
                status: 'failed',
                error
              };
              agentMessages[i] = { ...msg, toolCalls: updatedToolCalls };
              break;
            }
          }
        }
        return { ...prev, [agentName]: agentMessages };
      });
    });

    // 处理智能体上下文窗口 token 数量更新
    transport.registerHandleMethod('onWeb/updateAgentTokens', (data: UpdateAgentTokensEventData) => {
      const { agentName, tokens } = data;
      setAgentTokens(prev => ({ ...prev, [agentName]: tokens }));
    });
  };

  // ------------------ 加载历史消息 ------------------

  const loadInitialHistory = async (sid?: string) => {
    const currentSessionId = sid || sessionId;
    if (!currentSessionId) {
      console.warn('[Chat] 无法加载初始历史消息: 会话ID为空');
      return;
    }

    try {
      console.log('[Chat] 正在加载初始历史消息，会话ID:', currentSessionId);

      // 不传 offset 和 beforeTimestamp，后端会默认返回最新的 messageLimit 条消息
      const response = await messagesApi.getMessages(currentSessionId, {
        limit: messageLimit
      });

      if (response.success && response.data) {
        const { messages: historyMessages, agents: historyAgents, title: historyTitle, agentGroups: historyAgentGroups } = response.data;
        clearMessages();
        setSessionTitle(historyTitle || '');
        console.log('[Chat] 历史消息:', historyMessages);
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
          if (!agentList.find(a => a.name === groupName)) {
            agentList.push({ name: groupName, description: '', type: RunAgentType.Group });
          }
        }

        if (agentList.length > 0) {
          setAgents(agentList);
        } else {
          clearAgents();
        }

        if (!agents.find(a => a.name === currentAgent)) {
          setCurrentAgent(getDefaultAgent());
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

      await transportRef.current!.start();

      const connected = await transportRef.current!.waitForConnect(5000);
      if (!connected) {
        console.error('[Chat] 连接失败，正在尝试重连...');
        setConnectionError('连接失败，正在尝试重连...');
        return;
      }

      setIsConnected(true);
      console.log('[Chat] 已连接');

      const token = accessToken || accessToken;
      if (token) {
        await authenticate(token);
      }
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

    if (transportRef.current) {
      transportRef.current.dispose();
      transportRef.current = null;
    }
    setIsConnected(false);
    isAuthenticatedRef.current = false;
    setAuthErrorCode(null);
    console.log('[Chat] Disconnected');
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

  const sendMessage = async (content: string, documents: DocumentInfo[] = [], targetAgent?: string | RunAgentInfo, knowledgeIds?: string[]) => {
    // 确定显示用的 agent 名称
    const agentName = typeof targetAgent === 'string'
      ? targetAgent
      : targetAgent?.name || getDefaultAgent();

    if (!isConnected || !isAuthenticatedRef.current) {
      console.error('[Chat] 未连接或未认证，请先登录');
      setConnectionError('未连接或未认证，请先登录');
      return;
    }

    if (!content.trim() && documents.length === 0) {
      return;
    }

    try {
      console.log('[Chat] 发送消息:', content.trim(), targetAgent, documents);
      const userMessage: HistoryMessage = {
        id: `${sessionId}-${Date.now()}`,
        role: MessageRole.User,
        content: content.trim(),
        agent: agentName,
        timestamp: Date.now()
      };
      addMessage(userMessage);

      // 转发用户消息到 Live2D 模型窗口
      getLive2dInfo().then(({ windowId, agentName: boundAgent }) => {
        if (windowId && boundAgent && agentName === boundAgent) {
          forwardToLive2d({
            id: userMessage.id,
            role: 'user',
            content: userMessage.content,
          });
        }
      });

      // 确保该 agent 已添加到列表中
      addAgent({ name: agentName, description: '' });

      setIsLoading(true);
      setCurrentAgent(agentName);

      // 传递 targetAgent（可能是 string 或 RunAgentInfo）和 knowledgeIds
      await transportRef.current!.request('messageChannel/fromWebUserMessage', [content.trim(), targetAgent || getDefaultAgent(), documents, knowledgeIds]);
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

  // 监听后端转发的输入窗口消息（来自 Live2D 窗口的 InputDialog）
  // 通过 transport 注册处理器，后端通过 windowController.requestToWindow 调用
  useEffect(() => {
    const setupHandler = async () => {
      try {
        const { getCurrentWindow } = await import('@/background/Window');
        const win = await getCurrentWindow();
        win.registerMethod('chat/forwardInputMessage', async (content: string, documents: any[], agentName: string) => {
          console.log('[Chat] 收到转发消息:', content, 'agent:', agentName);
          try {
            await sendMessage(content, documents, agentName);
          } catch (err) {
            console.error('[Chat] 转发消息处理失败:', err);
          }
        });
      } catch (err) {
        console.error('[Chat] 注册 forwardInputMessage 处理器失败:', err);
      }
    };
    setupHandler();
  }, [sendMessage]);

  // ------------------ 会话管理 ------------------

  const startNewSession = async () => {
    if (!isConnected || !isAuthenticatedRef.current) {
      console.error('[Chat] 未连接或未认证，请先登录');
      throw new Error('未连接或未认证，请先登录');
    }

    try {
      const oldSessionId = sessionId;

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

        console.log('[Chat] 新会话创建成功，旧会话:', oldSessionId, '新会话:', result.sessionId);
      } else {
        console.error('[Chat] 无法创建新会话:', result.message);
        throw new Error(result.message || '创建新会话失败');
      }
    } catch (error) {
      console.error('[Chat] Error starting new session:', error);
      throw error;
    }
  };

  const switchSession = async (newSessionId: string) => {
    if (newSessionId === sessionId) {
      console.log('[Chat] 已在该会话中，无需切换');
      return;
    }

    if (!isConnected || !isAuthenticatedRef.current) {
      console.error('[Chat] 未连接或未认证，无法切换会话');
      throw new Error('未连接或未认证');
    }

    if (!transportRef.current) {
      console.error('[Chat] Transport 不可用');
      throw new Error('Transport 不可用');
    }

    try {
      console.log('[Chat] 切换会话，从:', sessionId, '到:', newSessionId);

      // 调用后端切换会话接口
      const response = await transportRef.current.request<{ success: boolean; message?: string; sessionId?: string }>(
        'messageChannel/switchToHistory',
        [newSessionId]
      );

      if (response.success) {
        // 更新 sessionId
        setSessionId(newSessionId);

        // 清空当前消息和状态
        clearMessages();
        clearAgents();
        clearSessionOverview();
        setCurrentMention(null);
        setCurrentAgent(getDefaultAgent());

        // 重新加载新会话的历史消息
        await loadInitialHistory(newSessionId);

        console.log('[Chat] 会话切换成功:', newSessionId);
      } else {
        console.error('[Chat] 切换会话失败:', response.message);
        throw new Error(response.message || '切换会话失败');
      }
    } catch (error) {
      console.error('[Chat] 切换会话失败:', error);
      throw error;
    }
  };

  const terminateSession = async () => {
    if (!isConnected || !isAuthenticatedRef.current) {
      console.error('[Chat] 未连接或未认证，请先登录');
      return;
    }

    try {
      console.log('[Chat] 正在终止当前会话:', sessionId);
      await transportRef.current!.request('onWeb/terminateSession', []);
      console.log('[Chat] 会话终止请求已发送');
    } catch (error) {
      console.error('[Chat] 会话终止失败，错误:', error);
      throw error;
    }
  };

  // ------------------ 会话概览 ------------------

  const fetchSessionOverview = async (): Promise<boolean> => {
    if (!sessionId) {
      console.error('[Chat] 会话ID为空，无法获取会话概览');
      return false;
    }

    setSessionOverviewLoading(true);
    try {
      const result = await messagesApi.getSessionOverview(sessionId);

      if (result.success) {
        setSessionOverview(result.data || null);
        console.log('[Chat] 会话概览加载成功:', result.data);
        return true;
      } else {
        console.error('[Chat] 无法获取会话概览:', result.message);
        return false;
      }
    } catch (error) {
      console.error('[Chat] 会话概览加载失败，错误:', error);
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
    if (isLoadingMore || !sessionId) {
      return false;
    }

    setIsLoadingMore(true);

    try {
      let earliestTimestamp: number | undefined;
      const targetAgent = agent || '__global__';

      // 获取当前最早的时间戳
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

        // 更新消息并实现内存限制
        setMessages(prev => {
          const updated = { ...prev };

          // 添加新消息到头部
          for (const msg of newMessages) {
            const agentName = msg.agent || 'main';
            if (!updated[agentName]) {
              updated[agentName] = [];
            }
            updated[agentName] = [msg, ...updated[agentName]];
          }

          // 实现内存限制：保留最多 2 * messageLimit 条消息
          for (const agentName in updated) {
            const agentMessages = updated[agentName];

            // 初始化边界记录
            if (!messageBoundariesRef.current[agentName]) {
              messageBoundariesRef.current[agentName] = { loadCount: 0 };
            }

            // 更新加载计数
            const boundary = messageBoundariesRef.current[agentName];
            boundary.loadCount++;

            // 如果消息数超过 2 倍 messageLimit，删除最新的消息
            if (agentMessages.length > 2 * messageLimit) {
              const excessCount = agentMessages.length - 2 * messageLimit;
              updated[agentName] = agentMessages.slice(0, -excessCount);
              console.log(`[Chat] Trimmed ${excessCount} newest messages from ${agentName}, keeping ${updated[agentName].length}`);
            }

            // 更新边界时间戳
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
            // 更新 tokens
            if (ag.agent?.name) {
              setAgentTokens(prev => ({ ...prev, [ag.agent.name]: ag.tokens ?? 0 }));
            }
          }
          // 将不在 agents 列表中的组也添加为虚拟 Agent
          for (const groupName of groupSet) {
            addAgent({ name: groupName, description: '', type: RunAgentType.Group });
          }
        }

        setHasMoreMessages(prev => ({ ...prev, [targetAgent]: pagination.hasMore }));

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
      setIsLoadingMore(false);
    }
  };

  const getTransport = () => {
    return transportRef.current;
  };

  // ------------------ 删除消息 ------------------

  const deleteMessage = async (messageId: string, agentName: string) => {
    if (!sessionId) {
      console.error('[Chat] 无法删除消息: 会话ID为空');
      throw new Error('会话ID为空');
    }

    try {
      console.log('[Chat] 正在删除消息:', messageId, '智能体:', agentName);
      const response = await messagesApi.deleteMessage(sessionId, messageId, agentName);

      if (response.success) {
        // 从本地状态中删除消息
        setMessages(prev => {
          const updated = { ...prev };
          for (const agentName in updated) {
            updated[agentName] = updated[agentName].filter(msg => msg.id !== messageId);
          }
          return updated;
        });
        console.log('[Chat] 消息删除成功:', messageId);
      } else {
        console.error('[Chat] 删除消息失败:', response.message);
        throw new Error(response.message || '删除消息失败');
      }
    } catch (error) {
      console.error('[Chat] 删除消息失败，错误:', error);
      throw error;
    }
  };

  // ------------------ 清理 ------------------

  useEffect(() => {
    return () => {
      disconnect();
    };
  }, []);

  // ------------------ Provider Value ------------------

  const value: ChatContextType = {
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
    sessionTitle,
    showToolCallLog,
    messageLimit,
    hasMoreMessages,
    isLoadingMore,
    currentMention,
    sessionAgentGroups,
    agentTokens,

    // Computed
    currentMessages,
    isTokenExpired,

    // Actions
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
