import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type Lang = 'en' | 'el';
/** Texts live next to where they are used: t('English', 'Ελληνικά'). */
type I18n = { lang: Lang; setLang: (l: Lang) => void; t: (en: string, el: string) => string; date: (iso: string, short?: boolean) => string; money: (cents: number) => string; num: (n: number) => string };
const Ctx = createContext<I18n | null>(null);

function initial(): Lang {
  try { const s = localStorage.getItem('lang'); if (s === 'en' || s === 'el') return s; } catch { /* storage blocked */ }
  return navigator.language?.toLowerCase().startsWith('el') ? 'el' : 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, set] = useState<Lang>(initial);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const value = useMemo<I18n>(() => {
    const loc = lang === 'el' ? 'el-GR' : 'en-GB';
    return {
      lang,
      setLang: (l) => { set(l); try { localStorage.setItem('lang', l); } catch { /* storage blocked */ } },
      t: (en, el) => (lang === 'el' ? el : en),
      date: (iso, short) => new Date(iso).toLocaleDateString(loc, short ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'long', year: 'numeric' }),
      money: (c) => new Intl.NumberFormat(loc, { style: 'currency', currency: 'EUR', minimumFractionDigits: c % 100 ? 2 : 0 }).format(c / 100),
      num: (n) => n.toLocaleString(loc)
    };
  }, [lang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export function useI18n() { const c = useContext(Ctx); if (!c) throw new Error('useI18n outside provider'); return c; }

export function LangSwitch() {
  const { lang, setLang } = useI18n();
  return (
    <div className="lang" role="group" aria-label="Language / Γλώσσα">
      <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button>
      <button type="button" aria-pressed={lang === 'el'} onClick={() => setLang('el')}>ΕΛ</button>
    </div>
  );
}
