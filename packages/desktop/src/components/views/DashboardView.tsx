import React, { useState, useEffect, useMemo } from 'react';
import {
  LayoutDashboard,
  Clock,
  Database,
  User,
  MessageSquare,
  Wrench,
  Zap,
  Cpu,
  Activity,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  MessageSquareText,
} from 'lucide-react';
import { useT } from '@/context/LanguageContext';
import { useChat } from '@/context/ChatContext';
import { configApi } from '@/services';
import type { IPowerClawConfig } from '@xyxandwxx/common';

// ==================== 子组件 ====================

const StatCard = ({
  title,
  value,
  icon: Icon,
  color,
  bg,
  detail,
}: {
  title: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  bg: string;
  detail?: React.ReactNode;
}) => (
  <div className="bg-zinc-200/60 dark:bg-zinc-900/40 border border-zinc-300 dark:border-zinc-800/50 rounded-2xl p-6 flex items-start gap-5 shadow-sm hover:bg-zinc-200/80 dark:hover:bg-zinc-900/60 transition-colors cursor-default">
    <div className={`p-4 rounded-xl ${bg} flex-shrink-0`}>
      <Icon className={`w-7 h-7 ${color}`} />
    </div>
    <div className="min-w-0 flex-1">
      <div className="text-zinc-500 dark:text-zinc-500 text-sm font-medium mb-1">{title}</div>
      <div className="text-3xl font-bold text-zinc-800 dark:text-zinc-100">{value}</div>
      {detail && <div className="mt-2 flex flex-wrap gap-2">{detail}</div>}
    </div>
  </div>
);

const ProgressBar = ({
  label,
  value,
  percent,
  color,
}: {
  label: string;
  value: string;
  percent: number;
  color: string;
}) => (
  <div className="group">
    <div className="flex justify-between text-sm mb-2.5">
      <span className="text-zinc-800 dark:text-zinc-200 font-medium">{label}</span>
      <span className="text-zinc-500 dark:text-zinc-500 font-mono text-xs">{value}</span>
    </div>
    <div className="h-2.5 w-full bg-zinc-300/60 dark:bg-zinc-800/60 rounded-full overflow-hidden shadow-inner">
      <div
        className={`h-full ${color} rounded-full relative group-hover:brightness-110 transition-all`}
        style={{ width: `${percent}%` }}
      >
        <div className="absolute top-0 right-0 bottom-0 w-10 bg-white/20 skew-x-[-20deg] translate-x-12 group-hover:-translate-x-full transition-transform duration-1000 ease-in-out"></div>
      </div>
    </div>
  </div>
);

const SectionHeader = ({
  icon: Icon,
  title,
  extra,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  extra?: React.ReactNode;
}) => (
  <div className="flex items-center justify-between mb-6">
    <h3 className="text-sm font-medium text-zinc-600 dark:text-zinc-400 uppercase tracking-wider flex items-center gap-2">
      <Icon className="w-4 h-4 text-zinc-500" /> {title}
    </h3>
    {extra}
  </div>
);

