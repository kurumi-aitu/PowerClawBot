import React, { useState, useEffect, useRef } from 'react';
import { Plus, X } from 'lucide-react';
import { messagesApi } from '@/services';
import { useChat } from '@/context/ChatContext';
import type { WorkflowContextHistoryHeader } from '@xyxandwxx/api-gateway';

interface SessionTabsProps {
  currentSessionId: string;
  onSelectSession: (sessionId: string) => void;
  onCreateSession: () => void;
}

export default function SessionTabs({ currentSessionId, onSelectSession, onCreateSession }: SessionTabsProps) {
  const { sessionTitle } = useChat();
  const [openTabs, setOpenTabs] = useState<WorkflowContextHistoryHeader[]>([]);
  const [historySessions, setHistorySessions] = useState<WorkflowContextHistoryHeader[]>([]);
  const [showHistoryDropdown, setShowHistoryDropdown] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // 加载历史会话列表
  const loadHistorySessions = async () => {
    setIsLoadingHistory(true);
    try {
      const response = await messagesApi.getHistorySessions();
      if (response.success && response.data) {
        // 按时间戳降序排序（最新的在前面）
        const sortedSessions = [...response.data].sort((a, b) => b.timestamp - a.timestamp);
        setHistorySessions(sortedSessions);
      }
    } catch (error) {
      console.error('[SessionTabs] 加载历史会话失败:', error);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  // 当 currentSessionId 改变时，更新 openTabs
  useEffect(() => {
    if (currentSessionId && !openTabs.find(tab => tab.sessionId === currentSessionId)) {
      // 从历史会话中查找当前会话
      const session = historySessions.find(s => s.sessionId === currentSessionId);
      if (session) {
        setOpenTabs([session]);
      } else {
        // 如果历史会话中没有，创建一个新的临时会话对象
        setOpenTabs([{
          sessionId: currentSessionId,
          username: '',
          timestamp: Date.now(),
          title: sessionTitle || undefined
        }]);
      }
    }
  }, [currentSessionId, historySessions]);

  // 点击外部关闭下拉菜单
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowHistoryDropdown(false);
      }
    };

    if (showHistoryDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [showHistoryDropdown]);

  // 加载历史会话（当显示下拉菜单时）
  useEffect(() => {
    if (showHistoryDropdown && historySessions.length === 0) {
      loadHistorySessions();
    }
  }, [showHistoryDropdown]);

  // 当 historySessions 加载完成后，更新已打开标签的标题
  useEffect(() => {
    if (historySessions.length === 0) return;

    setOpenTabs(prev =>
      prev.map(tab => {
        const session = historySessions.find(s => s.sessionId === tab.sessionId);
        if (session && (!tab.title || tab.title !== session.title)) {
          return { ...tab, ...session };
        }
        return tab;
      })
    );
  }, [historySessions]);

  // 格式化时间
  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();

    // 只比较日期部分（年月日），忽略时分秒
    const dateOnly = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const nowOnly = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.floor((nowOnly.getTime() - dateOnly.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays === 0) {
      // 今天：显示时分秒
      return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } else if (diffDays === 1) {
      return '昨天';
    } else if (diffDays < 7) {
      return `${diffDays}天前`;
    } else {
      return date.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
    }
  };

  // 选择会话
  const handleSelectSession = (sessionId: string) => {
    const session = historySessions.find(s => s.sessionId === sessionId);
    if (session && !openTabs.find(tab => tab.sessionId === sessionId)) {
      setOpenTabs([...openTabs, session]);
    }
    onSelectSession(sessionId);
    setShowHistoryDropdown(false);
  };

  // 关闭标签
  const handleCloseTab = (sessionId: string, event: React.MouseEvent) => {
    event.stopPropagation();
    const newTabs = openTabs.filter(tab => tab.sessionId !== sessionId);
    setOpenTabs(newTabs);

    // 如果关闭的是当前会话，切换到第一个打开的会话
    if (sessionId === currentSessionId && newTabs.length > 0) {
      onSelectSession(newTabs[0].sessionId);
    }
  };

  return (
    <div className="flex items-center gap-2 px-4 py-2 bg-zinc-50 dark:bg-zinc-900/50 border-b border-zinc-200 dark:border-zinc-800">
      {/* 会话标签 */}
      <div className="flex items-center gap-2 flex-1 overflow-x-auto custom-scrollbar">
        {openTabs.map((tab) => (
          <div
            key={tab.sessionId}
            className={`
              relative group px-3 py-2 rounded-lg transition-all min-w-[140px] cursor-pointer
              ${tab.sessionId === currentSessionId
                ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-sm border border-zinc-300 dark:border-zinc-700'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60'
              }
            `}
            onClick={() => onSelectSession(tab.sessionId)}
          >
            {/* 关闭按钮 - 右上角 */}
            {openTabs.length > 1 && (
              <button
                className="absolute top-1 right-1 opacity-70 hover:opacity-100 transition-opacity z-10"
                onClick={(e) => handleCloseTab(tab.sessionId, e)}
                type="button"
                aria-label="关闭标签"
              >
                <X className="w-3 h-3 hover:text-red-500 dark:hover:text-red-400" />
              </button>
            )}

            {/* 两行内容 */}
            <div className="flex flex-col items-start text-left pr-5">
              {/* 第一行：日期（小字） */}
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                {formatTime(tab.timestamp)}
              </span>
              {/* 第二行：标题（每个标签用自己的标题） */}
              {tab.title && (
                <span className="text-xs font-medium truncate max-w-[110px]">
                  {tab.title}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* 添加按钮和下拉菜单 */}
      <div className="relative" ref={dropdownRef}>
        <button
          onClick={() => setShowHistoryDropdown(!showHistoryDropdown)}
          onMouseEnter={() => {
            if (!showHistoryDropdown && historySessions.length === 0) {
              loadHistorySessions();
            }
          }}
          className="flex items-center justify-center w-8 h-8 rounded-lg text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 transition-all"
          title="查看历史会话"
        >
          <Plus className="w-4 h-4" />
        </button>

        {/* 历史会话下拉列表 */}
        {showHistoryDropdown && (
          <div className="absolute right-0 top-full mt-2 w-64 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg shadow-lg z-50 max-h-96 overflow-y-auto custom-scrollbar">
            {/* 新建会话 */}
            <button
              onClick={() => {
                onCreateSession();
                setShowHistoryDropdown(false);
              }}
              className="w-full px-4 py-3 text-left text-sm font-medium text-zinc-900 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-700/50 border-b border-zinc-200 dark:border-zinc-700 flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>新建会话</span>
            </button>

            {/* 历史会话列表 */}
            {isLoadingHistory ? (
              <div className="px-4 py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                加载中...
              </div>
            ) : historySessions.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                暂无历史会话
              </div>
            ) : (
              <div className="py-1">
                {historySessions
                  .filter(session => !openTabs.find(tab => tab.sessionId === session.sessionId))
                  .map((session) => (
                    <button
                      key={session.sessionId}
                      onClick={() => handleSelectSession(session.sessionId)}
                      className="w-full px-4 py-2.5 text-left hover:bg-zinc-50 dark:hover:bg-zinc-700/50 transition-colors"
                    >
                      <div className="flex flex-col gap-1">
                        {/* 标题 */}
                        <div className="text-xs text-zinc-900 dark:text-zinc-100 font-medium truncate">
                          {session.title || formatTime(session.timestamp)}
                        </div>
                        {/* 时间信息 */}
                        <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                          <span>{formatTime(session.timestamp)}</span>
                          <span>•</span>
                          <span>{new Date(session.timestamp).toLocaleString('zh-CN', {
                            month: '2-digit',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit'
                          })}</span>
                        </div>
                      </div>
                    </button>
                  ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
