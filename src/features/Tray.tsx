import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Minus, Plus, Trash2, Info } from 'lucide-react';
import { useTray, MAX_QTY } from '../lib/tray';
import { findVariant, tx } from '../data/menu';
import { useI18n } from '../i18n/I18n';
import { formatINR } from '../lib/money';
import { ART_BG, FoodArt } from '../components/FoodArt';
import { DemoBadge, DietMark } from '../components/bits';

export default function Tray() {
  const { lines, totalPaise, count, add, dec, remove, clear } = useTray();
  const { t, lang } = useI18n();
  const [confirm, setConfirm] = useState(false);
  const entries = Object.entries(lines);

  return (
    <div className="mx-auto max-w-2xl px-4">
      <h1 className="h-display text-[30px] sm:text-4xl">{t('tray_title')}</h1>
      <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-amber/20 px-3 py-1.5 text-sm font-bold text-[#6B3F06]"><Info className="h-4 w-4" />{t('tray_note')}</p>

      {!entries.length ? (
        <div className="card mt-6 p-8 text-center">
          <div className="text-6xl">🧺</div>
          <p className="mx-auto mt-3 max-w-xs text-brown">{t('tray_empty')}</p>
          <div className="mt-5 flex justify-center gap-2"><Link to="/menu" className="btn-red">{t('cta_menu')}</Link><Link to="/craving" className="btn-ghost">🎯 {t('cta_craving')}</Link></div>
        </div>
      ) : (
        <>
          <ul className="mt-5 space-y-3">
            <AnimatePresence initial={false}>
              {entries.map(([id, q]) => {
                const f = findVariant(id);
                if (!f) return null;
                const { dish, variant } = f;
                const ok = variant.available;
                return (
                  <motion.li key={id} layout initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 60, height: 0, marginTop: 0 }} className="card flex items-center gap-3 p-3">
                    <Link to={`/menu/${dish.slug}`} className={`grid h-20 w-20 shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${ART_BG[dish.category]}`}><FoodArt art={dish.art} className="h-16 w-16" /></Link>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5"><DietMark diet={dish.diet} /><span className="truncate font-bold">{tx(dish.name, lang)}</span></div>
                      {dish.variants.length > 1 && <div className="text-xs text-brown">{tx(variant.label, lang)}</div>}
                      <div className="mt-1 text-sm font-extrabold tabular-nums">{ok ? formatINR(variant.pricePaise * q) : <span className="text-red">{t('sold_out')}</span>}</div>
                    </div>
                    <div className="flex items-center gap-1 rounded-full border border-line bg-cream p-1">
                      <button onClick={() => dec(id)} aria-label="Decrease" className="grid h-8 w-8 place-items-center rounded-full bg-paper tap"><Minus className="h-4 w-4" /></button>
                      <span className="w-6 text-center font-extrabold tabular-nums" aria-live="polite">{q}</span>
                      <button onClick={() => add(id)} disabled={!ok || q >= MAX_QTY} aria-label="Increase" className="grid h-8 w-8 place-items-center rounded-full bg-paper tap disabled:opacity-40"><Plus className="h-4 w-4" /></button>
                    </div>
                    <button onClick={() => remove(id)} aria-label="Remove" className="p-1 text-brown hover:text-red"><Trash2 className="h-4 w-4" /></button>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>

          <div className="card mt-5 p-5">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-bold text-brown">{t('est_total')} · {count}</span>
              <motion.span key={totalPaise} initial={{ scale: 1.15 }} animate={{ scale: 1 }} className="text-3xl font-extrabold tabular-nums">{formatINR(totalPaise)}</motion.span>
            </div>
            <DemoBadge className="mt-2" />
            <p className="mt-3 text-sm text-brown">{t('show_staff')}</p>
            <div className="mt-4 flex gap-2">
              <Link to="/menu" className="btn-ghost flex-1">+ {t('nav_menu')}</Link>
              {confirm ? (
                <div className="flex flex-1 gap-2"><button onClick={() => { clear(); setConfirm(false); }} className="btn flex-1 bg-char text-cream">{t('yes')}</button><button onClick={() => setConfirm(false)} className="btn-ghost flex-1">{t('cancel')}</button></div>
              ) : <button onClick={() => setConfirm(true)} className="btn-ghost">{t('clear')}</button>}
            </div>
            {confirm && <p className="mt-2 text-sm font-bold" role="alert">{t('clear_confirm')}</p>}
          </div>
        </>
      )}
    </div>
  );
}
