import { useEffect } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArtDefs, BURGER_LAYERS, BurgerLayerG } from '../components/FoodArt';
import { useI18n } from '../i18n/I18n';
import { business } from '../data/business';

/** "The Perfect Bite" — a dismissible ≤2s enhancement. The page underneath is already rendered. */
export default function Intro({ onDone }: { onDone: () => void }) {
  const reduce = useReducedMotion();
  const { t, lang } = useI18n();
  useEffect(() => {
    const id = setTimeout(onDone, reduce ? 500 : 2000);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onDone();
    window.addEventListener('keydown', key);
    return () => { clearTimeout(id); window.removeEventListener('keydown', key); };
  }, [onDone, reduce]);

  return (
    <motion.div
      className="fixed inset-0 z-[60] grid place-items-center overflow-hidden bg-cream"
      initial={{ opacity: 1 }} exit={{ opacity: 0, y: -40, transition: { duration: 0.45, ease: [0.7, 0, 0.3, 1] } }}
      onClick={onDone} role="dialog" aria-label="Welcome"
    >
      <motion.div aria-hidden className="absolute h-[140vmax] w-[140vmax] rounded-full bg-red"
        initial={{ scale: 0 }} animate={{ scale: [0, 0.18, 0.18, 1] }} transition={{ duration: 1.9, times: [0, 0.2, 0.62, 1], ease: 'easeInOut' }} />
      <div className="relative flex flex-col items-center">
        <svg viewBox="0 0 240 230" className="h-[230px] w-[240px] overflow-visible" aria-hidden>
          <ArtDefs />
          <motion.ellipse cx="120" cy="214" rx="96" ry="7" fill="#000" initial={{ opacity: 0 }} animate={{ opacity: 0.15 }} transition={{ delay: 0.2 }} />
          {BURGER_LAYERS.map((l, i) => (
            <motion.g key={l}
              initial={reduce ? { opacity: 0 } : { y: -320 - i * 20, opacity: 0, rotate: i % 2 ? 6 : -6 }}
              animate={{ y: 0, opacity: 1, rotate: 0 }}
              transition={reduce ? { duration: 0.2 } : { delay: 0.12 + i * 0.12, type: 'spring', stiffness: 420, damping: l === 'bunTop' ? 11 : 22, mass: 0.9 }}
              style={{ originX: '50%', originY: '50%' }}>
              <BurgerLayerG layer={l} patty="veg" />
            </motion.g>
          ))}
          {!reduce && [92, 120, 148].map((x, i) => (
            <motion.path key={x} d={`M${x} 30 q-7 -10 0 -20 q7 -10 0 -20`} stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none"
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: [0, 0.8, 0], y: -14 }} transition={{ delay: 1.05 + i * 0.1, duration: 0.8 }} />
          ))}
        </svg>
        <motion.div className="mt-6 text-center" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2, duration: 0.4 }}>
          <div className="h-display text-4xl text-cream">The Hunger Hub</div>
          <div className="mt-2 text-sm font-bold uppercase tracking-[.25em] text-cream/80">{business.tagline[lang]}</div>
        </motion.div>
      </div>
      <button onClick={(e) => { e.stopPropagation(); onDone(); }}
        className="absolute right-4 top-[max(16px,env(safe-area-inset-top))] rounded-full bg-char/10 px-4 py-2 text-sm font-bold text-char backdrop-blur hover:bg-char/20">
        {t('skip')} →
      </button>
    </motion.div>
  );
}
