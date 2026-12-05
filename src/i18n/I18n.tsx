import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Lang } from '../data/menu';
import { dict, enDict, type Key } from './strings';
import { store } from '../lib/storage';

interface Ctx { lang: Lang; setLang: (l: Lang) => void; t: (k: Key) => string }
const I18nCtx = createContext<Ctx>(null!);
export const LANGS: { id: Lang; label: string; short: string }[] = [
  { id: 'en', label: 'English', short: 'EN' }, { id: 'hinglish', label: 'Hinglish', short: 'HiEn' }, { id: 'hi', label: 'हिन्दी', short: 'हि' },
];

export function I18nProvider({ children }: { children: ReactNode }) {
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
export const useI18n = () => useContext(I18nCtx);
