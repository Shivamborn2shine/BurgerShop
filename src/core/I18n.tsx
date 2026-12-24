import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Lang } from './composeReview';
import type { createStorage } from './storage';
export const LANGS: { id: Lang; label: string; short: string }[] = [
  { id: 'en', label: 'English', short: 'EN' },
  { id: 'hinglish', label: 'Hinglish', short: 'HiEn' },
  { id: 'hi', label: 'हिन्दी', short: 'हि' },
];

export function createI18n<Key extends string>(
  store: ReturnType<typeof createStorage>['store'],
  dict: Record<Lang, Partial<Record<Key, string>>>,
  enDict: Record<Key, string>,
) {
  interface Ctx {
    lang: Lang;
    setLang: (l: Lang) => void;
    t: (k: Key) => string;
  }
  const I18nCtx = createContext<Ctx>(null!);
  function I18nProvider({ children }: { children: ReactNode }) {
    const [lang, setLang] = useState<Lang>(() => {
      const s = store.get<Lang>('lang');
      return s && ['en', 'hi', 'hinglish'].includes(s) ? s : 'en';
    });
    useEffect(() => {
      store.set('lang', lang);
      document.documentElement.lang = lang === 'hi' ? 'hi' : lang === 'hinglish' ? 'hi-Latn' : 'en';
    }, [lang]);
    const t = (k: Key) => dict[lang][k] ?? enDict[k];
    return <I18nCtx.Provider value={{ lang, setLang, t }}>{children}</I18nCtx.Provider>;
  }
  const useI18n = () => useContext(I18nCtx);
  return { useI18n, I18nProvider };
}
