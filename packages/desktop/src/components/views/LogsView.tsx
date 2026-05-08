import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { FileText, Trash2, X, ChevronUp, ChevronDown } from 'lucide-react';
import { useT } from '@/context/LanguageContext';

const MAX_LOG_LINES = 500;

export default function LogsView() {
  const t = useT();
  const [logs, setLogs] = useState<string[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'disconnected' | 'error'>('connecting');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const logsEndRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const matchRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const isConnectingRef = useRef(false); // 防止重复连接
  const isMountedRef = useRef(true); // 追踪组件挂载状态

  useEffect(() => {
    isMountedRef.current = true;
    connectLogStream();
    return () => {
      isMountedRef.current = false;
      abortControllerRef.current?.abort();
      isConnectingRef.current = false;
    };
  }, []);

  /**
   * 连接到日志流
   * 使用 fetch + ReadableStream 替代 EventSource
   */
  const connectLogStream = async () => {
    // 防止重复连接
    if (isConnectingRef.current) {
      console.log('[Logs] Already connecting, skipping...');
      return;
    }

    isConnectingRef.current = true;

    // 取消之前的连接
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    abortControllerRef.current = new AbortController();

    // 获取 API 基础路径 - 移除末尾的 /api 因为我们要构建完整路径
    const baseURL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';
    // 确保路径正确 - 如果 baseURL 已经包含 /api，就直接用，否则添加
    const apiBase = baseURL.endsWith('/api') ? baseURL.replace(/\/api$/, '') : baseURL;
    const url = `${apiBase}/api/logs/stream`;

    console.log('[Logs] Connecting to:', url);

    // 只有在组件挂载时才更新状态
    if (isMountedRef.current) {
      setConnectionStatus('connecting');
    }

    try {
      const response = await fetch(url, {
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        console.error('[Logs] Failed to connect to log stream:', response.statusText);
        if (isMountedRef.current) {
          setConnectionStatus('error');
          setLogs(prev => [...prev, `[错误] 连接日志流失败: ${response.statusText}`]);
        }
        isConnectingRef.current = false;
        return;
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) {
        console.error('[Logs] Response body is not readable');
        if (isMountedRef.current) {
          setConnectionStatus('error');
          setLogs(prev => [...prev, '[错误] 无法读取响应体']);
        }
        isConnectingRef.current = false;
        return;
      }

      console.log('[Logs] Connected successfully');
      if (isMountedRef.current) {
        setConnectionStatus('connected');
      }

      // 读取 stream 数据
      let buffer = '';
      while (isMountedRef.current) {
        const { done, value } = await reader.read();

        if (done) {
          console.log('[Logs] Stream ended');
          if (isMountedRef.current) {
            setConnectionStatus('disconnected');
          }
          break;
        }

        // 解码数据块
        buffer += decoder.decode(value, { stream: true });

        // 按行处理
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // 保留不完整的行

        for (const line of lines) {
          const message = line.trimEnd();
          if (message && isMountedRef.current) {
            setLogs(prev => {
              const newLogs = [...prev, message];
              // 限制日志数量，避免内存溢出
              if (newLogs.length > MAX_LOG_LINES) {
                newLogs.splice(0, newLogs.length - MAX_LOG_LINES);
              }
              return newLogs;
            });
          }
        }
      }
    } catch (error: any) {
      if (error.name === 'AbortError') {
        console.log('[Logs] Stream aborted');
        if (isMountedRef.current) {
          setConnectionStatus('disconnected');
        }
      } else {
        console.error('[Logs] Stream error:', error);
        if (isMountedRef.current) {
          setConnectionStatus('error');
          setLogs(prev => [...prev, `[错误] ${error.message}`]);
        }
      }
    } finally {
      isConnectingRef.current = false;
    }
  };

  const clearLogs = () => {
    setLogs([]);
  };

  const reconnect = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    isConnectingRef.current = false;
    setLogs([]);
    connectLogStream();
  };

  // 计算所有匹配的索引
  const matchPositions = useMemo(() => {
    if (!searchQuery) return [];
    const positions: number[] = [];
    logs.forEach((line, lineIndex) => {
      let pos = 0;
      const lowerQuery = searchQuery.toLowerCase();
      const lowerLine = line.toLowerCase();
      while ((pos = lowerLine.indexOf(lowerQuery, pos)) !== -1) {
        positions.push(lineIndex);
        pos += 1;
      }
    });
    return positions;
  }, [logs, searchQuery]);

  // Ctrl+F 打开搜索框 / Esc 关闭
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === 'f') {
        e.preventDefault();
        setSearchOpen(true);
        setTimeout(() => searchInputRef.current?.focus(), 0);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setSearchQuery('');
      }
      if (searchOpen) {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (e.shiftKey) {
            prevMatch();
          } else {
            nextMatch();
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [searchOpen, matchPositions.length]);

  // 搜索框打开时自动聚焦
  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 0);
    }
  }, [searchOpen]);

  const nextMatch = useCallback(() => {
    if (matchPositions.length === 0) return;
    setCurrentMatchIndex(prev => {
      const next = prev + 1 >= matchPositions.length ? 0 : prev + 1;
      const lineIdx = matchPositions[next];
      scrollToLine(lineIdx);
      return next;
    });
  }, [matchPositions]);

  const prevMatch = useCallback(() => {
    if (matchPositions.length === 0) return;
    setCurrentMatchIndex(prev => {
      const next = prev - 1 < 0 ? matchPositions.length - 1 : prev - 1;
      const lineIdx = matchPositions[next];
      scrollToLine(lineIdx);
      return next;
    });
  }, [matchPositions]);

  const scrollToLine = (lineIndex: number) => {
    const el = matchRefs.current[lineIndex];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  // 搜索内容变化时重置当前匹配索引
  useEffect(() => {
    setCurrentMatchIndex(0);
    if (matchPositions.length > 0) {
      scrollToLine(matchPositions[0]);
    }
  }, [searchQuery]);

  // 自动滚动到底部（仅在未搜索时）
  useEffect(() => {
    if (logs.length > 0 && !searchQuery) {
      logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, searchQuery]);

  // 高亮一行中的匹配文本
  const renderHighlightedLine = (line: string, lineIndex: number) => {
    if (!searchQuery) return line;
    const parts: (string | React.ReactNode)[] = [];
    let pos = 0;
    let matchCount = 0;
    const lowerQuery = searchQuery.toLowerCase();
    const lowerLine = line.toLowerCase();
    let searchPos = 0;

    while ((searchPos = lowerLine.indexOf(lowerQuery, pos)) !== -1) {
      if (searchPos > pos) {
        parts.push(line.slice(pos, searchPos));
      }
      const isCurrentMatch = matchPositions[currentMatchIndex] === lineIndex &&
        matchCount === matchPositions.slice(0, currentMatchIndex + 1).filter(i => i === lineIndex).length - 1;
      parts.push(
        <span
          key={`${lineIndex}-${searchPos}`}
          className={isCurrentMatch ? 'bg-yellow-500/60 text-black' : 'bg-yellow-500/30'}
        >
          {line.slice(searchPos, searchPos + searchQuery.length)}
        </span>
      );
      matchCount++;
      pos = searchPos + searchQuery.length;
    }
    if (pos < line.length) {
      parts.push(line.slice(pos));
    }
    return parts;
  };

  return (
    <div className="flex-1 p-8 overflow-hidden flex flex-col bg-zinc-50 dark:bg-[#050505]">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h2 className="text-2xl font-semibold text-zinc-800 dark:text-zinc-100 flex items-center gap-3">
            <FileText className="w-6 h-6 text-indigo-400" /> {t('logs.title')}
          </h2>
          {/* Connection Status Indicator */}
          <div className="flex items-center gap-2">
            <div
              className={`w-2 h-2 rounded-full ${
                connectionStatus === 'connected'
                  ? 'bg-green-500'
                  : connectionStatus === 'connecting'
                  ? 'bg-yellow-500 animate-pulse'
                  : connectionStatus === 'error'
                  ? 'bg-red-500'
                  : 'bg-zinc-500'
              }`}
            />
            <span className="text-xs text-zinc-500 dark:text-zinc-500">
              {connectionStatus === 'connected'
                ? '已连接'
                : connectionStatus === 'connecting'
                ? '连接中...'
                : connectionStatus === 'error'
                ? '连接失败'
                : '未连接'}
            </span>
          </div>
        </div>
        <div className="flex gap-2 items-center">
          {searchOpen && (
            <div className="flex items-center gap-2 bg-zinc-800 rounded-lg border border-zinc-700 px-2 py-1">
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="搜索日志..."
                className="bg-transparent text-sm text-zinc-200 placeholder-zinc-500 outline-none w-40"
              />
              <span className="text-xs text-zinc-500 min-w-[3rem] text-center">
                {matchPositions.length > 0 ? `${currentMatchIndex + 1}/${matchPositions.length}` : '0/0'}
              </span>
              <button
                onClick={prevMatch}
                disabled={matchPositions.length === 0}
                className="p-1 rounded hover:bg-zinc-700 text-zinc-400 disabled:opacity-30 transition-colors"
                title="上一个匹配 (Shift+Enter)"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
              <button
                onClick={nextMatch}
                disabled={matchPositions.length === 0}
                className="p-1 rounded hover:bg-zinc-700 text-zinc-400 disabled:opacity-30 transition-colors"
                title="下一个匹配 (Enter)"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
              <button
                onClick={() => { setSearchOpen(false); setSearchQuery(''); }}
                className="p-1 rounded hover:bg-zinc-700 text-zinc-400 transition-colors"
                title="关闭 (Esc)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {connectionStatus === 'error' && (
            <button
              onClick={reconnect}
              className="flex items-center gap-2 px-4 py-2 bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 rounded-lg border border-blue-500/20 transition-colors"
            >
              重新连接
            </button>
          )}
          <button
            onClick={clearLogs}
            className="flex items-center gap-2 px-4 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 rounded-lg border border-red-500/20 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            {t('logs.clearLogs')}
          </button>
        </div>
      </div>

      {/* Logs Content */}
      <div className="flex-1 min-h-0 bg-zinc-900 rounded-lg p-4 overflow-y-auto custom-scrollbar">
        {logs.length > 0 ? (
          <pre className="text-xs text-zinc-300 font-mono whitespace-pre-wrap break-words m-0 leading-5">
            {logs.map((line, lineIndex) => (
              <div
                key={lineIndex}
                ref={el => { matchRefs.current[lineIndex] = el; }}
              >
                {searchQuery ? renderHighlightedLine(line, lineIndex) : line}
              </div>
            ))}
          </pre>
        ) : (
          <div className="text-zinc-500 text-sm">
            {connectionStatus === 'connected' ? t('logs.monitoring') : '等待连接...'}
          </div>
        )}
        <div ref={logsEndRef} />
      </div>
    </div>
  );
}
