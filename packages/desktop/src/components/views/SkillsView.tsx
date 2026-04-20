import React, { useState, useEffect, useMemo } from 'react';
import { Wrench, Search, Sparkles } from 'lucide-react';
import { useT } from '@/context/LanguageContext';
import { skillsApi } from '@/services';
import type { ISkill } from '@xyxandwxx/common';

export default function SkillsView() {
  const t = useT();
  const [skills, setSkills] = useState<ISkill[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 12;

  useEffect(() => {
    loadSkills();
  }, []);

  const loadSkills = async () => {
    try {
      setLoading(true);
      const res = await skillsApi.getAll();
      if (res.success && res.data) {
        setSkills(res.data);
      }
    } catch (error) {
      console.error('Failed to load skills:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredSkills = useMemo(() => {
    if (!searchQuery.trim()) return skills;
    const query = searchQuery.toLowerCase();
    return skills.filter(
      skill =>
        skill.name.toLowerCase().includes(query) ||
        (skill.describe && skill.describe.toLowerCase().includes(query))
    );
  }, [skills, searchQuery]);

  const paginatedSkills = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredSkills.slice(start, start + pageSize);
  }, [filteredSkills, currentPage]);

  const totalPages = Math.ceil(filteredSkills.length / pageSize);

  const toggleSkillEnabled = async (name: string, enabled: boolean) => {
    try {
      const res = await skillsApi.disable(name, !enabled);
      if (res.success) {
        await loadSkills();
      }
    } catch (error) {
      console.error('Failed to toggle skill:', error);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 p-8 overflow-y-auto custom-scrollbar bg-zinc-50 dark:bg-[#050505]">
        <div className="text-zinc-500 dark:text-zinc-500 text-center py-10">{t('common.loading')}</div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-8 overflow-y-auto custom-scrollbar bg-zinc-50 dark:bg-[#050505]">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <h2 className="text-2xl font-semibold text-zinc-800 dark:text-zinc-100 flex items-center gap-3">
          <Wrench className="w-6 h-6 text-indigo-400" /> {t('skills.title')}
        </h2>
        <div className="relative w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
          <input
            type="text"
            placeholder={t('skills.searchPlaceholder')}
            value={searchQuery}
            onChange={e => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full bg-zinc-200 dark:bg-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-lg pl-10 pr-4 py-2 text-sm text-zinc-800 dark:text-zinc-100 placeholder-zinc-500 dark:placeholder-zinc-500 focus:outline-none focus:border-indigo-500 transition-colors"
          />
        </div>
      </div>

      {/* Skills Grid */}
      {paginatedSkills.length > 0 ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
            {paginatedSkills.map(skill => (
              <div
                key={skill.name}
                className={`bg-zinc-200/60 dark:bg-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-lg p-5 hover:border-indigo-500/50 transition-all ${
                  skill.isEnabled === false ? 'opacity-50' : ''
                }`}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="flex-shrink-0 w-10 h-10 bg-indigo-500/10 rounded-lg flex items-center justify-center">
                      <Sparkles className="w-5 h-5 text-indigo-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4
                        className={`text-base font-semibold text-zinc-800 dark:text-zinc-100 truncate ${
                          skill.isEnabled === false ? 'line-through' : ''
                        }`}
                      >
                        {skill.name}
                      </h4>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer flex-shrink-0 ml-3">
                    <input
                      type="checkbox"
                      checked={skill.isEnabled !== false}
                      onChange={e => toggleSkillEnabled(skill.name, e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-zinc-400 dark:bg-zinc-700 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-500"></div>
                  </label>
                </div>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 line-clamp-2 mb-2">{skill.describe}</p>
                {skill.global && (
                  <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-green-500/10 text-green-700 dark:text-green-400 border border-green-500/20">
                    {t('skills.global')}
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2">
              <button
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="px-3 py-1 rounded bg-zinc-300 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 hover:bg-zinc-400 dark:hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
              >
                &lt;
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                <button
                  key={page}
                  onClick={() => setCurrentPage(page)}
                  className={`px-3 py-1 rounded text-sm transition-colors ${
                    currentPage === page
                      ? 'bg-indigo-500 text-white'
                      : 'bg-zinc-300 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 hover:bg-zinc-400 dark:hover:bg-zinc-700'
                  }`}
                >
                  {page}
                </button>
              ))}
              <button
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="px-3 py-1 rounded bg-zinc-300 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 hover:bg-zinc-400 dark:hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
              >
                &gt;
              </button>
              <span className="text-sm text-zinc-500 dark:text-zinc-500 ml-2">
                {t('common.all')} {filteredSkills.length}
              </span>
            </div>
          )}
        </>
      ) : (
        <div className="text-center py-20">
          <div className="text-zinc-500 dark:text-zinc-500 text-lg">{t('skills.noData')}</div>
        </div>
      )}
    </div>
  );
}
