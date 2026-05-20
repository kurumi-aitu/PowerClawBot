import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useT } from '@/context/LanguageContext';
import { getCurrentWindow } from '@/background/Window';
import type { DocumentInfo } from '@xyxandwxx/api-gateway';

interface FileAttachment extends Partial<DocumentInfo> {
  fileName: string;
  localPath: string;
  ext: string;
}

/** 根据文件后缀判断类型和颜色 */
function getFileColor(ext: string): { label: string; color: string; bg: string; border: string } {
  const e = ext.toLowerCase();
  const groups: Record<string, { label: string; color: string; bg: string; border: string; exts: string[] }> = [
    { label: '图片',   color: '#f472b6', bg: 'rgba(236,72,153,0.1)', border: 'rgba(236,72,153,0.2)', exts: ['jpg','jpeg','png','gif','webp','bmp','svg','ico','tiff'] },
    { label: 'Word',   color: '#60a5fa', bg: 'rgba(59,130,246,0.1)', border: 'rgba(59,130,246,0.2)', exts: ['doc','docx','rtf','odt'] },
    { label: 'PDF',    color: '#f87171', bg: 'rgba(239,68,68,0.1)',  border: 'rgba(239,68,68,0.2)',  exts: ['pdf'] },
    { label: '表格',   color: '#34d399', bg: 'rgba(16,185,129,0.1)', border: 'rgba(16,185,129,0.2)', exts: ['xls','xlsx','csv','ods'] },
    { label: '代码',   color: '#a78bfa', bg: 'rgba(139,92,246,0.1)', border: 'rgba(139,92,246,0.2)', exts: ['js','ts','jsx','tsx','py','java','cpp','c','go','rs','php','rb','swift','kt','cs','html','css','sql'] },
    { label: '压缩包', color: '#fbbf24', bg: 'rgba(245,158,11,0.1)', border: 'rgba(245,158,11,0.2)', exts: ['zip','rar','7z','tar','gz','bz2','xz'] },
    { label: '音频',   color: '#22d3ee', bg: 'rgba(6,182,212,0.1)',  border: 'rgba(6,182,212,0.2)',  exts: ['mp3','wav','flac','aac','ogg','wma','m4a'] },
    { label: '视频',   color: '#fb7185', bg: 'rgba(251,113,133,0.1)',border: 'rgba(251,113,133,0.2)',exts: ['mp4','avi','mkv','mov','wmv','flv','webm','m4v'] },
  ];
  for (const g of groups) {
    if (g.exts.includes(e)) return g;
  }
  return { label: '文本', color: '#a1a1aa', bg: 'rgba(161,161,170,0.1)', border: 'rgba(161,161,170,0.2)' };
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
      // 获取 agent 名称和主窗口 ID
      const [agentName, mainWindowId] = await Promise.all([
        win.request<string>('live2d/getAgentName', []),
        win.request<number>('window/getMainWindowId', []),
      ]);
      // 直接请求主窗口
      await win.requestToWindow(mainWindowId, 'chat/forwardInputMessage', [
        message,
        getAttachments(),
        agentName,
      ]);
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
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', padding: '0 4px', marginBottom: '8px' }}>
            {attachments.map((file, i) => {
              const meta = getFileColor(file.ext);
              return (
                <span
                  key={`${file.localPath}-${i}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '12px',
                    padding: '4px 10px',
                    borderRadius: '8px',
                    border: `1px solid ${meta.border}`,
                    backgroundColor: meta.bg,
                    color: meta.color,
                  }}
                  title={file.localPath}
                >
                  <span style={{ maxWidth: '120px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {file.fileName}
                  </span>
                  <button
                    onClick={() => removeAttachment(i)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'inherit',
                      cursor: 'pointer',
                      padding: 0,
                      marginLeft: '2px',
                      fontSize: '14px',
                      lineHeight: 1,
                    }}
                  >
                    ×
                  </button>
                </span>
              );
            })}
          </div>
        )}

        <div style={{
          position: 'relative',
          width: '100%',
          backgroundColor: 'rgba(24, 24, 27, 0.9)',
          border: '1px solid rgba(63, 63, 70, 0.5)',
          borderRadius: '16px',
          padding: '8px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
          backdropFilter: 'blur(12px)',
        }}>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '8px' }}>
            <button
              onClick={handleAttachFile}
              style={{
                padding: '8px',
                color: '#a1a1aa',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                flexShrink: 0,
                fontSize: '18px',
                lineHeight: 1,
              }}
              title={t('inputWindow.attachFile')}
            >
              📎
            </button>

            <textarea
              ref={textareaRef}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={t('inputWindow.placeholder')}
              disabled={sending}
              style={{
                flex: 1,
                backgroundColor: 'transparent',
                border: 'none',
                outline: 'none',
                resize: 'none',
                padding: '8px 0',
                color: '#e4e4e7',
                fontSize: '16px',
                lineHeight: '1.5',
                minHeight: '36px',
                maxHeight: '120px',
                overflowY: 'auto',
              }}
              rows={1}
            />

            <button
              onClick={handleSend}
              disabled={!hasContent || sending}
              style={{
                padding: '8px',
                borderRadius: '12px',
                flexShrink: 0,
                border: 'none',
                cursor: !hasContent || sending ? 'not-allowed' : 'pointer',
                backgroundColor: hasContent ? '#4f46e5' : 'rgba(63, 63, 70, 0.5)',
                color: hasContent ? '#fff' : '#71717a',
                opacity: !hasContent || sending ? 0.5 : 1,
                fontSize: '18px',
                lineHeight: 1,
                transition: 'all 0.3s',
              }}
              title={t('inputWindow.send')}
            >
              ➤
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
