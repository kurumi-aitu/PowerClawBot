import React, { useEffect, useMemo, useRef } from 'react';
import { useApp } from '@/context/AppContext';
import { useChat } from '@/context/ChatContext';
import { useUser } from '@/context/UserContext';
import { useT } from '@/context/LanguageContext';
import { PanelRightClose } from 'lucide-react';
import { MessageRole } from '@xyxandwxx/api-gateway/enums';
import { RunAgentType, RunAgentInfo } from '@xyxandwxx/api-gateway';
import type { HistoryMessage } from '@/services';
import TopStatusBar from './TopStatusBar';
import SideNavigation from './SideNavigation';
import ChatView from '../views/ChatView';
import DashboardView from '../views/DashboardView';
import JobTimelineView from '../views/JobTimelineView';
import SettingsView from '../views/SettingsView';
import LogsView from '../views/LogsView';
import TeamsView from '../views/TeamsView';
import AgentsView from '../views/AgentsView';
import SkillsView from '../views/SkillsView';
import MCPToolsView from '../views/MCPToolsView';
import ModelsView from '../views/ModelsView';
import WorkspaceView from '../views/WorkspaceView';
import IssueBoardsView from '../views/IssueBoardsView';
import CharacterView from '../views/CharacterView';
import KnowledgeView from '../views/KnowledgeView';
import ChatInput from '../chat/ChatInput';
import MessageBubble from '../chat/MessageBubble';
import AgentAvatar from '../chat/AgentAvatar';

