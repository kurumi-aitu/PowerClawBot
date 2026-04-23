import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useChat } from '@/context/ChatContext';
import { useUser } from '@/context/UserContext';
import { useT } from '@/context/LanguageContext';
import { Sparkles, MessageCircle, AlertCircle } from 'lucide-react';
import { MessageRole } from '@xyxandwxx/common/enums';
import type { HistoryMessage } from '@/services';
import ChatInput from '../chat/ChatInput';
import MessageBubble from '../chat/MessageBubble';
import AgentAvatar from '../chat/AgentAvatar';
import AgentTabs from '../chat/AgentTabs';
import SessionTabs from '../chat/SessionTabs';
import { DocumentInfo, RunAgentInfo, RunAgentType, AgentGroup } from '@xyxandwxx/common';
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
  } = useChat();
  const { user } = useUser();
  const t = useT();
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const [currentAgent, setCurrentAgent] = useState<string>('group-chat');
  const [isWaitingResponse, setIsWaitingResponse] = useState(false);
  const [isCreatingNewSession, setIsCreatingNewSession] = useState(false);
  const [agentGroups, setAgentGroups] = useState<AgentGroup[]>([]);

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
        // 组模式：收集该组所有成员的消息
        const memberSet = new Set(currentGroup.members);
        for (const memberName of memberSet) {
          const memberMessages = messages[memberName] || [];
          allMsgs.push(
            ...memberMessages.filter(
              (msg) =>
                msg.role === MessageRole.Assistant ||
                msg.role === MessageRole.User ||
                msg.role === MessageRole.AskAgent ||
                msg.role === MessageRole.AskUser ||
                msg.role === MessageRole.UserAnswer ||
                msg.role === MessageRole.ToolResult ||
                msg.role === MessageRole.Command ||
                msg.role === MessageRole.Option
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
              msg.role === MessageRole.Option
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
              msg.role === MessageRole.Option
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

  // 自动滚动到底部
  useEffect(() => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
    }
  }, [displayMessages]);

  // 监听 isLoading 状态，当加载完成时重置 isWaitingResponse
  useEffect(() => {
    if (!isLoading) {
      setIsWaitingResponse(false);
    }
  }, [isLoading]);

  const handleSend = async (
    message: string,
    mention?: { type: 'agent' | 'group'; name: string },
    documents?: DocumentInfo[]
  ) => {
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

  const handleSelectMember = (memberName: string) => {
    setCurrentAgent(memberName);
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
      >
        {/* 智能体选项卡 - 悬浮在顶部 */}
        <div className="sticky top-0 z-10 -mx-6">
          <AgentTabs
            agents={agents}
            currentAgent={currentAgent}
            onSelectAgent={setCurrentAgent}
            groups={agentGroups}
            onSelectMember={handleSelectMember}
          />
        </div>
        {hasMessages ? (
          <div className="space-y-4">
            {displayMessages.map((msg, index) => {
              const position = getMessagePosition(msg);
              const centered = isCenteredMessage(msg);
              const showAvatar = shouldShowAvatar(msg);
              const senderName = getMessageSender(msg);
              const avatarInfo = showAvatar ? getAgentAvatar(msg) : null;

              return (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${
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
        />
      </div>
    </div>
  );
}
