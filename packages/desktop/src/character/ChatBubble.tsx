import React, { useEffect, useRef, useMemo, useCallback } from 'react';

export interface ChatBubbleMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  isStreaming?: boolean;
}

interface ChatBubbleProps {
  messages: ChatBubbleMessage[];
  modelX: number;
  headY: number;
  feetY: number;
  onClose: () => void;
}

/** 过滤掉 <details>...</details> 推理内容 */
function filterReasoning(content: string): string {
  return content.replace(/<details>[\s\S]*?<\/details>/g, '').trim();
}

/**
 * 聊天气泡组件
 * 根据模型位置自动选择显示在头部上方或脚部下方
 */
const ChatBubble: React.FC<ChatBubbleProps> = ({ messages, modelX, headY, feetY, onClose }) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  // 过滤推理内容后的消息
  const displayMessages = useMemo(() =>
    messages.map(m => ({ ...m, content: filterReasoning(m.content) })).filter(m => m.content),
    [messages]
  );

  // 新消息自动滚动到底部
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [displayMessages]);

  // ESC 关闭气泡
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    }
  }, [onClose]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  if (displayMessages.length === 0) return null;

  // 根据模型在屏幕上的位置决定气泡显示方向
  const screenCenterY = window.innerHeight / 2;
  const modelCenterY = (headY + feetY) / 2;
  const placeAbove = modelCenterY > screenCenterY;

  // 气泡容器样式
  const bubbleW = 360;
  const containerStyle: React.CSSProperties = {
    position: 'fixed',
    left: `${modelX - bubbleW / 2}px`,
    width: `${bubbleW}px`,
    maxHeight: '300px',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'flex-end',
    pointerEvents: 'auto',
    zIndex: 9999,
    ...(placeAbove
      ? { bottom: `${window.innerHeight - headY + 8}px` }
      : { top: `${feetY + 8}px` }
    ),
  };

  return (
    <div style={containerStyle}>
      <div
        style={{
          position: 'relative',
          backgroundColor: 'rgba(24, 24, 27, 0.85)',
          backdropFilter: 'blur(8px)',
          borderRadius: '12px',
          border: '1px solid rgba(63, 63, 70, 0.4)',
          boxShadow: '0 4px 20px rgba(0, 0, 0, 0.4)',
        }}
      >
        {/* 关闭按钮 */}
        <button
          onClick={onClose}
          style={{
            position: 'absolute',
            top: '4px',
            right: '4px',
            width: '20px',
            height: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'none',
            border: 'none',
            borderRadius: '50%',
            color: '#71717a',
            fontSize: '14px',
            lineHeight: 1,
            cursor: 'pointer',
            padding: 0,
            zIndex: 1,
          }}
          onMouseEnter={(e) => { e.currentTarget.style.color = '#a1a1aa'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = '#71717a'; }}
        >
          ×
        </button>

        <div
          ref={scrollRef}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            overflowY: 'auto',
            padding: '8px',
            maxHeight: '300px',
          }}
        >
          {displayMessages.map((msg) => (
            <div
              key={msg.id}
              style={{
                display: 'flex',
                justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start',
              }}
            >
              <div
                style={{
                  maxWidth: '85%',
                  padding: '6px 10px',
                  borderRadius: msg.role === 'user'
                    ? '10px 10px 2px 10px'
                    : '10px 10px 10px 2px',
                  backgroundColor: msg.role === 'user'
                    ? 'rgba(99, 102, 241, 0.7)'
                    : 'rgba(63, 63, 70, 0.6)',
                  color: '#e4e4e7',
                  fontSize: '13px',
                  lineHeight: '1.5',
                  wordBreak: 'break-word',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {msg.content}
                {msg.isStreaming && (
                  <span style={{ opacity: 0.6 }}>▊</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default ChatBubble;
