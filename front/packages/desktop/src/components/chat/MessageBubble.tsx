import React, { useMemo, useState } from 'react';
import MarkdownIt from 'markdown-it';
import { MessageRole } from '@xyxandwxx/api-gateway/enums';
import type { HistoryMessage } from '@/services';
import { CheckCircle, XCircle, Loader2, HelpCircle, CheckCheck, File, Image, Video, Headphones, FolderArchive, AlertTriangle, Trash2 } from 'lucide-react';
import { useChat } from '@/context/ChatContext';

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
  const { deleteMessage } = useChat();
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // 判断是否是 agent-to-agent 消息
  const isAgentToAgent = message.role === MessageRole.AskAgent && message.fromAgent && message.agent;

  // 处理删除消息
  const handleDeleteClick = () => {
    setShowDeleteConfirm(true);
  };

  const confirmDelete = async () => {
    setIsDeleting(true);
    try {
      await deleteMessage(message.id, message.agent ?? '');
      setShowDeleteConfirm(false);
    } catch (error) {
      console.error('删除消息失败:', error);
      alert('删除消息失败，请重试');
    } finally {
      setIsDeleting(false);
    }
  };

  const cancelDelete = () => {
    setShowDeleteConfirm(false);
  };

  // 渲染 Markdown 内容
  const renderedContent = useMemo(() => {
    if (!message.content) return '';
    return md.render(message.content);
  }, [message.content]);

  // 格式化时间
  const formatTime = (timestamp: number) => {
    if (!timestamp) return '';
    const date = new Date(timestamp);

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');

    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  };

  // 根据消息类型决定样式
  const getBubbleClasses = () => {
    const baseClasses = 'rounded-2xl shadow-sm transition-shadow hover:shadow-md cursor-pointer';

    if (message.role === MessageRole.User) {
      // 用户消息：蓝色渐变，右下角切平
      return `${baseClasses} bg-gradient-to-br from-indigo-500 to-indigo-600 dark:from-indigo-600 dark:to-indigo-700 text-white rounded-br-sm`;
    } else if (message.role === MessageRole.UserAnswer) {
      // 用户回答消息：绿色渐变，右下角切平
      return `${baseClasses} bg-gradient-to-br from-emerald-500 to-emerald-600 dark:from-emerald-600 dark:to-emerald-700 text-white rounded-br-sm`;
    } else if (message.role === MessageRole.AskUser) {
      // 询问用户消息：黄色渐变，左下角切平
      return `${baseClasses} bg-gradient-to-br from-amber-100 to-amber-200 dark:from-amber-900/30 dark:to-amber-800/30 text-amber-900 dark:text-amber-200 border-2 border-amber-400 dark:border-amber-600 rounded-tl-sm`;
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
          <div className="flex items-center gap-1.5 font-semibold text-white/95">
            <CheckCheck className="w-3.5 h-3.5" />
            <span>用户回答 → {message.agent}</span>
          </div>
        ) : message.role === MessageRole.Error ? (
          <div className="flex items-center gap-1.5 font-semibold text-red-700 dark:text-red-300">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>错误</span>
          </div>
        ) : (
          <span className={`font-semibold ${
            message.role === MessageRole.User
              ? 'text-white/95'
              : 'text-indigo-600 dark:text-indigo-400'
          }`}>
            {senderName}
          </span>
        )}

        {/* 时间戳 */}
        <span className={`text-[11px] opacity-70 whitespace-nowrap ${
          message.role === MessageRole.User || message.role === MessageRole.UserAnswer ? 'text-white/85' : ''
        }`}>
          {formatTime(message.timestamp)}
        </span>
      </div>
    );
  };

  // 获取文件名（从路径中提取）
  const getFileName = (filePath: string): string => {
    const parts = filePath.split(/[\\/]/);
    return parts[parts.length - 1] || filePath;
  };

  // 获取文件扩展名
  const getFileExtension = (fileName: string): string => {
    const lastDot = fileName.lastIndexOf('.');
    if (lastDot === -1) return '';
    return fileName.substring(lastDot + 1).toLowerCase();
  };

  // 根据文件扩展名获取图标组件
  const getFileIcon = (filePath: string) => {
    const fileName = getFileName(filePath);
    const ext = getFileExtension(fileName);

    // 图片文件
    if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp', 'ico'].includes(ext)) {
      return Image;
    }
    // 视频文件
    if (['mp4', 'avi', 'mov', 'wmv', 'flv', 'mkv', 'webm'].includes(ext)) {
      return Video;
    }
    // 音频文件
    if (['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'wma'].includes(ext)) {
      return Headphones;
    }
    // 压缩文件
    if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2'].includes(ext)) {
      return FolderArchive;
    }
    // 默认文档图标
    return File;
  };

  // 根据文件类型获取颜色类名
  const getFileTypeColorClass = (filePath: string): string => {
    const fileName = getFileName(filePath);
    const ext = getFileExtension(fileName);

    if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp', 'ico'].includes(ext)) {
      return 'text-green-600';
    }
    if (['mp4', 'avi', 'mov', 'wmv', 'flv', 'mkv', 'webm'].includes(ext)) {
      return 'text-amber-600';
    }
    if (['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'wma'].includes(ext)) {
      return 'text-blue-600';
    }
    if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2'].includes(ext)) {
      return 'text-gray-600';
    }
    if (['pdf'].includes(ext)) {
      return 'text-red-600';
    }
    if (['doc', 'docx'].includes(ext)) {
      return 'text-blue-700';
    }
    if (['xls', 'xlsx'].includes(ext)) {
      return 'text-green-700';
    }
    if (['ppt', 'pptx'].includes(ext)) {
      return 'text-orange-700';
    }
    return 'text-gray-500';
  };

  // 渲染文件附件
  const renderDocuments = () => {
    const documents = (message as any).documents;
    if (message.role !== MessageRole.User || !documents || documents.length === 0) {
      return null;
    }

    return (
      <div className={`mt-3 pt-3 flex flex-col gap-2 ${
        'border-t border-white/20'
      }`}>
        {documents.map((doc: any, index: number) => {
          const filePath = typeof doc === 'string' ? doc : (doc.localPath || doc.fileName || doc.url || '');
          const IconComponent = getFileIcon(filePath);
          const colorClass = getFileTypeColorClass(filePath);

          return (
            <div
              key={index}
              className="flex items-center gap-2 px-3 py-2 bg-white/15 rounded-lg hover:bg-white/25 transition-colors"
            >
              <IconComponent className={`w-4 h-4 flex-shrink-0 ${colorClass}`} />
              <span className="text-xs text-white/95 truncate flex-1">
                {getFileName(filePath)}
              </span>
            </div>
          );
        })}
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
              <span className="ml-auto text-[10px] opacity-60">{formatTime(toolCall.timestamp!)}</span>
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
    <>
      <div className="relative max-w-[70%]">
        <div className={`p-3.5 ${getBubbleClasses()}`}>
          {/* 消息头部 */}
          {renderHeader()}

          {/* 消息内容 */}
          {(message.content || message.isStreaming) && (
            <div
              className={`prose prose-sm max-w-none ${
                message.role === MessageRole.User || message.role === MessageRole.UserAnswer
                  ? 'prose-invert [&_code]:bg-white/20 [&_pre]:bg-black/20 [&_pre_code]:bg-transparent'
                  : message.role === MessageRole.AskUser
                  ? 'prose-amber [&_code]:bg-amber-200/50 dark:[&_code]:bg-amber-900/30 [&_pre]:bg-amber-200/50 dark:[&_pre]:bg-amber-900/30 [&_pre_code]:bg-transparent dark:prose-invert'
                  : 'dark:prose-invert [&_code]:bg-black/10 dark:[&_code]:bg-white/10 [&_pre]:bg-zinc-200 [&_pre_code]:bg-transparent [&_pre_code]:text-zinc-900 dark:[&_pre]:bg-zinc-900 dark:[&_pre_code]:bg-transparent dark:[&_pre_code]:text-zinc-100'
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

          {/* 文件附件 */}
          {renderDocuments()}

          {/* 工具调用 */}
          {renderToolCalls()}
        </div>

        {/* 删除按钮 - 在气泡框底部外部显示，悬停整个消息行时显示 */}
        <button
          onClick={handleDeleteClick}
          className={`absolute -bottom-6 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-md hover:bg-zinc-200 dark:hover:bg-zinc-700 ${
            position === 'right' ? 'right-0' : 'left-0'
          }`}
          title="删除消息"
        >
          <Trash2 className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 hover:text-red-600 dark:hover:text-red-400 transition-colors" />
        </button>
      </div>

      {/* 删除确认对话框 */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/50 dark:bg-black/70 flex items-center justify-center z-50 backdrop-blur-sm">
          <div className="bg-white dark:bg-zinc-800 rounded-lg shadow-2xl p-6 max-w-sm mx-4 border border-zinc-200 dark:border-zinc-700">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center">
                <Trash2 className="w-5 h-5 text-red-600 dark:text-red-400" />
              </div>
              <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">删除消息</h3>
            </div>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mb-6">
              确定要删除这条消息吗？此操作无法撤销。
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={cancelDelete}
                disabled={isDeleting}
                className="px-4 py-2 text-sm rounded-lg bg-zinc-200 dark:bg-zinc-700 hover:bg-zinc-300 dark:hover:bg-zinc-600 text-zinc-700 dark:text-zinc-300 transition-colors disabled:opacity-50"
              >
                取消
              </button>
              <button
                onClick={confirmDelete}
                disabled={isDeleting}
                className="px-4 py-2 text-sm rounded-lg bg-red-600 hover:bg-red-700 text-white transition-colors disabled:opacity-50 flex items-center gap-2"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    删除中...
                  </>
                ) : (
                  '确认删除'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
