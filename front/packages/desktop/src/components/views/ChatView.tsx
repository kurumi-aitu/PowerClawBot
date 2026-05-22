import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useChat } from '@/context/ChatContext';
import { useUser } from '@/context/UserContext';
import { useT } from '@/context/LanguageContext';
import { useToast } from '@/components/common/Toast/useToast';
import { Sparkles, MessageCircle, AlertCircle, FolderOpen } from 'lucide-react';
import { MessageRole } from '@xyxandwxx/api-gateway/enums';
import type { HistoryMessage } from '@/services';
import ChatInput from '../chat/ChatInput';
import MessageBubble from '../chat/MessageBubble';
import AgentAvatar from '../chat/AgentAvatar';
import AgentTabs from '../chat/AgentTabs';
import SessionTabs from '../chat/SessionTabs';
import WorkspaceSidebar from '../chat/WorkspaceSidebar';
import { DocumentInfo, RunAgentInfo, RunAgentType, AgentGroup } from '@xyxandwxx/api-gateway';
import { agentGroupsApi } from '@/services';

export default function ChatView() {
  const {
    messages,
    isConnected,
    isLoading,
    sendMessage,
    terminateSession,
    startNewSession,
    switchSession,
    sessionId,
    agents,
    connectionError,
    isTokenExpired,
    showToolCallLog,
    currentMention,
    setCurrentMention,
    sessionAgentGroups,
    loadMoreMessages,
    isLoadingMore,
    hasMoreMessages,
    agentTokens,
  } = useChat();
  const { user } = useUser();
  const t = useT();
  const toast = useToast();

  // 当前用户绑定的智能体
  const boundAgent = user?.agent || null;
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const [currentAgent, setCurrentAgent] = useState<string>('group-chat');
  const [isWaitingResponse, setIsWaitingResponse] = useState(false);
  const [isCreatingNewSession, setIsCreatingNewSession] = useState(false);
  const [agentGroups, setAgentGroups] = useState<AgentGroup[]>([]);
  const [isWorkspaceSidebarOpen, setIsWorkspaceSidebarOpen] = useState(false);

  // 加载智能体组数据
  useEffect(() => {
    const loadGroups = async () => {
      try {
        const res = await agentGroupsApi.getAll();
        if (res.success && res.data) {
          setAgentGroups(res.data);
        }
      } catch (error) {
        console.error('[ChatView] Failed to load agent groups:', error);
      }
    };
    loadGroups();
  }, []);

  // 判断当前选中的 agent 是否是智能体组
  const currentGroup = useMemo(() => {
    return agentGroups.find((g) => g.name === currentAgent);
  }, [agentGroups, currentAgent]);

  // 根据选中的智能体过滤消息
  const displayMessages = useMemo(() => {
    // console.log('[ChatView] Computing displayMessages, currentAgent:', currentAgent, 'messages keys:', Object.keys(messages));
    const allMsgs: HistoryMessage[] = [];

    // 如果选中特定智能体，只显示该智能体的消息
    if (currentAgent !== 'group-chat') {
      // 检查当前选中的是否是智能体组
      if (currentGroup) {
        // 组模式：收集该组所有成员的消息 + 以组名为 key 的消息（如 @组 的用户消息）
        const keysToCollect = new Set([currentAgent, ...currentGroup.members]);
        for (const key of keysToCollect) {
          const msgs = messages[key] || [];
          allMsgs.push(
            ...msgs.filter(
              (msg) =>
                msg.role === MessageRole.Assistant ||
                msg.role === MessageRole.User ||
                msg.role === MessageRole.AskAgent ||
                msg.role === MessageRole.AskUser ||
                msg.role === MessageRole.UserAnswer ||
                msg.role === MessageRole.ToolResult ||
                msg.role === MessageRole.Command ||
                msg.role === MessageRole.Option ||
                msg.role === MessageRole.Error
            )
          );
        }
      } else {
        // 单个智能体模式
        const agentMessages = messages[currentAgent] || [];
        allMsgs.push(
          ...agentMessages.filter(
            (msg) =>
              msg.role === MessageRole.Assistant ||
              msg.role === MessageRole.User ||
              msg.role === MessageRole.AskAgent ||
              msg.role === MessageRole.AskUser ||
              msg.role === MessageRole.UserAnswer ||
              msg.role === MessageRole.ToolResult ||
              msg.role === MessageRole.Command ||
              msg.role === MessageRole.Option ||
              msg.role === MessageRole.Error
          )
        );
      }
    } else {
      // 群聊模式：合并所有 agent 的消息
      for (const agentName in messages) {
        const agentMessages = messages[agentName];
        // console.log('[ChatView] Processing agent:', agentName, 'messages count:', agentMessages.length);
        allMsgs.push(
          ...agentMessages.filter(
            (msg) =>
              msg.role === MessageRole.Assistant ||
              msg.role === MessageRole.User ||
              msg.role === MessageRole.AskAgent ||
              msg.role === MessageRole.AskUser ||
              msg.role === MessageRole.UserAnswer ||
              msg.role === MessageRole.ToolResult ||
              msg.role === MessageRole.Command ||
              msg.role === MessageRole.Option ||
              msg.role === MessageRole.Error
          )
        );
      }
    }

    // 按消息 id 去重
    const seenIds = new Set<string>();
    const uniqueMsgs = allMsgs.filter((msg) => {
      if (seenIds.has(msg.id)) {
        return false;
      }
      seenIds.add(msg.id);
      return true;
    });

    uniqueMsgs.sort((a, b) => a.timestamp - b.timestamp);
    // console.log('[ChatView] Final displayMessages count:', uniqueMsgs.length, 'last message content length:', uniqueMsgs[uniqueMsgs.length - 1]?.content?.length);
    return uniqueMsgs;
  }, [messages, currentAgent, currentGroup]);

  // 自动滚动到底部（仅在新消息到达时）
  const prevMessageCountRef = useRef(0);
  const isLoadingMoreRef = useRef(false);
  const lastScrollHeightRef = useRef(0);
  const userHasScrolledUpRef = useRef(false);

  useEffect(() => {
    if (messagesContainerRef.current) {
      const container = messagesContainerRef.current;
      const currentCount = displayMessages.length;
      const prevCount = prevMessageCountRef.current;

      // 如果正在加载更多（往上加载历史消息），保持滚动位置
      if (isLoadingMoreRef.current) {
        const newScrollHeight = container.scrollHeight;
        const scrollDiff = newScrollHeight - lastScrollHeightRef.current;
        container.scrollTop += scrollDiff;
        isLoadingMoreRef.current = false;
        prevMessageCountRef.current = currentCount;
        return;
      }

      // 检查用户是否向上滚动（距离底部超过100px）
      const isNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 100;

      // 只有当消息总数增加，且用户在底部附近时，才自动滚动到底部
      if (currentCount > prevCount && (isNearBottom || !userHasScrolledUpRef.current)) {
        container.scrollTop = container.scrollHeight;
        userHasScrolledUpRef.current = false;
      } else if (currentCount > prevCount) {
        // 用户已向上滚动，新消息到达时不自动滚动
        userHasScrolledUpRef.current = true;
      }

      prevMessageCountRef.current = currentCount;
    }
  }, [displayMessages]);

  // 监听 isLoading 状态，当加载完成时重置 isWaitingResponse
  useEffect(() => {
    if (!isLoading) {
      setIsWaitingResponse(false);
    }
  }, [isLoading]);

  // 处理滚动事件，实现加载更多历史消息
  const handleScroll = async (e: React.UIEvent<HTMLDivElement>) => {
    const container = e.currentTarget;
    const scrollTop = container.scrollTop;
    const scrollThreshold = 200; // 距离顶部200px时触发加载

    // 获取当前上下文的 agent key
    const agentKey = currentAgent === 'group-chat' ? '__global__' : currentAgent;
    const hasMoreOlder = hasMoreMessages[agentKey] !== false; // 默认 true，除非明确设置为 false

    // 向上滚动：加载更早的历史消息
    if (scrollTop < scrollThreshold && !isLoadingMore && hasMoreOlder) {
      console.log('[ChatView] Triggering load more older messages');

      // 记录加载前的滚动高度
      lastScrollHeightRef.current = container.scrollHeight;
      isLoadingMoreRef.current = true;

      // 调用加载更多消息
      const success = await loadMoreMessages(currentAgent === 'group-chat' ? undefined : currentAgent);

      if (!success) {
        isLoadingMoreRef.current = false;
      }
    }
  };

  const handleSend = async (
    message: string,
    mention?: { type: 'agent' | 'group'; name: string },
    documents?: DocumentInfo[]
  ) => {
    if (!message.trim() && (!documents || documents.length === 0)) return;
    if (!isConnected) return;

    // 检查是否指定了智能体（通过 @ 或用户绑定）
    if (!mention && !boundAgent) {
      toast.error('请先 @ 指定智能体，或在设置中绑定默认智能体');
      return;
    }

    // 如果没有 @ 智能体，使用用户绑定的智能体
    const targetMention = mention || { type: 'agent' as const, name: boundAgent! };

    setIsWaitingResponse(true);

    // 将 mention 转换为 RunAgentInfo
    const targetAgent: RunAgentInfo = {
      name: targetMention.name,
      type: targetMention.type === 'group' ? RunAgentType.Group : RunAgentType.Agent
    };

    await sendMessage(message.trim(), documents, targetAgent);
  };

  const handleGenerateWorkflow = async (
    message: string,
    mention?: { type: 'agent' | 'group'; name: string },
    documents?: DocumentInfo[]
  ) => {
    // TODO: 实现工作流生成功能
    if (!message.trim() && (!documents || documents.length === 0)) return;
    if (!isConnected) return;
    setIsWaitingResponse(true);

    // 将 mention 转换为 RunAgentInfo
    let targetAgent: string | RunAgentInfo | undefined;
    if (mention) {
      targetAgent = {
        name: mention.name,
        type: mention.type === 'group' ? RunAgentType.Group : RunAgentType.Agent
      };
    }

    await sendMessage(message.trim(), documents, targetAgent);
  };

  const handleStopResponse = async() => {
    setIsWaitingResponse(false);
    await terminateSession();
  };

  const handleNewSession = async () => {
    if (isCreatingNewSession || !isConnected) return;
    try {
      setIsCreatingNewSession(true);
      await startNewSession();
      setCurrentAgent('group-chat');
    } catch (error) {
      console.error('[ChatView] Failed to start new session:', error);
    } finally {
      setIsCreatingNewSession(false);
    }
  };

  const handleSwitchSession = async (newSessionId: string) => {
    if (!isConnected) return;
    try {
      await switchSession(newSessionId);
      setCurrentAgent('group-chat');
    } catch (error) {
      console.error('[ChatView] Failed to switch session:', error);
    }
  };

  // 判断消息位置
  const getMessagePosition = (msg: HistoryMessage): 'left' | 'right' => {
    // 普通用户消息和用户回答：显示在右边
    if (msg.role === MessageRole.User || msg.role === MessageRole.UserAnswer) {
      return 'right';
    }

    // 智能体间消息：根据当前上下文判断位置
    if (msg.role === MessageRole.AskAgent) {
      if (currentAgent === 'group-chat') {
        return 'left';
      }
      // 在接收方智能体(toAgent)的视图中，显示在右边作为用户输入
      if (msg.agent === currentAgent) {
        return 'right';
      }
      // 在发送方智能体(fromAgent)的视图中，显示在左边
      if (msg.fromAgent === currentAgent) {
        return 'left';
      }
      return 'left';
    }

    // 助手、询问用户、错误、工具结果等消息：显示在左边
    return 'left';
  };

  // 判断消息是否应该居中显示
  const isCenteredMessage = (msg: HistoryMessage): boolean => {
    // 不需要居中显示任何消息
    return false;
  };

  // 判断是否显示头像
  const shouldShowAvatar = (msg: HistoryMessage): boolean => {
    const position = getMessagePosition(msg);
    // 只有左边的消息显示头像
    if (position === 'left') {
      return (
        msg.role === MessageRole.Assistant ||
        msg.role === MessageRole.AskAgent ||
        msg.role === MessageRole.ToolResult ||
        msg.role === MessageRole.Command ||
        msg.role === MessageRole.Option
      );
    }
    return false;
  };

  // 获取消息发送者名称
  const getMessageSender = (msg: HistoryMessage): string => {
    if (msg.role === MessageRole.User || msg.role === MessageRole.UserAnswer) {
      return user?.username || '用户';
    } else if (
      msg.role === MessageRole.Assistant ||
      msg.role === MessageRole.ToolResult ||
      msg.role === MessageRole.Command ||
      msg.role === MessageRole.Option
    ) {
      return msg.agent || '助手';
    } else if (msg.role === MessageRole.AskAgent) {
      return msg.fromAgent || msg.agent || '助手';
    } else if (msg.role === MessageRole.AskUser) {
      return `${msg.agent || '助手'} 询问`;
    }
    return msg.role;
  };

  // 获取智能体头像
  const getAgentAvatar = (msg: HistoryMessage) => {
    const agentName =
      msg.role === MessageRole.AskAgent ? msg.fromAgent || '' : msg.agent || '';
    const agent = agents.find((a) => a.name === agentName);
    return { name: agentName, avatar: agent?.avatar, isGroup: agent?.type === RunAgentType.Group };
  };

  const hasMessages = displayMessages.length > 0;

  // 当前活跃智能体的 token 数量
  const activeAgentTokens = useMemo(() => {
    // 群聊模式：显示当前 @ 的智能体或绑定智能体的 tokens
    if (currentAgent === 'group-chat') {
      const target = currentMention?.name || boundAgent;
      return target ? agentTokens[target] ?? 0 : 0;
    }
    return agentTokens[currentAgent] ?? 0;
  }, [currentAgent, currentMention, boundAgent, agentTokens]);

  const activeAgentName = useMemo(() => {
    if (currentAgent === 'group-chat') {
      return currentMention?.name || boundAgent || '';
    }
    return currentAgent;
  }, [currentAgent, currentMention, boundAgent]);

  // 格式化 token 数值
  const formatTokens = (tokens: number): string => {
    if (tokens >= 1024 * 1024) return `${(tokens / (1024 * 1024)).toFixed(1)}M`;
    if (tokens >= 1024) return `${(tokens / 1024).toFixed(1)}K`;
    return tokens.toString();
  };

  // 能量条颜色
  const getTokensColor = (tokens: number): string => {
    if (tokens >= 256 * 1024) return 'bg-red-500';
    if (tokens >= 128 * 1024) return 'bg-amber-500';
    return 'bg-emerald-500';
  };

  return (
    <div className="flex-1 flex flex-col w-full relative">
      {/* 会话标签页 */}
      <SessionTabs
        currentSessionId={sessionId}
        onSelectSession={handleSwitchSession}
        onCreateSession={handleNewSession}
      />

      {/* 连接错误提示 */}
      {connectionError && (
        <div className="mx-6 mt-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg flex items-center gap-2 text-sm text-red-700 dark:text-red-300">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{connectionError}</span>
        </div>
      )}

      {/* 消息列表 */}
      <div
        ref={messagesContainerRef}
        className="flex-1 overflow-y-auto px-6 py-6 custom-scrollbar"
        onScroll={handleScroll}
      >
        {/* 智能体选项卡 - 悬浮在顶部 */}
        <div className="sticky top-0 z-10 -mx-6">
          <AgentTabs
            agents={agents}
            currentAgent={currentAgent}
            onSelectAgent={setCurrentAgent}
            groups={agentGroups}
          />
        </div>
        {hasMessages ? (
          <div className="space-y-4">
            {/* 加载更多指示器 */}
            {isLoadingMore && (
              <div className="flex justify-center py-3">
                <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-3 py-1.5 rounded-full">
                  <div className="w-3 h-3 border-2 border-zinc-400 dark:border-zinc-500 border-t-transparent rounded-full animate-spin" />
                  <span>{t('chat.loadingMore') || '加载历史消息...'}</span>
                </div>
              </div>
            )}

            {displayMessages.map((msg, index) => {
              const position = getMessagePosition(msg);
              const centered = isCenteredMessage(msg);
              const showAvatar = shouldShowAvatar(msg);
              const senderName = getMessageSender(msg);
              const avatarInfo = showAvatar ? getAgentAvatar(msg) : null;

              return (
                <div
                  key={msg.id}
                  className={`flex gap-3 group ${
                    centered
                      ? 'justify-center'
                      : position === 'right'
                      ? 'justify-end pl-20'
                      : 'justify-start pr-20'
                  }`}
                >
                  {/* 左边：智能体头像 */}
                  {showAvatar && avatarInfo && position === 'left' && !centered && (
                    <div className="flex-shrink-0 mt-1">
                      <AgentAvatar
                        agentName={avatarInfo.name}
                        avatarSrc={avatarInfo.avatar}
                        size="medium"
                        isGroup={avatarInfo.isGroup}
                      />
                    </div>
                  )}

                  {/* 消息气泡 */}
                  <MessageBubble
                    message={msg}
                    senderName={senderName}
                    showToolCalls={showToolCallLog}
                    position={position}
                  />

                  {/* 右边：用户头像 */}
                  {position === 'right' && !centered && (
                    <div className="flex-shrink-0 mt-1">
                      <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-white font-semibold text-sm">
                        {(user?.username || '用户').slice(0, 2).toUpperCase()}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {/* 加载中指示器 */}
            {isLoading && (
              <div className="flex gap-3 justify-start pr-20">
                <div className="flex-shrink-0 mt-1">
                  <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-500 animate-pulse" />
                </div>
                <div className="max-w-[80%] p-4 rounded-2xl bg-zinc-200 dark:bg-zinc-900/60 border border-zinc-300 dark:border-zinc-800/50">
                  <div className="flex gap-1">
                    <span className="w-2 h-2 rounded-full bg-zinc-400 dark:bg-zinc-600 animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-2 h-2 rounded-full bg-zinc-400 dark:bg-zinc-600 animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-2 h-2 rounded-full bg-zinc-400 dark:bg-zinc-600 animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* 中央水印提示 */
          <div className="flex items-center justify-center h-full">
            <div className="flex flex-col items-center text-center select-none pointer-events-none">
              <div className="relative">
                <Sparkles className="w-10 h-10 text-indigo-500/10 absolute -top-4 -right-4" />
                <MessageCircle
                  className="w-12 h-12 text-zinc-200 dark:text-zinc-800 mb-4"
                  strokeWidth={1}
                />
              </div>
              <h2 className="text-lg font-semibold text-zinc-300 dark:text-zinc-700 mb-2">
                {t('chat.welcomeMessage')}
              </h2>
              <p className="text-xs text-zinc-400 dark:text-zinc-600 max-w-sm">
                {t('chat.placeholder')}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* 输入框 */}
      <div className="px-6 pb-6 max-w-5xl mx-auto w-full">
        <ChatInput
          onSend={handleSend}
          onGenerateWorkflow={handleGenerateWorkflow}
          onStop={handleStopResponse}
          isLoading={isLoading}
          isGenerating={false}
          isWaitingResponse={isWaitingResponse}
          size="large"
          disabled={!isConnected || isTokenExpired}
          mention={currentMention}
          onMentionChange={setCurrentMention}
          boundAgent={boundAgent}
        />
      </div>

      {/* 上下文窗口能量条 - 固定在右侧 */}
      {activeAgentTokens > 0 && (
        <div className="fixed right-20 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-2">
          {/* token 数值 */}
          <span className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
            {formatTokens(activeAgentTokens)}
          </span>
          {/* 竖向能量条 */}
          <div className="relative w-3 h-48 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
            <div
              className={`absolute bottom-0 left-0 right-0 ${getTokensColor(activeAgentTokens)} rounded-full transition-all duration-500`}
              style={{ height: `${Math.min((activeAgentTokens / (1024 * 1024)) * 100, 100)}%` }}
            />
            {/* 128K 警戒线 */}
            <div
              className="absolute left-0 right-0 h-px bg-amber-400/50"
              style={{ bottom: `${(128 * 1024) / (1024 * 1024) * 100}%` }}
            />
            {/* 256K 警戒线 */}
            <div
              className="absolute left-0 right-0 h-px bg-red-400/50"
              style={{ bottom: `${(256 * 1024) / (1024 * 1024) * 100}%` }}
            />
          </div>
          {/* 智能体名称 */}
          {activeAgentName && (
            <span className="text-[10px] text-zinc-400 dark:text-zinc-500 max-w-[48px] truncate text-center">
              {activeAgentName}
            </span>
          )}
        </div>
      )}

      {/* 工作目录侧边栏切换按钮 */}
      <button
        onClick={() => setIsWorkspaceSidebarOpen(!isWorkspaceSidebarOpen)}
        className="fixed right-6 top-1/2 -translate-y-1/2 z-40 w-12 h-12 rounded-full bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800/50 shadow-lg hover:shadow-xl transition-all flex items-center justify-center text-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:scale-110"
        title={t('nav.workspace')}
      >
        <FolderOpen className="w-5 h-5" />
      </button>

      {/* 工作目录侧边栏 */}
      <WorkspaceSidebar
        isOpen={isWorkspaceSidebarOpen}
        onClose={() => setIsWorkspaceSidebarOpen(false)}
      />
    </div>
  );
}
