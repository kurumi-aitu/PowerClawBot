import React, { useState, useEffect, useCallback } from 'react';
import { Layers, Clock, RefreshCw, Loader2, Calendar, Bot, ToggleLeft, ToggleRight, Repeat, Zap } from 'lucide-react';
import { useT } from '@/context/LanguageContext';
import { tasksApi } from '@/services';
import type { ITask } from '@xyxandwxx/api-gateway';
import { TaskType } from '@xyxandwxx/api-gateway';
import AgentAvatar from '../chat/AgentAvatar';

export default function JobTimelineView() {
  const t = useT();
  const [tasks, setTasks] = useState<ITask[]>([]);
  const [loading, setLoading] = useState(false);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await tasksApi.getTasks();
      if (res.success && res.data) {
        setTasks(res.data);
      }
    } catch (error) {
      console.error('[JobTimeline] Failed to load tasks:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const getTypeIcon = (type: TaskType) => {
    switch (type) {
      case TaskType.Cron:
        return <Clock className="w-4 h-4 text-amber-400" />;
      case TaskType.Normal:
        return <Zap className="w-4 h-4 text-emerald-400" />;
      default:
        return <Layers className="w-4 h-4 text-zinc-400" />;
    }
  };

  const getTypeLabel = (type: TaskType) => {
    switch (type) {
      case TaskType.Cron:
        return t('jobs.typeCron');
      case TaskType.Normal:
        return t('jobs.typeNormal');
      default:
        return type;
    }
  };

  return (
    <div className="flex-1 p-8 overflow-y-auto custom-scrollbar bg-zinc-50 dark:bg-[#050505]">
      <div className="flex items-center justify-between mb-8">
        <h2 className="text-2xl font-semibold text-zinc-800 dark:text-zinc-100 flex items-center gap-3">
          <Layers className="w-6 h-6 text-indigo-400" />
          {t('jobs.title')}
        </h2>
        <button
          onClick={loadTasks}
          disabled={loading}
          className="p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {loading && tasks.length === 0 ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-6 h-6 text-indigo-400 animate-spin" />
        </div>
      ) : tasks.length === 0 ? (
        <div className="text-zinc-500 dark:text-zinc-500 text-center py-10">
          {t('jobs.noJobs')}
        </div>
      ) : (
        <div className="space-y-3">
          {tasks.map(task => (
            <div
              key={task.id}
              className={`bg-zinc-200/60 dark:bg-zinc-900/50 border rounded-xl px-5 py-4 transition-all ${
                task.isEnabled
                  ? 'border-zinc-300 dark:border-zinc-800'
                  : 'border-zinc-200 dark:border-zinc-800/50 opacity-60'
              }`}
            >
              <div className="flex items-start gap-4">
                {/* 类型图标 */}
                <div className="flex-shrink-0 mt-0.5">
                  {getTypeIcon(task.type)}
                </div>

                {/* 任务信息 */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100 truncate">
                      {task.name}
                    </h3>
                    <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-zinc-300/50 dark:bg-zinc-700/50 text-zinc-600 dark:text-zinc-300">
                      {getTypeLabel(task.type)}
                    </span>
                    {task.once && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-amber-500/10 text-amber-500">
                        {t('jobs.once')}
                      </span>
                    )}
                  </div>

                  {task.describe && (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 mb-2">
                      {task.describe}
                    </p>
                  )}

                  <div className="flex items-center gap-4 flex-wrap">
                    {/* 智能体信息 */}
                    {task.runAgentInfo && (
                      <div className="flex items-center gap-1.5">
                        <AgentAvatar agentName={task.runAgentInfo.name} size="tiny" />
                        <span className="text-xs text-zinc-500 dark:text-zinc-400">
                          {task.runAgentInfo.name}
                        </span>
                      </div>
                    )}

                    {/* Cron 表达式 */}
                    {task.type === TaskType.Cron && task.cron && (
                      <div className="flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                        <Calendar className="w-3.5 h-3.5" />
                        <code className="font-mono text-[11px] bg-zinc-300/50 dark:bg-zinc-700/50 px-1.5 py-0.5 rounded">
                          {task.cron}
                        </code>
                      </div>
                    )}

                    {/* 启用状态 */}
                    <div className="flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                      {task.isEnabled ? (
                        <ToggleRight className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <ToggleLeft className="w-4 h-4 text-zinc-400" />
                      )}
                      <span>{task.isEnabled ? t('jobs.enabled') : t('jobs.disabled')}</span>
                    </div>
                  </div>

                  {/* 内容预览 */}
                  {task.content && (
                    <div className="mt-2 text-xs text-zinc-400 dark:text-zinc-500 bg-zinc-100 dark:bg-zinc-800/30 rounded-lg px-3 py-2 line-clamp-2 font-mono">
                      {task.content}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
