import React, { useState, useEffect, useRef } from 'react';
import { FileText, Trash2 } from 'lucide-react';
import { useT } from '@/context/LanguageContext';

export default function LogsView() {
  const t = useT();
  const [logs, setLogs] = useState<string[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'disconnected' | 'error'>('connecting');
  const abortControllerRef = useRef<AbortController | null>(null);
  const logsEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    connectLogStream();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  /**
   * 连接到日志流
   * 使用 fetch + ReadableStream 替代 EventSource
   */
  const connectLogStream = async () => {
    abortControllerRef.current = new AbortController();

    // 获取 API 基础路径 - 移除末尾的 /api 因为我们要构建完整路径
    const baseURL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';
    // 确保路径正确 - 如果 baseURL 已经包含 /api，就直接用，否则添加
    const apiBase = baseURL.endsWith('/api') ? baseURL.replace(/\/api$/, '') : baseURL;
    const url = `${apiBase}/api/logs/stream`;

    console.log('[Logs] Connecting to:', url);
    setConnectionStatus('connecting');

    try {
      const response = await fetch(url, {
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        console.error('[Logs] Failed to connect to log stream:', response.statusText);
        setConnectionStatus('error');
        setLogs(prev => [...prev, `[错误] 连接日志流失败: ${response.statusText}`]);
        return;
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) {
        console.error('[Logs] Response body is not readable');
        setConnectionStatus('error');
        setLogs(prev => [...prev, '[错误] 无法读取响应体']);
        return;
      }

      console.log('[Logs] Connected successfully');
      setConnectionStatus('connected');

      // 读取 stream 数据
      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();

        if (done) {
          console.log('[Logs] Stream ended');
          setConnectionStatus('disconnected');
          break;
        }

        // 解码数据块
        buffer += decoder.decode(value, { stream: true });

        // 按行处理
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // 保留不完整的行

        for (const line of lines) {
          const message = line.trimEnd();
          if (message) {
            setLogs(prev => {
              const newLogs = [...prev, message];
              // 限制日志数量，避免内存溢出
              if (newLogs.length > 1000) {
                newLogs.shift();
              }
              return newLogs;
            });
          }
        }
      }
    } catch (error: any) {
      if (error.name === 'AbortError') {
        console.log('[Logs] Stream aborted');
        setConnectionStatus('disconnected');
      } else {
        console.error('[Logs] Stream error:', error);
        setConnectionStatus('error');
        setLogs(prev => [...prev, `[错误] ${error.message}`]);
      }
    }
  };

  const clearLogs = () => {
    setLogs([]);
  };

  const reconnect = () => {
    abortControllerRef.current?.abort();
    setLogs([]);
    connectLogStream();
  };

  // 自动滚动到底部
  useEffect(() => {
    if (logs.length > 0) {
      logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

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
        <div className="flex gap-2">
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
          <pre className="text-xs text-zinc-300 font-mono whitespace-pre-wrap break-words m-0">
            {logs.join('\n')}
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
