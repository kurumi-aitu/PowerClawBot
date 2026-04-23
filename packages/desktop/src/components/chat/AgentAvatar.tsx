import React, { useState, useRef, useEffect } from 'react';
import { Bot } from 'lucide-react';
import type { Agent } from '@/services';

interface AgentAvatarProps {
  agentName: string;
  avatarSrc?: string;
  size?: 'small' | 'medium' | 'large';
  isGroup?: boolean;
  members?: string[];
  onSelectMember?: (memberName: string) => void;
  groupAgents?: Agent[];
}

export default function AgentAvatar({
  agentName,
  avatarSrc,
  size = 'medium',
  isGroup = false,
  members,
  onSelectMember,
  groupAgents,
}: AgentAvatarProps) {
  const [expanded, setExpanded] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const avatarRef = useRef<HTMLDivElement>(null);

  const sizeClasses = {
    small: 'w-8 h-8 text-xs',
    medium: 'w-10 h-10 text-sm',
    large: 'w-12 h-12 text-base',
  };

  const sizeClass = sizeClasses[size];

  // 智能体组使用双层边框样式 + 金色渐变背景
  // 普通智能体使用统一纯色背景，无 ring
  const groupClasses = isGroup
    ? 'ring-2 ring-amber-400 dark:ring-amber-500 ring-offset-2 ring-offset-white dark:ring-offset-zinc-900 bg-gradient-to-br from-amber-500 to-orange-500'
    : 'bg-slate-500 dark:bg-slate-600';

  const canExpand = isGroup && members && members.length > 0 && onSelectMember;

  // 点击外部关闭面板
  useEffect(() => {
    if (!expanded) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        panelRef.current &&
        !panelRef.current.contains(event.target as Node) &&
        avatarRef.current &&
        !avatarRef.current.contains(event.target as Node)
      ) {
        setExpanded(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [expanded]);

  const handleAvatarClick = (e: React.MouseEvent) => {
    if (canExpand) {
      e.stopPropagation();
      setExpanded(!expanded);
    }
  };

  const handleMemberClick = (memberName: string) => {
    onSelectMember?.(memberName);
    setExpanded(false);
  };

  // 获取成员的头像信息
  const getMemberInfo = (memberName: string) => {
    return groupAgents?.find((a) => a.name === memberName);
  };

  // 如果有头像图片，显示图片
  if (avatarSrc?.trim()) {
    return (
      <div className="relative inline-block">
        <div
          ref={avatarRef}
          onClick={handleAvatarClick}
          className={`${sizeClass} ${groupClasses} rounded-lg overflow-hidden flex-shrink-0 cursor-${canExpand ? 'pointer' : 'default'}`}
        >
          <img src={avatarSrc} alt={agentName} className="w-full h-full object-cover" />
        </div>
        {expanded && (
          <MemberPanel
            panelRef={panelRef}
            members={members!}
            groupAgents={groupAgents}
            getMemberInfo={getMemberInfo}
            onMemberClick={handleMemberClick}
          />
        )}
      </div>
    );
  }

  // 否则显示文字头像（取前2个字符）
  const avatarText = agentName?.slice(0, 2) || '?';

  return (
    <div className="relative inline-block">
      <div
        ref={avatarRef}
        onClick={handleAvatarClick}
        className={`${sizeClass} ${groupClasses} rounded-lg flex items-center justify-center text-white font-semibold flex-shrink-0 cursor-${canExpand ? 'pointer' : 'default'}`}
      >
        {avatarText}
      </div>
      {expanded && (
        <MemberPanel
          panelRef={panelRef}
          members={members!}
          groupAgents={groupAgents}
          getMemberInfo={getMemberInfo}
          onMemberClick={handleMemberClick}
        />
      )}
    </div>
  );
}

// 成员列表面板子组件
interface MemberPanelProps {
  panelRef: React.RefObject<HTMLDivElement | null>;
  members: string[];
  groupAgents?: Agent[];
  getMemberInfo: (name: string) => Agent | undefined;
  onMemberClick: (name: string) => void;
}

function MemberPanel({ panelRef, members, getMemberInfo, onMemberClick }: MemberPanelProps) {
  return (
    <div
      ref={panelRef}
      className="absolute left-full top-0 ml-2 z-50 min-w-[160px] bg-zinc-100 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg shadow-xl py-1.5"
    >
      <div className="px-2.5 py-1 text-[10px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
        成员
      </div>
      {members.map((memberName) => {
        const memberAgent = getMemberInfo(memberName);
        const memberAvatarText = memberName.slice(0, 2);
        return (
          <button
            key={memberName}
            onClick={() => onMemberClick(memberName)}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
          >
            {memberAgent?.avatar ? (
              <img
                src={memberAgent.avatar}
                alt={memberName}
                className="w-6 h-6 rounded bg-zinc-300 dark:bg-zinc-700 object-cover flex-shrink-0"
              />
            ) : (
              <div className="w-6 h-6 rounded bg-slate-500 dark:bg-slate-600 flex items-center justify-center text-white text-[10px] font-semibold flex-shrink-0">
                {memberAvatarText}
              </div>
            )}
            <span className="text-xs text-zinc-800 dark:text-zinc-200 truncate">{memberName}</span>
          </button>
        );
      })}
    </div>
  );
}
