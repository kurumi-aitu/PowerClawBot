import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Paperclip, Send, X, FileText, Image, File, Table, Code, Package, Music, Video } from 'lucide-react';
import { useT } from '@/context/LanguageContext';
import { getCurrentWindow } from '@/background/Window';
import type { DocumentInfo } from '@xyxandwxx/common';

interface FileAttachment extends Partial<DocumentInfo> {
  fileName: string;
  localPath: string;
  ext: string;
}

/** 根据文件后缀判断类型、图标、颜色 */
function getFileMeta(ext: string) {
  const e = ext.toLowerCase();
  const map: Record<string, { label: string; icon: React.ElementType; color: string; bg: string; border: string }> = {
    img:    { label: '图片',   icon: Image,    color: 'text-pink-400',    bg: 'bg-pink-500/10',    border: 'border-pink-500/20' },
    doc:    { label: 'Word',   icon: FileText, color: 'text-blue-400',    bg: 'bg-blue-500/10',    border: 'border-blue-500/20' },
    pdf:    { label: 'PDF',    icon: File,     color: 'text-red-400',     bg: 'bg-red-500/10',     border: 'border-red-500/20' },
    sheet:  { label: '表格',   icon: Table,    color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20' },
    code:   { label: '代码',   icon: Code,     color: 'text-violet-400',  bg: 'bg-violet-500/10',  border: 'border-violet-500/20' },
    text:   { label: '文本',   icon: FileText, color: 'text-zinc-400',    bg: 'bg-zinc-500/10',    border: 'border-zinc-500/20' },
    zip:    { label: '压缩包', icon: Package,  color: 'text-amber-400',   bg: 'bg-amber-500/10',   border: 'border-amber-500/20' },
    audio:  { label: '音频',   icon: Music,    color: 'text-cyan-400',    bg: 'bg-cyan-500/10',    border: 'border-cyan-500/20' },
    video:  { label: '视频',   icon: Video,    color: 'text-rose-400',    bg: 'bg-rose-500/10',    border: 'border-rose-500/20' },
  };

  const groups: Record<string, string[]> = {
    img:   ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'ico', 'tiff'],
    doc:   ['doc', 'docx', 'rtf', 'odt'],
    pdf:   ['pdf'],
    sheet: ['xls', 'xlsx', 'csv', 'ods'],
    code:  ['js', 'ts', 'jsx', 'tsx', 'py', 'java', 'cpp', 'c', 'go', 'rs', 'php', 'rb', 'swift', 'kt', 'cs', 'html', 'css', 'sql'],
    text:  ['txt', 'md', 'json', 'xml', 'yaml', 'yml', 'log', 'ini', 'conf', 'toml'],
    zip:   ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'],
    audio: ['mp3', 'wav', 'flac', 'aac', 'ogg', 'wma', 'm4a'],
    video: ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm', 'm4v'],
  };

  for (const [key, exts] of Object.entries(groups)) {
    if (exts.includes(e)) return map[key];
  }
  return map.text;
}

/** 从完整路径提取文件名 */
function getFileName(path: string): string {
  const sep = path.includes('/') ? '/' : '\\';
  return path.split(sep).pop() || path;
}

/** 从完整路径提取后缀 */
function getFileExt(path: string): string {
  const name = getFileName(path);
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1) : '';
}

interface InputDialogProps {
  visible: boolean;
  onClose: () => void;
}

/**
 * 内嵌输入对话框组件
 * 在 Live2D 窗口内浮动显示，用于快速发送消息
 */
