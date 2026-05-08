import zhCN from './zh-CN.json';
import enUS from './en-US.json';

export type Language = 'zh-CN' | 'en-US';

export type TranslationKeys = typeof zhCN;

export const translations = {
  'zh-CN': zhCN,
  'en-US': enUS,
} as const;

export const languages = [
  { code: 'zh-CN' as const, name: '简体中文', nativeName: '简体中文' },
  { code: 'en-US' as const, name: 'English', nativeName: 'English' },
] as const;

export const defaultLanguage: Language = 'zh-CN';
