import React, { useEffect } from 'react';
import { useApp } from '@/context/AppContext';
import { useT } from '@/context/LanguageContext';
import { PanelRightClose } from 'lucide-react';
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
import ChatInput from '../chat/ChatInput';

export default function MainLayout() {
  const { currentView, isChatDrawerOpen, setIsChatDrawerOpen, messages, initializeWelcomeMessage } = useApp();
  const t = useT();

  useEffect(() => {
    // 初始化欢迎消息
    initializeWelcomeMessage(t('chat.welcomeMessage'));
  }, [t, initializeWelcomeMessage]);

  const renderView = () => {
    switch (currentView) {
      case 'chat':
        return <ChatView />;
      case 'dashboard':
        return <DashboardView />;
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

        {/* Chat Drawer */}
        <div
          className={`absolute top-0 right-0 h-full w-[400px] bg-zinc-100/95 dark:bg-zinc-950/95 backdrop-blur-3xl border-l border-zinc-300 dark:border-zinc-800/50 shadow-2xl transition-transform duration-300 ease-in-out z-50 flex flex-col ${
            isChatDrawerOpen && currentView !== 'chat' ? 'translate-x-0' : 'translate-x-full'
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

          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-6 custom-scrollbar">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[95%] p-3.5 rounded-2xl text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-indigo-100 dark:bg-indigo-600/20 text-indigo-900 dark:text-indigo-100 border border-indigo-200 dark:border-indigo-500/20 rounded-tr-sm'
                      : 'bg-zinc-200 dark:bg-zinc-900/60 text-zinc-800 dark:text-zinc-300 border border-zinc-300 dark:border-zinc-800/50 rounded-tl-sm'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}
          </div>

          <div className="p-4 border-t border-zinc-300 dark:border-zinc-800/50 bg-zinc-100 dark:bg-zinc-950 shrink-0">
            <ChatInput onSend={(msg) => console.log('Send:', msg)} size="small" />
          </div>
        </div>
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
