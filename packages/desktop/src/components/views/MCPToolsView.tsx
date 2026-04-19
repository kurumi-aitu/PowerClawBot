import React from 'react';
import { PlugZap } from 'lucide-react';
import { useT } from '@/context/LanguageContext';

export default function MCPToolsView() {
  const t = useT();

  return (
    <div className="flex-1 p-8 overflow-y-auto custom-scrollbar bg-[#050505]">
      <h2 className="text-2xl font-semibold text-zinc-100 mb-8 flex items-center gap-3">
        <PlugZap className="w-6 h-6 text-indigo-400" /> {t('mcp.title')}
      </h2>
      <div className="text-zinc-500 text-center py-10">{t('teams.inDevelopment')}</div>
    </div>
  );
}
