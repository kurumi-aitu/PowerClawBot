import React from 'react';
import { Users } from 'lucide-react';
import type { Agent } from '@/services';
import type { AgentGroup } from '@xyxandwxx/common';
import AgentAvatar from './AgentAvatar';
import { RunAgentType } from '@xyxandwxx/common';

interface AgentTabsProps {
  agents: Agent[];
  currentAgent: string;
  onSelectAgent: (agentName: string) => void;
  groups?: AgentGroup[];
  onSelectMember?: (memberName: string) => void;
}

export default function AgentTabs({ agents, currentAgent, onSelectAgent, groups = [], onSelectMember }: AgentTabsProps) {
  const isGroupChat = currentAgent === 'group-chat';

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
      {agents.length > 0 && (
        <div className="h-8 w-px bg-zinc-300 dark:bg-zinc-700" />
      )}

      {/* 各个智能体 */}
      {agents.map((agent) => {
        const isActive = currentAgent === agent.name;
        const isGroup = agent.type === RunAgentType.Group;
        const group = isGroup ? groups.find((g) => g.name === agent.name) : undefined;

        return (
          <button
            key={agent.name}
            onClick={() => onSelectAgent(agent.name)}
            title={agent.name}
            className={`flex-shrink-0 transition-all ${
              isActive ? 'scale-110' : 'hover:scale-105'
            }`}
          >
            <div className={`${isActive ? 'ring-2 ring-indigo-500/50' : 'hover:ring-2 hover:ring-zinc-400 dark:hover:ring-zinc-600'} rounded-lg transition-all`}>
              {isGroup && group ? (
                <div onClick={(e) => e.stopPropagation()}>
                  <AgentAvatar
                    agentName={agent.name}
                    avatarSrc={agent.avatar}
                    size="medium"
                    isGroup={isGroup}
                    members={group.members}
                    onSelectMember={onSelectMember}
                    groupAgents={agents}
                  />
                </div>
              ) : (
                <AgentAvatar
                  agentName={agent.name}
                  avatarSrc={agent.avatar}
                  size="medium"
                  isGroup={isGroup}
                />
              )}
            </div>
          </button>
        );
      })}

      {/* 无智能体提示 */}
      {agents.length === 0 && (
        <div className="text-sm text-zinc-400 dark:text-zinc-600 italic">
          暂无智能体参与对话
        </div>
      )}
    </div>
  );
}
