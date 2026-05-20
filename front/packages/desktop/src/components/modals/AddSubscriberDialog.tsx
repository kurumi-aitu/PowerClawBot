import React, { useState, useEffect } from 'react';
import { X, Loader2, Bot, UsersRound, Plus, Search } from 'lucide-react';
import { useT } from '@/context/LanguageContext';
import { agentsApi, agentGroupsApi } from '@/services';
import type { IAgent } from '@xyxandwxx/api-gateway';
import type { AgentGroup } from '@xyxandwxx/api-gateway';
import AgentAvatar from '../chat/AgentAvatar';

interface AddSubscriberDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (name: string, type: 'agent' | 'group') => Promise<void>;
  existingSubscribers: { name: string; type: string }[];
}

export default function AddSubscriberDialog({ isOpen, onClose, onAdd, existingSubscribers }: AddSubscriberDialogProps) {
  const t = useT();
  const [agents, setAgents] = useState<IAgent[]>([]);
  const [groups, setGroups] = useState<AgentGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (isOpen) {
      loadData();
      setSearchQuery('');
    }
  }, [isOpen]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [agentsRes, groupsRes] = await Promise.all([
        agentsApi.getAll(),
        agentGroupsApi.getAll()
      ]);
      if (agentsRes.success && agentsRes.data) {
        setAgents(agentsRes.data.filter(a => !a.isFake));
      }
      if (groupsRes.success && groupsRes.data) {
        setGroups(groupsRes.data);
      }
    } catch (error) {
      console.error('[AddSubscriberDialog] Failed to load agents/groups:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = async (name: string, type: 'agent' | 'group') => {
    setAdding(`${type}:${name}`);
    try {
      await onAdd(name, type);
    } finally {
      setAdding(null);
    }
  };

  // 过滤已订阅的
  const subscribedSet = new Set(existingSubscribers.map(s => `${s.type}:${s.name}`));

  const filteredAgents = agents.filter(a =>
    !subscribedSet.has(`agent:${a.name}`) &&
    (searchQuery === '' || a.name.toLowerCase().includes(searchQuery.toLowerCase()) || a.describe?.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const filteredGroups = groups.filter(g =>
    !subscribedSet.has(`group:${g.name}`) &&
    (searchQuery === '' || g.name.toLowerCase().includes(searchQuery.toLowerCase()) || g.describe?.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const hasItems = filteredAgents.length > 0 || filteredGroups.length > 0;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white dark:bg-zinc-900 rounded-lg shadow-xl w-[480px] max-h-[70vh] overflow-hidden flex flex-col border border-zinc-200 dark:border-zinc-800">
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            {t('issueBoards.addSubscribe')}
          </h2>
          <button
            onClick={onClose}
            className="text-zinc-500 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 搜索栏 */}
        <div className="px-6 pt-4 pb-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder={t('issueBoards.searchSubscribers')}
              className="w-full pl-10 pr-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-100 text-sm placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors"
              autoFocus
            />
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-2">
          {loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="w-5 h-5 text-indigo-400 animate-spin" />
            </div>
          ) : !hasItems ? (
            <div className="text-center py-10 text-zinc-500 dark:text-zinc-400 text-sm">
              {t('issueBoards.noAvailableSubscribers')}
            </div>
          ) : (
            <div className="space-y-4">
              {/* 智能体 */}
              {filteredAgents.length > 0 && (
                <div>
                  <div className="flex items-center gap-1.5 mb-2">
                    <Bot className="w-4 h-4 text-zinc-400" />
                    <span className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
                      {t('issueBoards.agents')} ({filteredAgents.length})
                    </span>
                  </div>
                  <div className="space-y-1">
                    {filteredAgents.map(agent => (
                      <button
                        key={`agent-${agent.name}`}
                        onClick={() => handleAdd(agent.name, 'agent')}
                        disabled={adding !== null}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors text-left disabled:opacity-50"
                      >
                        <AgentAvatar agentName={agent.name} size="small" />
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-zinc-800 dark:text-zinc-200 truncate">
                            {agent.name}
                          </div>
                          {agent.describe && (
                            <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                              {agent.describe}
                            </div>
                          )}
                        </div>
                        {adding === `agent:${agent.name}` ? (
                          <Loader2 className="w-4 h-4 text-indigo-400 animate-spin flex-shrink-0" />
                        ) : (
                          <Plus className="w-4 h-4 text-zinc-400 flex-shrink-0" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 智能体组 */}
              {filteredGroups.length > 0 && (
                <div>
                  <div className="flex items-center gap-1.5 mb-2">
                    <UsersRound className="w-4 h-4 text-zinc-400" />
                    <span className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
                      {t('issueBoards.groups')} ({filteredGroups.length})
                    </span>
                  </div>
                  <div className="space-y-1">
                    {filteredGroups.map(group => (
                      <button
                        key={`group-${group.name}`}
                        onClick={() => handleAdd(group.name, 'group')}
                        disabled={adding !== null}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors text-left disabled:opacity-50"
                      >
                        <div className="w-8 h-8 rounded-full bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center flex-shrink-0">
                          <UsersRound className="w-4 h-4 text-indigo-500" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-zinc-800 dark:text-zinc-200 truncate">
                            {group.name}
                          </div>
                          {group.describe && (
                            <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                              {group.describe}
                            </div>
                          )}
                        </div>
                        {adding === `group:${group.name}` ? (
                          <Loader2 className="w-4 h-4 text-indigo-400 animate-spin flex-shrink-0" />
                        ) : (
                          <Plus className="w-4 h-4 text-zinc-400 flex-shrink-0" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-zinc-200 dark:border-zinc-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            {t('common.cancel')}
          </button>
        </div>
      </div>
    </div>
  );
}
