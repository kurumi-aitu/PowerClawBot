import React from 'react';
import { Bot } from 'lucide-react';

interface AgentAvatarProps {
  agentName: string;
  avatarSrc?: string;
  size?: 'small' | 'medium' | 'large';
}

export default function AgentAvatar({ agentName, avatarSrc, size = 'medium' }: AgentAvatarProps) {
  const sizeClasses = {
    small: 'w-8 h-8 text-xs',
    medium: 'w-10 h-10 text-sm',
    large: 'w-12 h-12 text-base',
  };

  const sizeClass = sizeClasses[size];

  // 如果有头像图片，显示图片
  if (avatarSrc?.trim()) {
    return (
      <div className={`${sizeClass} rounded-lg overflow-hidden bg-zinc-200 dark:bg-zinc-800 flex-shrink-0`}>
        <img src={avatarSrc} alt={agentName} className="w-full h-full object-cover" />
      </div>
    );
  }

  // 否则显示文字头像（取前2个字符）
  const avatarText = agentName?.slice(0, 2) || '?';

  return (
    <div
      className={`${sizeClass} rounded-lg bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center text-white font-semibold flex-shrink-0`}
    >
      {avatarText}
    </div>
  );
}
