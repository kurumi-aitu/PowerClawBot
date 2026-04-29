import React, { useState, useEffect } from 'react';
import { Settings, RefreshCw } from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import { useTranslation, useT } from '@/context/LanguageContext';
import { languages, type Language } from '@/locales';
import { configApi } from '@/services';
import type {
  KnowledgeRagConfig,
  ContextCompactStrategyConfig,
  ToolCallConfig,
  ChatSettings,
} from '@xyxandwxx/common';
import { useToast } from '@/components/common/Toast/useToast';

interface CompactForm {
  enabled: boolean;
  usePercentage: boolean;
  percentageThreshold: number;
  targetPercentage: number;
  thresholdTokens: number;
  targetTokens: number;
  strategy: 'summarize' | 'truncate' | 'slidingWindow';
  reserveRecentMessages: number;
  minMessagesToCompact: number;
  summaryPrompt: string;
}

export default function SettingsView() {
  const { theme, toggleTheme } = useTheme();
  const { language, setLanguage } = useTranslation();
  const t = useT();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [compactForm, setCompactForm] = useState<CompactForm>({
    enabled: true,
    usePercentage: true,
    percentageThreshold: 0.8,
    targetPercentage: 0.4,
    thresholdTokens: 8000,
    targetTokens: 4000,
    strategy: 'summarize',
    reserveRecentMessages: 4,
    minMessagesToCompact: 2,
    summaryPrompt: '',
  });

  const [ragForm, setRagForm] = useState<KnowledgeRagConfig>({
    embeddingMode: 'modelscope',
    modelName: '',
    openaiApiKey: '',
    topK: 5,
    confidenceThreshold: 0.7,
    chunkSize: 1000,
    chunkOverlap: 200,
    executePath: '',
  });

  const [toolCallForm, setToolCallForm] = useState<ToolCallConfig>({
    enablePersistResults: false,
    persistResultSizeChars: 200,
  });

  const [chatSettingsForm, setChatSettingsForm] = useState<ChatSettings>({
    showToolCallLog: true,
    showThinking: true,
    toolCallEventMaxChars: 500,
    defaultMessageLimit: 50,
    imageStrategy: 'latest-only',
    imageRecentCount: 3,
    memoryExtractCount: 5,
    memoryRefineEnabled: false,
    memoryArchiveThreshold: 3.0,
    memoryForgetThreshold: 0.1,
  });

  useEffect(() => {
    loadConfig();
  }, []);

  const loadConfig = async () => {
    setLoading(true);
    try {
      const res = await configApi.get();
      if (res.success && res.data) {
        // Load context compact config
        if (res.data.contextCompactStrategyConfig) {
          const config = res.data.contextCompactStrategyConfig;
          const usePercentage = config.percentageThreshold !== undefined;
          setCompactForm({
            enabled: config.enabled ?? true,
            usePercentage,
            percentageThreshold: usePercentage ? (config.percentageThreshold ?? 0.8) : 0.8,
            targetPercentage: usePercentage ? (config.targetPercentage ?? 0.4) : 0.4,
            thresholdTokens: config.thresholdTokens ?? 8000,
            targetTokens: config.targetTokens ?? 4000,
            strategy: config.strategy ?? 'summarize',
            reserveRecentMessages: config.reserveRecentMessages ?? 4,
            minMessagesToCompact: config.minMessagesToCompact ?? 2,
            summaryPrompt: config.summaryPrompt || '',
          });
        }

        // Load RAG config
        if (res.data.knowledgeRagConfig) {
          setRagForm(res.data.knowledgeRagConfig);
        }

        // Load tool call config
        if (res.data.toolCallConfig) {
          setToolCallForm(res.data.toolCallConfig);
        }

        // Load chat settings
        if (res.data.chatSettings) {
          const config = res.data.chatSettings;
          setChatSettingsForm({
            showThinking: config.showThinking ?? true,
            showToolCallLog: config.showToolCallLog ?? true,
            toolCallEventMaxChars: config.toolCallEventMaxChars ?? 500,
            defaultMessageLimit: config.defaultMessageLimit ?? 50,
            imageStrategy: config.imageStrategy ?? 'latest-only',
            imageRecentCount: config.imageRecentCount ?? 3,
            memoryExtractCount: config.memoryExtractCount ?? 5,
            memoryRefineEnabled: config.memoryRefineEnabled ?? false,
            memoryArchiveThreshold: config.memoryArchiveThreshold ?? 3.0,
            memoryForgetThreshold: config.memoryForgetThreshold ?? 0.1,
          });
        }
      }
    } catch (error) {
      console.error('Failed to load config:', error);
    } finally {
      setLoading(false);
    }
  };

  const saveAllConfig = async () => {
    setSaving(true);
    try {
      const configToSave: Partial<ContextCompactStrategyConfig> = {
        enabled: compactForm.enabled,
        strategy: compactForm.strategy,
        reserveRecentMessages: compactForm.reserveRecentMessages,
        minMessagesToCompact: compactForm.minMessagesToCompact,
        summaryPrompt: compactForm.summaryPrompt || undefined,
      };

      if (compactForm.usePercentage) {
        configToSave.percentageThreshold = compactForm.percentageThreshold;
        configToSave.targetPercentage = compactForm.targetPercentage;
      } else {
        configToSave.thresholdTokens = compactForm.thresholdTokens;
        configToSave.targetTokens = compactForm.targetTokens;
      }

      const res = await configApi.update({
        contextCompactStrategyConfig: configToSave,
        knowledgeRagConfig: ragForm,
        toolCallConfig: toolCallForm,
        chatSettings: chatSettingsForm,
      });

      if (res.success) {
        toast.success(t('common.save_success'));
        await loadConfig();
      }
    } catch (error) {
      console.error('Failed to save config:', error);
      toast.error(t('common.error'));
    } finally {
      setSaving(false);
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
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-semibold text-zinc-800 dark:text-zinc-100 flex items-center gap-3">
              <Settings className="w-6 h-6 text-indigo-400" /> {t('settings.title')}
            </h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-500 mt-1">{t('settings.subtitle')}</p>
          </div>
          <button
            onClick={loadConfig}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-lg transition-colors disabled:opacity-50"
          >
            <RefreshCw className="w-4 h-4" />
            {t('common.refresh')}
          </button>
        </div>

        <div className="space-y-6">
          {/* Interface Settings */}
          <section className="bg-zinc-200/60 dark:bg-zinc-900/40 border border-zinc-300 dark:border-zinc-800/50 rounded-2xl p-6">
            <h3 className="text-sm font-medium text-zinc-600 dark:text-zinc-400 uppercase tracking-wider mb-4">
              {t('settings.interfaceSettings')}
            </h3>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-zinc-800 dark:text-zinc-200">{t('settings.themeMode')}</div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-500 mt-1">
                    {t('settings.currentTheme')}: {theme === 'dark' ? t('settings.darkTheme') : t('settings.lightTheme')}
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" checked={theme === 'dark'} onChange={toggleTheme} className="sr-only peer" />
                  <div className="w-11 h-6 bg-zinc-400 dark:bg-zinc-700 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-zinc-300 dark:border-zinc-700">
                <div>
                  <div className="text-sm font-medium text-zinc-800 dark:text-zinc-200">{t('settings.language')}</div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-500 mt-1">
                    {languages.find(l => l.code === language)?.nativeName}
                  </div>
                </div>
                <div className="flex gap-2">
                  {languages.map(lang => (
                    <button
                      key={lang.code}
                      onClick={() => setLanguage(lang.code)}
                      className={`px-3 py-1.5 text-xs rounded-lg transition-all ${
                        language === lang.code
                          ? 'bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30'
                          : 'bg-zinc-300 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-400 border border-zinc-400 dark:border-zinc-700 hover:bg-zinc-400 dark:hover:bg-zinc-700'
                      }`}
                    >
                      {lang.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Context Compact Config */}
          <section className="bg-zinc-200/60 dark:bg-zinc-900/40 border border-zinc-300 dark:border-zinc-800/50 rounded-2xl p-6">
            <h3 className="text-sm font-medium text-zinc-600 dark:text-zinc-400 uppercase tracking-wider mb-1">
              {t('settings.contextCompactTitle')}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-500 mb-4">{t('settings.contextCompactSubtitle')}</p>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-zinc-800 dark:text-zinc-200">{t('settings.compactEnabled')}</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={compactForm.enabled}
                    onChange={e => setCompactForm({ ...compactForm, enabled: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-zinc-400 dark:bg-zinc-700 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>

              <div>
                <label className="text-sm text-zinc-800 dark:text-zinc-200 block mb-2">{t('settings.compactStrategy')}</label>
                <select
                  value={compactForm.strategy}
                  onChange={e => setCompactForm({ ...compactForm, strategy: e.target.value as any })}
                  className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="summarize">{t('settings.strategySummarize')}</option>
                  <option value="truncate">{t('settings.strategyTruncate')}</option>
                  <option value="slidingWindow">{t('settings.strategySlidingWindow')}</option>
                </select>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-sm text-zinc-800 dark:text-zinc-200">{t('settings.usePercentageThreshold')}</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={compactForm.usePercentage}
                    onChange={e => setCompactForm({ ...compactForm, usePercentage: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-zinc-400 dark:bg-zinc-700 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>

              {compactForm.usePercentage ? (
                <>
                  <div>
                    <label className="text-sm text-zinc-800 dark:text-zinc-200 block mb-2">
                      {t('settings.percentageThreshold')}: {Math.round(compactForm.percentageThreshold * 100)}%
                    </label>
                    <input
                      type="range"
                      min="0.1"
                      max="1"
                      step="0.05"
                      value={compactForm.percentageThreshold}
                      onChange={e => setCompactForm({ ...compactForm, percentageThreshold: parseFloat(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="text-sm text-zinc-800 dark:text-zinc-200 block mb-2">
                      {t('settings.targetPercentage')}: {Math.round(compactForm.targetPercentage * 100)}%
                    </label>
                    <input
                      type="range"
                      min="0.1"
                      max="0.8"
                      step="0.05"
                      value={compactForm.targetPercentage}
                      onChange={e => setCompactForm({ ...compactForm, targetPercentage: parseFloat(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="text-sm text-zinc-800 dark:text-zinc-200 block mb-2">
                      {t('settings.thresholdTokens')}: {compactForm.thresholdTokens}
                    </label>
                    <input
                      type="range"
                      min="1000"
                      max="32000"
                      step="500"
                      value={compactForm.thresholdTokens}
                      onChange={e => setCompactForm({ ...compactForm, thresholdTokens: parseInt(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="text-sm text-zinc-800 dark:text-zinc-200 block mb-2">
                      {t('settings.targetTokens')}: {compactForm.targetTokens}
                    </label>
                    <input
                      type="range"
                      min="500"
                      max="16000"
                      step="500"
                      value={compactForm.targetTokens}
                      onChange={e => setCompactForm({ ...compactForm, targetTokens: parseInt(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                </>
              )}
            </div>
          </section>

          {/* Knowledge RAG Config */}
          <section className="bg-zinc-200/60 dark:bg-zinc-900/40 border border-zinc-300 dark:border-zinc-800/50 rounded-2xl p-6">
            <h3 className="text-sm font-medium text-zinc-600 dark:text-zinc-400 uppercase tracking-wider mb-1">
              {t('settings.knowledgeRagTitle')}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-500 mb-4">{t('settings.knowledgeRagSubtitle')}</p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm text-zinc-800 dark:text-zinc-200 block mb-2">{t('settings.embeddingMode')}</label>
                <select
                  value={ragForm.embeddingMode}
                  onChange={e => setRagForm({ ...ragForm, embeddingMode: e.target.value as any })}
                  className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="openai">OpenAI</option>
                  <option value="local">Local</option>
                  <option value="modelscope">ModelScope</option>
                  <option value="huggingface">HuggingFace</option>
                </select>
              </div>
              <div>
                <label className="text-sm text-zinc-800 dark:text-zinc-200 block mb-2">{t('settings.modelName')}</label>
                <input
                  type="text"
                  value={ragForm.modelName}
                  onChange={e => setRagForm({ ...ragForm, modelName: e.target.value })}
                  className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div className="col-span-2">
                <label className="text-sm text-zinc-800 dark:text-zinc-200 block mb-2">{t('settings.openaiApiKey')}</label>
                <input
                  type="password"
                  value={ragForm.openaiApiKey}
                  onChange={e => setRagForm({ ...ragForm, openaiApiKey: e.target.value })}
                  className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          </section>

          {/* Tool Call & Chat Settings */}
          <section className="bg-zinc-200/60 dark:bg-zinc-900/40 border border-zinc-300 dark:border-zinc-800/50 rounded-2xl p-6">
            <h3 className="text-sm font-medium text-zinc-600 dark:text-zinc-400 uppercase tracking-wider mb-1">
              {t('settings.toolCallTitle')} & {t('settings.chatSettingsTitle')}
            </h3>
            <div className="space-y-4 mt-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-zinc-800 dark:text-zinc-200">{t('settings.enablePersistResults')}</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={toolCallForm.enablePersistResults}
                    onChange={e => setToolCallForm({ ...toolCallForm, enablePersistResults: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-zinc-400 dark:bg-zinc-700 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-zinc-800 dark:text-zinc-200">{t('settings.showToolCallLog')}</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={chatSettingsForm.showToolCallLog}
                    onChange={e => setChatSettingsForm({ ...chatSettingsForm, showToolCallLog: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-zinc-400 dark:bg-zinc-700 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>

              <div>
                <label className="text-sm text-zinc-800 dark:text-zinc-200 block mb-2">
                  {t('settings.imageStrategy')}
                </label>
                <select
                  value={chatSettingsForm.imageStrategy}
                  onChange={e => setChatSettingsForm({ ...chatSettingsForm, imageStrategy: e.target.value as any })}
                  className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="latest-only">{t('settings.imageStrategyLatestOnly')}</option>
                  <option value="all">{t('settings.imageStrategyAll')}</option>
                  <option value="recent-n">{t('settings.imageStrategyRecentN')}</option>
                </select>
                <p className="text-xs text-zinc-500 dark:text-zinc-500 mt-1">{t('settings.imageStrategyTip')}</p>
              </div>

              {chatSettingsForm.imageStrategy === 'recent-n' && (
                <div>
                  <label className="text-sm text-zinc-800 dark:text-zinc-200 block mb-2">
                    {t('settings.imageRecentCount')}
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={chatSettingsForm.imageRecentCount}
                    onChange={e => setChatSettingsForm({ ...chatSettingsForm, imageRecentCount: parseInt(e.target.value) || 3 })}
                    className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              )}

              <div className="pt-4 border-t border-zinc-300 dark:border-zinc-700">
                <h4 className="text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-3">记忆系统设置</h4>

                <div className="space-y-4">
                  <div>
                    <label className="text-sm text-zinc-800 dark:text-zinc-200 block mb-2">
                      记忆提取数量
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="20"
                      value={chatSettingsForm.memoryExtractCount}
                      onChange={e => setChatSettingsForm({ ...chatSettingsForm, memoryExtractCount: parseInt(e.target.value) || 5 })}
                      className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                    />
                    <p className="text-xs text-zinc-500 dark:text-zinc-500 mt-1">rememory 时提取的相关记忆片段数量（默认 5）</p>
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-medium text-zinc-800 dark:text-zinc-200">记忆精炼</div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-500 mt-1">
                        通过 LLM 筛选查询到的记忆，只保留最有用的信息
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={chatSettingsForm.memoryRefineEnabled}
                        onChange={e => setChatSettingsForm({ ...chatSettingsForm, memoryRefineEnabled: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-zinc-400 dark:bg-zinc-700 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                    </label>
                  </div>

                  <div>
                    <label className="text-sm text-zinc-800 dark:text-zinc-200 block mb-2">
                      记忆归档阈值
                    </label>
                    <input
                      type="number"
                      min="0.1"
                      max="10"
                      step="0.1"
                      value={chatSettingsForm.memoryArchiveThreshold}
                      onChange={e => setChatSettingsForm({ ...chatSettingsForm, memoryArchiveThreshold: parseFloat(e.target.value) || 3.0 })}
                      className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                    />
                    <p className="text-xs text-zinc-500 dark:text-zinc-500 mt-1">重要性 = 召回次数 / 创建天数，超过此阈值则归档到长期记忆（默认 3.0）</p>
                  </div>

                  <div>
                    <label className="text-sm text-zinc-800 dark:text-zinc-200 block mb-2">
                      记忆遗忘阈值
                    </label>
                    <input
                      type="number"
                      min="0.01"
                      max="1"
                      step="0.01"
                      value={chatSettingsForm.memoryForgetThreshold}
                      onChange={e => setChatSettingsForm({ ...chatSettingsForm, memoryForgetThreshold: parseFloat(e.target.value) || 0.1 })}
                      className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                    />
                    <p className="text-xs text-zinc-500 dark:text-zinc-500 mt-1">低于此阈值且存在超过7天的长期记忆将被自动遗忘（默认 0.1）</p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* About */}
          <section className="bg-zinc-200/60 dark:bg-zinc-900/40 border border-zinc-300 dark:border-zinc-800/50 rounded-2xl p-6">
            <h3 className="text-sm font-medium text-zinc-600 dark:text-zinc-400 uppercase tracking-wider mb-4">
              {t('settings.about')}
            </h3>
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-zinc-500 dark:text-zinc-500">{t('settings.appName')}</span>
                <span className="text-zinc-800 dark:text-zinc-200">PowerClawBot</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-zinc-500 dark:text-zinc-500">{t('common.version')}</span>
                <span className="text-zinc-800 dark:text-zinc-200 font-mono">v0.0.1</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-zinc-500 dark:text-zinc-500">{t('settings.buildTime')}</span>
                <span className="text-zinc-800 dark:text-zinc-200">{new Date().toLocaleDateString(language)}</span>
              </div>
            </div>
          </section>

          {/* Save Button */}
          <button
            onClick={saveAllConfig}
            disabled={saving}
            className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-600/50 text-white rounded-lg font-medium transition-colors"
          >
            {saving ? t('common.loading') : t('common.save')}
          </button>
        </div>
      </div>
    </div>
  );
}
