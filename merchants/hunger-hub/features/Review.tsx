import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Check, Copy, Lock, Pencil, Plus, RefreshCw, X } from 'lucide-react';
import { useI18n, LANGS } from '../i18n/I18n';
import { categories, dishes, findVariant, isPopular, popularDishes, tx, type Lang } from '../data/menu';
import { BAD, CLOSERS, GOOD, HIGHLIGHTS, MOODS, MOOD_EMOJI, type Mood } from '../data/reviewChips';
import type { ReviewInput } from '../lib/composeReview';
import { generateReview, type Draft } from '../lib/reviewApi';
import { fingerprint, isUsed, markUsed } from '../lib/reviewMemory';
import { business } from '../data/business';
import { startGoogleReview } from '../lib/googleReview';
import { useTray } from '../lib/tray';
import { DishArt } from '../components/FoodArt';
import { Breathe, Q, Progress, slide } from '../components/Flow';
import { fetchOrderStatus, markOrderReviewSubmitted, submitFeedback } from '../lib/orderApi';
import { formatINR } from '../lib/money';
import type { Key } from '../i18n/strings';

/**
 * Review flow designed for low effort and calm:
 * one question per screen · feeling first · big targets · optional steps say "Skip" ·
 * Continue breathes once there's an answer · the draft writes itself on the last screen.
 */
type Step = 'mood' | 'ate' | 'love' | 'better' | 'ready';
const MOOD_TINT: Record<Mood, string> = { loved: 'from-[#FFE1D6] to-[#FFC9B5]', good: 'from-[#FFF0CF] to-[#FFE0A3]', mixed: 'from-[#EFEAE2] to-[#E0D8CC]', meh: 'from-[#E8E6EE] to-[#D6D3E0]' };

function parseInitialDishes(params: URLSearchParams): string[] {
  const validIds = new Set(dishes.map((x) => x.id));
  const rawList = params.get('dishes');
  if (rawList) {
    const parsed = [...new Set(rawList.split(',').map((s) => s.trim()).filter((id) => validIds.has(id)))];
    if (parsed.length) return parsed;
  }
  const single = params.get('dish');
  return single && validIds.has(single) ? [single] : [];
}

