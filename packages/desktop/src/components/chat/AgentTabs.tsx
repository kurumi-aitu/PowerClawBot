import React from 'react';
import { Users } from 'lucide-react';
import type { Agent } from '@/services';
import AgentAvatar from './AgentAvatar';

interface AgentTabsProps {
  agents: Agent[];
  currentAgent: string;
  onSelectAgent: (agentName: string) => void;
}

export default function AgentTabs({ agents, currentAgent, onSelectAgent }: AgentTabsProps) {
  const isGroupChat = currentAgent === 'group-chat';

  return (
    <div className="flex items-center justify-center gap-3 px-6 py-3 border-b border-zinc-200 dark:border-zinc-800 overflow-x-auto custom-scrollbar bg-transparent">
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
        const avatarText = agent.name?.slice(0, 2) || '?';

        return (
          <button
            key={agent.name}
            onClick={() => onSelectAgent(agent.name)}
            title={agent.name}
            className="flex-shrink-0 transition-all"
          >
            {agent.avatar ? (
              <div
                className={`w-10 h-10 rounded-lg overflow-hidden transition-all ${
                  isActive
                    ? 'ring-2 ring-indigo-500/50 scale-110'
                    : 'hover:ring-2 hover:ring-zinc-400 dark:hover:ring-zinc-600 hover:scale-105'
                }`}
              >
                <img
                  src={agent.avatar}
                  alt={agent.name}
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <div
                className={`w-10 h-10 rounded-lg flex items-center justify-center text-white text-sm font-semibold transition-all ${
                  isActive
                    ? 'bg-gradient-to-br from-indigo-500 to-purple-500 ring-2 ring-indigo-500/50 scale-110'
                    : 'bg-gradient-to-br from-zinc-400 to-zinc-500 dark:from-zinc-600 dark:to-zinc-700 hover:ring-2 hover:ring-zinc-400 dark:hover:ring-zinc-600 hover:scale-105'
                }`}
              >
                {avatarText}
              </div>
            )}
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
