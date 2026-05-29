import React, { useState, useEffect } from 'react';
import { Settings, RefreshCw } from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import { useTranslation, useT } from '@/context/LanguageContext';
import { languages, type Language } from '@/locales';
import { configApi } from '@/services';
import {
  ContextCompactStrategyConfig,
  ToolCallConfig,
  ChatSettings,
  ContextCompactStrategy,
  KnowledgeRagConfig,
} from '@xyxandwxx/api-gateway';
import { useToast } from '@/components/common/Toast/useToast';

interface CompactForm {
  enabled: boolean;
  percentageThreshold: number;
  targetPercentage: number;
  strategy: ContextCompactStrategy;
  reserveRecentMessages: number;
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
    percentageThreshold: 0.85,
    targetPercentage: 0.2,
    strategy: ContextCompactStrategy.Summarize,
    reserveRecentMessages: 4,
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
    llmTtitle: false,
  });

  const [ragForm, setRagForm] = useState<KnowledgeRagConfig>({
    powerClawRagServer: {
      ragServerUrl: '',
      adminApiKey: '',
      adminUsername: '',
      adminPassword: '',
      adminToken: '',
    },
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
          setCompactForm({
            enabled: config.enabled ?? true,
            percentageThreshold: config.percentageThreshold ?? 0.85,
            targetPercentage: config.targetPercentage ?? 0.2,
            strategy: config.strategy ?? 'summarize',
            reserveRecentMessages: config.reserveRecentMessages ?? 4,
          });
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
            llmTtitle: config.llmTtitle ?? false,
          });
        }

        // Load RAG server config
        if (res.data.knowledgeRagConfig) {
          const config = res.data.knowledgeRagConfig;
          setRagForm({
            powerClawRagServer: {
              ragServerUrl: config.powerClawRagServer?.ragServerUrl ?? '',
              adminApiKey: config.powerClawRagServer?.adminApiKey ?? '',
              adminUsername: config.powerClawRagServer?.adminUsername ?? '',
              adminPassword: config.powerClawRagServer?.adminPassword ?? '',
              adminToken: config.powerClawRagServer?.adminToken ?? '',
            },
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
      const configToSave: ContextCompactStrategyConfig = {
        enabled: compactForm.enabled,
        strategy: compactForm.strategy,
        percentageThreshold: compactForm.percentageThreshold,
        targetPercentage: compactForm.targetPercentage,
        reserveRecentMessages: compactForm.reserveRecentMessages,
      };

      const res = await configApi.update({
        contextCompactStrategyConfig: configToSave,
        toolCallConfig: toolCallForm,
        chatSettings: chatSettingsForm,
        knowledgeRagConfig: ragForm,
      });

      if (res.success) {
        toast.success(t('common.saveSuccess'));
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
            </div>
          </section>

          {/* RAG Server Config */}
          <section className="bg-zinc-200/60 dark:bg-zinc-900/40 border border-zinc-300 dark:border-zinc-800/50 rounded-2xl p-6">
            <h3 className="text-sm font-medium text-zinc-600 dark:text-zinc-400 uppercase tracking-wider mb-1">
              {t('settings.ragServerTitle')}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-500 mb-4">{t('settings.ragServerSubtitle')}</p>
            <div className="space-y-4">
              <div>
                <label className="text-sm text-zinc-800 dark:text-zinc-200 block mb-2">{t('settings.ragServerUrl')}</label>
                <input
                  type="text"
                  value={ragForm.powerClawRagServer.ragServerUrl}
                  onChange={e => setRagForm({
                    ...ragForm,
                    powerClawRagServer: { ...ragForm.powerClawRagServer, ragServerUrl: e.target.value }
                  })}
                  placeholder="http://localhost:9621"
                  className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                />
                <p className="text-xs text-zinc-500 dark:text-zinc-500 mt-1">{t('settings.ragServerUrlTip')}</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm text-zinc-800 dark:text-zinc-200 block mb-2">{t('settings.ragAdminUsername')}</label>
                  <input
                    type="text"
                    value={ragForm.powerClawRagServer.adminUsername}
                    onChange={e => setRagForm({
                      ...ragForm,
                      powerClawRagServer: { ...ragForm.powerClawRagServer, adminUsername: e.target.value }
                    })}
                    placeholder="admin"
                    className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="text-sm text-zinc-800 dark:text-zinc-200 block mb-2">{t('settings.ragAdminPassword')}</label>
                  <input
                    type="password"
                    value={ragForm.powerClawRagServer.adminPassword}
                    onChange={e => setRagForm({
                      ...ragForm,
                      powerClawRagServer: { ...ragForm.powerClawRagServer, adminPassword: e.target.value }
                    })}
                    placeholder="••••••••"
                    className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
              <div>
                <label className="text-sm text-zinc-800 dark:text-zinc-200 block mb-2">{t('settings.ragAdminToken')}</label>
                <input
                  type="password"
                  value={ragForm.powerClawRagServer.adminToken}
                  onChange={e => setRagForm({
                    ...ragForm,
                    powerClawRagServer: { ...ragForm.powerClawRagServer, adminToken: e.target.value }
                  })}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                />
                <p className="text-xs text-zinc-500 dark:text-zinc-500 mt-1">{t('settings.ragAdminTokenTip')}</p>
              </div>
              <div>
                <label className="text-sm text-zinc-800 dark:text-zinc-200 block mb-2">{t('settings.ragAdminApiKey')}</label>
                <input
                  type="password"
                  value={ragForm.powerClawRagServer.adminApiKey}
                  onChange={e => setRagForm({
                    ...ragForm,
                    powerClawRagServer: { ...ragForm.powerClawRagServer, adminApiKey: e.target.value }
                  })}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-indigo-500"
                />
                <p className="text-xs text-zinc-500 dark:text-zinc-500 mt-1">{t('settings.ragAdminApiKeyTip')}</p>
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
