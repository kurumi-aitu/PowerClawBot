import React from 'react';

interface AgentAvatarProps {
  agentName: string;
  avatarSrc?: string;
  size?: 'small' | 'medium' | 'large';
  isGroup?: boolean;
}

export default function AgentAvatar({ agentName, avatarSrc, size = 'medium', isGroup = false }: AgentAvatarProps) {
  const sizeClasses = {
    small: 'w-8 h-8 text-xs',
    medium: 'w-10 h-10 text-sm',
    large: 'w-12 h-12 text-base',
  };

  const sizeClass = sizeClasses[size];

  // 智能体组：金色渐变背景 + amber ring
  // 普通智能体：统一纯色背景，无 ring
  const groupClasses = isGroup
    ? 'ring-2 ring-amber-400 dark:ring-amber-500 ring-offset-2 ring-offset-white dark:ring-offset-zinc-900 bg-gradient-to-br from-amber-500 to-orange-500'
    : 'bg-slate-500 dark:bg-slate-600';

  // 如果有头像图片，显示图片
  if (avatarSrc?.trim()) {
    return (
      <div className={`${sizeClass} ${groupClasses} rounded-lg overflow-hidden bg-zinc-200 dark:bg-zinc-800 flex-shrink-0`}>
        <img src={avatarSrc} alt={agentName} className="w-full h-full object-cover" />
      </div>
    );
  }

  // 否则显示文字头像（取前2个字符）
  const avatarText = agentName?.slice(0, 2) || '?';

  return (
    <div
      className={`${sizeClass} ${groupClasses} rounded-lg flex items-center justify-center text-white font-semibold flex-shrink-0`}
    >
      {avatarText}
    </div>
  );
}
