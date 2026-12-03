/* eslint-disable react-refresh/only-export-components -- The requested four-file design keeps the provider and its typed helpers together. */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ar, type TranslationKey } from './ar';
import { en } from './en';

export type Language = 'ar' | 'en';
export type TranslationValues = Record<string, string | number | undefined>;
const storageKey = 'amanvote_lang';
let currentLanguage: Language = 'ar';

export function locale(language: Language = currentLanguage) {
  return language === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB';
}

export function formatNumber(value: number, options?: Intl.NumberFormatOptions) {
  return new Intl.NumberFormat(locale(), options).format(value);
}

export function translate(key: TranslationKey, values: TranslationValues = {}): string {
  const catalog = currentLanguage === 'ar' ? ar : en;
  return catalog[key].replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = values[name];
    return typeof value === 'number' ? formatNumber(value) : (value ?? '');
  });
}

// Re-localize existing notification state without replacing or resetting that state.
// This is used only for presentation messages, never entity names or user content.
const messagePatterns = (Object.keys(ar) as TranslationKey[]).flatMap((key) =>
  [ar[key], en[key]].map((source) => {
    const names: string[] = [];
    const escaped = source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = escaped.replace(/\\\{(\w+)\\\}/g, (_, name: string) => {
      names.push(name);
      return '(.*?)';
    });
    return { key, names, pattern: new RegExp(`^${pattern}$`, 's') };
  }),
);

function translatedMessage(value: string): string | undefined {
  for (const { key, names, pattern } of messagePatterns) {
    const match = pattern.exec(value);
    if (match)
      return translate(key, Object.fromEntries(names.map((name, i) => [name, match[i + 1]])));
  }
  return undefined;
}

export function localizeText(value: string): string {
  return translatedMessage(value) ?? value;
}

export function localizeError(value: string): string {
  return translatedMessage(value) ?? translate('errorValidation');
}

interface I18nValue {
  t: typeof translate;
  lang: Language;
  dir: 'rtl' | 'ltr';
  setLang: (language: Language) => void;
  toggle: () => void;
}

const I18nContext = createContext<I18nValue>({
  t: translate,
  lang: 'ar',
  dir: 'rtl',
  setLang: () => {},
  toggle: () => {},
});

function restoreLanguage(): Language {
  try {
    return window.localStorage.getItem(storageKey) === 'en' ? 'en' : 'ar';
  } catch {
    return 'ar';
  }
}

function applyLanguage(language: Language) {
  currentLanguage = language;
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, updateLanguage] = useState(() => {
    const initial = restoreLanguage();
    applyLanguage(initial);
    return initial;
  });
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  useEffect(() => {
    applyLanguage(lang);
  }, [lang]);

  function setLang(language: Language) {
    if (language !== 'ar' && language !== 'en') return;
    applyLanguage(language);
    updateLanguage(language);
    try {
      window.localStorage.setItem(storageKey, language);
    } catch {
      // Language switching remains available when browser storage is disabled.
    }
  }

  return (
    <I18nContext.Provider
      value={{
        t: translate,
        lang,
        dir,
        setLang,
        toggle: () => setLang(lang === 'ar' ? 'en' : 'ar'),
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
