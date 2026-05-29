import React from 'react';
import {
  MessageSquare,
  Layers,
  Users,
  Bot,
  Wrench,
  PlugZap,
  Brain,
  LayoutDashboard,
  FileText,
  Settings,
  LogOut,
  FolderOpen,
  ClipboardList,
  Sparkles,
  BookOpen,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useUser } from '@/context';
import { useT } from '@/context/LanguageContext';
import type { ViewType } from '@/types';

interface NavItem {
  id: ViewType;
  icon: React.ComponentType<{ className?: string }>;
  labelKey: string;
}

interface NavGroup {
  titleKey: string;
  items: NavItem[];
}

const navGroups: NavGroup[] = [
  {
    titleKey: 'nav.workflow',
    items: [
      { id: 'chat', icon: MessageSquare, labelKey: 'nav.chatHub' },
      { id: 'issueBoards', icon: ClipboardList, labelKey: 'nav.issueBoards' },
      { id: 'jobs', icon: Layers, labelKey: 'nav.taskTimeline' },
      { id: 'character', icon: Sparkles, labelKey: 'nav.character' },
    ],
  },
  {
    titleKey: 'nav.resourceManagement',
    items: [
      { id: 'teams', icon: Users, labelKey: 'nav.teams' },
      { id: 'agents', icon: Bot, labelKey: 'nav.agents' },
      { id: 'skills', icon: Wrench, labelKey: 'nav.skills' },
      { id: 'mcp', icon: PlugZap, labelKey: 'nav.mcpTools' },
      { id: 'models', icon: Brain, labelKey: 'nav.models' },
      { id: 'knowledge', icon: BookOpen, labelKey: 'nav.knowledge' },
      // Workspace 功能已移至聊天页面的侧边栏
      // { id: 'workspace', icon: FolderOpen, labelKey: 'nav.workspace' },
    ],
  },
  {
    titleKey: 'nav.systemMonitoring',
    items: [
      { id: 'dashboard', icon: LayoutDashboard, labelKey: 'nav.dashboard' },
      { id: 'logs', icon: FileText, labelKey: 'nav.logs' },
      { id: 'settings', icon: Settings, labelKey: 'nav.systemSettings' },
    ],
  },
];

export default function SideNavigation() {
  const { isNavOpen, currentView, setCurrentView } = useApp();
  const { logout } = useUser();
  const t = useT();

  return (
    <div
      className={`flex flex-col h-full bg-zinc-100 dark:bg-zinc-950/80 border-r border-zinc-300 dark:border-zinc-800/50 transition-all duration-300 ease-in-out shrink-0 ${
        isNavOpen ? 'w-auto' : 'w-0 opacity-0 overflow-hidden border-r-0'
      }`}
    >
      <div className="flex-1 py-4 px-3 flex flex-col gap-6 overflow-y-auto custom-scrollbar">
        {navGroups.map((group, gIdx) => (
          <div key={gIdx} className="flex flex-col gap-1">
            <span className="px-3 text-[10px] font-semibold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider mb-1">
              {t(group.titleKey)}
            </span>
            {group.items.map((item) => (
              <button
                key={item.id}
                onClick={() => setCurrentView(item.id)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all ${
                  currentView === item.id
                    ? 'bg-indigo-100 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/20 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-900 hover:text-zinc-800 dark:hover:text-zinc-200 border border-transparent'
                }`}
              >
                <item.icon className="w-[16px] h-[16px] shrink-0" />
                <span className="text-sm font-medium whitespace-nowrap">{t(item.labelKey)}</span>
              </button>
            ))}
          </div>
        ))}
      </div>

      <div className="p-4 border-t border-zinc-300 dark:border-zinc-800/50 bg-zinc-200/50 dark:bg-zinc-950/50">
        <button
          onClick={logout}
          className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-zinc-500 dark:text-zinc-500 hover:bg-red-100 dark:hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-500/20 border border-transparent w-full transition-all"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span className="text-sm font-medium whitespace-nowrap">{t('nav.logoutAndLock')}</span>
        </button>
      </div>
    </div>
  );
}
