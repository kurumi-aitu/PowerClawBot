import React, { useState, useMemo } from 'react';
import { Users } from 'lucide-react';
import type { Agent } from '@/services';
import type { AgentGroup } from '@xyxandwxx/common';
import AgentAvatar from './AgentAvatar';

interface AgentTabsProps {
  agents: Agent[];
  currentAgent: string;
  onSelectAgent: (agentName: string) => void;
  groups?: AgentGroup[];
}

export default function AgentTabs({ agents, currentAgent, onSelectAgent, groups = [] }: AgentTabsProps) {
  const isGroupChat = currentAgent === 'group-chat';

  // 哪些组处于展开状态
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());

  // 计算独立智能体和活跃组
  const { standaloneAgents, activeGroups } = useMemo(() => {
    const allGroupMembers = new Set<string>();
    const allGroupNames = new Set<string>();

    for (const g of groups) {
      allGroupNames.add(g.name);
      for (const m of g.members) {
        allGroupMembers.add(m);
      }
    }

    // 独立智能体：既不是组名也不是组成员
    const standalone = agents.filter(
      (a) => !allGroupNames.has(a.name) && !allGroupMembers.has(a.name)
    );

    // 活跃组：agents 中存在该组的成员，或该组本身在 agents 中
    const active = groups.filter((g) => {
      const hasMember = g.members.some((m) => agents.find((a) => a.name === m));
      const groupInAgents = agents.find((a) => a.name === g.name);
      return hasMember || groupInAgents;
    });

    return { standaloneAgents: standalone, activeGroups: active };
  }, [agents, groups]);

  const toggleGroup = (groupName: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupName)) {
        next.delete(groupName);
      } else {
        next.add(groupName);
      }
      return next;
    });
  };

  return (
    <div className="flex items-center justify-center gap-3 px-6 py-3 overflow-x-auto custom-scrollbar bg-transparent">
      {/* 所有（群聊）选项 */}
      <button
        onClick={() => onSelectAgent('group-chat')}
        title="所有"
        className="flex-shrink-0 transition-all"
      >
        <div
          className={`w-10 h-10 rounded-lg flex items-center justify-center transition-all ${
            isGroupChat
              ? 'bg-indigo-500 dark:bg-indigo-600 ring-2 ring-indigo-500/50 scale-110'
              : 'bg-zinc-300 dark:bg-zinc-700 hover:ring-2 hover:ring-zinc-400 dark:hover:ring-zinc-600 hover:scale-105'
          }`}
        >
          <Users className="w-5 h-5 text-white" />
        </div>
      </button>

      {/* 分隔线 */}
      {(standaloneAgents.length > 0 || activeGroups.length > 0) && (
        <div className="h-8 w-px bg-zinc-300 dark:bg-zinc-700" />
      )}

      {/* 独立智能体 */}
      {standaloneAgents.map((agent) => {
        const isActive = currentAgent === agent.name;
        return (
          <button
            key={agent.name}
            onClick={() => onSelectAgent(agent.name)}
            title={agent.name}
            className={`flex-shrink-0 transition-all ${isActive ? 'scale-110' : 'hover:scale-105'}`}
          >
            <div
              className={`${
                isActive ? 'ring-2 ring-indigo-500/50' : 'hover:ring-2 hover:ring-zinc-400 dark:hover:ring-zinc-600'
              } rounded-lg transition-all`}
            >
              <AgentAvatar agentName={agent.name} avatarSrc={agent.avatar} size="medium" />
            </div>
          </button>
        );
      })}

      {/* 智能体组 */}
      {activeGroups.map((group) => {
        const isExpanded = expandedGroups.has(group.name);
        const isGroupActive = currentAgent === group.name;

        return (
          <div
            key={group.name}
            className={`inline-flex items-center gap-1.5 rounded-xl transition-all ${
              isExpanded
                ? 'px-1.5 py-1 bg-amber-500/10 border border-amber-500/30'
                : ''
            }`}
          >
            {/* 组头像 — 收起/展开由点击自身切换 */}
            <button
              onClick={() => toggleGroup(group.name)}
              title={group.name}
              className={`flex-shrink-0 transition-all ${
                isGroupActive && !isExpanded ? 'scale-110' : 'hover:scale-105'
              }`}
            >
              <div
                className={`${
                  isGroupActive && !isExpanded
                    ? 'ring-2 ring-amber-500/50'
                    : 'hover:ring-2 hover:ring-amber-400 dark:hover:ring-amber-500'
                } rounded-lg transition-all`}
              >
                <AgentAvatar agentName={group.name} size="medium" isGroup />
              </div>
            </button>

            {/* 展开后的成员 */}
            {isExpanded &&
              group.members.map((memberName) => {
                const memberAgent = agents.find((a) => a.name === memberName);
                const isMemberActive = currentAgent === memberName;
                return (
                  <button
                    key={memberName}
                    onClick={() => onSelectAgent(memberName)}
                    title={memberName}
                    className={`flex-shrink-0 transition-all ${
                      isMemberActive ? 'scale-110' : 'hover:scale-105'
                    }`}
                  >
                    <div
                      className={`${
                        isMemberActive
                          ? 'ring-2 ring-indigo-500/50'
                          : 'hover:ring-2 hover:ring-zinc-400 dark:hover:ring-zinc-600'
                      } rounded-lg transition-all`}
                    >
                      <AgentAvatar
                        agentName={memberName}
                        avatarSrc={memberAgent?.avatar}
                        size="medium"
                      />
                    </div>
                  </button>
                );
              })}
          </div>
        );
      })}

      {/* 无智能体提示 */}
      {standaloneAgents.length === 0 && activeGroups.length === 0 && (
        <div className="text-sm text-zinc-400 dark:text-zinc-600 italic">
          暂无智能体参与对话
        </div>
      )}
    </div>
  );
}
