import { useCallback, useEffect, useState } from 'react';
import { getCurrentWindow } from '@/background/Window';
import type { IMainWindow } from '@/background/IWindow';

/**
 * 窗口控制 Hook
 * 提供最小化、最大化、关闭等窗口控制功能
 */
export function useWindowControls() {
  const [window, setWindow] = useState<IMainWindow | null>(null);
  const [isMaximized, setIsMaximized] = useState(false);

  // 初始化窗口对象
  useEffect(() => {
    getCurrentWindow().then(win => {
      setWindow(win);
    });
  }, []);

  // 最小化窗口
  const minimize = useCallback(async () => {
    if (!window) return;
    try {
      await window.minimizeWindow();
    } catch (error) {
      console.error('[WindowControls] Failed to minimize window:', error);
    }
  }, [window]);

  // 最大化/还原窗口
  const maximize = useCallback(async () => {
    if (!window) return;
    try {
      await window.maximizeWindow();
      setIsMaximized(!isMaximized);
    } catch (error) {
      console.error('[WindowControls] Failed to maximize window:', error);
    }
  }, [window, isMaximized]);

  // 关闭窗口
  const close = useCallback(async () => {
    if (!window) return;
    try {
      await window.close();
    } catch (error) {
      console.error('[WindowControls] Failed to close window:', error);
    }
  }, [window]);

  // 强制最大化（不可还原）
  const forceMaximize = useCallback(async () => {
    if (!window) return;
    try {
      await window.forceMaximizeWindow();
      setIsMaximized(true);
    } catch (error) {
      console.error('[WindowControls] Failed to force maximize window:', error);
    }
  }, [window]);

  return {
    minimize,
    maximize,
    close,
    forceMaximize,
    isMaximized,
    window
  };
}