export default function Review() {
  const { t, lang } = useI18n();
  const [params] = useSearchParams();
  const { lines, storeSettings } = useTray();
  const initialOrderedDishes = useMemo(() => parseInitialDishes(params), [params]);
  const skipAte = params.get('from') === 'order' && initialOrderedDishes.length > 0;
  const orderToken = params.get('token') ?? '';
  const orderId = params.get('orderId') ?? '';
  const steps: Step[] = useMemo(
    () => (skipAte ? ['mood', 'love', 'better', 'ready'] : ['mood', 'ate', 'love', 'better', 'ready']),
    [skipAte]
  );

  const [i, setI] = useState(0);
  const [dir, setDir] = useState(1);
  const [dishIds, setDishIds] = useState<string[]>(() => initialOrderedDishes);
  const [mood, setMood] = useState<Mood | null>(null);
  const [good, setGood] = useState<string[]>([]);
  const [bad, setBad] = useState<string[]>([]);
  const [allGood, setAllGood] = useState(false);
  const [hl, setHl] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [lineOpen, setLineOpen] = useState(false);
  const [rLang, setRLang] = useState<Lang>(lang);
  const [length, setLength] = useState<'short' | 'detailed'>('short');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e6));
  const [fbOpen, setFbOpen] = useState(false);
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle');
  const [reviewCode, setReviewCode] = useState('');
  useEffect(() => { setRLang(lang); }, [lang]);

  useEffect(() => {
    if (!orderId) return;
    fetchOrderStatus(orderId).then((o) => {
      if (o?.review_code) setReviewCode(o.review_code);
    }).catch(() => {});
  }, [orderId]);

  const step: Step = steps[Math.min(i, steps.length - 1)];
  const trayDishIds = useMemo(() => [...new Set(Object.keys(lines).map((v) => findVariant(v)?.dish.id).filter(Boolean) as string[])], [lines]);
  const hlChips = useMemo(() => [...new Set(dishIds.map((id) => dishes.find((d) => d.id === id)!.category))].flatMap((c) => HIGHLIGHTS[c] ?? []), [dishIds]);
  useEffect(() => { setHl((h) => h.filter((id) => hlChips.some((c) => c.id === id))); }, [hlChips]);

  const go = (n: number) => { if (n < 0 || n >= steps.length) return; setDir(n > i ? 1 : -1); setI(n); window.scrollTo({ top: 0 }); };
  const next = () => go(i + 1);
  const tog = (set: React.Dispatch<React.SetStateAction<string[]>>) => (id: string) => set((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  // the review writes itself when the last screen opens, and again when language/length change
  const input: ReviewInput = { dishIds, mood, good, bad, highlights: hl, note, lang: rLang, length };
  const reqRef = useRef(0);
  // Never repeat: skip anything this phone already copied/submitted, or already showed in this session.
  const shown = useRef(new Set<string>());
  const isTaken = (t: string) => shown.current.has(fingerprint(t)) || isUsed(t);
  const write = async (s: number, noteOverride?: string) => {
    const id = ++reqRef.current; setBusy(true); setCopied('idle');
    const d = await generateReview({ ...input, note: noteOverride ?? note }, s, isTaken);
    if (id !== reqRef.current) return;
    shown.current.add(fingerprint(d.text));
    setDraft(d); setText(d.text); setSeed(d.seed); setBusy(false);
  };
  useEffect(() => { if (step === 'ready') void write(seed); }, [step, rLang, length]); // eslint-disable-line react-hooks/exhaustive-deps

  const answered = { mood: !!mood, ate: dishIds.length > 0, love: good.length + hl.length > 0, better: bad.length > 0 || allGood, ready: true }[step];

  const issueReviewCode = () => {
    if (!orderId) return;
    markOrderReviewSubmitted(orderId)
      .then((o) => {
        if (o?.review_code) setReviewCode(o.review_code);
      })
      .catch(() => {});
  };

  const copyOpen = () => {
    markUsed(text);
    issueReviewCode();
    startGoogleReview(text);
    setCopied('ok');
  };

  // most common feelings first, then up to 2 highlights per dish type, then the rest behind "More"
  const loveChips = useMemo(() => {
    const top = ['taste', 'fresh', 'service', 'value'];
    const byCat = new Map<string, number>();
    const hlTop = hlChips.filter((c) => { const cat = Object.keys(HIGHLIGHTS).find((k) => HIGHLIGHTS[k].includes(c))!; const n = byCat.get(cat) ?? 0; byCat.set(cat, n + 1); return n < 2; });
    const primary = [...GOOD.filter((c) => top.includes(c.id)), ...hlTop, CLOSERS[0]];
    const rest = [...GOOD, ...hlChips, ...CLOSERS].filter((c) => !primary.includes(c));
    return { list: [...primary, ...rest], limit: primary.length };
  }, [hlChips]);

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-56px)] max-w-md flex-col px-4 pb-32">
      <Progress i={Math.min(i, steps.length - 1)} n={steps.length} onBack={() => go(i - 1)} />

      {/* screen */}
      <div className="relative mt-6 flex-1 overflow-x-clip">
        <AnimatePresence mode="popLayout" custom={dir} initial={false}>
          <motion.section key={step} custom={dir} variants={slide} initial="enter" animate="center" exit="exit"
            transition={{ type: 'spring', stiffness: 260, damping: 30 }} className="w-full">
            <Q title={step === 'love' && (mood === 'mixed' || mood === 'meh') ? t('q_love_meh') : t(`q_${step === 'ready' ? 'ready' : step}` as Key)}
              sub={t(`q_${step}_sub` as Key)} emoji={step === 'ready' ? '✨' : undefined} />

            {step === 'mood' && (
              <>
                {skipAte && (
                  <div className="mt-4 inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-2xl bg-amber/20 px-3.5 py-2 text-xs font-bold text-[#6B3F06]">
                    <span>🧺 {t('from_order_badge')}{orderToken ? ` ${orderToken}` : ''} ·</span>
                    <span className="text-char">
                      {dishIds.map((id) => tx(dishes.find((d) => d.id === id)!.name, lang)).join(', ')}
                    </span>
                    {orderId && (
                      <Link
                        to={`/order/${orderId}`}
                        className="ml-1 rounded-full bg-paper px-2 py-0.5 text-[10px] font-extrabold text-red underline-offset-2 hover:underline"
                      >
                        {t('ord_track_token')} →
                      </Link>
                    )}
                  </div>
                )}
                <div className="mt-6 grid grid-cols-2 gap-3" role="radiogroup">
                  {MOODS.map((m, k) => (
                    <motion.button key={m} role="radio" aria-checked={mood === m}
                      initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * k }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => { setMood(m); setTimeout(() => { setDir(1); setI((cur) => Math.min(cur + 1, steps.length - 1)); }, 420); }}
                      className={`relative flex aspect-[5/4] flex-col items-center justify-center gap-2 rounded-3xl bg-gradient-to-br ${MOOD_TINT[m]} transition-shadow ${mood === m ? 'shadow-lift ring-[3px] ring-red' : ''}`}>
                      <motion.span className="text-[44px] leading-none" animate={mood === m ? { scale: [1, 1.3, 1.1], rotate: [0, -8, 0] } : { scale: 1 }}>{MOOD_EMOJI[m]}</motion.span>
                      <span className="text-[15px] font-bold">{t(`mood_${m}` as Key)}</span>
                    </motion.button>
                  ))}
                </div>
                <GoogleLink />
              </>
            )}

            {step === 'ate' && (
              <>
                {trayDishIds.length > 0 && (
                  <button onClick={() => setDishIds((s) => [...new Set([...s, ...trayDishIds])])} className="mt-4 inline-flex items-center gap-2 rounded-full bg-amber/25 px-3.5 py-2 text-[13px] font-bold text-[#6B3F06] tap">
                    🧺 {t('from_tray')} · {trayDishIds.length}
                  </button>
                )}
                <DishPicker selected={dishIds} onToggle={tog(setDishIds)} />
              </>
            )}

            {step === 'love' && <Chips chips={loveChips.list} sel={[...hl, ...good]} onTog={(id) => (hlChips.some((c) => c.id === id) ? tog(setHl)(id) : tog(setGood)(id))} lang={lang} limit={loveChips.limit} />}

            {step === 'better' && (
              <>
                <motion.button whileTap={{ scale: 0.97 }} aria-pressed={allGood}
                  onClick={() => { setAllGood(true); setBad([]); setTimeout(() => { setDir(1); setI((cur) => Math.min(cur + 1, steps.length - 1)); }, 380); }}
                  className={`mt-5 flex w-full items-center gap-3 rounded-2xl border-2 px-4 py-3.5 text-left font-bold transition-colors ${allGood ? 'border-leaf bg-leaf/10' : 'border-line bg-paper'}`}>
                  <span className="text-2xl">👌</span>{t('all_good')}
                  {allGood && <Check className="ml-auto h-5 w-5 text-leaf" />}
                </motion.button>
                <Chips chips={BAD} sel={bad} onTog={(id) => { setAllGood(false); tog(setBad)(id); }} lang={lang} limit={7} dark />
              </>
            )}

            {step === 'ready' && (
              <div className="mt-5">
                <div className="flex gap-2">
                  <Seg items={LANGS.map((l) => ({ id: l.id, label: l.label }))} value={rLang} onChange={(v) => setRLang(v as Lang)} id="rl" />
                  <Seg items={[{ id: 'short', label: t('len_short') }, { id: 'detailed', label: t('len_detailed') }]} value={length} onChange={(v) => setLength(v as 'short' | 'detailed')} id="len" />
                </div>
                <Draft draft={draft} text={text} setText={setText} busy={busy} onRegen={() => write(seed + 1)} onCopied={issueReviewCode} />
                {copied === 'fail' && <p role="alert" className="mt-2 text-center text-sm font-semibold text-red">{t('copy_fail')}</p>}

                {/* Counter Verification Pass shown once guest submits/copies review for their order */}
                {orderId && reviewCode && (
                  <motion.div
                    initial={{ scale: 0.94, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="mt-4 rounded-2xl border-2 border-leaf bg-leaf/10 p-4 text-center"
                  >
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-leaf">
                      ✓ Counter Verification Pass{orderToken ? ` · ${orderToken}` : ''}
                    </div>
                    <div className="h-num mt-1 text-3xl tracking-wider text-char">
                      {reviewCode}
                    </div>
                    <p className="mt-1 text-xs font-bold text-char">
                      Show your posted Google review + code <strong>{reviewCode}</strong> at the counter
                      {storeSettings.perk_enabled && storeSettings.perk_discount_paise > 0
                        ? ` to get ${formatINR(storeSettings.perk_discount_paise)} off your bill!`
                        : '!'}
                    </p>
                  </motion.div>
                )}

                {/* Optional personal line moved out of the step flow */}
                <div className="mt-4">
                  {!lineOpen ? (
                    <button
                      type="button"
                      onClick={() => setLineOpen(true)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-line bg-paper/70 px-4 py-2.5 text-xs font-bold text-brown tap hover:border-red/40 hover:text-char"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {note.trim() ? note.trim().slice(0, 42) + (note.trim().length > 42 ? '…' : '') : t('add_own_line')}
                    </button>
                  ) : (
                    <div className="rounded-2xl border border-line bg-paper p-3 shadow-card">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-extrabold text-brown">{t('add_own_line')}</span>
                        <button
                          type="button"
                          onClick={() => setLineOpen(false)}
                          aria-label="Close"
                          className="rounded-full p-1 text-brown hover:text-char"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <textarea
                        value={note}
                        onChange={(e) => setNote(e.target.value.slice(0, 300))}
                        rows={3}
                        placeholder={t('words_ph')}
                        className="w-full resize-none rounded-xl border border-line bg-cream/50 p-3 text-[15px] leading-relaxed outline-none placeholder:text-brown/60 focus:border-red"
                      />
                      <div className="mt-2 flex items-center justify-end gap-2">
                        {note.trim() && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setNote('');
                              void write(seed + 1, '');
                              setLineOpen(false);
                            }}
                            className="rounded-xl px-3 py-2 text-xs font-bold text-brown hover:text-red"
                          >
                            {t('clear')}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            void write(seed + 1, note);
                            setLineOpen(false);
                          }}
                          className="btn-red !min-h-[38px] !rounded-xl !px-4 !py-2 !text-xs"
                        >
                          {t('apply_line')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <p className="mt-3 text-center text-xs text-brown">⭐ {t('stars_note')}</p>
                {orderId && (
                  <Link
                    to={`/order/${orderId}`}
                    className="btn-ghost mt-3 w-full !min-h-[42px] !py-2 !text-sm"
                  >
                    {t('ord_track_token')}{orderToken ? ` ${orderToken}` : ''} <ArrowRight className="h-4 w-4" />
                  </Link>
                )}
                <button onClick={() => setFbOpen(true)} className="mx-auto mt-5 flex items-center gap-1.5 text-xs font-semibold text-brown underline-offset-2 hover:underline"><Lock className="h-3.5 w-3.5" />{t('private_fb')}</button>
              </div>
            )}
          </motion.section>
        </AnimatePresence>
      </div>

      {/* action bar */}
      <div className="pb-safe fixed inset-x-0 bottom-0 z-40 bg-gradient-to-t from-cream via-cream/95 to-cream/0 px-4 pt-6 md:pb-4">
        <div className="mx-auto max-w-md pb-3">
          {step === 'ready' ? (
            <Breathe on={!busy && !!text} onClick={copyOpen} disabled={busy || !text}>
              {copied === 'ok' ? <><Check className="h-5 w-5" />{t('copied')}</> : <><GoogleG />{t('copy_open')}</>}
            </Breathe>
          ) : step === 'mood' ? (
            <Breathe on={!!mood} onClick={next} disabled={!mood}>{t('cont')}<ArrowRight className="h-5 w-5" /></Breathe>
          ) : answered ? (
            <Breathe on onClick={next}>{t('cont')}<ArrowRight className="h-5 w-5" /></Breathe>
          ) : (
            <button onClick={next} className="btn w-full border border-line bg-paper/90 text-brown">{t('skip_step')}</button>
          )}
        </div>
      </div>
      <AnimatePresence>{fbOpen && <FeedbackSheet onClose={() => setFbOpen(false)} />}</AnimatePresence>
    </div>
  );
}

function Chips({ chips, sel, onTog, lang, limit, dark }: { chips: { id: string; emoji: string; label: Record<Lang, string> }[]; sel: string[]; onTog: (id: string) => void; lang: Lang; limit: number; dark?: boolean }) {
  const { t } = useI18n();
  const [all, setAll] = useState(false);
  const shown = all ? chips : chips.slice(0, limit).concat(chips.slice(limit).filter((c) => sel.includes(c.id)));
  return (
    <div className="mt-5">
      <div className="flex flex-wrap gap-2.5">
        {shown.map((c, k) => (
          <motion.button key={c.id} layout initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: Math.min(k, 10) * 0.03 }}
            whileTap={{ scale: 0.92 }} onClick={() => onTog(c.id)} aria-pressed={sel.includes(c.id)}
            className={`inline-flex min-h-[46px] items-center gap-2 rounded-full border-2 px-4 text-[14.5px] font-semibold transition-colors ${sel.includes(c.id) ? (dark ? 'border-char bg-char text-cream' : 'border-red bg-red text-cream shadow-lift') : 'border-line bg-paper text-char'}`}>
            <span className="text-[17px]">{c.emoji}</span>{c.label[lang]}
          </motion.button>
        ))}
      </div>
      {chips.length > limit && (
        <button onClick={() => setAll((a) => !a)} className="mt-4 text-sm font-bold text-red">{all ? t('fewer_opts') : `+ ${t('more_opts')}`}</button>
      )}
    </div>
  );
}