export default function MainLayout() {
  const { currentView, isChatDrawerOpen, setIsChatDrawerOpen, initializeWelcomeMessage } = useApp();
  const { messages: chatMessages, isConnected, isLoading, sendMessage, agents, showToolCallLog } = useChat();
  const { user } = useUser();
  const t = useT();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // 初始化欢迎消息
    initializeWelcomeMessage(t('chat.welcomeMessage'));
  }, [t, initializeWelcomeMessage]);

  // 当切换到聊天界面时，自动关闭 Chat Drawer
  useEffect(() => {
    if (currentView === 'chat' && isChatDrawerOpen) {
      setIsChatDrawerOpen(false);
    }
  }, [currentView, isChatDrawerOpen, setIsChatDrawerOpen]);

  // 合并群聊消息
  const groupChatMessages = useMemo(() => {
    const allMsgs: HistoryMessage[] = [];

    // 合并所有 agent 的消息
    for (const agentName in chatMessages) {
      const agentMessages = chatMessages[agentName];
      allMsgs.push(
        ...agentMessages.filter(
          (msg) =>
            msg.role === MessageRole.Assistant ||
            msg.role === MessageRole.User ||
            msg.role === MessageRole.AskAgent ||
            msg.role === MessageRole.AskUser ||
            msg.role === MessageRole.UserAnswer
        )
      );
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
    return uniqueMsgs;
  }, [chatMessages]);

  // 自动滚动到底部（仅当侧边栏打开时才滚动）
  useEffect(() => {
    if (isChatDrawerOpen && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [groupChatMessages, isChatDrawerOpen]);

  // 判断消息位置
  const getMessagePosition = (msg: HistoryMessage): 'left' | 'right' => {
    if (msg.role === MessageRole.User || msg.role === MessageRole.UserAnswer) {
      return 'right';
    }
    return 'left';
  };

  // 判断是否显示头像
  const shouldShowAvatar = (msg: HistoryMessage): boolean => {
    const position = getMessagePosition(msg);
    if (position === 'left') {
      return (
        msg.role === MessageRole.Assistant ||
        msg.role === MessageRole.AskAgent
      );
    }
    return false;
  };

  // 获取消息发送者名称
  const getMessageSender = (msg: HistoryMessage): string => {
    if (msg.role === MessageRole.User || msg.role === MessageRole.UserAnswer) {
      return user?.username || '用户';
    } else if (msg.role === MessageRole.Assistant) {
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
    const agentName = msg.role === MessageRole.AskAgent ? msg.fromAgent || '' : msg.agent || '';
    const agent = agents.find((a) => a.name === agentName);
    return { name: agentName, avatar: agent?.avatar, isGroup: agent?.type === RunAgentType.Group };
  };

  const handleSend = async (
    message: string,
    mention?: { type: 'agent' | 'group'; name: string },
    documents?: any[],
    knowledgeIds?: string[]
  ) => {
    if (!message.trim() || !isConnected) return;

    // 将 mention 转换为 RunAgentInfo
    let targetAgent: string | RunAgentInfo | undefined;
    if (mention) {
      targetAgent = {
        name: mention.name,
        type: mention.type === 'group' ? RunAgentType.Group : RunAgentType.Agent
      };
    }

    await sendMessage(message.trim(), documents, targetAgent, knowledgeIds);
  };

  const renderView = () => {
    switch (currentView) {
      case 'chat':
        return <ChatView />;
      case 'dashboard':
        return <DashboardView />;
      case 'issueBoards':
        return <IssueBoardsView />;
      case 'jobs':
        return <JobTimelineView />;
      case 'settings':
        return <SettingsView />;
      case 'logs':
        return <LogsView />;
      case 'teams':
        return <TeamsView />;
      case 'agents':
        return <AgentsView />;
      case 'skills':
        return <SkillsView />;
      case 'mcp':
        return <MCPToolsView />;
      case 'models':
        return <ModelsView />;
      case 'character':
        return <CharacterView />;
      case 'knowledge':
        return <KnowledgeView />;
      // Workspace 功能已移至聊天页面的侧边栏
      // case 'workspace':
      //   return <WorkspaceView />;
      default:
        return <ChatView />;
    }
  };

  return (
    <div className="flex flex-col h-screen w-full bg-zinc-50 dark:bg-[#09090b] text-zinc-700 dark:text-zinc-300 font-sans overflow-hidden selection:bg-indigo-500/30">
      <TopStatusBar />

      <div className="flex flex-1 overflow-hidden relative">
        <SideNavigation />

        <main className="flex-1 flex overflow-hidden relative bg-zinc-50 dark:bg-[#09090b]">
          {renderView()}
        </main>

        {/* Chat Drawer - 仅在非聊天页面显示 */}
        {currentView !== 'chat' && (
          <div
            className={`fixed top-12 right-0 h-[calc(100vh-3rem)] w-[740px] bg-zinc-100/95 dark:bg-zinc-950/95 backdrop-blur-3xl border-l border-zinc-300 dark:border-zinc-800/50 shadow-2xl transition-transform duration-300 ease-in-out z-50 flex flex-col ${
              isChatDrawerOpen ? 'translate-x-0' : 'translate-x-full'
            }`}
          >
          <div className="h-14 flex items-center px-6 border-b border-zinc-300 dark:border-zinc-800/50 justify-between shrink-0">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.8)] animate-pulse"></div>
              <span className="font-medium text-zinc-900 dark:text-zinc-100 text-sm">{t('chat.vibeChat')}</span>
            </div>
            <button
              onClick={() => setIsChatDrawerOpen(false)}
              className="text-zinc-400 dark:text-zinc-500 hover:text-zinc-600 dark:hover:text-zinc-300 p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
            >
              <PanelRightClose className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4 custom-scrollbar">
            {groupChatMessages.map((msg) => {
              const position = getMessagePosition(msg);
              const showAvatar = shouldShowAvatar(msg);
              const senderName = getMessageSender(msg);
              const avatarInfo = showAvatar ? getAgentAvatar(msg) : null;

              return (
                <div
                  key={msg.id}
                  className={`flex gap-2 ${
                    position === 'right' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {/* 左边：智能体头像 */}
                  {showAvatar && avatarInfo && position === 'left' && (
                    <div className="flex-shrink-0 mt-1">
                      <AgentAvatar
                        agentName={avatarInfo.name}
                        avatarSrc={avatarInfo.avatar}
                        size="small"
                        isGroup={avatarInfo.isGroup}
                      />
                    </div>
                  )}

                  {/* 消息气泡 */}
                  <div className="max-w-[85%]">
                    <MessageBubble
                      message={msg}
                      senderName={senderName}
                      showToolCalls={false}
                      position={position}
                    />
                  </div>
                </div>
              );
            })}

            {/* 加载中指示器 */}
            {isLoading && (
              <div className="flex gap-2 justify-start">
                <div className="flex-shrink-0 mt-1">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-500 animate-pulse" />
                </div>
                <div className="max-w-[85%] p-3 rounded-2xl bg-zinc-200 dark:bg-zinc-900/60 border border-zinc-300 dark:border-zinc-800/50">
                  <div className="flex gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 dark:bg-zinc-600 animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 dark:bg-zinc-600 animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 dark:bg-zinc-600 animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          <div className="p-4 border-t border-zinc-300 dark:border-zinc-800/50 bg-zinc-100 dark:bg-zinc-950 shrink-0">
            <ChatInput
              onSend={handleSend}
              isLoading={isLoading}
              size="small"
              disabled={!isConnected}
            />
          </div>
        </div>
        )}
      </div>

      <style dangerouslySetInnerHTML={{
        __html: `
          .custom-scrollbar::-webkit-scrollbar { width: 4px; }
          .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
          .custom-scrollbar::-webkit-scrollbar-thumb { background: #3f3f46; border-radius: 4px; }
          .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #52525b; }
        `,
      }} />
    </div>
  );
}
