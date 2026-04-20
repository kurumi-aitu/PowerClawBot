import React, { useMemo } from 'react';
import MarkdownIt from 'markdown-it';
import { MessageRole } from '@xyxandwxx/common/enums';
import type { HistoryMessage } from '@/services';
import { CheckCircle, XCircle, Loader2, HelpCircle, CheckCheck } from 'lucide-react';

const md = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true,
});

interface MessageBubbleProps {
  message: HistoryMessage;
  senderName?: string;
  showToolCalls?: boolean;
  position: 'left' | 'right';
}

export default function MessageBubble({ message, senderName, showToolCalls = true, position }: MessageBubbleProps) {
  // 判断是否是 agent-to-agent 消息
  const isAgentToAgent = message.role === MessageRole.AskAgent && message.fromAgent && message.agent;

  // 渲染 Markdown 内容
  const renderedContent = useMemo(() => {
    if (!message.content) return '';
    return md.render(message.content);
  }, [message.content]);

  // 格式化时间
  const formatTime = (timestamp: number) => {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    return date.toLocaleTimeString();
  };

  // 根据消息类型决定样式
  const getBubbleClasses = () => {
    const baseClasses = 'rounded-2xl shadow-sm transition-shadow hover:shadow-md cursor-pointer';

    if (message.role === MessageRole.User) {
      // 用户消息：蓝色渐变
      return `${baseClasses} bg-gradient-to-br from-indigo-500 to-indigo-600 dark:from-indigo-600 dark:to-indigo-700 text-white rounded-br-sm`;
    } else if (message.role === MessageRole.AskUser) {
      // 询问用户消息：黄色渐变
      return `${baseClasses} bg-gradient-to-br from-amber-100 to-amber-200 dark:from-amber-900/30 dark:to-amber-800/30 text-amber-900 dark:text-amber-200 border-2 border-amber-400 dark:border-amber-600`;
    } else if (message.role === MessageRole.UserAnswer) {
      // 用户回答消息：绿色渐变，增强对比度
      return `${baseClasses} bg-gradient-to-br from-emerald-100 to-emerald-200 dark:from-emerald-900/30 dark:to-emerald-800/30 text-emerald-900 dark:text-emerald-200 border-2 border-emerald-500 dark:border-emerald-600`;
    } else if (message.role === MessageRole.Error) {
      // 错误消息：红色
      return `${baseClasses} bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 border border-red-300 dark:border-red-700 rounded-tl-sm`;
    } else {
      // 助手消息：灰色
      return `${baseClasses} bg-zinc-100 dark:bg-zinc-800/60 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700/50 rounded-tl-sm`;
    }
  };

  // 渲染消息头部
  const renderHeader = () => {
    return (
      <div className="flex items-center justify-between gap-3 mb-2 text-xs">
        {/* 发送者名称 */}
        {isAgentToAgent ? (
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gradient-to-r from-purple-500 to-purple-600 text-white font-semibold text-xs shadow-sm">
              🤖 {message.fromAgent}
            </span>
            <span className="font-bold text-indigo-500 dark:text-indigo-400">→</span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gradient-to-r from-pink-500 to-pink-600 text-white font-semibold text-xs shadow-sm">
              🤖 {message.agent}
            </span>
          </div>
        ) : message.role === MessageRole.AskUser ? (
          <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
            <HelpCircle className="w-3.5 h-3.5" />
            <span>{senderName}</span>
          </div>
        ) : message.role === MessageRole.UserAnswer ? (
          <div className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
            <CheckCheck className="w-3.5 h-3.5" />
            <span>用户回答 → {message.agent}</span>
          </div>
        ) : (
          <span className={`font-semibold ${
            message.role === MessageRole.User
              ? 'text-white/95'
              : message.role === MessageRole.Error
              ? 'text-red-700 dark:text-red-300'
              : 'text-indigo-600 dark:text-indigo-400'
          }`}>
            {senderName}
          </span>
        )}

        {/* 时间戳 */}
        <span className={`text-[11px] opacity-70 whitespace-nowrap ${
          message.role === MessageRole.User ? 'text-white/85' : ''
        }`}>
          {formatTime(message.timestamp)}
        </span>
      </div>
    );
  };

  // 渲染工具调用
  const renderToolCalls = () => {
    if (!showToolCalls || !message.toolCalls || message.toolCalls.length === 0) {
      return null;
    }

    return (
      <div className={`mt-3 pt-3 space-y-2 ${
        message.role === MessageRole.User
          ? 'border-t border-white/20'
          : 'border-t border-zinc-300 dark:border-zinc-700'
      }`}>
        {message.toolCalls.map((toolCall, index) => (
          <details
            key={index}
            className={`text-xs rounded-lg p-2 ${
              message.role === MessageRole.User
                ? 'bg-white/15'
                : 'bg-black/5 dark:bg-white/5'
            }`}
          >
            <summary className="cursor-pointer select-none flex items-center gap-2 font-medium hover:opacity-80">
              {toolCall.status === 'pending' && <Loader2 className="w-3.5 h-3.5 animate-spin text-yellow-500" />}
              {toolCall.status === 'success' && <CheckCircle className="w-3.5 h-3.5 text-green-500" />}
              {toolCall.status === 'failed' && <XCircle className="w-3.5 h-3.5 text-red-500" />}
              <span>工具调用: {toolCall.toolName}</span>
              <span className="ml-auto text-[10px] opacity-60">{formatTime(toolCall.timestamp)}</span>
            </summary>

            <div className="mt-2 pt-2 border-t border-current/10 space-y-2">
              {toolCall.args && (
                <div>
                  <div className="font-semibold opacity-80 mb-1">参数:</div>
                  <pre className={`text-[10px] p-2 rounded overflow-x-auto ${
                    message.role === MessageRole.User
                      ? 'bg-white/10'
                      : 'bg-black/5 dark:bg-white/5'
                  }`}>
                    {toolCall.args}
                  </pre>
                </div>
              )}

              {toolCall.status === 'success' && toolCall.result && (
                <div>
                  <div className="font-semibold opacity-80 mb-1">结果:</div>
                  <pre className={`text-[10px] p-2 rounded overflow-x-auto ${
                    message.role === MessageRole.User
                      ? 'bg-white/10'
                      : 'bg-black/5 dark:bg-white/5'
                  }`}>
                    {toolCall.result}
                  </pre>
                </div>
              )}

              {toolCall.status === 'failed' && toolCall.error && (
                <div>
                  <div className="font-semibold text-red-600 dark:text-red-400 mb-1">错误:</div>
                  <pre className="text-[10px] p-2 rounded bg-red-100 dark:bg-red-900/20 text-red-700 dark:text-red-300 overflow-x-auto">
                    {toolCall.error}
                  </pre>
                </div>
              )}

              {toolCall.status === 'pending' && (
                <div className="text-[11px] opacity-70">执行中...</div>
              )}
            </div>
          </details>
        ))}
      </div>
    );
  };

  return (
    <div className={`max-w-[70%] p-3.5 ${getBubbleClasses()}`}>
      {/* 消息头部 */}
      {renderHeader()}

      {/* 消息内容 */}
      {message.content && (
        <div
          className={`prose prose-sm max-w-none ${
            message.role === MessageRole.User
              ? 'prose-invert [&_code]:bg-white/20 [&_pre]:bg-black/20'
              : message.role === MessageRole.UserAnswer
              ? 'prose-emerald [&_code]:bg-emerald-200/50 dark:[&_code]:bg-emerald-900/30 [&_pre]:bg-emerald-200/50 dark:[&_pre]:bg-emerald-900/30 dark:prose-invert'
              : message.role === MessageRole.AskUser
              ? 'prose-amber [&_code]:bg-amber-200/50 dark:[&_code]:bg-amber-900/30 [&_pre]:bg-amber-200/50 dark:[&_pre]:bg-amber-900/30 dark:prose-invert'
              : 'dark:prose-invert [&_code]:bg-black/10 dark:[&_code]:bg-white/10 [&_pre]:bg-zinc-200 dark:[&_pre]:bg-zinc-900'
          }`}
          dangerouslySetInnerHTML={{ __html: renderedContent }}
        />
      )}

      {/* 流式消息指示器 */}
      {message.isStreaming && (
        <div className="flex gap-1 mt-2">
          <span className="w-1.5 h-1.5 rounded-full bg-current animate-bounce" style={{ animationDelay: '0ms' }} />
          <span className="w-1.5 h-1.5 rounded-full bg-current animate-bounce" style={{ animationDelay: '150ms' }} />
          <span className="w-1.5 h-1.5 rounded-full bg-current animate-bounce" style={{ animationDelay: '300ms' }} />
        </div>
      )}

      {/* 工具调用 */}
      {renderToolCalls()}
    </div>
  );
}
