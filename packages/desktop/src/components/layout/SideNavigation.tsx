import React from 'react';
import {
  MessageSquare,
  Layers,
  Users,
  Bot,
  Wrench,
  PlugZap,
  LayoutDashboard,
  FileText,
  Settings,
  LogOut,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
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
      { id: 'jobs', icon: Layers, labelKey: 'nav.taskTimeline' },
    ],
  },
  {
    titleKey: 'nav.resourceManagement',
    items: [
      { id: 'teams', icon: Users, labelKey: 'nav.teams' },
      { id: 'agents', icon: Bot, labelKey: 'nav.agents' },
      { id: 'skills', icon: Wrench, labelKey: 'nav.skills' },
      { id: 'mcp', icon: PlugZap, labelKey: 'nav.mcpTools' },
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
  const { logout } = useAuth();
  const t = useT();

  return (
    <div
      className={`flex flex-col h-full bg-zinc-950/80 border-r border-zinc-800/50 transition-all duration-300 ease-in-out shrink-0 ${
        isNavOpen ? 'w-auto' : 'w-0 opacity-0 overflow-hidden border-r-0'
      }`}
    >
      <div className="flex-1 py-4 px-3 flex flex-col gap-6 overflow-y-auto custom-scrollbar">
        {navGroups.map((group, gIdx) => (
          <div key={gIdx} className="flex flex-col gap-1">
            <span className="px-3 text-[10px] font-semibold text-zinc-500 uppercase tracking-wider mb-1">
              {t(group.titleKey)}
            </span>
            {group.items.map((item) => (
              <button
                key={item.id}
                onClick={() => setCurrentView(item.id)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all ${
                  currentView === item.id
                    ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 shadow-sm'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200 border border-transparent'
                }`}
              >
                <item.icon className="w-[16px] h-[16px] shrink-0" />
                <span className="text-sm font-medium whitespace-nowrap">{t(item.labelKey)}</span>
              </button>
            ))}
          </div>
        ))}
      </div>

      <div className="p-4 border-t border-zinc-800/50 bg-zinc-950/50">
        <button
          onClick={logout}
          className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-zinc-500 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/20 border border-transparent w-full transition-all"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span className="text-sm font-medium whitespace-nowrap">{t('nav.logoutAndLock')}</span>
        </button>
      </div>
    </div>
  );
}
