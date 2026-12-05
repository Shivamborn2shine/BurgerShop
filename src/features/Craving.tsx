import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Check, RotateCcw } from 'lucide-react';
import { dishes, tx, type Diet } from '../data/menu';
import { matchCravings } from '../lib/craving';
import { useI18n } from '../i18n/I18n';
import { ART_BG, FoodArt } from '../components/FoodArt';
import { AddButton } from '../components/DishCard';
import { DemoBadge, DietMark } from '../components/bits';
import { Breathe, Progress, Q, slide } from '../components/Flow';
import { formatINR } from '../lib/money';
import type { Key } from '../i18n/strings';
import * as I from '../components/CravingIcons';

/** Craving Engine as a calm, playful quiz: one question per screen, then a reveal. Deterministic — no AI. */
const STEPS = ['hunger', 'flavour', 'texture', 'diet', 'budget', 'result'] as const;
type Opt = { id: string; title: string; desc: string; icon: React.ReactNode; tint: string; blob: string };

function OptionCard({ o, on, onClick, tile, i }: { o: Opt; on: boolean; onClick: () => void; tile?: boolean; i: number }) {
  return (
    <motion.button onClick={onClick} aria-pressed={on} whileTap={{ scale: 0.96 }}
      initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 * i, type: 'spring', stiffness: 260, damping: 24 }}
      className={`relative overflow-hidden rounded-[26px] bg-gradient-to-br ${o.tint} text-left transition-shadow ${on ? 'shadow-lift ring-[3px] ring-red' : 'shadow-card'} ${tile ? 'flex aspect-[4/5] flex-col justify-between p-4' : 'flex items-center gap-4 p-4'}`}>
      {/* abstract shapes */}
      <span aria-hidden className="absolute -right-6 -top-8 h-28 w-28 rounded-full opacity-40 blur-xl" style={{ background: o.blob }} />
      <span aria-hidden className="absolute -bottom-10 -left-6 h-24 w-24 rounded-full opacity-25 blur-2xl" style={{ background: o.blob }} />
      <svg aria-hidden className="absolute bottom-2 right-2 h-14 w-14 opacity-[.12]" viewBox="0 0 40 40">{[0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => <circle key={`${r}${c}`} cx={5 + c * 10} cy={5 + r * 10} r="1.6" fill="#241B18" />))}</svg>
      <motion.span className="relative" animate={on ? { scale: [1, 1.18, 1.05], rotate: [0, -8, 0] } : { scale: 1 }} transition={{ duration: 0.45 }}>{o.icon}</motion.span>
      <span className="relative min-w-0">
        <span className="block text-[17px] font-extrabold leading-tight">{o.title}</span>
        <span className="mt-0.5 block text-[13px] text-brown">{o.desc}</span>
      </span>
      <AnimatePresence>{on && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className={`grid h-7 w-7 place-items-center rounded-full bg-red text-cream ${tile ? 'absolute right-3 top-3' : 'relative ml-auto shrink-0'}`}><Check className="h-4 w-4" strokeWidth={3} /></motion.span>}</AnimatePresence>
    </motion.button>
  );
}