const TokenPill = ({
  label,
  value,
  variant,
}: {
  label: string;
  value: string;
  variant: 'prompt' | 'completion';
}) => {
  const bgClass =
    variant === 'prompt'
      ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20'
      : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20';
  return (
    <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${bgClass}`}>
      {label}: {value}
    </span>
  );
};

// ==================== 主组件 ====================

export default function DashboardView() {
  const t = useT();
  const { sessionOverview, sessionOverviewLoading, isConnected, fetchSessionOverview, sessionId } = useChat();
  const [config, setConfig] = useState<IPowerClawConfig | null>(null);
  const [configLoading, setConfigLoading] = useState(false);

  // 加载数据
  const loadData = async () => {
    if (!isConnected) return;

    // 加载会话概览
    if (sessionId) {
      await fetchSessionOverview();
    }

    // 加载配置（获取模型 tokenUsage）
    setConfigLoading(true);
    try {
      const res = await configApi.get();
      if (res.success && res.data) {
        setConfig(res.data);
      }
    } catch (error) {
      console.error('[Dashboard] Failed to load config:', error);
    } finally {
      setConfigLoading(false);
    }
  };

  // 挂载时加载 + 连接状态变化时加载
  useEffect(() => {
    if (isConnected && sessionId) {
      loadData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConnected, sessionId]);

  // ==================== 计算属性 ====================

  const sessionData = sessionOverview;

  const totalTokens = useMemo(() => {
    if (!sessionData?.agentContexts) return 0;
    return sessionData.agentContexts.reduce((sum, agent) => sum + (agent.tokensUsage?.totalTokens || 0), 0);
  }, [sessionData]);

  const totalPromptTokens = useMemo(() => {
    if (!sessionData?.agentContexts) return 0;
    return sessionData.agentContexts.reduce((sum, agent) => sum + (agent.tokensUsage?.promptTokens || 0), 0);
  }, [sessionData]);

  const totalCompletionTokens = useMemo(() => {
    if (!sessionData?.agentContexts) return 0;
    return sessionData.agentContexts.reduce((sum, agent) => sum + (agent.tokensUsage?.completionTokens || 0), 0);
  }, [sessionData]);

  const totalMessages = useMemo(() => {
    if (!sessionData?.agentContexts) return 0;
    return sessionData.agentContexts.reduce((sum, agent) => sum + (agent.messagesCount || 0), 0);
  }, [sessionData]);

  const totalToolCalls = useMemo(() => {
    if (!sessionData?.agentContexts) return 0;
    return sessionData.agentContexts.reduce((sum, agent) => sum + (agent.toolUsage?.totals || 0), 0);
  }, [sessionData]);

  const totalToolSuccess = useMemo(() => {
    if (!sessionData?.agentContexts) return 0;
    return sessionData.agentContexts.reduce((sum, agent) => {
      if (!agent.toolUsage?.success) return sum;
      return sum + Object.values(agent.toolUsage.success).reduce((a, b) => a + b, 0);
    }, 0);
  }, [sessionData]);

  const totalToolFail = useMemo(() => {
    if (!sessionData?.agentContexts) return 0;
    return sessionData.agentContexts.reduce((sum, agent) => {
      if (!agent.toolUsage?.fail) return sum;
      return sum + Object.values(agent.toolUsage.fail).reduce((a, b) => a + b, 0);
    }, 0);
  }, [sessionData]);

  const totalSkillCalls = useMemo(() => {
    if (!sessionData?.agentContexts) return 0;
    return sessionData.agentContexts.reduce((sum, agent) => sum + (agent.skillUsage?.totals || 0), 0);
  }, [sessionData]);

  const totalSkillSuccess = useMemo(() => {
    if (!sessionData?.agentContexts) return 0;
    return sessionData.agentContexts.reduce((sum, agent) => {
      if (!agent.skillUsage?.success) return sum;
      return sum + Object.values(agent.skillUsage.success).reduce((a, b) => a + b, 0);
    }, 0);
  }, [sessionData]);

  const totalSkillFail = useMemo(() => {
    if (!sessionData?.agentContexts) return 0;
    return sessionData.agentContexts.reduce((sum, agent) => {
      if (!agent.skillUsage?.fail) return sum;
      return sum + Object.values(agent.skillUsage.fail).reduce((a, b) => a + b, 0);
    }, 0);
  }, [sessionData]);

  const sessionDuration = useMemo(() => {
    if (!sessionData?.startTime) return '-';
    const start = sessionData.startTime;
    const end = sessionData.endTime || Date.now();
    const duration = end - start;

    const hours = Math.floor(duration / (1000 * 60 * 60));
    const minutes = Math.floor((duration % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((duration % (1000 * 60)) / 1000);

    if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
    if (minutes > 0) return `${minutes}m ${seconds}s`;
    return `${seconds}s`;
  }, [sessionData]);

  const allModels = useMemo(() => {
    if (!sessionData?.usedModels) return [];
    return sessionData.usedModels.map((model) => ({
      id: model.modelId,
      tokens: model.tokensUsage.totalTokens,
      promptTokens: model.tokensUsage.promptTokens,
      completionTokens: model.tokensUsage.completionTokens,
    }));
  }, [sessionData]);

  const getModelUsagePercent = (tokens?: number) => {
    if (!tokens || totalTokens === 0) return 0;
    return Math.min((tokens / totalTokens) * 100, 100);
  };

  // 模型配置使用量
  const modelConfigUsages = useMemo(() => {
    if (!config?.useModelContext) return [];
    return config.useModelContext.filter((ctx) => ctx.tokenUsage && ctx.tokenUsage.totalTokens > 0);
  }, [config]);

  // ==================== 辅助函数 ====================

  const formatNumber = (num: number): string => {
    return num.toLocaleString();
  };

  const formatTime = (timestamp: number): string => {
    if (!timestamp) return '-';
    return new Date(timestamp).toLocaleString();
  };

  const getModelColor = (index: number): string => {
    const colors = [
      'bg-indigo-500',
      'bg-emerald-500',
      'bg-amber-500',
      'bg-rose-500',
      'bg-blue-500',
      'bg-purple-500',
      'bg-cyan-500',
      'bg-orange-500',
      'bg-pink-500',
      'bg-teal-500',
    ];
    return colors[index % colors.length];
  };

  const getAgentColor = (index: number): string => {
    const hue = (index * 137) % 360;
    return `linear-gradient(135deg, hsl(${hue}, 70%, 60%), hsl(${hue}, 70%, 45%))`;
  };

  const getAgentInitials = (name?: string): string => {
    if (!name) return '?';
    return name.slice(0, 2).toUpperCase();
  };

  const loading = sessionOverviewLoading || configLoading;

  return (
    <div className="flex-1 p-8 overflow-y-auto custom-scrollbar bg-zinc-50 dark:bg-[#050505]">
      {/* 头部 */}
      <div className="flex items-start justify-between mb-8">
        <div>
          <h2 className="text-2xl font-semibold text-zinc-800 dark:text-zinc-100 flex items-center gap-3">
            <LayoutDashboard className="w-6 h-6 text-indigo-400" /> {t('dashboard.title')}
          </h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-500 mt-1">{t('dashboard.subtitle')}</p>
        </div>
        <div className="flex items-center gap-4">
          {/* 连接状态 */}
          <div
            className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm border ${
              isConnected
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                : 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`}
            />
            <span>{isConnected ? t('dashboard.connected') : t('dashboard.disconnected')}</span>
          </div>
          {/* 刷新按钮 */}
          <button
            onClick={loadData}
            disabled={loading || !isConnected}
            className="flex items-center gap-2 px-4 py-2 bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            {t('common.refresh')}
          </button>
        </div>
      </div>

      {/* 加载中 */}
      {loading && !sessionData && (
        <div className="text-zinc-500 dark:text-zinc-500 text-center py-20">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-4 opacity-50" />
          {t('common.loading')}
        </div>
      )}

      {/* 有数据时展示 */}
      {sessionData && (
        <>
          {/* 核心指标卡片 */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 mb-8">
            {/* 运行时间 */}
            <StatCard
              title={t('dashboard.session_duration')}
              value={sessionDuration}
              icon={Clock}
              color="text-blue-400"
              bg="bg-blue-500/10"
              detail={
                <span className="text-xs text-zinc-500 dark:text-zinc-500">
                  {t('dashboard.started_at')}: {formatTime(sessionData.startTime)}
                </span>
              }
            />
            {/* 总 Tokens */}
            <StatCard
              title={t('dashboard.total_tokens')}
              value={formatNumber(totalTokens)}
              icon={Database}
              color="text-purple-400"
              bg="bg-purple-500/10"
              detail={
                <>
                  <TokenPill
                    label={t('dashboard.prompt')}
                    value={formatNumber(totalPromptTokens)}
                    variant="prompt"
                  />
                  <TokenPill
                    label={t('dashboard.completion')}
                    value={formatNumber(totalCompletionTokens)}
                    variant="completion"
                  />
                </>
              }
            />
            {/* Agent 数量 */}
            <StatCard
              title={t('dashboard.agent_count')}
              value={String(sessionData.agentContexts?.length || 0)}
              icon={User}
              color="text-emerald-400"
              bg="bg-emerald-500/10"
              detail={
                <span className="text-xs text-zinc-500 dark:text-zinc-500">
                  {t('dashboard.active_agents')}
                </span>
              }
            />
            {/* 消息数量 */}
            <StatCard
              title={t('dashboard.messages_count')}
              value={formatNumber(totalMessages)}
              icon={MessageSquare}
              color="text-amber-400"
              bg="bg-amber-500/10"
              detail={
                <span className="text-xs text-zinc-500 dark:text-zinc-500">
                  {t('dashboard.total_messages')}
                </span>
              }
            />
            {/* 工具调用 */}
            <StatCard
              title={t('dashboard.tool_calls')}
              value={formatNumber(totalToolCalls)}
              icon={Wrench}
              color="text-orange-400"
              bg="bg-orange-500/10"
              detail={
                <>
                  <TokenPill
                    label={t('dashboard.success')}
                    value={formatNumber(totalToolSuccess)}
                    variant="completion"
                  />
                  <TokenPill
                    label={t('dashboard.fail')}
                    value={formatNumber(totalToolFail)}
                    variant="prompt"
                  />
                </>
              }
            />
            {/* 技能调用 */}
            <StatCard
              title={t('dashboard.skill_calls')}
              value={formatNumber(totalSkillCalls)}
              icon={Zap}
              color="text-pink-400"
              bg="bg-pink-500/10"
              detail={
                <>
                  <TokenPill
                    label={t('dashboard.success')}
                    value={formatNumber(totalSkillSuccess)}
                    variant="completion"
                  />
                  <TokenPill
                    label={t('dashboard.fail')}
                    value={formatNumber(totalSkillFail)}
                    variant="prompt"
                  />
                </>
              }
            />
          </div>

          {/* 模型使用情况 + Agent 消耗详情 + 模型配置使用量 */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* 模型使用情况 */}
            <div className="bg-zinc-200/60 dark:bg-zinc-900/40 border border-zinc-300 dark:border-zinc-800/50 rounded-2xl p-6">
              <SectionHeader
                icon={Cpu}
                title={t('dashboard.models_used')}
                extra={
                  allModels.length > 0 && (
                    <span className="px-3 py-1 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-full text-xs font-medium">
                      {allModels.length} {t('dashboard.models')}
                    </span>
                  )
                }
              />
              {allModels.length > 0 ? (
                <div className="space-y-5">
                  {allModels.map((model, index) => (
                    <ProgressBar
                      key={model.id}
                      label={model.id}
                      value={`${formatNumber(model.tokens)} tokens`}
                      percent={getModelUsagePercent(model.tokens)}
                      color={getModelColor(index)}
                    />
                  ))}
                </div>
              ) : (
                <div className="text-sm text-zinc-500 dark:text-zinc-500 text-center py-8">
                  {t('dashboard.no_session')}
                </div>
              )}
            </div>

            {/* Agent 消耗详情 */}
            <div className="bg-zinc-200/60 dark:bg-zinc-900/40 border border-zinc-300 dark:border-zinc-800/50 rounded-2xl p-6">
              <SectionHeader icon={Activity} title={t('dashboard.agent_consumption')} />
              {sessionData.agentContexts && sessionData.agentContexts.length > 0 ? (
                <div className="flex flex-col gap-4 max-h-[420px] overflow-y-auto custom-scrollbar pr-1">
                  {sessionData.agentContexts.map((agentCtx, index) => (
                    <div
                      key={index}
                      className="flex gap-4 p-4 bg-white/50 dark:bg-white/[0.03] border border-zinc-300 dark:border-zinc-800/50 rounded-xl hover:shadow-sm transition-shadow"
                    >
                      {/* 头像 */}
                      <div
                        className="w-12 h-12 rounded-xl flex items-center justify-center text-sm font-bold text-white flex-shrink-0"
                        style={{ background: getAgentColor(index) }}
                      >
                        {getAgentInitials(agentCtx.agent?.name)}
                      </div>
                      {/* 内容 */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 mb-1.5 flex-wrap">
                          <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                            {agentCtx.agent?.name || t('dashboard.unknown_agent')}
                          </span>
                          <span className="px-2 py-0.5 bg-zinc-300/50 dark:bg-zinc-700/50 text-zinc-600 dark:text-zinc-400 rounded text-xs font-mono">
                            {formatNumber(agentCtx.tokensUsage?.totalTokens || 0)} tokens
                          </span>
                        </div>
                        {agentCtx.agent?.describe && (
                          <p className="text-xs text-zinc-500 dark:text-zinc-500 mb-2 line-clamp-1">
                            {agentCtx.agent.describe}
                          </p>
                        )}
                        <div className="flex flex-wrap gap-4 text-xs text-zinc-500 dark:text-zinc-500">
                          <span className="flex items-center gap-1">
                            <MessageSquareText className="w-3.5 h-3.5" />
                            {agentCtx.messagesCount} {t('dashboard.messages')}
                          </span>
                          <span className="flex items-center gap-1">
                            <ArrowUp className="w-3.5 h-3.5" />
                            {formatNumber(agentCtx.tokensUsage?.promptTokens || 0)}{' '}
                            {t('dashboard.prompt_short')}
                          </span>
                          <span className="flex items-center gap-1">
                            <ArrowDown className="w-3.5 h-3.5" />
                            {formatNumber(agentCtx.tokensUsage?.completionTokens || 0)}{' '}
                            {t('dashboard.completion_short')}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-sm text-zinc-500 dark:text-zinc-500 text-center py-8">
                  {t('dashboard.no_session')}
                </div>
              )}
            </div>
          </div>

          {/* 模型配置使用量（常驻展示） */}
          {modelConfigUsages.length > 0 && (
            <div className="mt-6 bg-zinc-200/60 dark:bg-zinc-900/40 border border-zinc-300 dark:border-zinc-800/50 rounded-2xl p-6">
              <SectionHeader
                icon={Database}
                title={t('dashboard.model_config_usage')}
                extra={
                  <span className="px-3 py-1 bg-purple-500/10 text-purple-600 dark:text-purple-400 rounded-full text-xs font-medium">
                    {modelConfigUsages.length} {t('dashboard.models')}
                  </span>
                }
              />
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {modelConfigUsages.map((ctx, index) => (
                  <div
                    key={ctx.id}
                    className="p-4 bg-white/50 dark:bg-white/[0.03] border border-zinc-300 dark:border-zinc-800/50 rounded-xl"
                  >
                    <div className="flex items-center justify-between mb-3">
                      <span className="font-semibold text-zinc-800 dark:text-zinc-200 text-sm">
                        {ctx.id}
                      </span>
                      <span className="text-xs text-zinc-500 dark:text-zinc-500">
                        T: {ctx.temperature}
                      </span>
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs">
                        <span className="text-zinc-500 dark:text-zinc-500">{t('dashboard.total')}</span>
                        <span className="font-mono text-zinc-800 dark:text-zinc-200">
                          {formatNumber(ctx.tokenUsage.totalTokens)}
                        </span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-zinc-500 dark:text-zinc-500">{t('dashboard.prompt')}</span>
                        <span className="font-mono text-blue-600 dark:text-blue-400">
                          {formatNumber(ctx.tokenUsage.promptTokens)}
                        </span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-zinc-500 dark:text-zinc-500">{t('dashboard.completion')}</span>
                        <span className="font-mono text-emerald-600 dark:text-emerald-400">
                          {formatNumber(ctx.tokenUsage.completionTokens)}
                        </span>
                      </div>
                      {/* 进度条 */}
                      <div className="h-1.5 w-full bg-zinc-300/60 dark:bg-zinc-800/60 rounded-full overflow-hidden mt-2">
                        <div
                          className={`h-full ${getModelColor(index)} rounded-full`}
                          style={{
                            width: `${
                              totalTokens > 0
                                ? Math.min((ctx.tokenUsage.totalTokens / totalTokens) * 100, 100)
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* 无会话数据 */}
      {!loading && !sessionData && (
        <div className="flex flex-col items-center justify-center py-20 text-zinc-500 dark:text-zinc-500">
          <Database className="w-12 h-12 mb-4 opacity-30" />
          <p className="text-lg font-medium">{t('dashboard.no_session')}</p>
          <p className="text-sm mt-1 opacity-70">
            {isConnected ? t('common.refresh') : t('dashboard.disconnected')}
          </p>
        </div>
      )}
    </div>
  );
}
