import React from 'react';
import { LayoutDashboard, Clock, Terminal, Database, Cpu, Activity } from 'lucide-react';
import { useT } from '@/context/LanguageContext';

const StatCard = ({
  title,
  value,
  icon: Icon,
  color,
  bg,
}: {
  title: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  bg: string;
}) => (
  <div className="bg-zinc-200/60 dark:bg-zinc-900/40 border border-zinc-300 dark:border-zinc-800/50 rounded-2xl p-6 flex items-center gap-5 shadow-sm hover:bg-zinc-200/80 dark:hover:bg-zinc-900/60 transition-colors cursor-default">
    <div className={`p-4 rounded-xl ${bg}`}>
      <Icon className={`w-7 h-7 ${color}`} />
    </div>
    <div>
      <div className="text-zinc-500 dark:text-zinc-500 text-sm font-medium mb-1">{title}</div>
      <div className="text-3xl font-bold text-zinc-800 dark:text-zinc-100">{value}</div>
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

export default function DashboardView() {
  const t = useT();

  return (
    <div className="flex-1 p-8 overflow-y-auto custom-scrollbar bg-zinc-50 dark:bg-[#050505]">
      <h2 className="text-2xl font-semibold text-zinc-800 dark:text-zinc-100 mb-8 flex items-center gap-3">
        <LayoutDashboard className="w-6 h-6 text-indigo-400" /> {t('dashboard.title')}
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <StatCard
          title={t('dashboard.totalRuntime')}
          value="124h 45m"
          icon={Clock}
          color="text-blue-400"
          bg="bg-blue-500/10"
        />
        <StatCard
          title={t('dashboard.totalCalls')}
          value="8,432"
          icon={Terminal}
          color="text-emerald-400"
          bg="bg-emerald-500/10"
        />
        <StatCard
          title={t('dashboard.totalTokens')}
          value="2.4M"
          icon={Database}
          color="text-purple-400"
          bg="bg-purple-500/10"
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-zinc-200/60 dark:bg-zinc-900/40 border border-zinc-300 dark:border-zinc-800/50 rounded-2xl p-6">
          <h3 className="text-sm font-medium text-zinc-600 dark:text-zinc-400 uppercase tracking-wider mb-6 flex items-center gap-2">
            <Cpu className="w-4 h-4 text-zinc-500" /> {t('dashboard.modelConsumption')}
          </h3>
          <div className="space-y-5">
            <ProgressBar label="Gemini 2.5 Flash" value={`1,240,000 ${t('dashboard.tokens')}`} percent={65} color="bg-indigo-500" />
            <ProgressBar label="Claude 3.5 Sonnet" value={`850,000 ${t('dashboard.tokens')}`} percent={25} color="bg-amber-500" />
            <ProgressBar label="GPT-4o" value={`310,000 ${t('dashboard.tokens')}`} percent={10} color="bg-emerald-500" />
          </div>
        </div>

        <div className="bg-zinc-200/60 dark:bg-zinc-900/40 border border-zinc-300 dark:border-zinc-800/50 rounded-2xl p-6">
          <h3 className="text-sm font-medium text-zinc-600 dark:text-zinc-400 uppercase tracking-wider mb-6 flex items-center gap-2">
            <Activity className="w-4 h-4 text-zinc-500" /> {t('dashboard.agentComputing')}
          </h3>
          <div className="space-y-5">
            <ProgressBar label="前端架构师 (Coder)" value={`1,500,000 ${t('dashboard.tokens')}`} percent={70} color="bg-blue-500" />
            <ProgressBar label="需求分析师 (Analyst)" value={`600,000 ${t('dashboard.tokens')}`} percent={20} color="bg-purple-500" />
            <ProgressBar label="测试与 QA (Tester)" value={`300,000 ${t('dashboard.tokens')}`} percent={10} color="bg-rose-500" />
          </div>
        </div>
      </div>
    </div>
  );
}
