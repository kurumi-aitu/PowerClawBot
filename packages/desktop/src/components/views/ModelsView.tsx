import React, { useState, useEffect, useMemo } from 'react';
import { Cpu, RefreshCw, Plus, Trash2, X, MessageSquareText } from 'lucide-react';
import { useT } from '@/context/LanguageContext';
import { modelsApi, configApi, sessionApi } from '@/services';
import type { ModelInfo, UseModelContext, PowerClawConfig } from '@xyxandwxx/common';
import type { SessionOverview } from '@/services';
import { useToast } from '@/components/common/Toast/useToast';
import { useModal } from '@/components/common/Modal/useModal';

// 内置模型列表（与后端 builtinModelInfos 保持一致）
const BUILTIN_MODEL_IDS = [
  'deepseek-chat',
  'deepseek-reasoner',
  'qwen-turbo',
  'qwen-plus',
  'qwen-max',
  'qwen-coder-plus',
  'kimi-k2.5',
  'kimi-latest',
];

// 格式化数字，添加千位分隔符
const formatNumber = (num: number): string => {
  return num.toLocaleString();
};

export default function ModelsView() {
  const t = useT();
  const toast = useToast();
  const modal = useModal();
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [config, setConfig] = useState<PowerClawConfig | null>(null);
  const [sessionOverview, setSessionOverview] = useState<SessionOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);

  // Dialog states
  const [selectedModel, setSelectedModel] = useState<ModelInfo | null>(null);
  const [dialogVisible, setDialogVisible] = useState(false);
  const [showAddKeyDialog, setShowAddKeyDialog] = useState(false);
  const [showCreateDialog, setShowCreateDialog] = useState(false);

  // Form states
  const [configForm, setConfigForm] = useState({
    temperature: 0.7,
    reasoning: false,
    supports: ['text'] as ('text' | 'image' | 'document')[],
    modelName: '',
  });
  const [newKeyForm, setNewKeyForm] = useState({ apiKey: '' });
  const [createForm, setCreateForm] = useState({
    id: '',
    companyName: '',
    vendor: '',
    modelName: '',
    description: '',
    baseUrl: '',
    supports: ['text'] as ('text' | 'image' | 'document')[],
    reasoning: false,
    maxContextTokenLength: 128000,
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [modelsRes, configRes, sessionRes] = await Promise.all([
        modelsApi.getAll(),
        configApi.get(),
        sessionApi.getSessionOverview().catch(() => ({ success: false, data: null } as any)),
      ]);

      if (modelsRes.success && modelsRes.data) {
        setModels(modelsRes.data);
      }

      if (configRes.success && configRes.data) {
        setConfig(configRes.data);
      }

      if (sessionRes.success && sessionRes.data) {
        setSessionOverview(sessionRes.data);
      }
    } catch (error) {
      console.error('Failed to load data:', error);
    } finally {
      setLoading(false);
    }
  };

  const isConfigured = (modelId: string): boolean => {
    if (!config?.useModelContext || !Array.isArray(config.useModelContext)) {
      return false;
    }
    const normalizedModelId = modelId.trim().toLowerCase();
    return config.useModelContext.some(
      (ctx: UseModelContext) =>
        ctx.id.trim().toLowerCase() === normalizedModelId && ctx.apiKeys && ctx.apiKeys.length > 0
    );
  };

  const getModelConfig = (modelId: string): UseModelContext | undefined => {
    if (!config?.useModelContext) return undefined;
    const normalizedModelId = modelId.trim().toLowerCase();
    return config.useModelContext.find((ctx: UseModelContext) => ctx.id.trim().toLowerCase() === normalizedModelId);
  };

  const selectModel = (model: ModelInfo) => {
    setSelectedModel(model);
    const existingConfig = getModelConfig(model.id);
    setConfigForm({
      temperature: existingConfig?.temperature || 0.7,
      reasoning: model.reasoning || false,
      supports: model.supports || ['text'],
      modelName: model.modelName || '',
    });
    setDialogVisible(true);
  };

  const maskApiKey = (key: string): string => {
    if (!key || key.length < 8) return '********';
    return `${key.slice(0, 4)}${'*'.repeat(Math.min(12, key.length - 8))}${key.slice(-4)}`;
  };

  const addApiKey = () => {
    if (!newKeyForm.apiKey.trim()) {
      toast.warning(t('models.keyRequired'));
      return;
    }

    if (!selectedModel || !config) return;

    const existingConfig = config.useModelContext?.find((ctx: UseModelContext) => ctx.id === selectedModel.id);

    if (existingConfig) {
      existingConfig.apiKeys.push(newKeyForm.apiKey);
    } else {
      if (!config.useModelContext) {
        config.useModelContext = [];
      }
      config.useModelContext.push({
        id: selectedModel.id,
        apiKeys: [newKeyForm.apiKey],
        temperature: configForm.temperature,
      });
    }

    setNewKeyForm({ apiKey: '' });
    setShowAddKeyDialog(false);
    toast.success(t('models.keyAdded'));
  };

  const removeApiKey = (index: number) => {
    if (!selectedModel || !config) return;
    const modelConfig = getModelConfig(selectedModel.id);
    if (modelConfig) {
      modelConfig.apiKeys.splice(index, 1);
      setConfig({ ...config });
    }
  };

  const saveConfig = async () => {
    if (!config || !selectedModel) return;

    const existingConfig = config.useModelContext?.find((ctx: UseModelContext) => ctx.id === selectedModel.id);

    if (existingConfig) {
      existingConfig.temperature = configForm.temperature;
    } else {
      toast.warning(t('models.addKeyFirst'));
      return;
    }

    setSaving(true);
    try {
      // 先保存配置（temperature、apiKeys）
      const configRes = await configApi.update(config);
      if (!configRes.success) {
        toast.error(t('common.error'));
        return;
      }

      // 再更新模型信息（reasoning、supports、modelName 等字段）
      const modelRes = await modelsApi.update(selectedModel.id, {
        reasoning: configForm.reasoning,
        supports: configForm.supports,
        modelName: configForm.modelName,
      });
      if (!modelRes.success) {
        toast.error(t('common.error'));
        return;
      }

      toast.success(t('common.saveSuccess'));
      setDialogVisible(false);
      await loadData();
    } catch (error) {
      console.error('Failed to save config:', error);
      toast.error(t('common.error'));
    } finally {
      setSaving(false);
    }
  };

  const isBuiltinModel = (modelId: string): boolean => {
    return BUILTIN_MODEL_IDS.includes(modelId);
  };

  const handleCreate = async () => {
    if (!createForm.id.trim()) {
      toast.warning(t('models.idRequired'));
      return;
    }

    setCreating(true);
    try {
      const res = await modelsApi.create(createForm);
      if (res.success) {
        toast.success(t('models.createSuccess'));
        setShowCreateDialog(false);
        setCreateForm({
          id: '',
          companyName: '',
          vendor: '',
          modelName: '',
          description: '',
          baseUrl: '',
          supports: ['text'],
          reasoning: false,
          maxContextTokenLength: 128000,
        });
        await loadData();
      }
    } catch (error) {
      console.error('Failed to create model:', error);
      toast.error(t('common.error'));
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (modelId: string) => {
    if (isBuiltinModel(modelId)) {
      toast.warning(t('models.cannotDeleteBuiltin'));
      return;
    }

    const confirmed = await modal.confirm({
      title: t('dialog.deleteTitle'),
      message: t('models.deleteConfirm'),
      confirmText: t('dialog.delete'),
      cancelText: t('dialog.cancel'),
      type: 'danger',
    });

    if (!confirmed) {
      return;
    }

    try {
      const res = await modelsApi.delete(modelId);
      if (res.success) {
        await loadData();
      }
    } catch (error) {
      console.error('Failed to delete model:', error);
      toast.error(t('common.error'));
    }
  };

  const modelConfig = selectedModel ? getModelConfig(selectedModel.id) : null;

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
        <div>
          <h2 className="text-2xl font-semibold text-zinc-800 dark:text-zinc-100 flex items-center gap-3">
            <Cpu className="w-6 h-6 text-indigo-400" /> {t('models.title')}
          </h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-500 mt-1">{t('models.subtitle')}</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => setShowCreateDialog(true)}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
            {t('models.addModel')}
          </button>
          <button
            onClick={loadData}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-lg transition-colors disabled:opacity-50"
          >
            <RefreshCw className="w-4 h-4" />
            {t('common.refresh')}
          </button>
        </div>
      </div>

      {/* 当前上下文长度窗口 */}
      {sessionOverview?.agentContexts && sessionOverview.agentContexts.length > 0 && (
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-4">
            <MessageSquareText className="w-5 h-5 text-indigo-400" />
            <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">
              {t('models.contextWindow') || '当前上下文长度窗口'}
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {sessionOverview.agentContexts.map((agentCtx, index) => (
              <div
                key={index}
                className="bg-zinc-200/60 dark:bg-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-lg p-4 hover:border-indigo-500/50 transition-all"
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex-1 min-w-0">
                    <h4 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100 truncate">
                      {agentCtx.agent?.name || t('models.unknownAgent') || '未知Agent'}
                    </h4>
                    {agentCtx.agent?.describe && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-500 line-clamp-1 mt-0.5">
                        {agentCtx.agent.describe}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-zinc-500 dark:text-zinc-500">
                      {t('models.currentContextLength') || '当前上下文长度'}
                    </span>
                    <span className="font-mono text-zinc-800 dark:text-zinc-200 font-semibold">
                      {formatNumber(agentCtx.tokens || 0)}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-zinc-500 dark:text-zinc-500">
                      {t('models.messagesCount') || '消息数量'}
                    </span>
                    <span className="font-mono text-blue-600 dark:text-blue-400">
                      {formatNumber(agentCtx.messagesCount || 0)}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-zinc-500 dark:text-zinc-500">
                      {t('models.promptTokens') || 'Prompt Tokens'}
                    </span>
                    <span className="font-mono text-emerald-600 dark:text-emerald-400">
                      {formatNumber(agentCtx.tokensUsage?.promptTokens || 0)}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-zinc-500 dark:text-zinc-500">
                      {t('models.completionTokens') || 'Completion Tokens'}
                    </span>
                    <span className="font-mono text-purple-600 dark:text-purple-400">
                      {formatNumber(agentCtx.tokensUsage?.completionTokens || 0)}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-zinc-500 dark:text-zinc-500">
                      {t('models.cacheTokens') || 'Cache Tokens'}
                    </span>
                    <span className="font-mono text-orange-600 dark:text-orange-400">
                      {formatNumber(agentCtx.tokensUsage?.cacheTokens || 0)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Models Grid */}
      <div className="mb-4">
        <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100 mb-4">
          {t('models.availableModels')}
        </h3>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {models.map(model => (
          <div
            key={model.id}
            onClick={() => selectModel(model)}
            className={`bg-zinc-200/60 dark:bg-zinc-900/50 border-2 rounded-lg p-5 cursor-pointer transition-all hover:shadow-lg hover:-translate-y-1 ${
              isConfigured(model.id)
                ? 'border-green-500/50 bg-green-500/5'
                : 'border-zinc-300 dark:border-zinc-800 hover:border-indigo-500/50'
            }`}
          >
            {/* Header */}
            <div className="flex items-start justify-between mb-3 gap-3">
              <div className="flex-1 min-w-0">
                <h3 className="text-base font-semibold text-zinc-800 dark:text-zinc-100 truncate">{model.id}</h3>
                <span className="inline-block mt-1 px-2 py-0.5 text-xs bg-zinc-300 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded">
                  {model.companyName}
                </span>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <span
                  className={`text-xs px-2 py-1 rounded ${
                    isConfigured(model.id)
                      ? 'bg-green-500/20 text-green-700 dark:text-green-400 border border-green-500/30'
                      : 'bg-zinc-300 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {isConfigured(model.id) ? t('models.configured') : t('models.notConfigured')}
                </span>
                {!isBuiltinModel(model.id) && (
                  <button
                    onClick={e => {
                      e.stopPropagation();
                      handleDelete(model.id);
                    }}
                    className="p-1 hover:bg-red-500/10 rounded text-red-600 dark:text-red-400 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Description */}
            <p className="text-sm text-zinc-600 dark:text-zinc-400 line-clamp-2 min-h-[40px] mb-4">
              {model.description || t('models.noDescription')}
            </p>

            {/* Config Info */}
            {isConfigured(model.id) && (
              <div className="pt-3 border-t border-zinc-300 dark:border-zinc-700 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-zinc-600 dark:text-zinc-400">{t('models.apiKeys')}:</span>
                  <span className="text-zinc-800 dark:text-zinc-200 font-medium">
                    {getModelConfig(model.id)?.apiKeys.length || 0} {t('models.keys')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-600 dark:text-zinc-400">{t('models.temperature')}:</span>
                  <span className="text-zinc-800 dark:text-zinc-200 font-medium">
                    {getModelConfig(model.id)?.temperature || 0.7}
                  </span>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Config Dialog */}
      {dialogVisible && selectedModel && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-zinc-900 rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">{selectedModel.id}</h3>
              <button onClick={() => setDialogVisible(false)} className="p-1 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded">
                <X className="w-5 h-5 text-zinc-600 dark:text-zinc-400" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* API Keys */}
              <div>
                <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-3">
                  {t('models.apiKeys')}
                </label>
                <div className="space-y-3">
                  {modelConfig && modelConfig.apiKeys.length > 0 && (
                    <div className="flex flex-wrap gap-2 mb-3">
                      {modelConfig.apiKeys.map((key, index) => (
                        <span
                          key={index}
                          className="inline-flex items-center gap-2 px-3 py-1 bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20 rounded font-mono text-xs"
                        >
                          {maskApiKey(key)}
                          <button onClick={() => removeApiKey(index)} className="hover:text-red-600 dark:hover:text-red-400">
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <button
                    onClick={() => setShowAddKeyDialog(true)}
                    className="flex items-center gap-2 px-3 py-2 text-sm bg-indigo-600 hover:bg-indigo-700 text-white rounded transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    {t('models.addKey')}
                  </button>
                </div>
              </div>

              {/* Temperature */}
              <div>
                <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-3">
                  {t('models.temperature')}: {configForm.temperature}
                </label>
                <input
                  type="range"
                  min="0"
                  max="2"
                  step="0.1"
                  value={configForm.temperature}
                  onChange={e => setConfigForm(prev => ({ ...prev, temperature: parseFloat(e.target.value) }))}
                  className="w-full"
                />
                <p className="text-xs text-zinc-500 dark:text-zinc-500 mt-2">{t('models.temperatureTip')}</p>
              </div>

              {/* Model Name */}
              <div>
                <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-3">
                  {t('models.modelName')}
                </label>
                <input
                  type="text"
                  value={configForm.modelName}
                  onChange={e => setConfigForm(prev => ({ ...prev, modelName: e.target.value }))}
                  placeholder={t('models.modelName')}
                  className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* Supports */}
              <div>
                <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-3">
                  {t('models.supports') || '支持能力'}
                </label>
                <div className="flex gap-4">
                  {['text', 'image', 'document'].map(capability => (
                    <label key={capability} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={configForm.supports.includes(capability as any)}
                        onChange={e => {
                          if (e.target.checked) {
                            setConfigForm(prev => ({ ...prev, supports: [...prev.supports, capability as any] }));
                          } else {
                            setConfigForm(prev => ({ ...prev, supports: prev.supports.filter(s => s !== capability) }));
                          }
                        }}
                        className="w-4 h-4"
                      />
                      <span className="text-sm text-zinc-700 dark:text-zinc-300 capitalize">{capability}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Reasoning */}
              <div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={configForm.reasoning}
                    onChange={e => setConfigForm(prev => ({ ...prev, reasoning: e.target.checked }))}
                    className="w-4 h-4"
                  />
                  <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">{t('models.reasoning') || '支持推理'}</span>
                </label>
                <p className="text-xs text-zinc-500 dark:text-zinc-500 mt-1">
                  {t('models.reasoningTip') || '开启后模型将支持思维链推理模式'}
                </p>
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
                onClick={saveConfig}
                disabled={saving}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-600/50 text-white rounded-lg transition-colors"
              >
                {saving ? t('common.loading') : t('common.save')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Key Dialog */}
      {showAddKeyDialog && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4">
          <div className="bg-white dark:bg-zinc-900 rounded-lg w-full max-w-md">
            <div className="p-6 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">{t('models.addKey')}</h3>
            </div>

            <div className="p-6">
              <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-2">
                {t('models.apiKey')}
              </label>
              <input
                type="password"
                value={newKeyForm.apiKey}
                onChange={e => setNewKeyForm({ apiKey: e.target.value })}
                placeholder={t('models.keyPlaceholder')}
                className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="p-6 border-t border-zinc-200 dark:border-zinc-800 flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowAddKeyDialog(false);
                  setNewKeyForm({ apiKey: '' });
                }}
                className="px-4 py-2 bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-lg transition-colors"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={addApiKey}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors"
              >
                {t('common.confirm')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Model Dialog */}
      {showCreateDialog && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-zinc-900 rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">{t('models.addModel')}</h3>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-2">
                    {t('models.modelId')}
                  </label>
                  <input
                    type="text"
                    value={createForm.id}
                    onChange={e => setCreateForm({ ...createForm, id: e.target.value })}
                    placeholder={t('models.idPlaceholder')}
                    className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-2">
                    {t('models.companyName')}
                  </label>
                  <input
                    type="text"
                    value={createForm.companyName}
                    onChange={e => setCreateForm({ ...createForm, companyName: e.target.value })}
                    className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-2">
                    {t('models.vendor')}
                  </label>
                  <input
                    type="text"
                    value={createForm.vendor}
                    onChange={e => setCreateForm({ ...createForm, vendor: e.target.value })}
                    className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-2">
                    {t('models.modelName')}
                  </label>
                  <input
                    type="text"
                    value={createForm.modelName}
                    onChange={e => setCreateForm({ ...createForm, modelName: e.target.value })}
                    className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-2">
                  {t('models.description')}
                </label>
                <textarea
                  value={createForm.description}
                  onChange={e => setCreateForm({ ...createForm, description: e.target.value })}
                  rows={3}
                  className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500 resize-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-2">
                  {t('models.baseUrlLabel')}
                </label>
                <input
                  type="text"
                  value={createForm.baseUrl}
                  onChange={e => setCreateForm({ ...createForm, baseUrl: e.target.value })}
                  placeholder="https://api.example.com"
                  className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-2">
                  {t('models.supports')}
                </label>
                <div className="flex gap-4">
                  {['text', 'image', 'document'].map(capability => (
                    <label key={capability} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={createForm.supports.includes(capability as any)}
                        onChange={e => {
                          if (e.target.checked) {
                            setCreateForm({ ...createForm, supports: [...createForm.supports, capability as any] });
                          } else {
                            setCreateForm({ ...createForm, supports: createForm.supports.filter(s => s !== capability) });
                          }
                        }}
                        className="w-4 h-4"
                      />
                      <span className="text-sm text-zinc-700 dark:text-zinc-300 capitalize">{capability}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={createForm.reasoning}
                      onChange={e => setCreateForm({ ...createForm, reasoning: e.target.checked })}
                      className="w-4 h-4"
                    />
                    <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">{t('models.reasoning')}</span>
                  </label>
                </div>
                <div>
                  <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-2">
                    {t('models.maxTokens')}
                  </label>
                  <input
                    type="number"
                    value={createForm.maxContextTokenLength}
                    onChange={e => setCreateForm({ ...createForm, maxContextTokenLength: parseInt(e.target.value) })}
                    min="1000"
                    step="1000"
                    className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            </div>

            <div className="p-6 border-t border-zinc-200 dark:border-zinc-800 flex justify-end gap-3">
              <button
                onClick={() => setShowCreateDialog(false)}
                className="px-4 py-2 bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-lg transition-colors"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={handleCreate}
                disabled={creating}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-600/50 text-white rounded-lg transition-colors"
              >
                {creating ? t('common.loading') : t('common.create')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
