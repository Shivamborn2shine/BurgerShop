import { useState } from 'react';
import { motion } from 'framer-motion';
import { tx, type Dish } from '../data/menu';
import { useI18n } from '../i18n/I18n';
import { ArtDefs, BURGER_LAYERS, BurgerLayerG, FoodArt } from './FoodArt';
import { Info } from 'lucide-react';

/** Interactive food anatomy. Illustrative until the owner verifies ingredients. */
export function Anatomy({ dish, compact }: { dish: Dish; compact?: boolean }) {
  const { lang, t } = useI18n();
  const layers = dish.anatomy ?? [];
  const [sel, setSel] = useState(layers[Math.floor(layers.length / 2)]?.key ?? '');
  const current = layers.find((l) => l.key === sel);
  const isBurger = dish.art.kind === 'burger';
  if (!layers.length) return null;
  const patty = dish.art.kind === 'burger' ? dish.art.patty : 'veg';

  return (
    <div className={`grid items-center gap-5 ${compact ? '' : 'md:grid-cols-[1.1fr_1fr]'}`}>
      <div className="relative">
        {isBurger ? (
          <svg viewBox="0 -60 240 340" className="mx-auto h-[340px] w-full max-w-[340px] overflow-visible" role="img" aria-label={tx(dish.name, lang)}>
            <ArtDefs />
            {BURGER_LAYERS.map((l, i) => {
              const off = (3 - i) * 22;
              const on = l === sel;
              return (
                <motion.g key={l} initial={{ y: 0 }} whileInView={{ y: off }} viewport={{ once: true, amount: 0.5 }} transition={{ type: 'spring', stiffness: 160, damping: 16, delay: 0.1 + (6 - i) * 0.04 }}
                  onClick={() => setSel(l)} className="cursor-pointer" style={{ opacity: !sel || on ? 1 : 0.55, transition: 'opacity .25s' }}>
                  <motion.g animate={{ x: on ? 8 : 0 }}><BurgerLayerG layer={l} patty={patty} spicy={dish.art.kind === 'burger' && dish.art.spicy} /></motion.g>
                </motion.g>
              );
            })}
          </svg>
        ) : (
          <FoodArt art={dish.art} className="mx-auto h-[260px] w-full max-w-[320px]" title={tx(dish.name, lang)} />
        )}
      </div>
      <div>
        <ol className="space-y-1.5" aria-label={t('anatomy_title')}>
          {layers.map((l, i) => (
            <li key={l.key}>
              <button onClick={() => setSel(l.key)} aria-pressed={sel === l.key}
                className={`flex w-full items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-all ${sel === l.key ? 'border-red bg-red text-cream shadow-lift' : 'border-line bg-paper hover:border-red/40'}`}>
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-extrabold ${sel === l.key ? 'bg-cream text-red' : 'bg-cream text-brown'}`}>{i + 1}</span>
                <span className="font-bold">{tx(l.label, lang)}</span>
              </button>
            </li>
          ))}
        </ol>
        {current && (
          <motion.p key={current.key} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-3 rounded-2xl bg-cream px-4 py-3 text-sm text-char" aria-live="polite">
            {tx(current.note, lang)}
          </motion.p>
        )}
        <p className="mt-3 flex gap-2 text-xs text-brown"><Info className="h-4 w-4 shrink-0" />{t('illustrative')}</p>
      </div>
    </div>
  );
}
