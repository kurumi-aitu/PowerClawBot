import React from 'react';
import { useT } from '@/context/LanguageContext';
import { MessageRole } from '@xyxandwxx/common/enums';
import type { HistoryMessage } from '@/services';
import { CheckCircle, XCircle, Clock, ChevronDown, ChevronUp } from 'lucide-react';

interface MessageBubbleProps {
  message: HistoryMessage;
  senderName?: string;
  showToolCalls?: boolean;
  position: 'left' | 'right';
}

export default function MessageBubble({ message, senderName, showToolCalls = true, position }: MessageBubbleProps) {
  const t = useT();
  const [toolCallsExpanded, setToolCallsExpanded] = React.useState(false);

  // 判断是否是 agent-to-agent 消息
  const isAgentToAgent = message.role === MessageRole.AskAgent && message.fromAgent && message.agent;

  // 渲染消息内容
  const renderContent = () => {
    if (message.role === MessageRole.AskAgent && isAgentToAgent) {
      // Agent 间消息：显示 fromAgent -> toAgent 格式
      return (
        <>
          <div className="text-xs opacity-70 mb-1">
            <span className="font-medium">{message.fromAgent}</span>
            {' → '}
            <span className="font-medium">{message.agent}</span>
          </div>
          <div className="whitespace-pre-wrap break-words">{message.content}</div>
        </>
      );
    }

    if (message.role === MessageRole.AskUser) {
      return (
        <>
          <div className="text-xs opacity-70 mb-1 font-medium">询问用户</div>
          <div className="whitespace-pre-wrap break-words">{message.content}</div>
        </>
      );
    }

    return <div className="whitespace-pre-wrap break-words">{message.content}</div>;
  };

  // 渲染工具调用
  const renderToolCalls = () => {
    if (!showToolCalls || !message.toolCalls || message.toolCalls.length === 0) {
      return null;
    }

    return (
      <div className="mt-3 pt-3 border-t border-zinc-300 dark:border-zinc-700">
        <button
          onClick={() => setToolCallsExpanded(!toolCallsExpanded)}
          className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors mb-2"
        >
          <span className="font-medium">工具调用 ({message.toolCalls.length})</span>
          {toolCallsExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>

        {toolCallsExpanded && (
          <div className="space-y-2">
            {message.toolCalls.map((toolCall, index) => (
              <div
                key={index}
                className="text-xs bg-zinc-100 dark:bg-zinc-900 rounded-lg p-2 space-y-1"
              >
                <div className="flex items-center gap-2">
                  {toolCall.status === 'success' && <CheckCircle className="w-3 h-3 text-green-500" />}
                  {toolCall.status === 'failed' && <XCircle className="w-3 h-3 text-red-500" />}
                  {toolCall.status === 'pending' && <Clock className="w-3 h-3 text-yellow-500 animate-pulse" />}
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">{toolCall.toolName}</span>
                </div>

                {toolCall.args && (
                  <div className="text-zinc-600 dark:text-zinc-400 pl-5">
                    <span className="opacity-70">参数: </span>
                    <code className="text-xs">{toolCall.args}</code>
                  </div>
                )}

                {toolCall.result && (
                  <div className="text-zinc-600 dark:text-zinc-400 pl-5">
                    <span className="opacity-70">结果: </span>
                    <span className="text-xs">{toolCall.result.slice(0, 100)}{toolCall.result.length > 100 ? '...' : ''}</span>
                  </div>
                )}

                {toolCall.error && (
                  <div className="text-red-600 dark:text-red-400 pl-5">
                    <span className="opacity-70">错误: </span>
                    <span className="text-xs">{toolCall.error}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  // 根据位置决定样式
  const bubbleClasses = position === 'right'
    ? 'bg-indigo-100 dark:bg-indigo-600/20 text-indigo-900 dark:text-indigo-100 border border-indigo-200 dark:border-indigo-500/20 rounded-br-sm'
    : 'bg-zinc-200 dark:bg-zinc-900/60 text-zinc-800 dark:text-zinc-300 border border-zinc-300 dark:border-zinc-800/50 rounded-tl-sm';

  return (
    <div className={`max-w-[80%] p-4 rounded-2xl text-sm leading-relaxed ${bubbleClasses}`}>
      {/* 发送者名称 */}
      {senderName && position === 'left' && (
        <div className="text-xs font-medium opacity-70 mb-2">{senderName}</div>
      )}

      {/* 消息内容 */}
      {renderContent()}

      {/* 流式消息指示器 */}
      {message.isStreaming && (
        <span className="inline-block w-2 h-4 ml-1 bg-current animate-pulse" />
      )}

      {/* 工具调用 */}
      {renderToolCalls()}

      {/* 错误消息 */}
      {message.role === MessageRole.Error && (
        <div className="mt-2 text-xs text-red-600 dark:text-red-400 opacity-90">
          ⚠️ 错误
        </div>
      )}
    </div>
  );
}