export default function InputDialog({ visible, onClose }: InputDialogProps) {
  const [inputText, setInputText] = useState('');
  const [attachments, setAttachments] = useState<FileAttachment[]>([]);
  const [sending, setSending] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const t = useT();

  const hasContent = inputText.trim() || attachments.length > 0;

  // 显示时自动聚焦
  useEffect(() => {
    if (visible) {
      setTimeout(() => textareaRef.current?.focus(), 100);
    }
  }, [visible]);

  // 自适应高度
  const adjustTextareaHeight = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    const newHeight = Math.min(textarea.scrollHeight, 120);
    textarea.style.height = `${newHeight}px`;
  }, []);

  useEffect(() => {
    adjustTextareaHeight();
  }, [inputText, adjustTextareaHeight]);

  // 选择文件附件
  const handleAttachFile = async () => {
    try {
      const win = await getCurrentWindow();
      const filePaths = await win.request<string[]>('system/selectFile', []);
      if (filePaths && filePaths.length > 0) {
        const newAttachments = filePaths.map((filePath) => {
          const name = getFileName(filePath);
          const ext = getFileExt(filePath);
          return { fileName: name, localPath: filePath, ext };
        });
        setAttachments((prev) => [...prev, ...newAttachments]);
      }
    } catch (error) {
      console.error('[InputDialog] 选择文件失败:', error);
    }
  };

  // 移除附件
  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  // 获取附件 DocumentInfo 列表
  const getAttachments = (): DocumentInfo[] => {
    return attachments.map((a) => ({
      fileName: a.fileName,
      localPath: a.localPath,
      url: '',
    }));
  };

  // 发送消息
  const handleSend = async () => {
    const message = inputText.trim();
    if (!message && attachments.length === 0) return;
    if (sending) return;

    setSending(true);
    try {
      const win = await getCurrentWindow();
      await win.request('live2d/sendInputMessage', [message, getAttachments()]);
      // 发送成功后清空并关闭
      setInputText('');
      setAttachments([]);
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
      onClose();
    } catch (err) {
      console.error('[InputDialog] 发送消息失败:', err);
    } finally {
      setSending(false);
    }
  };

  // 键盘事件
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  if (!visible) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10000,
        pointerEvents: 'auto',
      }}
      onClick={(e) => {
        // 点击遮罩关闭
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* 输入框容器 */}
      <div
        style={{
          width: '500px',
          maxWidth: '90vw',
          pointerEvents: 'auto',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 附件文件 Tags */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-1.5 px-1 mb-2">
            {attachments.map((file, i) => {
              const meta = getFileMeta(file.ext);
              const Icon = meta.icon;
              return (
                <span
                  key={`${file.localPath}-${i}`}
                  className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg border ${meta.bg} ${meta.color} ${meta.border}`}
                  title={file.localPath}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="max-w-[120px] truncate">{file.fileName}</span>
                  <button
                    onClick={() => removeAttachment(i)}
                    className="hover:text-white transition-colors ml-0.5"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              );
            })}
          </div>
        )}

        <div className="relative w-full bg-zinc-900/90 border border-zinc-700/50 rounded-2xl p-2 focus-within:border-indigo-500/50 focus-within:ring-1 focus-within:ring-indigo-500/20 transition-all shadow-2xl shadow-black/50 backdrop-blur-md">
          <div className="flex items-end gap-2">
            <button
              onClick={handleAttachFile}
              className="p-2 text-zinc-400 hover:text-zinc-200 transition-colors shrink-0"
              title={t('inputWindow.attachFile')}
            >
              <Paperclip className="w-5 h-5" />
            </button>

            <textarea
              ref={textareaRef}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={t('inputWindow.placeholder')}
              disabled={sending}
              className="flex-1 bg-transparent border-none focus:outline-none resize-none custom-scrollbar py-2 text-zinc-200 placeholder-zinc-500 overflow-y-auto text-base"
              style={{ minHeight: 36, maxHeight: 120 }}
              rows={1}
            />

            <button
              onClick={handleSend}
              disabled={!hasContent || sending}
              className={`p-2 rounded-xl shrink-0 transition-all duration-300 ${
                hasContent
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-900/50 scale-100 hover:bg-indigo-700'
                  : 'bg-zinc-700/50 text-zinc-500 scale-95'
              } disabled:opacity-50 disabled:cursor-not-allowed`}
              title={t('inputWindow.send')}
            >
              <Send className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
