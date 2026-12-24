import { Link, NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Home, MessageSquareHeart, ShoppingBag, UtensilsCrossed } from 'lucide-react';
import { LANGS, useI18n } from '../i18n/I18n';
import { useTray } from '../lib/tray';
import { business } from '../data/business';
import { useState, useRef, useEffect } from 'react';

export function ChefHat({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M9 19c-3.3 0-6-2.5-6-5.6S5.7 8 9 8c.6-3 3.6-5 7-5s6.4 2 7 5c3.3 0 6 2.4 6 5.4S26.3 19 23 19v5H9z" fill="currentColor" />
      <rect x="9" y="25.5" width="14" height="3.5" rx="1.2" fill="currentColor" />
    </svg>
  );
}

export function Wordmark({ light }: { light?: boolean }) {
  return (
    <Link to="/" className="flex min-w-0 items-center gap-2 sm:gap-2.5" aria-label={`${business.name} home`}>
<img src={business.logo.src} alt="" width="40" height="40" className="h-10 w-10 shrink-0 rounded-full shadow-card sm:h-11 sm:w-11" />
      <span className="min-w-0 leading-none">
        <span className={`block truncate whitespace-nowrap font-display text-[15px] max-[359px]:text-[13px] font-extrabold tracking-tight sm:text-[19px] ${light ? 'text-cream' : 'text-char'}`}>The Hunger Hub</span>
        <span className={`mt-0.5 block truncate text-[9px] font-bold uppercase tracking-[.2em] max-[359px]:tracking-[.12em] sm:mt-1 sm:text-[10px] ${light ? 'text-cream/70' : 'text-brown'}`}>Cafe &amp; Restro</span>
      </span>
    </Link>
  );
}

export function LangSwitch({ compact }: { compact?: boolean }) {
  const { lang, setLang, t } = useI18n();
  return (
    <div role="radiogroup" aria-label={t('lang_label')} className="flex rounded-full border border-line bg-paper p-0.5">
      {LANGS.map((l) => (
        <button key={l.id} role="radio" aria-checked={lang === l.id} onClick={() => setLang(l.id)}
          className={`relative rounded-full ${compact ? 'px-1.5 py-1 text-[11px] max-[359px]:px-1' : 'px-2.5 py-1.5 text-xs'} font-bold transition-colors ${lang === l.id ? 'text-cream' : 'text-brown hover:text-char'}`}>
          {lang === l.id && <motion.span layoutId="lang-pill" className="absolute inset-0 rounded-full bg-red" transition={{ type: 'spring', stiffness: 500, damping: 35 }} />}
          <span className="relative">{compact ? l.short : l.label}</span>
        </button>
      ))}
    </div>
  );
}

function TrayButton() {
  const { count, pulse } = useTray();
  const { t } = useI18n();
  return (
    <Link to="/tray" aria-label={`${t('tray_title')}: ${count}`} className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line bg-paper tap sm:h-10 sm:w-10">
      <motion.span key={pulse} initial={{ scale: pulse ? 1.35 : 1 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 12 }}>
        <ShoppingBag className="h-[18px] w-[18px]" />
      </motion.span>
      {count > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-red px-1 text-[11px] font-extrabold text-cream">{count}</span>}
    </Link>
  );
}

export function Header() {
  const { t } = useI18n();
  const [scrolled, setScrolled] = useState(false);
  const raf = useRef(0);
  useEffect(() => {
    const on = () => { cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(() => setScrolled(window.scrollY > 8)); };
    window.addEventListener('scroll', on, { passive: true }); return () => window.removeEventListener('scroll', on);
  }, []);
  const links = [['/', t('nav_home')], ['/menu', t('nav_menu')], ['/craving', t('cta_craving')], ['/review', t('nav_review')]];
  return (
    <header className={`sticky top-0 z-40 transition-all ${scrolled ? 'bg-cream/90 shadow-[0_1px_0_#E6D8CA] backdrop-blur' : 'bg-cream'}`}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-paper focus:px-3 focus:py-2">Skip to content</a>
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4 sm:h-16">
        <Wordmark />
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {links.map(([to, label]) => (
            <NavLink key={to} to={to} end className={({ isActive }) => `rounded-full px-3.5 py-2 text-sm font-bold ${isActive ? 'bg-red/10 text-red' : 'text-brown hover:text-char'}`}>{label}</NavLink>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-1.5">
          <div className="hidden sm:block"><LangSwitch /></div>
          <div className="sm:hidden"><LangSwitch compact /></div>
          <TrayButton />
        </div>
      </div>
    </header>
  );
}

export function BottomNav() {
  const { t } = useI18n();
  const { count } = useTray();
  const items = [
    { to: '/', label: t('nav_home'), Icon: Home },
    { to: '/menu', label: t('nav_menu'), Icon: UtensilsCrossed },
    { to: '/tray', label: t('nav_tray'), Icon: ShoppingBag, badge: count },
    { to: '/review', label: t('nav_review'), Icon: MessageSquareHeart, hot: true },
  ];
  return (
    <nav aria-label="Bottom" className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 backdrop-blur md:hidden">
      <ul className="mx-auto grid max-w-md grid-cols-4 px-2 pt-1">
        {items.map(({ to, label, Icon, badge, hot }) => (
          <li key={to}>
            <NavLink to={to} end={to === '/'} className="group flex flex-col items-center gap-0.5 pb-1.5 pt-0.5 text-[10px] font-bold">
              {({ isActive }) => (
                <>
                  <span className={`relative grid h-7 w-12 place-items-center rounded-full transition-colors ${isActive ? (hot ? 'bg-red text-cream' : 'bg-red/10 text-red') : hot ? 'text-red' : 'text-brown'}`}>
                    <Icon className="h-[18px] w-[18px]" strokeWidth={isActive ? 2.4 : 2} />
                    {!!badge && <span className="absolute -top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full bg-red px-1 text-[10px] text-cream ring-2 ring-paper">{badge}</span>}
                  </span>
                  <span className={isActive ? 'text-char' : 'text-brown'}>{label}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function Footer() {
  const { t } = useI18n();
  return (
    <footer className="border-t border-line bg-paper pb-28 md:pb-0">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-3 px-4 py-8 text-center text-sm text-brown">
        <img src={business.logo.large} alt={`${business.name} — ${business.subtitle}`} width="112" height="112" loading="lazy" className="h-28 w-28 rounded-full shadow-card" />
        <p className="max-w-xs text-xs">{business.addressShort}</p>
        <p>© {new Date().getFullYear()} {business.name}. <Link to="/privacy" className="underline underline-offset-2">{t('privacy')}</Link></p>
        <p className="text-xs">{t('powered')} <span className="font-extrabold text-char">OneScan<span className="text-red">360</span></span> · <a className="underline underline-offset-2" href="mailto:onescan360@gmail.com">{t('get_onescan')}</a></p>
      </div>
    </footer>
  );
}
