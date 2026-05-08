import React from 'react';
import { Layers } from 'lucide-react';
import { useT } from '@/context/LanguageContext';

export default function JobTimelineView() {
  const t = useT();

  return (
    <div className="flex-1 p-8 overflow-y-auto custom-scrollbar bg-zinc-50 dark:bg-[#050505]">
      <h2 className="text-2xl font-semibold text-zinc-800 dark:text-zinc-100 mb-8 flex items-center gap-3">
        <Layers className="w-6 h-6 text-indigo-400" /> {t('jobs.title')}
      </h2>
      <div className="text-zinc-500 dark:text-zinc-500 text-center py-10">
        {t('jobs.noJobs')}
      </div>
    </div>
  );
}
