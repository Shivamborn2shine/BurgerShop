import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Plus } from 'lucide-react';
import { useState } from 'react';
import { tx, type Dish } from '../data/menu';
import { useI18n } from '../i18n/I18n';
import { useTray } from '../lib/tray';
import { formatINR } from '../lib/money';
import { ART_BG, FoodArt } from './FoodArt';
import { DietMark } from './bits';

export function AddButton({ variantId, available, size = 'md' }: { variantId: string; available: boolean; size?: 'md' | 'lg' }) {
  const { add } = useTray();
  const { t } = useI18n();
  const [ok, setOk] = useState(false);
  if (!available) return <span className="rounded-full bg-line/60 px-3 py-2 text-xs font-bold text-brown">{t('sold_out')}</span>;
  return (
    <button
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (add(variantId)) { setOk(true); setTimeout(() => setOk(false), 1100); } }}
      aria-live="polite"
      className={`relative inline-flex items-center gap-1.5 overflow-hidden rounded-full font-extrabold tap ${size === 'lg' ? 'btn-red' : 'h-10 bg-red px-4 text-sm text-cream shadow-lift'}`}>
      <AnimatePresence mode="wait" initial={false}>
        {ok ? (
          <motion.span key="ok" initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -14, opacity: 0 }} className="inline-flex items-center gap-1.5"><Check className="h-4 w-4" />{t('added')}</motion.span>
        ) : (
          <motion.span key="add" initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -14, opacity: 0 }} className="inline-flex items-center gap-1.5"><Plus className="h-4 w-4" />{size === 'lg' ? t('add_to_tray') : t('add')}</motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}

export function DishCard({ dish, wide }: { dish: Dish; wide?: boolean }) {
  const { lang, t } = useI18n();
  const avail = dish.variants.filter((v) => v.available);
  const minP = Math.min(...(avail.length ? avail : dish.variants).map((v) => v.pricePaise));
  const name = tx(dish.name, lang);
  return (
    <motion.article layout initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }}
      className={`card group relative flex flex-col overflow-hidden ${wide ? 'w-[260px] shrink-0 snap-start' : ''}`}>
      <Link to={`/menu/${dish.slug}`} className="absolute inset-0 z-10" aria-label={`${name} — ${t('view_details')}`} />
      <div className={`relative aspect-[4/3] bg-gradient-to-br ${ART_BG[dish.category]} grain`}>
        <FoodArt art={dish.art} title={name} className="absolute inset-0 m-auto h-[86%] w-[86%] transition-transform duration-500 group-hover:-rotate-2 group-hover:scale-105" />
        {!avail.length && <span className="absolute left-3 top-3 rounded-full bg-char px-2.5 py-1 text-[11px] font-bold text-cream">{t('sold_out')}</span>}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start gap-2">
          <DietMark diet={dish.diet} className="mt-1" />
          <h3 className="font-bold leading-snug">{name}</h3>
        </div>
        <p className="mt-1 line-clamp-2 text-sm text-brown">{tx(dish.desc, lang)}</p>
        <div className="mt-auto flex items-center justify-between pt-3">
          <span className="font-extrabold">{dish.variants.length > 1 && <span className="mr-1 text-xs font-semibold text-brown">{t('from')}</span>}{formatINR(minP)}</span>
          <span className="relative z-20">
            {dish.variants.length > 1 ? <Link to={`/menu/${dish.slug}`} className="inline-flex h-10 items-center rounded-full border border-line px-4 text-sm font-bold tap">{t('variants')}</Link>
              : <AddButton variantId={dish.variants[0].id} available={dish.variants[0].available} />}
          </span>
        </div>
      </div>
    </motion.article>
  );
}
