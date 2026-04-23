import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Bot, Search, Edit2, Trash2, X, Check, Wand2, Wrench, Brain, Users, BookOpen,
  FileText, Eye, Save, Loader2, Pencil, Plus
} from 'lucide-react';
import MarkdownIt from 'markdown-it';
import { useT } from '@/context/LanguageContext';
import { agentsApi, skillsApi, toolsApi, configApi, knowledgeApi } from '@/services';
import type { IAgent, ISkill, ITools, UseModelContext, IKnowledgeMate } from '@xyxandwxx/common';
import { useToast } from '@/components/common/Toast/useToast';
import { useModal } from '@/components/common/Modal/useModal';

const md = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true,
});

// 配置卡片组件
interface ConfigCardProps {
  title: string;
  description?: string;
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
  disabled?: boolean;
  tags?: React.ReactNode;
}

function ConfigCard({ title, description, enabled, onToggle, disabled, tags }: ConfigCardProps) {
  return (
    <div
      className={`bg-zinc-200/60 dark:bg-zinc-900/50 border rounded-lg p-4 transition-all ${
        enabled
          ? 'border-indigo-500/50 bg-indigo-500/[0.03] dark:bg-indigo-500/[0.05]'
          : 'border-zinc-300 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-700'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <h4 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100 truncate">{title}</h4>
          {description && (
            <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2 mt-1">{description}</p>
          )}
          {tags && <div className="mt-2 flex flex-wrap gap-1">{tags}</div>}
        </div>
        <label className="relative inline-flex items-center cursor-pointer flex-shrink-0 ml-2">
          <input
            type="checkbox"
            checked={enabled}
            onChange={e => onToggle(e.target.checked)}
            disabled={disabled}
            className="sr-only peer"
          />
          <div
            className={`w-9 h-5 rounded-full peer transition-colors ${
              disabled ? 'bg-zinc-300 dark:bg-zinc-700 cursor-not-allowed' : ''
            } ${enabled && !disabled ? 'bg-indigo-500' : 'bg-zinc-400 dark:bg-zinc-700'}`}
          >
            <div
              className={`absolute top-[2px] left-[2px] bg-white w-4 h-4 rounded-full transition-transform ${
                enabled ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </div>
        </label>
      </div>
    </div>
  );
}

// Tab 定义
const TAB_DEFS = [
  { key: 'role', label: 'agents.role_config', icon: FileText },
  { key: 'skills', label: 'agents.skills_config', icon: Wand2 },
  { key: 'tools', label: 'agents.tools_config', icon: Wrench },
  { key: 'models', label: 'agents.models_config', icon: Brain },
  { key: 'subAgents', label: 'agents.sub_agents_config', icon: Users },
  { key: 'knowledge', label: 'agents.knowledge_config', icon: BookOpen },
  { key: 'overview', label: 'agents.overview', icon: Eye },
];

export default function AgentsView() {
  const t = useT();
  const toast = useToast();
  const modal = useModal();

  // ===== 列表状态 =====
  const [agents, setAgents] = useState<IAgent[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 12;

  // ===== 编辑面板状态 =====
  const [editPanelOpen, setEditPanelOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<IAgent | null>(null);
  const [activeTab, setActiveTab] = useState('role');
  const [saving, setSaving] = useState(false);

  // ===== 创建智能体状态 =====
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    describe: '',
  });
  const [creating, setCreating] = useState(false);

  // ===== 编辑表单 =====
  const [editForm, setEditForm] = useState({
    systemPrompt: '',
    skills: [] as string[],
    tools: [] as string[],
    models: [] as string[],
    subAgents: [] as string[],
    knowledgeIds: [] as string[],
    allowAllAgents: false,
    allowAllTools: true,
    allowAllSkills: true,
  });

  // ===== 可用资源 =====
  const [availableSkills, setAvailableSkills] = useState<ISkill[]>([]);
  const [availableTools, setAvailableTools] = useState<ITools[]>([]);
  const [configuredModels, setConfiguredModels] = useState<UseModelContext[]>([]);
  const [availableKnowledge, setAvailableKnowledge] = useState<IKnowledgeMate[]>([]);
  const [resourcesLoaded, setResourcesLoaded] = useState(false);
  const [loadingResources, setLoadingResources] = useState(false);

  // 技能搜索
  const [skillsSearch, setSkillsSearch] = useState('');
  // 工具搜索
  const [toolsSearch, setToolsSearch] = useState('');
  // 知识库搜索
  const [knowledgeSearch, setKnowledgeSearch] = useState('');
  const [knowledgePage, setKnowledgePage] = useState(1);
  const knowledgePageSize = 12;

  // 编辑面板分页
  const [skillsPage, setSkillsPage] = useState(1);
  const [toolsPage, setToolsPage] = useState(1);
  const [modelsPage, setModelsPage] = useState(1);
  const [subAgentsPage, setSubAgentsPage] = useState(1);
  const editPanelPageSize = 6;

  // Role tab 编辑模式: 'preview' | 'split'
  const [roleMode, setRoleMode] = useState<'preview' | 'split'>('preview');

  // ===== 初始化加载 =====
  useEffect(() => {
    loadAgents();
  }, []);

  const loadAgents = async () => {
    try {
      setLoading(true);
      const res = await agentsApi.getAll();
      if (res.success && res.data) {
        setAgents(res.data);
      }
    } catch (error) {
      console.error('Failed to load agents:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadAllResources = async () => {
    if (resourcesLoaded || loadingResources) return;
    setLoadingResources(true);
    try {
      const [skillsRes, toolsRes, configRes, knowledgeRes] = await Promise.all([
        skillsApi.getAll(),
        toolsApi.getAll(),
        configApi.get(),
        knowledgeApi.getAll(),
      ]);

      if (skillsRes.success && skillsRes.data) {
        setAvailableSkills(skillsRes.data);
      }
      if (toolsRes.success && toolsRes.data) {
        setAvailableTools(toolsRes.data);
      }
      if (configRes.success && configRes.data?.useModelContext) {
        setConfiguredModels(configRes.data.useModelContext);
      }
      if (knowledgeRes.success && knowledgeRes.data) {
        setAvailableKnowledge(knowledgeRes.data);
      }
      setResourcesLoaded(true);
    } catch (error) {
      console.error('Failed to load resources:', error);
    } finally {
      setLoadingResources(false);
    }
  };

  // ===== 列表计算 =====
  const filteredAgents = useMemo(() => {
    if (!searchQuery.trim()) return agents;
    const query = searchQuery.toLowerCase();
    return agents.filter(
      agent =>
        agent.name.toLowerCase().includes(query) ||
        (agent.describe && agent.describe.toLowerCase().includes(query))
    );
  }, [agents, searchQuery]);

  const paginatedAgents = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredAgents.slice(start, start + pageSize);
  }, [filteredAgents, currentPage]);

  const totalPages = Math.ceil(filteredAgents.length / pageSize);

  // ===== 编辑面板操作 =====
  const openEditPanel = useCallback(
    async (agent: IAgent) => {
      setEditingAgent(agent);
      setEditForm({
        systemPrompt: agent.systemPrompt || '',
        skills: [...(agent.skills || [])],
        tools: [...(agent.tools || [])],
        models: [...(agent.models || [])],
        subAgents: [...(agent.subAgents || [])],
        knowledgeIds: [...(agent.knowledgeIds || [])],
        allowAllAgents: agent.allowAllAgents ?? false,
        allowAllTools: agent.allowAllTools ?? true,
        allowAllSkills: agent.allowAllSkills ?? true,
      });
      setActiveTab('role');
      setRoleMode('preview');
      setKnowledgeSearch('');
      setKnowledgePage(1);
      setSkillsPage(1);
      setToolsPage(1);
      setModelsPage(1);
      setSubAgentsPage(1);
      await loadAllResources();
      setEditPanelOpen(true);
    },
    [resourcesLoaded, loadingResources]
  );

  const closeEditPanel = useCallback(() => {
    setEditPanelOpen(false);
    // 延迟清除编辑状态，让动画完成
    setTimeout(() => {
      setEditingAgent(null);
    }, 300);
  }, []);

  const saveAgent = async () => {
    if (!editingAgent) return;

    setSaving(true);
    try {
      const updateData = {
        systemPrompt: editForm.systemPrompt,
        skills: editForm.skills,
        tools: editForm.tools,
        models: editForm.models,
        subAgents: editForm.subAgents,
        knowledgeIds: editForm.knowledgeIds,
        allowAllAgents: editForm.allowAllAgents,
        allowAllTools: editForm.allowAllTools,
        allowAllSkills: editForm.allowAllSkills,
      };

      const res = await agentsApi.update(editingAgent.name, updateData);
      if (res.success) {
        toast.success(t('common.saveSuccess'));
        await loadAgents();
      } else {
        toast.error(t('common.saveFailed'));
      }
    } catch (error) {
      console.error('Failed to save agent:', error);
      toast.error(t('common.error'));
    } finally {
      setSaving(false);
    }
  };

  const createAgent = async () => {
    if (!createForm.name.trim()) {
      toast.error(t('agents.nameRequired') || 'Agent name is required');
      return;
    }
    if (!createForm.describe.trim()) {
      toast.error(t('agents.describeRequired') || 'Agent description is required');
      return;
    }

    setCreating(true);
    try {
      const newAgent: IAgent = {
        name: createForm.name.trim(),
        describe: createForm.describe.trim(),
        systemPrompt: `You are ${createForm.name.trim()}, ${createForm.describe.trim()}`,
        tools: [],
        skills: [],
        models: [],
        subAgents: [],
        knowledgeIds: [],
        allowAllAgents: false,
        allowAllTools: true,
        allowAllSkills: true,
        isEnabled: true,
      };

      const res = await agentsApi.create(newAgent);
      if (res.success) {
        toast.success(t('common.createSuccess') || 'Agent created successfully');
        setCreateModalOpen(false);
        setCreateForm({ name: '', describe: '' });
        await loadAgents();
        // 自动打开编辑面板
        if (res.data) {
          openEditPanel(res.data);
        }
      } else {
        toast.error(t('common.createFailed') || 'Failed to create agent');
      }
    } catch (error) {
      console.error('Failed to create agent:', error);
      toast.error(t('common.error'));
    } finally {
      setCreating(false);
    }
  };

  const deleteAgent = async (agent: IAgent) => {
    if (agent.name === 'main') return;

    const confirmed = await modal.confirm({
      title: t('dialog.deleteTitle'),
      message: t('agents.deleteConfirm', { name: agent.name }),
      confirmText: t('dialog.delete'),
      cancelText: t('dialog.cancel'),
      type: 'danger',
    });

    if (!confirmed) {
      return;
    }

    try {
      const res = await agentsApi.delete(agent.name);
      if (res.success) {
        toast.success(t('common.deleteSuccess'));
        if (editingAgent?.name === agent.name) {
          closeEditPanel();
        }
        await loadAgents();
      }
    } catch (error) {
      console.error('Failed to delete agent:', error);
      toast.error(t('common.error'));
    }
  };

  const toggleAgentEnabled = async (name: string, enabled: boolean) => {
    try {
      const res = await agentsApi.disable(name, !enabled);
      if (res.success) {
        await loadAgents();
      }
    } catch (error) {
      console.error('Failed to toggle agent:', error);
      toast.error(t('common.error'));
    }
  };

  // ===== 表单操作辅助 =====
  const toggleItem = (field: keyof typeof editForm, item: string, enabled: boolean) => {
    const arr = [...(editForm[field] as string[])];
    if (enabled && !arr.includes(item)) {
      arr.push(item);
    } else if (!enabled) {
      const idx = arr.indexOf(item);
      if (idx > -1) arr.splice(idx, 1);
    }
    setEditForm(prev => ({ ...prev, [field]: arr }));
  };

  const toggleBoolean = (field: 'allowAllAgents' | 'allowAllTools' | 'allowAllSkills', value: boolean) => {
    setEditForm(prev => ({ ...prev, [field]: value }));
  };

  // ===== 技能过滤 =====
  const filteredSkills = useMemo(() => {
    let result = availableSkills;
    if (skillsSearch.trim()) {
      const query = skillsSearch.toLowerCase();
      result = availableSkills.filter(s => {
        if (s.name.toLowerCase().includes(query)) return true;
        if (s.describe?.toLowerCase().includes(query)) return true;
        return false;
      });
    }
    return [...result].sort((a, b) => {
      const aSelected = editForm.skills.includes(a.name) ? 1 : 0;
      const bSelected = editForm.skills.includes(b.name) ? 1 : 0;
      return bSelected - aSelected;
    });
  }, [availableSkills, skillsSearch, editForm.skills]);

  // ===== 工具过滤 =====
  const filteredTools = useMemo(() => {
    let result = availableTools;
    if (toolsSearch.trim()) {
      const query = toolsSearch.toLowerCase();
      result = availableTools.filter(tool => {
        if (tool.name.toLowerCase().includes(query)) return true;
        if (tool.describe?.toLowerCase().includes(query)) return true;
        return false;
      });
    }
    return [...result].sort((a, b) => {
      const aSelected = editForm.tools.includes(a.name) ? 1 : 0;
      const bSelected = editForm.tools.includes(b.name) ? 1 : 0;
      return bSelected - aSelected;
    });
  }, [availableTools, toolsSearch, editForm.tools]);

  // ===== 技能分页 =====
  const paginatedSkills = useMemo(() => {
    const start = (skillsPage - 1) * editPanelPageSize;
    return filteredSkills.slice(start, start + editPanelPageSize);
  }, [filteredSkills, skillsPage]);

  const skillsTotalPages = Math.ceil(filteredSkills.length / editPanelPageSize);

  // ===== 工具分页 =====
  const paginatedTools = useMemo(() => {
    const start = (toolsPage - 1) * editPanelPageSize;
    return filteredTools.slice(start, start + editPanelPageSize);
  }, [filteredTools, toolsPage]);

  const toolsTotalPages = Math.ceil(filteredTools.length / editPanelPageSize);

  // ===== 计算可选项 =====
  const availableSubAgents = useMemo(() => {
    if (!editingAgent) return [];
    return agents.filter(a => a.name !== editingAgent.name);
  }, [agents, editingAgent]);

  // ===== 模型分页 =====
  const paginatedModels = useMemo(() => {
    const start = (modelsPage - 1) * editPanelPageSize;
    return configuredModels.slice(start, start + editPanelPageSize);
  }, [configuredModels, modelsPage]);

  const modelsTotalPages = Math.ceil(configuredModels.length / editPanelPageSize);

  // ===== 子智能体分页 =====
  const paginatedSubAgents = useMemo(() => {
    const start = (subAgentsPage - 1) * editPanelPageSize;
    return availableSubAgents.slice(start, start + editPanelPageSize);
  }, [availableSubAgents, subAgentsPage]);

  const subAgentsTotalPages = Math.ceil(availableSubAgents.length / editPanelPageSize);

  // ===== 知识库过滤 =====
  const filteredKnowledge = useMemo(() => {
    if (!knowledgeSearch.trim()) return availableKnowledge;
    const query = knowledgeSearch.toLowerCase();
    return availableKnowledge.filter(k => {
      if (k.name.toLowerCase().includes(query)) return true;
      if (k.description?.toLowerCase().includes(query)) return true;
      if (k.tags?.some(tag => tag.toLowerCase().includes(query))) return true;
      return false;
    });
  }, [availableKnowledge, knowledgeSearch]);

  const paginatedKnowledge = useMemo(() => {
    const start = (knowledgePage - 1) * knowledgePageSize;
    return filteredKnowledge.slice(start, start + knowledgePageSize);
  }, [filteredKnowledge, knowledgePage]);

  const knowledgeTotalPages = Math.ceil(filteredKnowledge.length / knowledgePageSize);

  // 角色配置的 Markdown 预览
  const rolePreviewHtml = useMemo(() => {
    return md.render(editForm.systemPrompt || '');
  }, [editForm.systemPrompt]);

  // ===== 渲染 Tab 内容 =====
  const renderTabContent = () => {
    if (!editingAgent) return null;

    switch (activeTab) {
      case 'role': {
        if (roleMode === 'preview') {
          return (
            <div className="h-full flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                  {t('agents.system_prompt')}
                </span>
                <button
                  onClick={() => setRoleMode('split')}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-lg transition-colors"
                >
                  <Pencil className="w-3 h-3" />
                  {t('agents.editMode')}
                </button>
              </div>
              <div className="flex-1 overflow-y-auto custom-scrollbar">
                <div
                  className="prose prose-sm dark:prose-invert max-w-none px-4 py-3 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg min-h-[200px]"
                  dangerouslySetInnerHTML={{ __html: rolePreviewHtml }}
                />
              </div>
            </div>
          );
        }

        return (
          <div className="h-full flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                {t('agents.system_prompt')}
              </span>
              <button
                onClick={() => setRoleMode('preview')}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-lg transition-colors"
              >
                <Eye className="w-3 h-3" />
                {t('agents.closeEdit')}
              </button>
            </div>
            <div className="flex-1 flex gap-4 min-h-0">
              {/* 左侧编辑区 */}
              <div className="flex-1 flex flex-col min-w-0">
                <label className="text-xs text-zinc-500 dark:text-zinc-500 mb-1">{t('agents.editMode')}</label>
                <textarea
                  value={editForm.systemPrompt}
                  onChange={e => setEditForm(prev => ({ ...prev, systemPrompt: e.target.value }))}
                  className="flex-1 w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500 resize-none font-mono leading-relaxed custom-scrollbar"
                />
              </div>
              {/* 右侧预览区 */}
              <div className="flex-1 flex flex-col min-w-0">
                <label className="text-xs text-zinc-500 dark:text-zinc-500 mb-1">{t('agents.preview')}</label>
                <div className="flex-1 overflow-y-auto custom-scrollbar">
                  <div
                    className="prose prose-sm dark:prose-invert max-w-none px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg min-h-full"
                    dangerouslySetInnerHTML={{ __html: rolePreviewHtml }}
                  />
                </div>
              </div>
            </div>
          </div>
        );
      }

      case 'skills':
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 bg-zinc-200/60 dark:bg-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-lg">
              <div>
                <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">{t('agents.allow_all_skills')}</span>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">{t('agents.allow_all_skills_desc')}</p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
                <input
                  type="checkbox"
                  checked={editForm.allowAllSkills}
                  onChange={e => toggleBoolean('allowAllSkills', e.target.checked)}
                  className="sr-only peer"
                />
                <div className={`w-11 h-6 rounded-full peer transition-colors ${editForm.allowAllSkills ? 'bg-indigo-500' : 'bg-zinc-400 dark:bg-zinc-700'}`}>
                  <div className={`absolute top-[2px] left-[2px] bg-white w-5 h-5 rounded-full transition-transform ${editForm.allowAllSkills ? 'translate-x-5' : 'translate-x-0'}`} />
                </div>
              </label>
            </div>
            {/* 技能搜索 */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
              <input
                type="text"
                placeholder={t('common.search')}
                value={skillsSearch}
                onChange={e => {
                  setSkillsSearch(e.target.value);
                  setSkillsPage(1);
                }}
                className="w-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg pl-10 pr-4 py-2 text-sm text-zinc-800 dark:text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-indigo-500"
              />
            </div>
            {loadingResources ? (
              <div className="text-center py-10 text-zinc-500">{t('common.loading')}</div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3">
                  {paginatedSkills.map(skill => (
                    <ConfigCard
                      key={skill.name}
                      title={skill.name}
                      description={skill.describe}
                      enabled={editForm.skills.includes(skill.name)}
                      disabled={editForm.allowAllSkills}
                      onToggle={checked => toggleItem('skills', skill.name, checked)}
                    />
                  ))}
                  {paginatedSkills.length === 0 && (
                    <div className="text-center py-8 text-zinc-500 text-sm">{t('common.no_data') || 'No data'}</div>
                  )}
                </div>
                {/* 技能分页 */}
                {skillsTotalPages > 1 && (
                  <div className="flex items-center justify-center gap-2 pt-4">
                    <button
                      onClick={() => setSkillsPage(p => Math.max(1, p - 1))}
                      disabled={skillsPage === 1}
                      className="px-3 py-1 rounded bg-zinc-300 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 hover:bg-zinc-400 dark:hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                    >
                      &lt;
                    </button>
                    {Array.from({ length: skillsTotalPages }, (_, i) => i + 1).map(page => (
                      <button
                        key={page}
                        onClick={() => setSkillsPage(page)}
                        className={`px-3 py-1 rounded text-sm transition-colors ${
                          skillsPage === page
                            ? 'bg-indigo-500 text-white'
                            : 'bg-zinc-300 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 hover:bg-zinc-400 dark:hover:bg-zinc-700'
                        }`}
                      >
                        {page}
                      </button>
                    ))}
                    <button
                      onClick={() => setSkillsPage(p => Math.min(skillsTotalPages, p + 1))}
                      disabled={skillsPage === skillsTotalPages}
                      className="px-3 py-1 rounded bg-zinc-300 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 hover:bg-zinc-400 dark:hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                    >
                      &gt;
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        );

      case 'tools':
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 bg-zinc-200/60 dark:bg-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-lg">
              <div>
                <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">{t('agents.allow_all_tools')}</span>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">{t('agents.allow_all_tools_desc')}</p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
                <input
                  type="checkbox"
                  checked={editForm.allowAllTools}
                  onChange={e => toggleBoolean('allowAllTools', e.target.checked)}
                  className="sr-only peer"
                />
                <div className={`w-11 h-6 rounded-full peer transition-colors ${editForm.allowAllTools ? 'bg-indigo-500' : 'bg-zinc-400 dark:bg-zinc-700'}`}>
                  <div className={`absolute top-[2px] left-[2px] bg-white w-5 h-5 rounded-full transition-transform ${editForm.allowAllTools ? 'translate-x-5' : 'translate-x-0'}`} />
                </div>
              </label>
            </div>
            {/* 工具搜索 */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
              <input
                type="text"
                placeholder={t('common.search')}
                value={toolsSearch}
                onChange={e => {
                  setToolsSearch(e.target.value);
                  setToolsPage(1);
                }}
                className="w-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg pl-10 pr-4 py-2 text-sm text-zinc-800 dark:text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-indigo-500"
              />
            </div>
            {loadingResources ? (
              <div className="text-center py-10 text-zinc-500">{t('common.loading')}</div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3">
                  {paginatedTools.map(tool => (
                    <ConfigCard
                      key={tool.name}
                      title={tool.name}
                      description={tool.describe}
                      enabled={editForm.tools.includes(tool.name)}
                      disabled={editForm.allowAllTools}
                      onToggle={checked => toggleItem('tools', tool.name, checked)}
                    />
                  ))}
                  {paginatedTools.length === 0 && (
                    <div className="text-center py-8 text-zinc-500 text-sm">{t('common.no_data') || 'No data'}</div>
                  )}
                </div>
                {/* 工具分页 */}
                {toolsTotalPages > 1 && (
                  <div className="flex items-center justify-center gap-2 pt-4">
                    <button
                      onClick={() => setToolsPage(p => Math.max(1, p - 1))}
                      disabled={toolsPage === 1}
                      className="px-3 py-1 rounded bg-zinc-300 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 hover:bg-zinc-400 dark:hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                    >
                      &lt;
                    </button>
                    {Array.from({ length: toolsTotalPages }, (_, i) => i + 1).map(page => (
                      <button
                        key={page}
                        onClick={() => setToolsPage(page)}
                        className={`px-3 py-1 rounded text-sm transition-colors ${
                          toolsPage === page
                            ? 'bg-indigo-500 text-white'
                            : 'bg-zinc-300 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 hover:bg-zinc-400 dark:hover:bg-zinc-700'
                        }`}
                      >
                        {page}
                      </button>
                    ))}
                    <button
                      onClick={() => setToolsPage(p => Math.min(toolsTotalPages, p + 1))}
                      disabled={toolsPage === toolsTotalPages}
                      className="px-3 py-1 rounded bg-zinc-300 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 hover:bg-zinc-400 dark:hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                    >
                      &gt;
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        );

      case 'models':
        return (
          <div className="space-y-4">
            {loadingResources ? (
              <div className="text-center py-10 text-zinc-500">{t('common.loading')}</div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3">
                  {paginatedModels.map(model => (
                    <ConfigCard
                      key={model.id}
                      title={model.id}
                      description={`${t('models.temperature')}: ${model.temperature ?? 1}`}
                      enabled={editForm.models.includes(model.id)}
                      onToggle={checked => toggleItem('models', model.id, checked)}
                    />
                  ))}
                  {paginatedModels.length === 0 && (
                    <div className="text-center py-8 text-zinc-500 text-sm">{t('common.no_data') || 'No data'}</div>
                  )}
                </div>
                {/* 模型分页 */}
                {modelsTotalPages > 1 && (
                  <div className="flex items-center justify-center gap-2 pt-4">
                    <button
                      onClick={() => setModelsPage(p => Math.max(1, p - 1))}
                      disabled={modelsPage === 1}
                      className="px-3 py-1 rounded bg-zinc-300 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 hover:bg-zinc-400 dark:hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                    >
                      &lt;
                    </button>
                    {Array.from({ length: modelsTotalPages }, (_, i) => i + 1).map(page => (
                      <button
                        key={page}
                        onClick={() => setModelsPage(page)}
                        className={`px-3 py-1 rounded text-sm transition-colors ${
                          modelsPage === page
                            ? 'bg-indigo-500 text-white'
                            : 'bg-zinc-300 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 hover:bg-zinc-400 dark:hover:bg-zinc-700'
                        }`}
                      >
                        {page}
                      </button>
                    ))}
                    <button
                      onClick={() => setModelsPage(p => Math.min(modelsTotalPages, p + 1))}
                      disabled={modelsPage === modelsTotalPages}
                      className="px-3 py-1 rounded bg-zinc-300 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 hover:bg-zinc-400 dark:hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                    >
                      &gt;
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        );

      case 'subAgents':
        return (
          <div className="space-y-6">
            <div className="flex items-center justify-between p-4 bg-zinc-200/60 dark:bg-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-lg">
              <div>
                <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">{t('agents.allow_all_agents')}</span>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">{t('agents.allow_all_agents_desc')}</p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
                <input
                  type="checkbox"
                  checked={editForm.allowAllAgents}
                  onChange={e => toggleBoolean('allowAllAgents', e.target.checked)}
                  className="sr-only peer"
                />
                <div className={`w-11 h-6 rounded-full peer transition-colors ${editForm.allowAllAgents ? 'bg-indigo-500' : 'bg-zinc-400 dark:bg-zinc-700'}`}>
                  <div className={`absolute top-[2px] left-[2px] bg-white w-5 h-5 rounded-full transition-transform ${editForm.allowAllAgents ? 'translate-x-5' : 'translate-x-0'}`} />
                </div>
              </label>
            </div>
            {availableSubAgents.length === 0 ? (
              <div className="text-center py-10 text-zinc-500">{t('agents.no_sub_agents')}</div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3">
                  {paginatedSubAgents.map(agent => (
                    <ConfigCard
                      key={agent.name}
                      title={agent.name}
                      description={agent.describe}
                      enabled={editForm.subAgents.includes(agent.name)}
                      disabled={editForm.allowAllAgents}
                      onToggle={checked => toggleItem('subAgents', agent.name, checked)}
                    />
                  ))}
                </div>
                {/* 子智能体分页 */}
                {subAgentsTotalPages > 1 && (
                  <div className="flex items-center justify-center gap-2 pt-4">
                    <button
                      onClick={() => setSubAgentsPage(p => Math.max(1, p - 1))}
                      disabled={subAgentsPage === 1}
                      className="px-3 py-1 rounded bg-zinc-300 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 hover:bg-zinc-400 dark:hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                    >
                      &lt;
                    </button>
                    {Array.from({ length: subAgentsTotalPages }, (_, i) => i + 1).map(page => (
                      <button
                        key={page}
                        onClick={() => setSubAgentsPage(page)}
                        className={`px-3 py-1 rounded text-sm transition-colors ${
                          subAgentsPage === page
                            ? 'bg-indigo-500 text-white'
                            : 'bg-zinc-300 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 hover:bg-zinc-400 dark:hover:bg-zinc-700'
                        }`}
                      >
                        {page}
                      </button>
                    ))}
                    <button
                      onClick={() => setSubAgentsPage(p => Math.min(subAgentsTotalPages, p + 1))}
                      disabled={subAgentsPage === subAgentsTotalPages}
                      className="px-3 py-1 rounded bg-zinc-300 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 hover:bg-zinc-400 dark:hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                    >
                      &gt;
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        );

      case 'knowledge':
        return (
          <div className="space-y-4">
            {/* 搜索框 */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
              <input
                type="text"
                placeholder={t('agents.search_knowledge') || 'Search knowledge bases...'}
                value={knowledgeSearch}
                onChange={e => {
                  setKnowledgeSearch(e.target.value);
                  setKnowledgePage(1);
                }}
                className="w-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg pl-10 pr-4 py-2 text-sm text-zinc-800 dark:text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            {loadingResources ? (
              <div className="text-center py-10 text-zinc-500">{t('common.loading')}</div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3">
                  {paginatedKnowledge.map(knowledge => (
                    <ConfigCard
                      key={knowledge.id}
                      title={knowledge.name}
                      description={knowledge.description}
                      enabled={editForm.knowledgeIds.includes(knowledge.id!)}
                      onToggle={checked => toggleItem('knowledgeIds', knowledge.id!, checked)}
                      tags={
                        knowledge.tags && knowledge.tags.length > 0
                          ? knowledge.tags.map(tag => (
                              <span
                                key={tag}
                                className="px-1.5 py-0.5 text-[10px] rounded bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-500/20"
                              >
                                {tag}
                              </span>
                            ))
                          : undefined
                      }
                    />
                  ))}
                </div>

                {/* 分页 */}
                {knowledgeTotalPages > 1 && (
                  <div className="flex items-center justify-center gap-2 pt-4">
                    <button
                      onClick={() => setKnowledgePage(p => Math.max(1, p - 1))}
                      disabled={knowledgePage === 1}
                      className="px-3 py-1 rounded bg-zinc-300 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 hover:bg-zinc-400 dark:hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                    >
                      &lt;
                    </button>
                    {Array.from({ length: knowledgeTotalPages }, (_, i) => i + 1).map(page => (
                      <button
                        key={page}
                        onClick={() => setKnowledgePage(page)}
                        className={`px-3 py-1 rounded text-sm transition-colors ${
                          knowledgePage === page
                            ? 'bg-indigo-500 text-white'
                            : 'bg-zinc-300 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 hover:bg-zinc-400 dark:hover:bg-zinc-700'
                        }`}
                      >
                        {page}
                      </button>
                    ))}
                    <button
                      onClick={() => setKnowledgePage(p => Math.min(knowledgeTotalPages, p + 1))}
                      disabled={knowledgePage === knowledgeTotalPages}
                      className="px-3 py-1 rounded bg-zinc-300 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 hover:bg-zinc-400 dark:hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                    >
                      &gt;
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        );

      case 'overview':
        return (
          <div className="space-y-6">
            {/* 基本信息 */}
            <div className="space-y-4">
              <div className="flex items-center gap-4 p-4 bg-zinc-200/60 dark:bg-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-lg">
                <div className="flex-shrink-0 w-14 h-14 bg-indigo-500/10 rounded-lg flex items-center justify-center text-sm font-bold text-indigo-600 dark:text-indigo-400">
                  {editingAgent.name.slice(0, 2)}
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">{editingAgent.name}</h3>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">{editingAgent.describe}</p>
                </div>
              </div>

              {/* 配置摘要 */}
              <div className="grid grid-cols-1 gap-3">
                {/* Skills */}
                <div className="p-4 bg-zinc-200/60 dark:bg-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-lg">
                  <h4 className="text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-2">{t('agents.skills_config')}</h4>
                  <div className="flex flex-wrap gap-2">
                    {editForm.allowAllSkills ? (
                      <span className="text-xs text-zinc-500">{t('agents.all_skills_allowed') || 'All skills allowed'}</span>
                    ) : editForm.skills.length > 0 ? (
                      editForm.skills.map(skill => (
                        <span key={skill} className="px-2 py-1 rounded text-xs bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20">
                          {skill}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-zinc-500">{t('agents.no_skills')}</span>
                    )}
                  </div>
                </div>

                {/* Tools */}
                <div className="p-4 bg-zinc-200/60 dark:bg-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-lg">
                  <h4 className="text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-2">{t('agents.tools_config')}</h4>
                  <div className="flex flex-wrap gap-2">
                    {editForm.allowAllTools ? (
                      <span className="text-xs text-zinc-500">{t('agents.all_tools_allowed') || 'All tools allowed'}</span>
                    ) : editForm.tools.length > 0 ? (
                      editForm.tools.map(tool => (
                        <span key={tool} className="px-2 py-1 rounded text-xs bg-green-500/10 text-green-700 dark:text-green-400 border border-green-500/20">
                          {tool}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-zinc-500">{t('agents.no_tools')}</span>
                    )}
                  </div>
                </div>

                {/* Models */}
                <div className="p-4 bg-zinc-200/60 dark:bg-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-lg">
                  <h4 className="text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-2">{t('agents.models_config')}</h4>
                  <div className="flex flex-wrap gap-2">
                    {editForm.models.length > 0 ? (
                      editForm.models.map(model => (
                        <span key={model} className="px-2 py-1 rounded text-xs bg-yellow-500/10 text-yellow-700 dark:text-yellow-400 border border-yellow-500/20">
                          {model}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-zinc-500">{t('agents.no_models')}</span>
                    )}
                  </div>
                </div>

                {/* Sub Agents */}
                <div className="p-4 bg-zinc-200/60 dark:bg-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-lg">
                  <h4 className="text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-2">{t('agents.sub_agents_config')}</h4>
                  <div className="flex flex-wrap gap-2">
                    {editForm.allowAllAgents ? (
                      <span className="text-xs text-zinc-500">{t('agents.all_agents_allowed') || 'All sub-agents allowed'}</span>
                    ) : editForm.subAgents.length > 0 ? (
                      editForm.subAgents.map(subAgent => (
                        <span key={subAgent} className="px-2 py-1 rounded text-xs bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-500/20">
                          {subAgent}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-zinc-500">{t('agents.no_sub_agents')}</span>
                    )}
                  </div>
                </div>

                {/* Knowledge */}
                <div className="p-4 bg-zinc-200/60 dark:bg-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-lg">
                  <h4 className="text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-2">{t('agents.knowledge_config')}</h4>
                  <div className="flex flex-wrap gap-2">
                    {editForm.knowledgeIds.length > 0 ? (
                      editForm.knowledgeIds.map(id => {
                        const knowledge = availableKnowledge.find(k => k.id === id);
                        return (
                          <span key={id} className="px-2 py-1 rounded text-xs bg-orange-500/10 text-orange-700 dark:text-orange-400 border border-orange-500/20">
                            {knowledge?.name || id}
                          </span>
                        );
                      })
                    ) : (
                      <span className="text-xs text-zinc-500">{t('agents.no_knowledge')}</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  // ===== Loading State =====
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
          <Bot className="w-6 h-6 text-indigo-400" /> {t('agents.title')}
        </h2>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setCreateModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            {t('agents.createAgent') || 'Create Agent'}
          </button>
          <div className="relative w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
            <input
              type="text"
              placeholder={t('agents.searchPlaceholder')}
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

      {/* Agents Grid */}
      {paginatedAgents.length > 0 ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
            {paginatedAgents.map(agent => (
              <div
                key={agent.name}
                className={`bg-zinc-200/60 dark:bg-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-lg p-5 hover:border-indigo-500/50 transition-all ${
                  agent.isEnabled === false ? 'opacity-50' : ''
                }`}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="flex-shrink-0 w-12 h-12 bg-indigo-500/10 rounded-lg flex items-center justify-center text-xs font-bold text-indigo-600 dark:text-indigo-400">
                      {agent.name.slice(0, 2)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4
                        className={`text-base font-semibold text-zinc-800 dark:text-zinc-100 truncate flex items-center gap-2 ${
                          agent.isEnabled === false ? 'line-through' : ''
                        }`}
                      >
                        {agent.name}
                        {agent.name === 'main' && (
                          <span className="text-xs px-2 py-0.5 rounded bg-green-500/20 text-green-700 dark:text-green-400 border border-green-500/30 font-normal">
                            DEFAULT
                          </span>
                        )}
                      </h4>
                    </div>
                  </div>
                  {agent.name !== 'main' && (
                    <label className="relative inline-flex items-center cursor-pointer flex-shrink-0 ml-3">
                      <input
                        type="checkbox"
                        checked={agent.isEnabled !== false}
                        onChange={e => toggleAgentEnabled(agent.name, e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-zinc-400 dark:bg-zinc-700 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-500"></div>
                    </label>
                  )}
                </div>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 line-clamp-2 mb-3">{agent.describe}</p>

                {/* Agent Stats */}
                <div className="flex flex-wrap gap-2 text-xs mb-3">
                  {agent.skills && agent.skills.length > 0 && (
                    <span className="px-2 py-1 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">
                      {agent.skills.length} {agent.skills.length === 1 ? 'Skill' : 'Skills'}
                    </span>
                  )}
                  {agent.tools && agent.tools.length > 0 && (
                    <span className="px-2 py-1 rounded bg-green-500/10 text-green-400 border border-green-500/20">
                      {agent.tools.length} {agent.tools.length === 1 ? 'Tool' : 'Tools'}
                    </span>
                  )}
                  {agent.models && agent.models.length > 0 && (
                    <span className="px-2 py-1 rounded bg-yellow-500/10 text-yellow-400 border border-yellow-500/20">
                      {agent.models.length} {agent.models.length === 1 ? 'Model' : 'Models'}
                    </span>
                  )}
                </div>

                {/* Actions */}
                <div className="flex items-center justify-end gap-1 pt-3 border-t border-zinc-300 dark:border-zinc-700">
                  <button
                    onClick={() => openEditPanel(agent)}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-zinc-300 dark:bg-zinc-800 hover:bg-zinc-400 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded transition-colors"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    {t('common.edit')}
                  </button>
                  {agent.name !== 'main' && (
                    <button
                      onClick={() => deleteAgent(agent)}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 rounded transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {t('common.delete')}
                    </button>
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
                {t('common.all')} {filteredAgents.length}
              </span>
            </div>
          )}
        </>
      ) : (
        <div className="text-center py-20">
          <div className="text-zinc-500 dark:text-zinc-500 text-lg">{t('agents.noData')}</div>
        </div>
      )}

      {/* ===== Slide-out Edit Panel ===== */}
      <div
        className={`absolute top-0 right-0 h-full w-[min(75vw,1250px)] bg-zinc-100/95 dark:bg-zinc-950/95 backdrop-blur-3xl border-l border-zinc-300 dark:border-zinc-800/50 shadow-2xl transition-transform duration-300 ease-in-out z-50 flex flex-col ${
          editPanelOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {editingAgent && (
          <>
            {/* Panel Header */}
            <div className="h-16 flex items-center px-6 border-b border-zinc-300 dark:border-zinc-800/50 justify-between shrink-0">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className="flex-shrink-0 w-10 h-10 bg-indigo-500/10 rounded-lg flex items-center justify-center text-xs font-bold text-indigo-600 dark:text-indigo-400">
                  {editingAgent.name.slice(0, 2)}
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm truncate">
                    {editingAgent.name}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-500 truncate">{editingAgent.describe}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  onClick={saveAgent}
                  disabled={saving}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-600/50 text-white rounded-lg text-xs transition-colors"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  {t('common.save')}
                </button>
                <button
                  onClick={closeEditPanel}
                  className="text-zinc-400 dark:text-zinc-500 hover:text-zinc-600 dark:hover:text-zinc-300 p-1.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Tab Navigation */}
            <div className="flex gap-0.5 px-3 border-b border-zinc-300 dark:border-zinc-800/50 shrink-0">
              {TAB_DEFS.map(tab => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key)}
                    className={`flex items-center gap-1 px-2.5 py-2 text-[11px] font-medium whitespace-nowrap border-b-2 transition-colors ${
                      activeTab === tab.key
                        ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                        : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    {t(tab.label)}
                  </button>
                );
              })}
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
              {renderTabContent()}
            </div>
          </>
        )}
      </div>

      {/* ===== Create Agent Modal ===== */}
      {createModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[100]">
          <div className="bg-zinc-100 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 rounded-lg shadow-2xl w-[min(90vw,500px)] max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-6 border-b border-zinc-300 dark:border-zinc-800">
              <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <Bot className="w-5 h-5 text-indigo-500" />
                {t('agents.createAgent') || 'Create Agent'}
              </h3>
              <button
                onClick={() => {
                  setCreateModalOpen(false);
                  setCreateForm({ name: '', describe: '' });
                }}
                className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-5">
              {/* Agent Name */}
              <div>
                <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-2">
                  {t('agents.agentName') || 'Agent Name'} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={createForm.name}
                  onChange={e => setCreateForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder={t('agents.agentNamePlaceholder') || 'Enter agent name'}
                  className="w-full px-3 py-2 bg-zinc-200 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-indigo-500 transition-colors"
                  autoFocus
                />
                <p className="mt-1 text-xs text-zinc-500">
                  {t('agents.agentNameHint') || 'Unique identifier for the agent'}
                </p>
              </div>

              {/* Agent Description */}
              <div>
                <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-2">
                  {t('agents.agentDescription') || 'Description'} <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={createForm.describe}
                  onChange={e => setCreateForm(prev => ({ ...prev, describe: e.target.value }))}
                  placeholder={t('agents.agentDescriptionPlaceholder') || 'Brief description of the agent'}
                  rows={3}
                  className="w-full px-3 py-2 bg-zinc-200 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-indigo-500 resize-none transition-colors"
                />
                <p className="mt-1 text-xs text-zinc-500">
                  {t('agents.agentDescriptionHint') || 'Describe what this agent does'}
                </p>
              </div>

              {/* Info Note */}
              <div className="bg-indigo-500/10 border border-indigo-500/30 rounded-lg p-3">
                <p className="text-xs text-indigo-700 dark:text-indigo-400">
                  {t('agents.createAgentNote') || 'After creating the agent, you can configure its system prompt, skills, tools, and other settings in the edit panel.'}
                </p>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-end gap-3 p-6 border-t border-zinc-300 dark:border-zinc-800">
              <button
                onClick={() => {
                  setCreateModalOpen(false);
                  setCreateForm({ name: '', describe: '' });
                }}
                disabled={creating}
                className="px-4 py-2 bg-zinc-300 dark:bg-zinc-800 hover:bg-zinc-400 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-lg text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={createAgent}
                disabled={creating || !createForm.name.trim() || !createForm.describe.trim()}
                className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-600/50 text-white rounded-lg text-sm transition-colors disabled:cursor-not-allowed"
              >
                {creating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {t('common.creating') || 'Creating...'}
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    {t('common.create') || 'Create'}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
