import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Plus } from 'lucide-react';
import { useState } from 'react';
import { findVariant, tx, type Dish } from '../data/menu';
import { useI18n } from '../i18n/I18n';
import { useTray } from '../lib/tray';
import { formatINR } from '../lib/money';
import { ART_BG, DishArt } from './FoodArt';
import { DietMark } from './bits';

export function AddButton({ variantId, available, size = 'md' }: { variantId: string; available: boolean; size?: 'md' | 'lg' }) {
  const { add, isAvailable } = useTray();
  const { t } = useI18n();
  const [ok, setOk] = useState(false);
  if (findVariant(variantId)?.dish.comingSoon) return <span className="whitespace-nowrap rounded-full bg-amber/25 px-2.5 py-1.5 text-[11px] font-bold text-[#6B3F06]">{t('coming_soon')}</span>;
  if (!isAvailable(variantId, available)) return <span className="rounded-full bg-line/60 px-2.5 py-1.5 text-[11px] font-bold text-brown">{t('sold_out')}</span>;
  return (
    <button
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (add(variantId)) { setOk(true); setTimeout(() => setOk(false), 1100); } }}
      aria-live="polite"
      className={`relative inline-flex items-center gap-1.5 overflow-hidden rounded-full font-extrabold tap ${size === 'lg' ? 'btn-red' : 'h-8 bg-red px-3 text-[12px] text-cream shadow-lift sm:h-10 sm:px-4 sm:text-sm'}`}>
      <AnimatePresence mode="wait" initial={false}>
        {ok ? (
          <motion.span key="ok" initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -14, opacity: 0 }} className="inline-flex items-center gap-1.5"><Check className="h-4 w-4" />{t('added')}</motion.span>
        ) : (
          <motion.span key="add" initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -14, opacity: 0 }} className="inline-flex items-center gap-1.5"><Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />{size === 'lg' ? t('add_to_tray') : t('add')}</motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}

export function DishCard({ dish, wide }: { dish: Dish; wide?: boolean }) {
  const { lang, t } = useI18n();
  const { isAvailable } = useTray();
  const avail = dish.variants.filter((v) => isAvailable(v.id, v.available));
  const minP = Math.min(...(avail.length ? avail : dish.variants).map((v) => v.pricePaise));
  const name = tx(dish.name, lang);
  return (
    <motion.article {...(wide ? {} : { initial: { opacity: 0 }, whileInView: { opacity: 1 }, viewport: { once: true } })}
      className={`card group relative flex flex-col overflow-hidden ${wide ? 'w-[190px] shrink-0 sm:w-[260px]' : ''}`}>
      <Link to={`/menu/${dish.slug}`} className="absolute inset-0 z-10" aria-label={`${name} — ${t('view_details')}`} />
      <div className={`relative aspect-[4/3] bg-gradient-to-br ${ART_BG[dish.category]} grain`}>
        <DishArt dish={dish} title={name} className={`absolute inset-0 m-auto h-full w-full transition-transform duration-500 group-hover:-rotate-2 group-hover:scale-105 ${dish.comingSoon ? 'opacity-60 grayscale-[35%]' : ''}`} />
        {dish.comingSoon ? <span className="absolute left-2.5 top-2.5 rounded-full bg-amber px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-char">✦ {t('coming_soon')}</span>
          : !avail.length && <span className="absolute left-3 top-3 rounded-full bg-char px-2.5 py-1 text-[11px] font-bold text-cream">{t('sold_out')}</span>}
      </div>
      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <div className="flex items-start gap-2">
          <DietMark diet={dish.diet} className="mt-1" />
          <h3 className="text-[14px] font-bold leading-snug sm:text-base">{name}</h3>
        </div>
        <p className="mt-1 line-clamp-2 text-[12px] text-brown sm:text-sm">{tx(dish.desc, lang)}</p>
        <div className="mt-auto flex items-center justify-between gap-1 pt-2.5 sm:pt-3">
          <span className="text-[14px] font-extrabold sm:text-base">{dish.variants.length > 1 && <span className="mr-1 hidden text-xs font-semibold text-brown sm:inline">{t('from')}</span>}{formatINR(minP)}</span>
          <span className="relative z-20">
            {dish.variants.length > 1 && !dish.comingSoon ? <Link to={`/menu/${dish.slug}`} className="inline-flex h-8 items-center whitespace-nowrap rounded-full border border-line px-2.5 text-[12px] font-bold tap sm:h-10 sm:px-4 sm:text-sm">{t('variants')}</Link>
              : <AddButton variantId={dish.variants[0].id} available={dish.variants[0].available} />}
          </span>
        </div>
      </div>
    </motion.article>
  );
}
