import React, { useEffect, useState } from 'react';
import { Minus, Square, X, Maximize2 } from 'lucide-react';
import { getCurrentWindow } from '@/background/Window';
import type { IMainWindow } from '@/background/IWindow';
import { useT } from '@/context/LanguageContext';

interface WindowControlsProps {
  style?: 'macos' | 'windows';
  className?: string;
}

/**
 * 窗口控制按钮组件
 * 支持 macOS 和 Windows 两种风格
 */
export default function WindowControls({ style = 'macos', className = '' }: WindowControlsProps) {
  const [window, setWindow] = useState<IMainWindow | null>(null);
  const t = useT();

  useEffect(() => {
    getCurrentWindow().then(setWindow);
  }, []);

  const handleMinimize = async () => {
    if (!window) return;
    try {
      await window.minimizeWindow();
    } catch (error) {
      console.error('[WindowControls] Failed to minimize:', error);
    }
  };

  const handleMaximize = async () => {
    if (!window) return;
    try {
      await window.maximizeWindow();
    } catch (error) {
      console.error('[WindowControls] Failed to maximize:', error);
    }
  };

  const handleClose = async () => {
    if (!window) return;
    try {
      await window.close();
    } catch (error) {
      console.error('[WindowControls] Failed to close:', error);
    }
  };

  if (style === 'macos') {
    // macOS 风格 - 左侧三个彩色圆点
    return (
      <div className={`flex gap-2 ${className}`}>
        {/* 关闭窗口 - 红色 */}
        <button
          onClick={handleClose}
          title={t('common.close') || '关闭'}
          className="w-3 h-3 rounded-full bg-red-500 hover:bg-red-400 cursor-pointer shadow-[inset_0_0_2px_rgba(0,0,0,0.5)] transition-colors focus:outline-none group relative"
          aria-label="关闭窗口"
        >
          <X className="w-2 h-2 text-red-900 opacity-0 group-hover:opacity-100 absolute inset-0 m-auto transition-opacity" strokeWidth={3} />
        </button>

        {/* 最小化窗口 - 黄色 */}
        <button
          onClick={handleMinimize}
          title={t('common.minimize') || '最小化'}
          className="w-3 h-3 rounded-full bg-amber-500 hover:bg-amber-400 cursor-pointer shadow-[inset_0_0_2px_rgba(0,0,0,0.5)] transition-colors focus:outline-none group relative"
          aria-label="最小化窗口"
        >
          <Minus className="w-2 h-2 text-amber-900 opacity-0 group-hover:opacity-100 absolute inset-0 m-auto transition-opacity" strokeWidth={3} />
        </button>

        {/* 最大化/还原窗口 - 绿色 */}
        <button
          onClick={handleMaximize}
          title={t('common.maximize') || '最大化'}
          className="w-3 h-3 rounded-full bg-emerald-500 hover:bg-emerald-400 cursor-pointer shadow-[inset_0_0_2px_rgba(0,0,0,0.5)] transition-colors focus:outline-none group relative"
          aria-label="最大化窗口"
        >
          <Maximize2 className="w-2 h-2 text-emerald-900 opacity-0 group-hover:opacity-100 absolute inset-0 m-auto transition-opacity" strokeWidth={3} />
        </button>
      </div>
    );
  }

  // Windows 风格 - 右侧图标按钮
  return (
    <div className={`flex ${className}`}>
      {/* 最小化 */}
      <button
        onClick={handleMinimize}
        title={t('common.minimize') || '最小化'}
        className="h-12 px-4 hover:bg-zinc-800 transition-colors flex items-center justify-center text-zinc-400 hover:text-zinc-200"
        aria-label="最小化窗口"
      >
        <Minus className="w-4 h-4" />
      </button>

      {/* 最大化/还原 */}
      <button
        onClick={handleMaximize}
        title={t('common.maximize') || '最大化'}
        className="h-12 px-4 hover:bg-zinc-800 transition-colors flex items-center justify-center text-zinc-400 hover:text-zinc-200"
        aria-label="最大化窗口"
      >
        <Square className="w-4 h-4" />
      </button>

      {/* 关闭 */}
      <button
        onClick={handleClose}
        title={t('common.close') || '关闭'}
        className="h-12 px-4 hover:bg-red-600 transition-colors flex items-center justify-center text-zinc-400 hover:text-white"
        aria-label="关闭窗口"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
