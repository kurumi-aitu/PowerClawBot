import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Wrench, Search, Sparkles, X, Eye, Pencil, Save, Loader2, Upload } from 'lucide-react';
import MarkdownIt from 'markdown-it';
import { useT } from '@/context/LanguageContext';
import { skillsApi } from '@/services';
import type { ISkill } from '@xyxandwxx/api-gateway';
import { useToast } from '@/components/common/Toast/useToast';

const md = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true,
});

export default function SkillsView() {
  const t = useT();
  const toast = useToast();
  const [skills, setSkills] = useState<ISkill[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 12;

  // 查看面板状态
  const [viewPanelOpen, setViewPanelOpen] = useState(false);
  const [viewingSkill, setViewingSkill] = useState<ISkill | null>(null);

  // 编辑状态
  const [editMode, setEditMode] = useState<'preview' | 'split'>('preview');
  const [saving, setSaving] = useState(false);
  const [editForm, setEditForm] = useState({
    describe: '',
    prompt: '',
  });

  // 导入状态
  const [importing, setImporting] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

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

  const openViewPanel = useCallback((skill: ISkill) => {
    setViewingSkill(skill);
    setEditForm({
      describe: skill.describe || '',
      prompt: skill.prompt || '',
    });
    setEditMode('preview');
    setViewPanelOpen(true);
  }, []);

  const closeViewPanel = useCallback(() => {
    setViewPanelOpen(false);
    setTimeout(() => {
      setViewingSkill(null);
      setEditMode('preview');
    }, 300);
  }, []);

  const saveSkill = async () => {
    if (!viewingSkill) return;

    setSaving(true);
    try {
      const res = await skillsApi.update(viewingSkill.name, {
        describe: editForm.describe,
        prompt: editForm.prompt,
      });
      if (res.success) {
        toast.success(t('common.saveSuccess'));
        await loadSkills();
        // 更新当前查看的技能数据
        setViewingSkill(prev =>
          prev
            ? { ...prev, describe: editForm.describe, prompt: editForm.prompt }
            : null
        );
        setEditMode('preview');
      } else {
        toast.error(t('common.saveFailed'));
      }
    } catch (error) {
      console.error('Failed to save skill:', error);
      toast.error(t('common.error'));
    } finally {
      setSaving(false);
    }
  };

  const promptPreviewHtml = useMemo(() => {
    const prompt = editMode === 'split' ? editForm.prompt : viewingSkill?.prompt || '';
    return md.render(prompt);
  }, [viewingSkill, editForm.prompt, editMode]);

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // 检查文件扩展名
    if (!file.name.toLowerCase().endsWith('.zip')) {
      toast.error(t('skills.invalidFileType') || 'Only .zip files are supported');
      e.target.value = '';
      return;
    }

    setImporting(true);
    try {
      const res = await skillsApi.upload(file);
      if (res.success) {
        toast.success(t('skills.importSuccess') || 'Skill imported successfully');
        await loadSkills();
      } else {
        toast.error(res.error || t('skills.importFailed') || 'Failed to import skill');
      }
    } catch (error: any) {
      console.error('Failed to import skill:', error);
      toast.error(error?.response?.data?.error || t('skills.importFailed') || 'Failed to import skill');
    } finally {
      setImporting(false);
      e.target.value = '';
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
    <div className="flex-1 p-8 overflow-y-auto custom-scrollbar bg-zinc-50 dark:bg-[#050505] relative">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <h2 className="text-2xl font-semibold text-zinc-800 dark:text-zinc-100 flex items-center gap-3">
          <Wrench className="w-6 h-6 text-indigo-400" /> {t('skills.title')}
        </h2>
        <div className="flex items-center gap-3">
          <button
            onClick={handleImportClick}
            disabled={importing}
            className="flex items-center gap-2 px-4 py-2 bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-lg text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {importing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Upload className="w-4 h-4" />
            )}
            {t('skills.import') || '导入'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".zip"
            onChange={handleFileChange}
            className="hidden"
          />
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
                <p className="text-sm text-zinc-600 dark:text-zinc-400 line-clamp-2 mb-3">{skill.describe}</p>

                {/* Tags and Actions */}
                <div className="flex items-center justify-between pt-3 border-t border-zinc-300 dark:border-zinc-700">
                  <div className="flex flex-wrap gap-2">
                    {skill.global && (
                      <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-green-500/10 text-green-700 dark:text-green-400 border border-green-500/20">
                        {t('skills.global')}
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => openViewPanel(skill)}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-zinc-300 dark:bg-zinc-800 hover:bg-zinc-400 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    {t('agents.preview') || '预览'}
                  </button>
                </div>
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

      {/* ===== Slide-out View Panel ===== */}
      <div
        className={`absolute top-0 right-0 h-full w-[min(75vw,1250px)] bg-zinc-100/95 dark:bg-zinc-950/95 backdrop-blur-3xl border-l border-zinc-300 dark:border-zinc-800/50 shadow-2xl transition-transform duration-300 ease-in-out z-50 flex flex-col ${
          viewPanelOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {viewingSkill && (
          <>
            {/* Panel Header */}
            <div className="h-16 flex items-center px-6 border-b border-zinc-300 dark:border-zinc-800/50 justify-between shrink-0">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className="flex-shrink-0 w-10 h-10 bg-indigo-500/10 rounded-lg flex items-center justify-center">
                  <Sparkles className="w-5 h-5 text-indigo-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm truncate">
                    {viewingSkill.name}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-500 truncate">{viewingSkill.describe}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                {editMode === 'preview' ? (
                  <button
                    onClick={() => setEditMode('split')}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-lg transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    {t('common.edit') || '编辑'}
                  </button>
                ) : (
                  <button
                    onClick={saveSkill}
                    disabled={saving}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-600/50 text-white rounded-lg text-xs transition-colors"
                  >
                    {saving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    {t('common.save') || '保存'}
                  </button>
                )}
                <button
                  onClick={closeViewPanel}
                  className="text-zinc-400 dark:text-zinc-500 hover:text-zinc-600 dark:hover:text-zinc-300 p-1.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Panel Content */}
            <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
              <div className="space-y-4">
                {/* Basic Info */}
                <div className="p-4 bg-zinc-200/60 dark:bg-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-lg">
                  <div className="flex items-center gap-2 mb-2">
                    <h4 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                      {t('skills.name') || '技能名称'}
                    </h4>
                  </div>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">{viewingSkill.name}</p>
                </div>

                {/* Description - editable in edit mode */}
                <div className="p-4 bg-zinc-200/60 dark:bg-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-lg">
                  <div className="flex items-center gap-2 mb-2">
                    <h4 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                      {t('agents.description') || '描述'}
                    </h4>
                  </div>
                  {editMode === 'split' ? (
                    <textarea
                      value={editForm.describe}
                      onChange={e => setEditForm(prev => ({ ...prev, describe: e.target.value }))}
                      rows={3}
                      className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500 resize-none font-mono leading-relaxed"
                    />
                  ) : (
                    <p className="text-sm text-zinc-600 dark:text-zinc-400">{viewingSkill.describe}</p>
                  )}
                </div>

                {/* Prompt Content */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-indigo-400" />
                      {t('skills.prompt') || '技能提示词'}
                    </h4>
                    {editMode === 'split' && (
                      <button
                        onClick={() => setEditMode('preview')}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-lg transition-colors"
                      >
                        <Eye className="w-3 h-3" />
                        {t('agents.closeEdit') || '关闭编辑'}
                      </button>
                    )}
                  </div>
                  {editMode === 'split' ? (
                    <div className="flex gap-4 min-h-[300px]">
                      {/* 左侧编辑区 */}
                      <div className="flex-1 flex flex-col min-w-0">
                        <label className="text-xs text-zinc-500 dark:text-zinc-500 mb-1">{t('agents.editMode') || '编辑'}</label>
                        <textarea
                          value={editForm.prompt}
                          onChange={e => setEditForm(prev => ({ ...prev, prompt: e.target.value }))}
                          className="flex-1 w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500 resize-none font-mono leading-relaxed custom-scrollbar"
                        />
                      </div>
                      {/* 右侧预览区 */}
                      <div className="flex-1 flex flex-col min-w-0">
                        <label className="text-xs text-zinc-500 dark:text-zinc-500 mb-1">{t('agents.preview') || '预览'}</label>
                        <div className="flex-1 overflow-y-auto custom-scrollbar">
                          <div
                            className="prose prose-sm dark:prose-invert max-w-none px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg min-h-full"
                            dangerouslySetInnerHTML={{ __html: promptPreviewHtml }}
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div
                      className="prose prose-sm dark:prose-invert max-w-none px-4 py-3 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg min-h-[200px] overflow-y-auto custom-scrollbar"
                      dangerouslySetInnerHTML={{ __html: promptPreviewHtml }}
                    />
                  )}
                </div>

                {/* Additional Info */}
                <div className="p-4 bg-zinc-200/60 dark:bg-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-lg">
                  <div className="flex items-center gap-2 mb-2">
                    <h4 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                      {t('skills.status') || '状态'}
                    </h4>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span className={`px-2 py-1 rounded text-xs font-medium ${
                      viewingSkill.isEnabled !== false
                        ? 'bg-green-500/10 text-green-700 dark:text-green-400 border border-green-500/20'
                        : 'bg-red-500/10 text-red-700 dark:text-red-400 border border-red-500/20'
                    }`}>
                      {viewingSkill.isEnabled !== false ? t('agents.enabled') || '已启用' : t('agents.disabled') || '已禁用'}
                    </span>
                    {viewingSkill.global && (
                      <span className="px-2 py-1 rounded text-xs font-medium bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20">
                        {t('skills.global') || '全局'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
