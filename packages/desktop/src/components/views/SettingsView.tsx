import React from 'react';
import { Settings } from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import { useTranslation, useT } from '@/context/LanguageContext';
import { languages, type Language } from '@/locales';

export default function SettingsView() {
  const { theme, toggleTheme } = useTheme();
  const { language, setLanguage } = useTranslation();
  const t = useT();

  return (
    <div className="flex-1 p-8 overflow-y-auto custom-scrollbar bg-zinc-50 dark:bg-[#050505]">
      <h2 className="text-2xl font-semibold text-zinc-800 dark:text-zinc-100 mb-8 flex items-center gap-3">
        <Settings className="w-6 h-6 text-indigo-400" /> {t('settings.title')}
      </h2>

      <div className="max-w-3xl space-y-8">
        {/* 界面设置 */}
        <div className="space-y-4">
          <h3 className="text-sm font-medium text-zinc-600 dark:text-zinc-400 uppercase tracking-wider">
            {t('settings.interfaceSettings')}
          </h3>
          <div className="bg-zinc-200/60 dark:bg-zinc-900/40 border border-zinc-300 dark:border-zinc-800/50 rounded-2xl p-6 space-y-6">
            {/* 主题切换 */}
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium text-zinc-800 dark:text-zinc-200">{t('settings.themeMode')}</div>
                <div className="text-xs text-zinc-500 dark:text-zinc-500 mt-1">
                  {t('settings.currentTheme')}: {theme === 'dark' ? t('settings.darkTheme') : t('settings.lightTheme')}
                </div>
              </div>
              <button
                onClick={toggleTheme}
                className={`w-11 h-6 rounded-full flex items-center p-1 cursor-pointer transition-colors ${
                  theme === 'dark' ? 'bg-indigo-600' : 'bg-zinc-400 dark:bg-zinc-700'
                }`}
              >
                <div
                  className={`w-4 h-4 bg-white rounded-full transition-transform shadow-sm ${
                    theme === 'dark' ? 'translate-x-5' : 'translate-x-0'
                  }`}
                ></div>
              </button>
            </div>
          </div>
        </div>

        {/* 语言设置 */}
        <div className="space-y-4">
          <h3 className="text-sm font-medium text-zinc-600 dark:text-zinc-400 uppercase tracking-wider">
            {t('settings.languageSettings')}
          </h3>
          <div className="bg-zinc-200/60 dark:bg-zinc-900/40 border border-zinc-300 dark:border-zinc-800/50 rounded-2xl p-6">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium text-zinc-800 dark:text-zinc-200">{t('settings.language')}</div>
                <div className="text-xs text-zinc-500 dark:text-zinc-500 mt-1">
                  {languages.find(l => l.code === language)?.nativeName}
                </div>
              </div>
              <div className="flex gap-2">
                {languages.map((lang) => (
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
        </div>

        {/* 关于 */}
        <div className="space-y-4">
          <h3 className="text-sm font-medium text-zinc-600 dark:text-zinc-400 uppercase tracking-wider">
            {t('settings.about')}
          </h3>
          <div className="bg-zinc-200/60 dark:bg-zinc-900/40 border border-zinc-300 dark:border-zinc-800/50 rounded-2xl p-6">
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-zinc-500 dark:text-zinc-500">{t('settings.appName')}</span>
                <span className="text-zinc-800 dark:text-zinc-200">PowerClawBot (力器)</span>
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
          </div>
        </div>
      </div>
    </div>
  );
}
