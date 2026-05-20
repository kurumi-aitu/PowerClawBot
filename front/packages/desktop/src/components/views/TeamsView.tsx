import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Users, Search, Plus, Edit2, Trash2, User, Flag, FolderOpen, Download, Upload, FileArchive } from 'lucide-react';
import { useT } from '@/context/LanguageContext';
import { agentsApi, agentGroupsApi } from '@/services';
import type { IAgent, AgentGroup } from '@xyxandwxx/api-gateway';
import { useToast } from '@/components/common/Toast/useToast';
import { useModal } from '@/components/common/Modal/useModal';

export default function TeamsView() {
  const t = useT();
  const toast = useToast();
  const modal = useModal();
  const [groups, setGroups] = useState<AgentGroup[]>([]);
  const [agents, setAgents] = useState<IAgent[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 12;

  // Dialog states
  const [dialogVisible, setDialogVisible] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingGroupName, setEditingGroupName] = useState('');
  const [saving, setSaving] = useState(false);

  // Form state
  const [form, setForm] = useState({
    name: '',
    describe: '',
    entryAgent: '',
    members: [] as string[],
  });

  // Add member dialog
  const [addMemberVisible, setAddMemberVisible] = useState(false);
  const [selectedMember, setSelectedMember] = useState('');

  // Import/Export states
  const [importDialogVisible, setImportDialogVisible] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [conflicts, setConflicts] = useState<any>(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [agentsRes, groupsRes] = await Promise.all([agentsApi.getAll(), agentGroupsApi.getAll()]);

      if (agentsRes.success && agentsRes.data) {
        setAgents(agentsRes.data);
      }

      if (groupsRes.success && groupsRes.data) {
        setGroups(groupsRes.data);
      }
    } catch (error) {
      console.error('Failed to load data:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredGroups = useMemo(() => {
    if (!searchQuery.trim()) return groups;
    const query = searchQuery.toLowerCase();
    return groups.filter(
      group =>
        group.name.toLowerCase().includes(query) ||
        (group.describe && group.describe.toLowerCase().includes(query)) ||
        group.members.some(m => m.toLowerCase().includes(query))
    );
  }, [groups, searchQuery]);

  const paginatedGroups = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredGroups.slice(start, start + pageSize);
  }, [filteredGroups, currentPage]);

  const totalPages = Math.ceil(filteredGroups.length / pageSize);

  const availableEntryAgents = useMemo(() => {
    return agents.filter(a => form.members.includes(a.name) && a.isEnabled !== false);
  }, [agents, form.members]);

  const selectableAgents = useMemo(() => {
    return agents.filter(a => !form.members.includes(a.name));
  }, [agents, form.members]);

  const showCreateDialog = () => {
    setIsEditing(false);
    setEditingGroupName('');
    setForm({ name: '', describe: '', entryAgent: '', members: [] });
    setDialogVisible(true);
  };

  const editGroup = (group: AgentGroup) => {
    setIsEditing(true);
    setEditingGroupName(group.name);
    setForm({
      name: group.name,
      describe: group.describe || '',
      entryAgent: group.entryAgent || '',
      members: [...group.members],
    });
    setDialogVisible(true);
  };

  const saveGroup = async () => {
    if (!form.name.trim()) {
      toast.warning(t('agentGroups.nameRequired'));
      return;
    }
    if (!form.entryAgent) {
      toast.warning(t('agentGroups.entryAgentRequired'));
      return;
    }

    setSaving(true);
    try {
      if (isEditing) {
        // Update group
        const updates: Partial<Pick<AgentGroup, 'name' | 'describe' | 'entryAgent'>> = {};
        if (form.describe !== undefined) updates.describe = form.describe;
        if (form.entryAgent !== undefined) updates.entryAgent = form.entryAgent;

        const res = await agentGroupsApi.update(editingGroupName, updates);
        if (!res.success) {
          toast.error(t('common.saveFailed'));
          return;
        }

        // Sync members
        const originalGroup = groups.find(g => g.name === editingGroupName);
        if (originalGroup) {
          const toAdd = form.members.filter(m => !originalGroup.members.includes(m));
          const toRemove = originalGroup.members.filter(m => !form.members.includes(m));

          for (const agentName of toAdd) {
            await agentGroupsApi.addMember(editingGroupName, agentName);
          }
          for (const agentName of toRemove) {
            await agentGroupsApi.removeMember(editingGroupName, agentName);
          }
        }

        toast.success(t('common.saveSuccess'));
      } else {
        // Create new group
        const res = await agentGroupsApi.create(form.name, form.describe, form.entryAgent);
        if (res.success) {
          // Add members
          for (const agentName of form.members) {
            await agentGroupsApi.addMember(form.name, agentName);
          }
          toast.success(t('common.success'));
        }
      }

      setDialogVisible(false);
      await loadData();
    } catch (error: any) {
      console.error('Failed to save group:', error);
      toast.error(error?.response?.data?.error || t('common.error'));
    } finally {
      setSaving(false);
    }
  };

  const deleteGroup = async (name: string) => {
    const confirmed = await modal.confirm({
      title: t('dialog.deleteTitle'),
      message: t('agentGroups.deleteConfirm', { name }),
      confirmText: t('dialog.delete'),
      cancelText: t('dialog.cancel'),
      type: 'danger',
    });

    if (!confirmed) {
      return;
    }

    try {
      const res = await agentGroupsApi.delete(name);
      if (res.success) {
        await loadData();
      }
    } catch (error) {
      console.error('Failed to delete group:', error);
      toast.error(t('common.error'));
    }
  };

  const openAddMemberDialog = () => {
    setSelectedMember('');
    setAddMemberVisible(true);
  };

  const removeMember = (member: string) => {
    setForm({ ...form, members: form.members.filter(m => m !== member) });
  };

  const confirmAddMember = () => {
    if (selectedMember && !form.members.includes(selectedMember)) {
      setForm({ ...form, members: [...form.members, selectedMember] });
    }
    setSelectedMember('');
    setAddMemberVisible(false);
  };

  const exportGroup = async (groupName: string) => {
    try {
      const response = await agentGroupsApi.export(groupName);

      // response已经是完整的AxiosResponse对象（因为responseType是blob）
      // response.data是Blob对象
      const blob = response.data;

      // 创建下载链接
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${groupName}.zip`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast.success(t('agentGroups.exportSuccess'));
    } catch (error) {
      console.error('Failed to export group:', error);
      toast.error(t('common.error'));
    }
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith('.zip')) {
      toast.warning(t('agentGroups.selectZipFile'));
      return;
    }

    try {
      setImportFile(file);

      // 检查冲突
      const res = await agentGroupsApi.checkImport(file);
      if (res.success && res.data) {
        setConflicts(res.data);
        setImportDialogVisible(true);
      }
    } catch (error) {
      console.error('Failed to check import:', error);
      toast.error(t('common.error'));
    }

    // 清空input以便可以重复选择同一文件
    e.target.value = '';
  };

  const confirmImport = async (overwrite: boolean) => {
    if (!importFile) return;

    setImporting(true);
    try {
      const res = await agentGroupsApi.import(importFile, overwrite);
      if (res.success) {
        toast.success(t('agentGroups.importSuccess'));
        setImportDialogVisible(false);
        setImportFile(null);
        setConflicts(null);
        await loadData();
      }
    } catch (error: any) {
      console.error('Failed to import group:', error);
      toast.error(error?.response?.data?.error || t('common.error'));
    } finally {
      setImporting(false);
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
          <Users className="w-6 h-6 text-indigo-400" /> {t('agentGroups.title')}
        </h2>
        <div className="flex items-center gap-3">
          <div className="relative w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
            <input
              type="text"
              placeholder={t('agentGroups.searchPlaceholder')}
              value={searchQuery}
              onChange={e => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-zinc-200 dark:bg-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-lg pl-10 pr-4 py-2 text-sm text-zinc-800 dark:text-zinc-100 placeholder-zinc-500 dark:placeholder-zinc-500 focus:outline-none focus:border-indigo-500 transition-colors"
            />
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".zip"
            onChange={handleFileSelect}
            className="hidden"
          />
          <button
            onClick={handleImportClick}
            className="flex items-center gap-2 px-4 py-2 bg-zinc-300 dark:bg-zinc-800 hover:bg-zinc-400 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 rounded-lg transition-colors"
          >
            <Upload className="w-4 h-4" />
            {t('agentGroups.import')}
          </button>
          <button
            onClick={showCreateDialog}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
            {t('agentGroups.create')}
          </button>
        </div>
      </div>

      {/* Groups Grid */}
      {paginatedGroups.length > 0 ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
            {paginatedGroups.map(group => (
              <div
                key={group.name}
                className="bg-zinc-200/60 dark:bg-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-lg p-5 hover:border-indigo-500/50 transition-all"
              >
                {/* Header */}
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="flex-shrink-0 w-10 h-10 bg-indigo-500/10 rounded-lg flex items-center justify-center">
                      <FolderOpen className="w-5 h-5 text-indigo-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-base font-semibold text-zinc-800 dark:text-zinc-100 truncate">{group.name}</h4>
                      <p className="text-sm text-zinc-600 dark:text-zinc-400 line-clamp-2">
                        {group.describe || t('agentGroups.noDescribe')}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-1 flex-shrink-0 ml-2">
                    <button
                      onClick={() => editGroup(group)}
                      className="p-1.5 hover:bg-zinc-300 dark:hover:bg-zinc-700 rounded text-zinc-600 dark:text-zinc-400 transition-colors"
                      title={t('agentGroups.edit')}
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => exportGroup(group.name)}
                      className="p-1.5 hover:bg-blue-500/10 rounded text-blue-600 dark:text-blue-400 transition-colors"
                      title={t('agentGroups.export')}
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => deleteGroup(group.name)}
                      className="p-1.5 hover:bg-red-500/10 rounded text-red-600 dark:text-red-400 transition-colors"
                      title={t('dialog.delete')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Meta */}
                <div className="flex gap-4 mb-3 pb-3 border-b border-zinc-300 dark:border-zinc-700 text-sm">
                  <div className="flex items-center gap-2 text-zinc-600 dark:text-zinc-400">
                    <User className="w-4 h-4" />
                    <span>{t('agentGroups.memberCount', { count: group.members.length })}</span>
                  </div>
                  <div className="flex items-center gap-2 text-zinc-600 dark:text-zinc-400">
                    <Flag className="w-4 h-4" />
                    <span className="truncate">
                      {t('agentGroups.entryAgent')}: {group.entryAgent || '-'}
                    </span>
                  </div>
                </div>

                {/* Members */}
                <div className="flex flex-wrap gap-2">
                  {group.members.slice(0, 5).map(member => (
                    <span
                      key={member}
                      className="px-2 py-1 rounded text-xs bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20"
                    >
                      {member}
                    </span>
                  ))}
                  {group.members.length > 5 && (
                    <span className="px-2 py-1 rounded text-xs bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20">
                      +{group.members.length - 5}
                    </span>
                  )}
                  {group.members.length === 0 && (
                    <span className="text-xs text-zinc-500 dark:text-zinc-500">{t('agentGroups.noMembers')}</span>
                  )}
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
                {t('common.all')} {filteredGroups.length}
              </span>
            </div>
          )}
        </>
      ) : (
        <div className="text-center py-20">
          <div className="text-zinc-500 dark:text-zinc-500 text-lg">{t('common.no_data')}</div>
        </div>
      )}

      {/* Create/Edit Dialog */}
      {dialogVisible && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-zinc-900 rounded-lg w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">
                {isEditing ? t('agentGroups.edit') : t('agentGroups.create')}
              </h3>
            </div>

            <div className="p-6 space-y-4">
              {/* Name */}
              <div>
                <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-2">
                  {t('agentGroups.name')}
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                  disabled={isEditing}
                  placeholder={t('agentGroups.namePlaceholder')}
                  className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                />
              </div>

              {/* Describe */}
              <div>
                <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-2">
                  {t('agentGroups.describe')}
                </label>
                <textarea
                  value={form.describe}
                  onChange={e => setForm({ ...form, describe: e.target.value })}
                  placeholder={t('agentGroups.describePlaceholder')}
                  rows={2}
                  className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500 resize-none"
                />
              </div>

              {/* Entry Agent */}
              <div>
                <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-2">
                  {t('agentGroups.entryAgent')}
                </label>
                <select
                  value={form.entryAgent}
                  onChange={e => setForm({ ...form, entryAgent: e.target.value })}
                  className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="">{t('agentGroups.entryAgentPlaceholder')}</option>
                  {availableEntryAgents.map(agent => (
                    <option key={agent.name} value={agent.name}>
                      {agent.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Members */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm font-medium text-zinc-800 dark:text-zinc-200">{t('agentGroups.members')}</label>
                  <button
                    onClick={openAddMemberDialog}
                    className="flex items-center gap-1 px-2 py-1 text-xs bg-indigo-600 hover:bg-indigo-700 text-white rounded transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    {t('agentGroups.addMember')}
                  </button>
                </div>
                <div className="min-h-[60px] p-3 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg">
                  {form.members.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {form.members.map(member => (
                        <span
                          key={member}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20"
                        >
                          {member}
                          <button onClick={() => removeMember(member)} className="hover:text-red-600 dark:hover:text-red-400">
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-zinc-500 dark:text-zinc-500 text-center py-2">
                      {t('agentGroups.noMembersHint')}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="p-6 border-t border-zinc-200 dark:border-zinc-800 flex justify-end gap-3">
              <button
                onClick={() => setDialogVisible(false)}
                className="px-4 py-2 bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-lg transition-colors"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={saveGroup}
                disabled={saving}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-600/50 text-white rounded-lg transition-colors"
              >
                {saving ? t('common.loading') : t('common.save')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Member Dialog */}
      {addMemberVisible && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4">
          <div className="bg-white dark:bg-zinc-900 rounded-lg w-full max-w-md">
            <div className="p-6 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">{t('agentGroups.addMember')}</h3>
            </div>

            <div className="p-6">
              <select
                value={selectedMember}
                onChange={e => setSelectedMember(e.target.value)}
                className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
              >
                <option value="">{t('agentGroups.selectAgentPlaceholder')}</option>
                {selectableAgents.map(agent => (
                  <option key={agent.name} value={agent.name}>
                    {agent.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="p-6 border-t border-zinc-200 dark:border-zinc-800 flex justify-end gap-3">
              <button
                onClick={() => setAddMemberVisible(false)}
                className="px-4 py-2 bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-lg transition-colors"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={confirmAddMember}
                disabled={!selectedMember}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-600/50 text-white rounded-lg transition-colors"
              >
                {t('common.confirm')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Dialog */}
      {importDialogVisible && conflicts && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4">
          <div className="bg-white dark:bg-zinc-900 rounded-lg w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center gap-3">
                <FileArchive className="w-6 h-6 text-indigo-400" />
                <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">{t('agentGroups.importTitle')}</h3>
              </div>
            </div>

            <div className="p-6 space-y-4">
              {/* File Info */}
              <div className="flex items-center gap-2 p-3 bg-zinc-100 dark:bg-zinc-800 rounded-lg">
                <FileArchive className="w-5 h-5 text-zinc-500" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200 truncate">{importFile?.name}</p>
                  <p className="text-xs text-zinc-500">{t('agentGroups.fileSelected')}</p>
                </div>
              </div>

              {/* Group Name */}
              {conflicts.groupName && (
                <div>
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                    {t('agentGroups.name')}: <span className="text-indigo-600 dark:text-indigo-400">{conflicts.groupName}</span>
                  </p>
                </div>
              )}

              {/* Conflicts */}
              {conflicts.hasConflict ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-amber-500 rounded-full"></div>
                    <p className="text-sm font-semibold text-amber-600 dark:text-amber-400">{t('agentGroups.importConflicts')}</p>
                  </div>

                  <div className="space-y-2 text-sm">
                    {conflicts.groupExists && (
                      <div className="p-2 bg-amber-50 dark:bg-amber-900/20 rounded border border-amber-200 dark:border-amber-800">
                        <p className="text-amber-800 dark:text-amber-300">{t('agentGroups.groupExists')}</p>
                      </div>
                    )}

                    {conflicts.conflictingAgents.length > 0 && (
                      <div className="p-3 bg-zinc-100 dark:bg-zinc-800 rounded">
                        <p className="font-medium text-zinc-700 dark:text-zinc-300 mb-2">{t('agentGroups.conflictingAgents')}:</p>
                        <div className="flex flex-wrap gap-2">
                          {conflicts.conflictingAgents.map((name: string) => (
                            <span key={name} className="px-2 py-1 bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 rounded text-xs">
                              {name}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {conflicts.conflictingSkills.length > 0 && (
                      <div className="p-3 bg-zinc-100 dark:bg-zinc-800 rounded">
                        <p className="font-medium text-zinc-700 dark:text-zinc-300 mb-2">{t('agentGroups.conflictingSkills')}:</p>
                        <div className="flex flex-wrap gap-2">
                          {conflicts.conflictingSkills.map((name: string) => (
                            <span key={name} className="px-2 py-1 bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 rounded text-xs">
                              {name}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="p-3 bg-amber-50 dark:bg-amber-900/20 rounded border border-amber-200 dark:border-amber-800">
                    <p className="text-sm text-amber-800 dark:text-amber-300">{t('agentGroups.overwriteWarning')}</p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 p-3 bg-green-50 dark:bg-green-900/20 rounded border border-green-200 dark:border-green-800">
                  <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                  <p className="text-sm text-green-700 dark:text-green-400">{t('agentGroups.noConflicts')}</p>
                </div>
              )}
            </div>

            <div className="p-6 border-t border-zinc-200 dark:border-zinc-800 flex justify-end gap-3">
              <button
                onClick={() => {
                  setImportDialogVisible(false);
                  setImportFile(null);
                  setConflicts(null);
                }}
                disabled={importing}
                className="px-4 py-2 bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-lg transition-colors disabled:opacity-50"
              >
                {t('common.cancel')}
              </button>
              {conflicts.hasConflict ? (
                <button
                  onClick={() => confirmImport(true)}
                  disabled={importing}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:bg-amber-600/50 text-white rounded-lg transition-colors"
                >
                  {importing ? t('agentGroups.importing') : t('agentGroups.overwrite')}
                </button>
              ) : (
                <button
                  onClick={() => confirmImport(false)}
                  disabled={importing}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-600/50 text-white rounded-lg transition-colors"
                >
                  {importing ? t('agentGroups.importing') : t('common.confirm')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