export default function Craving() {
  const { t, lang } = useI18n();
  const [i, setI] = useState(0);
  const [dir, setDir] = useState(1);
  const [hunger, setHunger] = useState<string | null>(null);
  const [flavours, setFlavours] = useState<string[]>([]);
  const [texture, setTexture] = useState<string | null>(null);
  const [diet, setDiet] = useState<Diet | 'any' | null>(null);
  const [budget, setBudget] = useState<number | 'any' | null>(null);
  const [revealing, setRevealing] = useState(false);
  const step = STEPS[i];

  const go = (n: number) => { if (n < 0 || n >= STEPS.length) return; setDir(n > i ? 1 : -1); setI(n); window.scrollTo({ top: 0 }); };
  const pickAndGo = (fn: () => void) => { fn(); setTimeout(() => { setDir(1); setI((x) => x + 1); window.scrollTo({ top: 0 }); }, 380); };
  useEffect(() => { if (step === 'result') { setRevealing(true); const id = setTimeout(() => setRevealing(false), 900); return () => clearTimeout(id); } }, [step]);

  const tags = [...flavours, ...(hunger ? [hunger] : []), ...(texture && texture !== 'either' ? [texture] : [])];
  const dietF = diet && diet !== 'any' ? diet : null;
  const budgetF = typeof budget === 'number' ? budget : null;
  const results = useMemo(() => matchCravings(dishes, { tags, diet: dietF, budgetPaise: budgetF }).slice(0, 5), [tags.join(), dietF, budgetF]); // eslint-disable-line react-hooks/exhaustive-deps
  const reset = () => { setHunger(null); setFlavours([]); setTexture(null); setDiet(null); setBudget(null); setDir(-1); setI(0); };

  const O = (id: string, icon: React.ReactNode, tint: string, blob: string, title?: string): Opt =>
    ({ id, icon, tint, blob, title: title ?? t(`t_${id}` as Key), desc: t(`d_${id}` as Key) });
  const big = 'h-20 w-20', mid = 'h-14 w-14';
  const opts = {
    hunger: [O('light', <I.Feather className={big} />, 'from-[#EAF3FB] to-[#D3E6F5]', '#9BC7E8'), O('filling', <I.Flame className={big} />, 'from-[#FFE6D6] to-[#FFC9AE]', '#E5512A')],
    flavour: [O('spicy', <I.Chili className={mid} />, 'from-[#FFE3DC] to-[#FFCABD]', '#D8352A'), O('mild', <I.Leaf className={mid} />, 'from-[#E9F4DF] to-[#D4EAC2]', '#5DAA3A'),
      O('cheesy', <I.Cheese className={mid} />, 'from-[#FFF3D1] to-[#FFE39A]', '#F6B92B'), O('saucy', <I.Drip className={mid} />, 'from-[#FBE4DA] to-[#F4C8B6]', '#C8402A')],
    texture: [O('crispy', <I.Crunch className={mid} />, 'from-[#FFF1CF] to-[#FFDF95]', '#F2B530'), O('steamed', <I.Steam className={mid} />, 'from-[#F7F1E6] to-[#EADFCB]', '#D8C6A8'),
      O('either', <I.Halves className={mid} />, 'from-[#F3EEE8] to-[#E6DED3]', '#B79F86', t('either'))],
    diet: [O('veg', <I.VegMark className={mid} />, 'from-[#E6F3EA] to-[#CDE6D5]', '#2F7D4B', t('veg')), O('nonveg', <I.NonVegMark className={mid} />, 'from-[#F7E6DE] to-[#EECDBF]', '#8B3A1A', t('nonveg')),
      O('anydiet', <I.Plate className={mid} />, 'from-[#F3EEE8] to-[#E6DED3]', '#B79F86', t('any_diet'))],
    budget: [
      { ...O('anybudget', <I.Infinity_ className={mid} />, 'from-[#FBE7E8] to-[#F5CFD2]', '#B9232F', t('any')), id: 'any' },
      ...[8000, 10000, 15000].map((p, k) => ({ id: String(p), title: `${t('under')} ${formatINR(p)}`, desc: ['🙂', '😋', '🤤'][k], icon: <I.Coins n={k + 1} className={mid} />, tint: 'from-[#FFF4D6] to-[#FFE6A6]', blob: '#F6B92B' })),
    ],
  };

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-56px)] max-w-md flex-col px-4 pb-32">
      <Progress i={i} n={STEPS.length} onBack={() => go(i - 1)} />
      <div className="relative mt-6 flex-1 overflow-x-clip">
        <AnimatePresence mode="popLayout" custom={dir} initial={false}>
          <motion.section key={step} custom={dir} variants={slide} initial="enter" animate="center" exit="exit" transition={{ type: 'spring', stiffness: 260, damping: 30 }}>
            {step !== 'result' && <Q title={t(`cv_${step}` as Key)} sub={t(`cv_${step}_sub` as Key)} />}

            {step === 'hunger' && (
              <div className="mt-6 grid grid-cols-2 gap-3">
                {opts.hunger.map((o, k) => <OptionCard key={o.id} o={o} i={k} tile on={hunger === o.id} onClick={() => pickAndGo(() => setHunger(o.id))} />)}
              </div>
            )}
            {step === 'flavour' && (
              <div className="mt-6 grid grid-cols-2 gap-3">
                {opts.flavour.map((o, k) => <OptionCard key={o.id} o={o} i={k} tile on={flavours.includes(o.id)} onClick={() => setFlavours((s) => (s.includes(o.id) ? s.filter((x) => x !== o.id) : [...s, o.id]))} />)}
              </div>
            )}
            {step === 'texture' && (
              <div className="mt-6 grid gap-3">{opts.texture.map((o, k) => <OptionCard key={o.id} o={o} i={k} on={texture === o.id} onClick={() => pickAndGo(() => setTexture(o.id))} />)}</div>
            )}
            {step === 'diet' && (
              <div className="mt-6 grid gap-3">{opts.diet.map((o, k) => <OptionCard key={o.id} o={o} i={k} on={(diet ?? '') === (o.id === 'anydiet' ? 'any' : o.id)} onClick={() => pickAndGo(() => setDiet(o.id === 'anydiet' ? 'any' : (o.id as Diet)))} />)}</div>
            )}
            {step === 'budget' && (
              <div className="mt-6 grid grid-cols-2 gap-3">
                {opts.budget.map((o, k) => <OptionCard key={o.id} o={o} i={k} tile on={String(budget) === o.id} onClick={() => pickAndGo(() => setBudget(o.id === 'any' ? 'any' : Number(o.id)))} />)}
              </div>
            )}

            {step === 'result' && (
              <AnimatePresence mode="wait">
                {revealing ? (
                  <motion.div key="r" exit={{ opacity: 0, scale: 0.9 }} className="grid place-items-center py-24">
                    <motion.div animate={{ rotate: 360 }} transition={{ duration: 0.9, ease: 'easeInOut' }}><I.Plate className="h-24 w-24" /></motion.div>
                  </motion.div>
                ) : (
                  <motion.div key="res" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                    <Q title={t('cv_result')} sub={t('cv_result_sub')} />
                    <DemoBadge className="mt-2" />
                    {results.length ? (
                      <>
                        <TopPick m={results[0]} budget={budgetF} />
                        {results.length > 1 && <h2 className="mt-7 text-sm font-extrabold uppercase tracking-wider text-brown">{t('also_great')}</h2>}
                        <ul className="mt-3 space-y-2.5">
                          {results.slice(1).map((m, k) => (
                            <motion.li key={m.dish.id} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.4 + k * 0.08 }} className="card relative flex items-center gap-3 p-2.5">
                              <Link to={`/menu/${m.dish.slug}`} className="absolute inset-0" aria-label={tx(m.dish.name, lang)} />
                              <div className={`grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${ART_BG[m.dish.category]}`}><FoodArt art={m.dish.art} className="h-14 w-14" /></div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5"><DietMark diet={m.dish.diet} /><span className="truncate text-[14px] font-bold">{tx(m.dish.name, lang)}</span></div>
                                <div className="mt-0.5 text-[13px] font-extrabold">{formatINR(m.variant.pricePaise)} <span className="font-semibold text-brown">· {m.matched.map((x) => t(`t_${x}` as Key)).join(' · ')}</span></div>
                              </div>
                              <span className="relative z-10"><AddButton variantId={m.variant.id} available /></span>
                            </motion.li>
                          ))}
                        </ul>
                      </>
                    ) : (
                      <div className="card mt-6 p-6 text-center">
                        <I.Plate className="mx-auto h-16 w-16" />
                        <p className="mt-3 font-bold">{t('no_match')}</p>
                        <div className="mt-4 flex flex-wrap justify-center gap-2">
                          {budgetF && <button onClick={() => setBudget('any')} className="btn-ghost">{t('relax_budget')}</button>}
                          {dietF && <button onClick={() => setDiet('any')} className="btn-ghost">{t('relax_diet')}</button>}
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            )}
          </motion.section>
        </AnimatePresence>
      </div>

      <div className="pb-safe fixed inset-x-0 bottom-0 z-40 bg-gradient-to-t from-cream via-cream/95 to-cream/0 px-4 pt-6 md:pb-4">
        <div className="mx-auto max-w-md pb-3">
          {step === 'result' ? (
            <div className="flex gap-2">
              <button onClick={reset} className="btn-ghost"><RotateCcw className="h-4 w-4" />{t('start_over')}</button>
              <Link to="/menu" className="btn-red flex-1">{t('menu_all')}<ArrowRight className="h-5 w-5" /></Link>
            </div>
          ) : step === 'flavour' ? (
            flavours.length ? <Breathe on onClick={() => go(i + 1)}>{t('cont')}<ArrowRight className="h-5 w-5" /></Breathe>
              : <button onClick={() => go(i + 1)} className="btn w-full border border-line bg-paper/90 text-brown">{t('skip_step')}</button>
          ) : (
            <button onClick={() => go(i + 1)} className="btn w-full border border-line bg-paper/90 text-brown">{t('skip_step')}</button>
          )}
        </div>
      </div>
    </div>
  );
}

