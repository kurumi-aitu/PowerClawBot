import React, { useState, useRef, useEffect } from 'react';
import { X, Send, Loader2, Paperclip, FileText, Image, File, Table, Code, Package, Music, Video } from 'lucide-react';
import { useT } from '@/context/LanguageContext';
import { getCurrentWindow } from '@/background/Window';
import type { DocumentInfo } from '@xyxandwxx/api-gateway';

interface SendMessageDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSend: (message: string, documents: DocumentInfo[]) => Promise<void>;
  boardTitle: string;
}

interface FileAttachment {
  fileName: string;
  localPath: string;
  ext: string;
}

/** 根据文件后缀获取图标和颜色 */
function getFileMeta(ext: string) {
  const e = ext.toLowerCase();
  const map: Record<string, { icon: React.ElementType; color: string }> = {
    jpg: { icon: Image, color: 'text-pink-400' }, jpeg: { icon: Image, color: 'text-pink-400' },
    png: { icon: Image, color: 'text-pink-400' }, gif: { icon: Image, color: 'text-pink-400' },
    webp: { icon: Image, color: 'text-pink-400' }, svg: { icon: Image, color: 'text-pink-400' },
    doc: { icon: FileText, color: 'text-blue-400' }, docx: { icon: FileText, color: 'text-blue-400' },
    pdf: { icon: File, color: 'text-red-400' },
    xls: { icon: Table, color: 'text-emerald-400' }, xlsx: { icon: Table, color: 'text-emerald-400' },
    csv: { icon: Table, color: 'text-emerald-400' },
    zip: { icon: Package, color: 'text-amber-400' }, rar: { icon: Package, color: 'text-amber-400' },
    '7z': { icon: Package, color: 'text-amber-400' },
    mp3: { icon: Music, color: 'text-cyan-400' }, wav: { icon: Music, color: 'text-cyan-400' },
    mp4: { icon: Video, color: 'text-rose-400' }, avi: { icon: Video, color: 'text-rose-400' },
    js: { icon: Code, color: 'text-violet-400' }, ts: { icon: Code, color: 'text-violet-400' },
    py: { icon: Code, color: 'text-violet-400' }, json: { icon: Code, color: 'text-violet-400' },
  };
  return map[e] || { icon: FileText, color: 'text-zinc-400' };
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

export default function SendMessageDialog({ isOpen, onClose, onSend, boardTitle }: SendMessageDialogProps) {
  const t = useT();
  const [inputText, setInputText] = useState('');
  const [attachments, setAttachments] = useState<FileAttachment[]>([]);
  const [sending, setSending] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // 打开时自动聚焦
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => textareaRef.current?.focus(), 100);
    } else {
      setInputText('');
      setAttachments([]);
    }
  }, [isOpen]);

  // 自适应高度
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputText(e.target.value);
    const el = e.target;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 200) + 'px';
  };

  // 选择文件
  const handleAttachFile = async () => {
    try {
      const win = await getCurrentWindow();
      const filePaths = await win.request<string[]>('system/selectFile', []);
      if (filePaths && filePaths.length > 0) {
        const newAttachments = filePaths.map((filePath) => ({
          fileName: getFileName(filePath),
          localPath: filePath,
          ext: getFileExt(filePath)
        }));
        setAttachments(prev => [...prev, ...newAttachments]);
      }
    } catch (error) {
      console.error('[SendMessageDialog] Failed to select file:', error);
    }
  };

  // 移除附件
  const handleRemoveAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  // 发送
  const handleSend = async () => {
    if (!inputText.trim() && attachments.length === 0) return;
    setSending(true);
    try {
      const documents: DocumentInfo[] = attachments.map(a => ({
        fileName: a.fileName,
        localPath: a.localPath,
        url: ''
      }));
      await onSend(inputText.trim(), documents);
      setInputText('');
      setAttachments([]);
      onClose();
    } catch (error) {
      console.error('[SendMessageDialog] Failed to send:', error);
    } finally {
      setSending(false);
    }
  };

  // 键盘快捷键
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white dark:bg-zinc-900 rounded-lg shadow-xl w-[560px] max-h-[70vh] overflow-hidden flex flex-col border border-zinc-200 dark:border-zinc-800">
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            {t('issueBoards.sendMessageTo')} {boardTitle}
          </h2>
          <button
            onClick={onClose}
            className="text-zinc-500 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* 输入框 */}
          <textarea
            ref={textareaRef}
            value={inputText}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder={t('issueBoards.inputPlaceholder')}
            rows={4}
            className="w-full px-4 py-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-100 text-sm placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors resize-none overflow-hidden"
            style={{ minHeight: '100px', maxHeight: '200px' }}
          />

          {/* 附件列表 */}
          {attachments.length > 0 && (
            <div className="space-y-2">
              {attachments.map((att, idx) => {
                const meta = getFileMeta(att.ext);
                const Icon = meta.icon;
                return (
                  <div
                    key={idx}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
                  >
                    <Icon className={`w-4 h-4 flex-shrink-0 ${meta.color}`} />
                    <span className="flex-1 text-sm text-zinc-700 dark:text-zinc-300 truncate">
                      {att.fileName}
                    </span>
                    <button
                      onClick={() => handleRemoveAttachment(idx)}
                      className="p-0.5 rounded text-zinc-400 hover:text-red-400 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <button
            onClick={handleAttachFile}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <Paperclip className="w-4 h-4" />
            {t('issueBoards.attachFile')}
          </button>
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              {t('common.cancel')}
            </button>
            <button
              onClick={handleSend}
              disabled={(!inputText.trim() && attachments.length === 0) || sending}
              className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm transition-colors disabled:opacity-50"
            >
              {sending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              {t('chat.send')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
