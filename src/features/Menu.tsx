import { useMemo, useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion, LayoutGroup } from 'framer-motion';
import { LayoutGrid, List, Search, X } from 'lucide-react';
import { categories, dishes, tx, type Dish } from '../data/menu';
import { useI18n } from '../i18n/I18n';
import { DishCard, AddButton } from '../components/DishCard';
import { DemoBadge, DietMark } from '../components/bits';
import { formatINR } from '../lib/money';
import { store } from '../lib/storage';

type DietF = 'all' | 'veg' | 'nonveg';
const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s]/gu, '');

export default function Menu() {
  const { t, lang } = useI18n();
  const [params, setParams] = useSearchParams();
  const cat = params.get('cat') ?? 'all';
  const [q, setQ] = useState(params.get('q') ?? '');
  const [diet, setDiet] = useState<DietF>('all');
  const [availOnly, setAvailOnly] = useState(false);
  const [view, setView] = useState<'photo' | 'list'>(() => store.get('menuView') ?? 'photo');
  useEffect(() => store.set('menuView', view), [view]);

  const results = useMemo(() => {
    const nq = norm(q.trim());
    return dishes.filter((d) => {
      if (cat !== 'all' && d.category !== cat) return false;
      if (diet !== 'all' && d.diet !== diet) return false;
      if (availOnly && !d.variants.some((v) => v.available)) return false;
      if (!nq) return true;
      const hay = norm([d.name.en, d.name.hi, d.name.hinglish, d.desc.en, ...(d.aliases ?? [])].join(' '));
      return nq.split(/\s+/).every((w) => hay.includes(w));
    });
  }, [q, cat, diet, availOnly]);

  const grouped = categories.map((c) => ({ c, items: results.filter((d) => d.category === c.id) })).filter((g) => g.items.length);
  const setCat = (id: string) => { const p = new URLSearchParams(params); if (id === 'all') p.delete('cat'); else p.set('cat', id); setParams(p, { replace: true }); };
  const clear = () => { setQ(''); setDiet('all'); setAvailOnly(false); setCat('all'); };

  return (
    <div className="mx-auto max-w-6xl px-4">
      <div className="flex flex-wrap items-end justify-between gap-3 pt-2">
        <div>
          <h1 className="h-display text-[30px] sm:text-4xl">{t('menu_title')}</h1>
          <DemoBadge className="mt-2" />
        </div>
        <div role="radiogroup" aria-label="View" className="flex rounded-full border border-line bg-paper p-1">
          {([['photo', LayoutGrid, t('photo_view')], ['list', List, t('list_view')]] as const).map(([id, Icon, label]) => (
            <button key={id} role="radio" aria-checked={view === id} onClick={() => setView(id)}
              className={`relative flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-bold sm:px-3.5 sm:py-2 sm:text-sm ${view === id ? 'text-cream' : 'text-brown'}`}>
              {view === id && <motion.span layoutId="view-pill" className="absolute inset-0 rounded-full bg-char" />}
              <Icon className="relative h-4 w-4" /><span className="relative">{label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="sticky top-14 z-30 sm:top-16 -mx-4 mt-4 bg-cream/95 px-4 pb-3 pt-2 backdrop-blur">
        <label className="relative block">
          <span className="sr-only">{t('search_ph')}</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-brown" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search_ph')} type="search"
            className="h-11 w-full rounded-2xl border border-line bg-paper pl-11 pr-10 text-[16px] outline-none focus:border-red" />
          {q && <button onClick={() => setQ('')} aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-brown"><X className="h-4 w-4" /></button>}
        </label>
        <LayoutGroup id="cats">
          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
            {[{ id: 'all', label: t('all'), emoji: '✨' }, ...categories.map((c) => ({ id: c.id, label: tx(c.name, lang), emoji: c.emoji }))].map((c) => (
              <button key={c.id} onClick={() => setCat(c.id)} aria-pressed={cat === c.id} className="chip relative shrink-0 !border-transparent !bg-transparent !shadow-none">
                {cat === c.id ? <motion.span layoutId="cat-pill" className="absolute inset-0 rounded-full bg-red" /> : <span className="absolute inset-0 rounded-full border border-line bg-paper" />}
                <span className={`relative ${cat === c.id ? 'text-cream' : ''}`}>{c.emoji} {c.label}</span>
              </button>
            ))}
          </div>
        </LayoutGroup>
        <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto text-sm">
          {(['all', 'veg', 'nonveg'] as DietF[]).map((d) => (
            <button key={d} onClick={() => setDiet(d)} aria-pressed={diet === d} className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold ${diet === d ? 'bg-char text-cream' : 'text-brown'}`}>
              {d !== 'all' && <DietMark diet={d} />}{d === 'all' ? t('all') : t(d)}
            </button>
          ))}
          <button onClick={() => setAvailOnly((a) => !a)} aria-pressed={availOnly} className={`shrink-0 rounded-full px-3 py-1.5 font-semibold ${availOnly ? 'bg-char text-cream' : 'text-brown'}`}>{t('available_only')}</button>
        </div>
      </div>

      <p className="sr-only" aria-live="polite">{results.length} results</p>
      {!results.length && (
        <div className="py-16 text-center">
          <div className="text-5xl">🍽️</div>
          <p className="mt-3 font-bold">{t('no_results')}</p>
          <button onClick={clear} className="btn-ghost mt-4">{t('clear_filters')}</button>
        </div>
      )}

      {view === 'photo' ? (
        grouped.map(({ c, items }) => (
          <section key={c.id} className="mt-6">
            <h2 className="h-display mb-3 text-xl sm:text-2xl">{c.emoji} {tx(c.name, lang)}</h2>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">{items.map((d) => <DishCard key={d.id} dish={d} />)}</div>
          </section>
        ))
      ) : (
        <div className="card mt-4 overflow-hidden">
          <div className="border-b-2 border-dashed border-line bg-paper px-5 py-6 text-center">
            <div className="h-display text-3xl">The Hunger Hub</div>
            <div className="mt-1 text-[11px] font-bold uppercase tracking-[.3em] text-brown">Menu card</div>
          </div>
          {grouped.map(({ c, items }) => (
            <section key={c.id} className="px-5 py-5 [&:not(:last-child)]:border-b [&:not(:last-child)]:border-line">
              <h2 className="eyebrow mb-3 !text-sm">{tx(c.name, lang)}</h2>
              <ul className="space-y-4">{items.map((d) => <ListRow key={d.id} dish={d} />)}</ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function ListRow({ dish }: { dish: Dish }) {
  const { lang, t } = useI18n();
  return (
    <li>
      <div className="flex items-start gap-2">
        <DietMark diet={dish.diet} className="mt-1" />
        <div className="min-w-0 flex-1">
          <Link to={`/menu/${dish.slug}`} className="font-bold hover:text-red">{tx(dish.name, lang)}</Link>
          <p className="text-xs text-brown">{tx(dish.desc, lang)}</p>
          <ul className="mt-1.5 space-y-1">
            {dish.variants.map((v) => (
              <li key={v.id} className="flex items-center gap-2 text-sm">
                {dish.variants.length > 1 && <span className="text-brown">{tx(v.label, lang)}</span>}
                <span className="flex-1 border-b border-dotted border-line" />
                <span className={`font-extrabold tabular-nums ${v.available ? '' : 'text-brown line-through'}`}>{formatINR(v.pricePaise)}</span>
                {v.available ? <AddButton variantId={v.id} available /> : <span className="text-xs font-bold text-brown">{t('sold_out')}</span>}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </li>
  );
}
