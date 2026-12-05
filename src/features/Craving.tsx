import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { RotateCcw } from 'lucide-react';
import { dishes, tx, type Diet } from '../data/menu';
import { matchCravings } from '../lib/craving';
import { useI18n } from '../i18n/I18n';
import { ART_BG, FoodArt } from '../components/FoodArt';
import { AddButton } from '../components/DishCard';
import { DemoBadge, DietMark } from '../components/bits';
import { formatINR } from '../lib/money';
import type { Key } from '../i18n/strings';

const GROUPS: { q: Key; tags: { id: string; emoji: string }[] }[] = [
  { q: 'q_flavour', tags: [{ id: 'spicy', emoji: '🌶️' }, { id: 'mild', emoji: '🍃' }, { id: 'cheesy', emoji: '🧀' }, { id: 'saucy', emoji: '🥫' }] },
  { q: 'q_texture', tags: [{ id: 'crispy', emoji: '✨' }, { id: 'steamed', emoji: '♨️' }] },
  { q: 'q_hunger', tags: [{ id: 'light', emoji: '🪶' }, { id: 'filling', emoji: '🔥' }] },
];
const BUDGETS = [null, 8000, 10000, 15000];

export default function Craving() {
  const { t, lang } = useI18n();
  const [tags, setTags] = useState<string[]>([]);
  const [diet, setDiet] = useState<Diet | null>(null);
  const [budget, setBudget] = useState<number | null>(null);
  const [shown, setShown] = useState(false);
  const toggle = (id: string) => { setShown(false); setTags((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])); };
  const results = useMemo(() => matchCravings(dishes, { tags, diet, budgetPaise: budget }).slice(0, 6), [tags, diet, budget]);
  const reset = () => { setTags([]); setDiet(null); setBudget(null); setShown(false); };

  return (
    <div className="mx-auto max-w-3xl px-4">
      <div className="relative overflow-hidden rounded-[28px] bg-amber/25 p-6">
        <motion.div aria-hidden className="absolute -right-6 -top-6 text-[90px] sm:text-[120px] leading-none" animate={{ rotate: [0, 12, -8, 0] }} transition={{ duration: 6, repeat: Infinity }}>🎯</motion.div>
        <h1 className="h-display relative max-w-[16ch] text-[28px] leading-tight sm:text-4xl">{t('craving_title')}</h1>
        <p className="relative mt-2 max-w-sm text-sm text-brown">{t('craving_sub')}</p>
      </div>

      <div className="mt-6 space-y-6">
        {GROUPS.map((g) => (
          <fieldset key={g.q}>
            <legend className="mb-2.5 text-sm font-extrabold uppercase tracking-wider text-brown">{t(g.q)}</legend>
            <div className="flex flex-wrap gap-2">
              {g.tags.map((tg) => (
                <button key={tg.id} onClick={() => toggle(tg.id)} aria-pressed={tags.includes(tg.id)} className="chip">
                  <span className="text-base">{tg.emoji}</span>{t(`t_${tg.id}` as Key)}
                </button>
              ))}
            </div>
          </fieldset>
        ))}
        <fieldset>
          <legend className="mb-2.5 text-sm font-extrabold uppercase tracking-wider text-brown">{t('q_diet')}</legend>
          <div className="flex flex-wrap gap-2">
            {([null, 'veg', 'nonveg'] as (Diet | null)[]).map((d) => (
              <button key={String(d)} onClick={() => { setDiet(d); setShown(false); }} aria-pressed={diet === d} className="chip">{d && <DietMark diet={d} />}{d ? t(d as 'veg' | 'nonveg') : t('any')}</button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2.5 text-sm font-extrabold uppercase tracking-wider text-brown">{t('q_budget')}</legend>
          <div className="flex flex-wrap gap-2">
            {BUDGETS.map((b) => (
              <button key={String(b)} onClick={() => { setBudget(b); setShown(false); }} aria-pressed={budget === b} className="chip">{b ? `${t('under')} ${formatINR(b)}` : t('any')}</button>
            ))}
          </div>
        </fieldset>
      </div>

      <div className="sticky bottom-24 z-20 mt-8 flex gap-2 md:bottom-6">
        <button onClick={() => setShown(true)} className="btn-red flex-1 sm:text-lg">🎯 {t('show_matches')}</button>
        <button onClick={reset} aria-label={t('reset')} className="btn-ghost"><RotateCcw className="h-5 w-5" /></button>
      </div>

      <AnimatePresence>
        {shown && (
          <motion.section initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-8" aria-live="polite">
            <div className="mb-3 flex items-center justify-between"><h2 className="h-display text-2xl">{t('matches')}</h2><DemoBadge /></div>
            {!results.length ? (
              <div className="card p-6 text-center">
                <p className="font-bold">{t('no_match')}</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {budget && <button onClick={() => setBudget(null)} className="btn-ghost">{t('relax_budget')}</button>}
                  <button onClick={reset} className="btn-ghost">{t('reset')}</button>
                  <Link to="/menu" className="btn-red">{t('browse_all')}</Link>
                </div>
              </div>
            ) : (
              <ul className="space-y-3">
                {results.map((m, i) => (
                  <motion.li key={m.dish.id} initial={{ opacity: 0, x: -24, rotate: -1 }} animate={{ opacity: 1, x: 0, rotate: 0 }} transition={{ delay: i * 0.08, type: 'spring', stiffness: 200, damping: 20 }}
                    className="card relative flex items-center gap-3 p-3">
                    <Link to={`/menu/${m.dish.slug}`} className="absolute inset-0" aria-label={tx(m.dish.name, lang)} />
                    <span className="absolute -left-2 -top-2 grid h-7 w-7 place-items-center rounded-full bg-char text-xs font-extrabold text-cream">{i + 1}</span>
                    <div className={`grid h-20 w-20 shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${ART_BG[m.dish.category]}`}><FoodArt art={m.dish.art} className="h-16 w-16" /></div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5"><DietMark diet={m.dish.diet} /><span className="font-bold">{tx(m.dish.name, lang)}</span></div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {m.matched.map((tg) => <span key={tg} className="rounded-full bg-red/10 px-2 py-0.5 text-[11px] font-bold text-red">✓ {t(`t_${tg}` as Key)}</span>)}
                        {budget && <span className="rounded-full bg-leaf/10 px-2 py-0.5 text-[11px] font-bold text-leaf">✓ {t('under')} {formatINR(budget)}</span>}
                      </div>
                      <div className="mt-1.5 text-sm font-extrabold">{formatINR(m.variant.pricePaise)} <span className="font-semibold text-brown">· {tx(m.variant.label, lang)}</span></div>
                    </div>
                    <span className="relative z-10"><AddButton variantId={m.variant.id} available /></span>
                  </motion.li>
                ))}
              </ul>
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
