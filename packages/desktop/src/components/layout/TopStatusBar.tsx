import React from 'react';
import {
  Menu,
  Sparkles,
  Box,
  User,
  MessageSquare,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import { useT } from '@/context/LanguageContext';

export default function TopStatusBar() {
  const { toggleNav, currentView, isChatDrawerOpen, toggleChatDrawer } = useApp();
  const { user } = useAuth();
  const t = useT();

  return (
    <div
      className="h-12 bg-zinc-950 border-b border-zinc-800/60 flex items-center justify-between px-4 select-none shrink-0"
      style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
    >
      <div
        className="flex items-center gap-4"
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
      >
        {/* 窗口控制按钮 - macOS 风格 */}
        <div className="flex gap-2 mr-3 opacity-80 hover:opacity-100 transition-opacity">
          {/* 关闭窗口 */}
          <button
            onClick={() => window.electronAPI?.closeWindow()}
            title={t('common.close') || '关闭'}
            className="w-3 h-3 rounded-full bg-red-500 hover:bg-red-400 cursor-pointer shadow-[inset_0_0_2px_rgba(0,0,0,0.5)] transition-colors focus:outline-none"
          />
          {/* 最小化窗口 */}
          <button
            onClick={() => window.electronAPI?.minimizeWindow()}
            title={t('common.minimize') || '最小化'}
            className="w-3 h-3 rounded-full bg-amber-500 hover:bg-amber-400 cursor-pointer shadow-[inset_0_0_2px_rgba(0,0,0,0.5)] transition-colors focus:outline-none"
          />
          {/* 最大化/还原窗口 */}
          <button
            onClick={() => window.electronAPI?.maximizeWindow()}
            title={t('common.maximize') || '最大化'}
            className="w-3 h-3 rounded-full bg-emerald-500 hover:bg-emerald-400 cursor-pointer shadow-[inset_0_0_2px_rgba(0,0,0,0.5)] transition-colors focus:outline-none"
          />
        </div>

        <button
          onClick={toggleNav}
          className="text-zinc-500 hover:text-zinc-300 p-1.5 rounded-md hover:bg-zinc-800 transition-colors"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300 tracking-wide uppercase">
          <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
          {t('topbar.appName')}
        </div>
      </div>

      <div
        className="flex items-center gap-5 text-xs text-zinc-500"
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
      >
        <div className="hidden md:flex items-center gap-4 border-r border-zinc-800/80 pr-5">
          {/* 在线状态 */}
          <div className="flex items-center gap-1.5 bg-zinc-900/50 px-2 py-1 rounded-md border border-zinc-800/50">
            <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_5px_rgba(16,185,129,0.5)] animate-pulse"></div>
            <span className="text-zinc-300">{t('common.online')}</span>
          </div>

          {/* 版本 */}
          <div className="flex items-center gap-1.5 px-2 py-1" title={t('common.version')}>
            <Box className="w-3.5 h-3.5 text-zinc-600" />
            <span className="text-zinc-400 font-mono">v0.0.1</span>
          </div>

          {/* 用户信息 */}
          <div
            className="flex items-center gap-2 hover:bg-zinc-800/50 px-2 py-1 rounded-md cursor-pointer transition-colors"
            title={t('topbar.accountSettings')}
          >
            <div className="w-5 h-5 rounded-full bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center">
              <User className="w-3 h-3 text-indigo-400" />
            </div>
            <span className="text-zinc-300 font-medium">{user?.username || t('common.user')}</span>
          </div>
        </div>

        {/* Vibe Chat 呼出按钮 */}
        {currentView !== 'chat' && (
          <button
            onClick={toggleChatDrawer}
            className={`flex items-center gap-2 px-3 py-1.5 border rounded-full text-zinc-300 transition-all shadow-sm ${
              isChatDrawerOpen
                ? 'bg-indigo-500/10 border-indigo-500/30 text-indigo-300'
                : 'bg-zinc-900 border-zinc-800 hover:bg-zinc-800 hover:border-zinc-700'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span className="font-medium">{t('chat.vibeChat')}</span>
            {isChatDrawerOpen ? (
              <PanelRightClose className="w-3.5 h-3.5 ml-1 opacity-70" />
            ) : (
              <PanelRightOpen className="w-3.5 h-3.5 ml-1 opacity-70" />
            )}
          </button>
        )}
      </div>
    </div>
  );
}
