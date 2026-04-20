import React, { useState, useEffect, useRef } from 'react';
import { FileText, Trash2 } from 'lucide-react';
import { useT } from '@/context/LanguageContext';

export default function LogsView() {
  const t = useT();
  const [logs, setLogs] = useState<string[]>([]);
  const abortControllerRef = useRef<AbortController | null>(null);
  const logsEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    connectLogStream();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const connectLogStream = async () => {
    abortControllerRef.current = new AbortController();
    const url = '/api/logs/stream';

    try {
      const response = await fetch(url, {
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        console.error('[Logs] Failed to connect to log stream:', response.statusText);
        return;
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) {
        console.error('[Logs] Response body is not readable');
        return;
      }

      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();

        if (done) {
          console.log('[Logs] Stream ended');
          break;
        }

        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const message = line.trimEnd();
          if (message) {
            setLogs(prev => {
              const newLogs = [...prev, message];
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
      } else {
        console.error('[Logs] Stream error:', error);
      }
    }
  };

  const clearLogs = () => {
    if (window.confirm(t('logs.clearConfirm'))) {
      setLogs([]);
    }
  };

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  return (
    <div className="flex-1 p-8 overflow-hidden flex flex-col bg-zinc-50 dark:bg-[#050505]">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <h2 className="text-2xl font-semibold text-zinc-800 dark:text-zinc-100 flex items-center gap-3">
          <FileText className="w-6 h-6 text-indigo-400" /> {t('logs.title')}
        </h2>
        <button
          onClick={clearLogs}
          className="flex items-center gap-2 px-4 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 rounded-lg border border-red-500/20 transition-colors"
        >
          <Trash2 className="w-4 h-4" />
          {t('logs.clearLogs')}
        </button>
      </div>

      {/* Logs Content */}
      <div className="flex-1 min-h-0 bg-zinc-900 rounded-lg p-4 overflow-y-auto custom-scrollbar">
        <pre className="text-xs text-zinc-300 font-mono whitespace-pre-wrap break-words">
          {logs.length > 0 ? logs.join('\n') : t('logs.monitoring')}
        </pre>
        <div ref={logsEndRef} />
      </div>
    </div>
  );
}