function DishTile({ d, on, onToggle, lang }: { d: (typeof dishes)[number]; on: boolean; onToggle: (id: string) => void; lang: Lang }) {
  return (
    <motion.button whileTap={{ scale: 0.95 }} onClick={() => onToggle(d.id)} aria-pressed={on}
      className={`relative flex items-center gap-2 rounded-2xl border-2 p-2 pr-3 text-left transition-colors ${on ? 'border-red bg-red/5' : 'border-transparent bg-paper shadow-card'}`}>
      <DishArt dish={d} className="h-11 w-11 shrink-0" />
      <span className="text-[13px] font-bold leading-tight">{tx(d.name, lang)}</span>
      <AnimatePresence>{on && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-red text-cream"><Check className="h-3 w-3" strokeWidth={3} /></motion.span>}</AnimatePresence>
    </motion.button>
  );
}

function DishPicker({ selected, onToggle }: { selected: string[]; onToggle: (id: string) => void }) {
  const { lang, t } = useI18n();
  const [cat, setCat] = useState('all');
  const servable = dishes.filter((d) => !d.comingSoon);
  const tabs = [{ id: 'all', emoji: '✨', label: t('all') }, ...categories.map((c) => ({ id: c.id, emoji: c.emoji, label: tx(c.name, lang) }))];
  const popular = popularDishes();
  const rest = servable.filter((d) => !isPopular(d.id));
  return (
    <div className="mt-5">
      <div className="hscroll -mx-4 flex gap-2 px-4 pb-1">
        {tabs.map((c) => {
          const n = c.id === 'all' ? selected.length : selected.filter((id) => dishes.find((d) => d.id === id)?.category === c.id).length;
          return (
            <button key={c.id} onClick={() => setCat(c.id)} className={`relative flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-bold transition-colors ${cat === c.id ? 'bg-char text-cream' : 'bg-paper text-brown'}`}>
              {c.emoji} {c.label}
              {n > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-red px-1 text-[11px] text-cream">{n}</span>}
            </button>
          );
        })}
      </div>
      <motion.div key={cat} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-3">
        {cat === 'all' ? (
          <>
            <div className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-red">🔥 {t('most_ordered')}</div>
            <div className="grid grid-cols-2 gap-2.5">{popular.map((d) => <DishTile key={d.id} d={d} on={selected.includes(d.id)} onToggle={onToggle} lang={lang} />)}</div>
            {categories.map((c) => {
              const items = rest.filter((d) => d.category === c.id);
              if (!items.length) return null;
              return (
                <div key={c.id} className="mt-5">
                  <div className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-brown">{c.emoji} {tx(c.name, lang)}</div>
                  <div className="grid grid-cols-2 gap-2.5">{items.map((d) => <DishTile key={d.id} d={d} on={selected.includes(d.id)} onToggle={onToggle} lang={lang} />)}</div>
                </div>
              );
            })}
          </>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">{servable.filter((d) => d.category === cat).map((d) => <DishTile key={d.id} d={d} on={selected.includes(d.id)} onToggle={onToggle} lang={lang} />)}</div>
        )}
      </motion.div>
    </div>
  );
}

function Seg({ items, value, onChange, id }: { items: { id: string; label: string }[]; value: string; onChange: (v: string) => void; id: string }) {
  return (
    <div className="flex flex-1 rounded-full bg-paper p-1 shadow-card">
      {items.map((it) => (
        <button key={it.id} onClick={() => onChange(it.id)} aria-pressed={value === it.id} className="relative flex-1 whitespace-nowrap rounded-full px-1.5 py-1.5 text-[12px] font-bold">
          {value === it.id && <motion.span layoutId={`seg-${id}`} className="absolute inset-0 rounded-full bg-red" />}
          <span className={`relative ${value === it.id ? 'text-cream' : 'text-brown'}`}>{it.label}</span>
        </button>
      ))}
    </div>
  );
}

function GoogleLink() {
  const { t } = useI18n();
  return (
    <button onClick={() => startGoogleReview()} className="mx-auto mt-8 flex items-center gap-2 text-[13px] font-semibold text-brown underline-offset-4 hover:underline">
      <GoogleG small />{t('write_own')}
    </button>
  );
}

function Draft({ draft, text, setText, busy, onRegen, onCopied }: { draft: Draft | null; text: string; setText: (s: string) => void; busy: boolean; onRegen: () => void; onCopied?: () => void }) {
  const { t } = useI18n();
  const [edit, setEdit] = useState(false);
  useEffect(() => setEdit(draft?.text === ''), [draft]);
  return (
    <div className="relative mt-4 overflow-hidden rounded-[24px] bg-paper shadow-lift ring-1 ring-red/10">
      <div className="flex items-center justify-between px-4 pt-3.5">
        <div className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-red text-[11px] font-extrabold text-cream">You</span>
          <span className="text-[13px] font-bold">{business.name}</span>
        </div>
        {draft && <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${draft.source === 'ai' ? 'bg-char text-cream' : 'bg-amber/25 text-[#6B3F06]'}`}>✦ {t(draft.source === 'ai' ? 'ai_badge' : 'smart_badge')}</span>}
      </div>
      <div className="relative min-h-[150px] px-4 pb-2 pt-3">
        {(busy || !draft) && (
          <div className="absolute inset-0 z-10 grid place-items-center bg-paper/85 backdrop-blur-[2px]">
            <span className="flex items-center gap-2 font-bold text-red"><Cooking /></span>
          </div>
        )}
        {edit ? (
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={Math.max(5, Math.ceil(text.length / 36))} aria-label={t('your_review')}
            className="w-full resize-none rounded-xl border border-line bg-cream/40 p-3 text-[16px] leading-relaxed outline-none focus:border-red" />
        ) : draft ? (
          <p className="text-[16px] leading-relaxed" onClick={() => setEdit(true)}>
            {text === draft.text ? draft.text.split(' ').map((w, k) => (
              <motion.span key={`${draft.text.length}-${k}`} initial={{ opacity: 0, filter: 'blur(4px)' }} animate={{ opacity: 1, filter: 'blur(0px)' }} transition={{ delay: k * 0.022, duration: 0.25 }}>{w} </motion.span>
            )) : text}
          </p>
        ) : null}
      </div>
      <div className="flex border-t border-line">
        <button onClick={onRegen} disabled={busy} className="flex flex-1 items-center justify-center gap-1.5 py-3 text-[13px] font-bold text-char disabled:opacity-50">
          <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />{t('regenerate')}
        </button>
        <span className="w-px bg-line" />
        <button onClick={() => setEdit((e) => !e)} className="flex flex-1 items-center justify-center gap-1.5 py-3 text-[13px] font-bold text-char">
          {edit ? <><Check className="h-4 w-4" />Done</> : <><Pencil className="h-4 w-4" />Edit</>}
        </button>
        <span className="w-px bg-line" />
        <CopyBtn text={text} onCopied={onCopied} />
      </div>
    </div>
  );
}

function CopyBtn({ text, onCopied }: { text: string; onCopied?: () => void }) {
  const { t } = useI18n();
  const [s, setS] = useState<'idle' | 'ok' | 'fail'>('idle');
  return (
    <button onClick={() => { markUsed(text); onCopied?.(); navigator.clipboard?.writeText(text).then(() => setS('ok'), () => setS('fail')); }} className="flex flex-1 items-center justify-center gap-1.5 py-3 text-[13px] font-bold text-char">
      {s === 'ok' ? <><Check className="h-4 w-4 text-leaf" />{t('copied')}</> : <><Copy className="h-4 w-4" />{t('copy')}</>}
    </button>
  );
}

const GoogleG = ({ small }: { small?: boolean }) => (
  <svg viewBox="0 0 48 48" className={`${small ? 'h-4 w-4' : 'h-6 w-6'} shrink-0`} aria-hidden><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
);

function Cooking() {
  const { t } = useI18n();
  return (
    <span className="flex items-center gap-2">
      <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: 'linear' }} className="inline-block">🍳</motion.span>
      {t('generating')}
    </span>
  );
}

const FB_CATS = ['taste', 'fresh', 'presentation', 'service', 'slow', 'clean', 'value', 'other'];
function FeedbackSheet({ onClose }: { onClose: () => void }) {
  const { t, lang } = useI18n();
  const [cats, setCats] = useState<string[]>([]);
  const [score, setScore] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'ok' | 'na'>('idle');
  const label = (id: string) => [...GOOD, ...BAD].find((c) => c.id === id)?.label[lang] ?? 'Other';
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const send = async () => {
    setState('sending');
    const ok = await submitFeedback({ cats, score, msg, lang });
    setState(ok ? 'ok' : 'na');
  };
  return (
    <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-char/40 md:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div role="dialog" aria-modal="true" aria-label={t('fb_title')} onClick={(e) => e.stopPropagation()}
        initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 300, damping: 32 }}
        className="pb-safe w-full max-w-lg rounded-t-[28px] bg-paper p-5 md:rounded-[28px]">
        <div className="flex items-start justify-between">
          <div><h2 className="h-display text-2xl">{t('fb_title')}</h2><p className="text-sm text-brown">{t('fb_sub')}</p></div>
          <button onClick={onClose} aria-label="Close" className="rounded-full bg-cream p-2"><X className="h-5 w-5" /></button>
        </div>
        {state === 'ok' || state === 'na' ? (
          <p className="my-8 text-center font-semibold" role="status">{state === 'ok' ? `🙏 ${t('fb_ok')}` : t('fb_unavailable')}</p>
        ) : (
          <>
            <div className="mt-4 flex flex-wrap gap-2">{FB_CATS.map((c) => <button key={c} onClick={() => setCats((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]))} aria-pressed={cats.includes(c)} className="chip chip-bad">{label(c)}</button>)}</div>
            <div className="mt-4 flex items-center gap-2"><span className="text-sm font-bold">1–5</span>
              {[1, 2, 3, 4, 5].map((n) => <button key={n} onClick={() => setScore(score === n ? null : n)} aria-pressed={score === n} className={`h-10 w-10 rounded-full border font-bold ${score === n ? 'border-char bg-char text-cream' : 'border-line'}`}>{n}</button>)}
              <span className="text-xs text-brown">· {t('skip')}</span>
            </div>
            <textarea value={msg} onChange={(e) => setMsg(e.target.value.slice(0, 1000))} rows={3} placeholder={t('fb_ph')} className="mt-4 w-full rounded-2xl border border-line bg-cream/40 p-3 text-[16px] outline-none focus:border-red" />
            <button onClick={send} disabled={state === 'sending' || (!cats.length && !score && msg.trim().length < 3)} className="btn mt-3 w-full bg-char text-cream">{t('fb_send')}</button>
          </>
        )}
      </motion.div>
    </motion.div>
  );
}