function TopPick({ m, budget }: { m: ReturnType<typeof matchCravings>[number]; budget: number | null }) {
  const { t, lang } = useI18n();
  return (
    <motion.div initial={{ opacity: 0, y: 30, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 180, damping: 18 }}
      className="grain relative mt-5 overflow-hidden rounded-[28px] bg-red-deep p-5 text-cream">
      {/* rotating sun-ray abstract */}
      <motion.svg aria-hidden viewBox="-100 -100 200 200" className="absolute -right-16 -top-10 h-72 w-72 opacity-25" animate={{ rotate: 360 }} transition={{ duration: 40, repeat: Infinity, ease: 'linear' }}>
        {Array.from({ length: 16 }, (_, k) => <path key={k} d="M0 0 L-7 -100 L7 -100Z" fill="#E5A64B" transform={`rotate(${k * 22.5})`} />)}
      </motion.svg>
      <span aria-hidden className="absolute -bottom-16 -left-10 h-40 w-40 rounded-full bg-red opacity-70" />
      <div className="relative flex items-start justify-between">
        <span className="rounded-full bg-amber px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-char">★ {t('top_pick')}</span>
        <DietMark diet={m.dish.diet} />
      </div>
      <motion.div className="relative mx-auto h-44 w-52" initial={{ rotate: -10, scale: 0.7 }} animate={{ rotate: 0, scale: 1 }} transition={{ delay: 0.15, type: 'spring', stiffness: 150, damping: 12 }}>
        <FoodArt art={m.dish.art} className="h-full w-full drop-shadow-[0_18px_22px_rgba(0,0,0,.35)]" />
      </motion.div>
      <h3 className="h-display relative text-[26px] leading-tight">{tx(m.dish.name, lang)}</h3>
      <p className="relative mt-1 text-[13px] text-cream/80">{tx(m.dish.desc, lang)}</p>
      <div className="relative mt-3 flex flex-wrap gap-1.5">
        {m.matched.map((x) => <span key={x} className="rounded-full bg-cream/15 px-2.5 py-1 text-[12px] font-bold">✓ {t(`t_${x}` as Key)}</span>)}
        {budget && <span className="rounded-full bg-cream/15 px-2.5 py-1 text-[12px] font-bold">✓ {t('under')} {formatINR(budget)}</span>}
      </div>
      <div className="relative mt-4 flex items-center justify-between gap-2">
        <span className="text-2xl font-extrabold">{formatINR(m.variant.pricePaise)}<span className="ml-1.5 text-[12px] font-semibold text-cream/70">{tx(m.variant.label, lang)}</span></span>
        <div className="flex gap-2">
          <Link to={`/menu/${m.dish.slug}`} className="inline-flex h-10 items-center rounded-full border border-cream/30 px-4 text-[13px] font-bold">{t('view')}</Link>
          <AddButton variantId={m.variant.id} available />
        </div>
      </div>
    </motion.div>
  );
}
