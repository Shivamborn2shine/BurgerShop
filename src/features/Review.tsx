import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, Copy, Lock, Pencil, RefreshCw, X } from 'lucide-react';
import { useI18n, LANGS } from '../i18n/I18n';
import { categories, dishes, findVariant, tx, type Lang } from '../data/menu';
import { BAD, CLOSERS, GOOD, HIGHLIGHTS, MOODS, MOOD_EMOJI, type Mood } from '../data/reviewChips';
import type { ReviewInput } from '../lib/composeReview';
import { generateReview, type Draft } from '../lib/reviewApi';
import { business } from '../data/business';
import { useTray } from '../lib/tray';
import { FoodArt } from '../components/FoodArt';
import type { Key } from '../i18n/strings';

/**
 * Review flow designed for low effort and calm:
 * one question per screen · feeling first · big targets · optional steps say "Skip" ·
 * Continue breathes once there's an answer · the draft writes itself on the last screen.
 */
const STEPS = ['mood', 'ate', 'love', 'better', 'words', 'ready'] as const;
type Step = (typeof STEPS)[number];
const MOOD_TINT: Record<Mood, string> = { loved: 'from-[#FFE1D6] to-[#FFC9B5]', good: 'from-[#FFF0CF] to-[#FFE0A3]', mixed: 'from-[#EFEAE2] to-[#E0D8CC]', meh: 'from-[#E8E6EE] to-[#D6D3E0]' };

const slide = {
  enter: (d: number) => ({ x: d > 0 ? '100%' : '-30%', opacity: d > 0 ? 1 : 0 }),
  center: { x: 0, opacity: 1 },
  exit: (d: number) => ({ x: d > 0 ? '-30%' : '100%', opacity: d > 0 ? 0 : 1 }),
};

export default function Review() {
  const { t, lang } = useI18n();
  const [params] = useSearchParams();
  const { lines } = useTray();
  const [i, setI] = useState(0);
  const [dir, setDir] = useState(1);
  const [dishIds, setDishIds] = useState<string[]>(() => { const d = params.get('dish'); return d && dishes.some((x) => x.id === d) ? [d] : []; });
  const [mood, setMood] = useState<Mood | null>(null);
  const [good, setGood] = useState<string[]>([]);
  const [bad, setBad] = useState<string[]>([]);
  const [allGood, setAllGood] = useState(false);
  const [hl, setHl] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [rLang, setRLang] = useState<Lang>(lang);
  const [length, setLength] = useState<'short' | 'detailed'>('short');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e6));
  const [fbOpen, setFbOpen] = useState(false);
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle');
  const [glMsg, setGlMsg] = useState(false);
  useEffect(() => { setRLang(lang); }, [lang]);

  const step: Step = STEPS[i];
  const trayDishIds = useMemo(() => [...new Set(Object.keys(lines).map((v) => findVariant(v)?.dish.id).filter(Boolean) as string[])], [lines]);
  const hlChips = useMemo(() => [...new Set(dishIds.map((id) => dishes.find((d) => d.id === id)!.category))].flatMap((c) => HIGHLIGHTS[c] ?? []), [dishIds]);
  useEffect(() => { setHl((h) => h.filter((id) => hlChips.some((c) => c.id === id))); }, [hlChips]);

  const go = (n: number) => { if (n < 0 || n >= STEPS.length) return; setDir(n > i ? 1 : -1); setI(n); window.scrollTo({ top: 0 }); };
  const next = () => go(i + 1);
  const tog = (set: React.Dispatch<React.SetStateAction<string[]>>) => (id: string) => set((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  // the review writes itself when the last screen opens, and again when language/length change
  const input: ReviewInput = { dishIds, mood, good, bad, highlights: hl, note, lang: rLang, length };
  const reqRef = useRef(0);
  const write = async (s: number) => {
    const id = ++reqRef.current; setBusy(true); setCopied('idle');
    const d = await generateReview(input, s);
    if (id !== reqRef.current) return;
    setDraft(d); setText(d.text); setSeed(s); setBusy(false);
  };
  useEffect(() => { if (step === 'ready') void write(seed); }, [step, rLang, length]); // eslint-disable-line react-hooks/exhaustive-deps

  const answered = { mood: !!mood, ate: dishIds.length > 0, love: good.length + hl.length > 0, better: bad.length > 0 || allGood, words: note.trim().length > 0, ready: true }[step];

  const copyOpen = async () => {
    let ok = false;
    const p = navigator.clipboard?.writeText(text).then(() => (ok = true)).catch(() => (ok = false));
    if (business.googleReviewUrl) window.open(business.googleReviewUrl, '_blank', 'noopener,noreferrer'); // keep in the same tap
    else setGlMsg(true);
    await p; setCopied(ok ? 'ok' : 'fail');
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
      {/* progress */}
      <div className="flex items-center gap-3 pt-1">
        <button onClick={() => go(i - 1)} aria-label="Back" className={`grid h-9 w-9 shrink-0 place-items-center rounded-full transition-opacity ${i ? 'bg-paper shadow-card' : 'pointer-events-none opacity-0'}`}><ArrowLeft className="h-4 w-4" /></button>
        <div className="flex flex-1 gap-1.5" aria-label={`Step ${i + 1} of ${STEPS.length}`}>
          {STEPS.map((s, k) => (
            <div key={s} className="h-1.5 flex-1 overflow-hidden rounded-full bg-line/70">
              <motion.div className="h-full rounded-full bg-red" initial={false} animate={{ width: k <= i ? '100%' : '0%' }} transition={{ duration: 0.45, ease: 'easeOut' }} />
            </div>
          ))}
        </div>
        <span className="w-9 text-right text-xs font-bold tabular-nums text-brown">{i + 1}/{STEPS.length}</span>
      </div>

      {/* screen */}
      <div className="relative mt-6 flex-1 overflow-x-clip">
        <AnimatePresence mode="popLayout" custom={dir} initial={false}>
          <motion.section key={step} custom={dir} variants={slide} initial="enter" animate="center" exit="exit"
            transition={{ type: 'spring', stiffness: 260, damping: 30 }} className="w-full">
            <Q title={step === 'love' && (mood === 'mixed' || mood === 'meh') ? t('q_love_meh') : t(`q_${step === 'ready' ? 'ready' : step}` as Key)}
              sub={t(`q_${step}_sub` as Key)} emoji={step === 'ready' ? '✨' : undefined} />

            {step === 'mood' && (
              <>
                <div className="mt-6 grid grid-cols-2 gap-3" role="radiogroup">
                  {MOODS.map((m, k) => (
                    <motion.button key={m} role="radio" aria-checked={mood === m}
                      initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * k }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => { setMood(m); setTimeout(() => { setDir(1); setI(1); }, 420); }}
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
                  onClick={() => { setAllGood(true); setBad([]); setTimeout(() => { setDir(1); setI(4); }, 380); }}
                  className={`mt-5 flex w-full items-center gap-3 rounded-2xl border-2 px-4 py-3.5 text-left font-bold transition-colors ${allGood ? 'border-leaf bg-leaf/10' : 'border-line bg-paper'}`}>
                  <span className="text-2xl">👌</span>{t('all_good')}
                  {allGood && <Check className="ml-auto h-5 w-5 text-leaf" />}
                </motion.button>
                <Chips chips={BAD} sel={bad} onTog={(id) => { setAllGood(false); tog(setBad)(id); }} lang={lang} limit={7} dark />
              </>
            )}

            {step === 'words' && (
              <textarea autoFocus={false} value={note} onChange={(e) => setNote(e.target.value.slice(0, 300))} rows={4} placeholder={t('words_ph')}
                className="mt-5 w-full resize-none rounded-3xl border border-line bg-paper p-4 text-[16px] leading-relaxed shadow-card outline-none placeholder:text-brown/60 focus:border-red" />
            )}

            {step === 'ready' && (
              <div className="mt-5">
                <div className="flex gap-2">
                  <Seg items={LANGS.map((l) => ({ id: l.id, label: l.label }))} value={rLang} onChange={(v) => setRLang(v as Lang)} id="rl" />
                  <Seg items={[{ id: 'short', label: t('len_short') }, { id: 'detailed', label: t('len_detailed') }]} value={length} onChange={(v) => setLength(v as 'short' | 'detailed')} id="len" />
                </div>
                <Draft draft={draft} text={text} setText={setText} busy={busy} onRegen={() => write(seed + 1)} />
                {copied === 'fail' && <p role="alert" className="mt-2 text-center text-sm font-semibold text-red">{t('copy_fail')}</p>}
                {glMsg && <p role="status" className="mt-2 text-center text-sm text-brown">{copied === 'ok' ? `${t('copied')} ` : ''}{t('gl_missing')}</p>}
                <p className="mt-3 text-center text-xs text-brown">⭐ {t('stars_note')}</p>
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

function Q({ title, sub, emoji }: { title: string; sub: string; emoji?: string }) {
  return (
    <header>
      <motion.h1 initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="h-display text-[28px] leading-[1.1]">
        {title}{emoji && <span className="ml-1">{emoji}</span>}
      </motion.h1>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.18 }} className="mt-1.5 text-[14px] text-brown">{sub}</motion.p>
    </header>
  );
}

/** Primary action that gently "breathes" once the guest has answered, so the next move is obvious. */
function Breathe({ on, onClick, disabled, children }: { on: boolean; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <motion.button onClick={onClick} disabled={disabled} whileTap={{ scale: 0.97 }}
      animate={on ? { scale: [1, 1.025, 1], boxShadow: ['0 10px 24px -10px rgba(185,35,47,.45)', '0 14px 34px -6px rgba(185,35,47,.7)', '0 10px 24px -10px rgba(185,35,47,.45)'] } : { scale: 1, boxShadow: '0 0 0 rgba(0,0,0,0)' }}
      transition={on ? { duration: 1.8, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.2 }}
      className={`relative flex min-h-[54px] w-full items-center justify-center gap-2 overflow-hidden rounded-2xl text-[16px] font-extrabold transition-colors ${on ? 'bg-red text-cream' : 'bg-line/70 text-brown/70'}`}>
      {on && <motion.span aria-hidden className="absolute inset-y-0 -left-1/3 w-1/3 skew-x-[-20deg] bg-white/20" animate={{ x: ['0%', '450%'] }} transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut', repeatDelay: 0.6 }} />}
      <span className="relative flex items-center gap-2">{children}</span>
    </motion.button>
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

function DishPicker({ selected, onToggle }: { selected: string[]; onToggle: (id: string) => void }) {
  const { lang } = useI18n();
  const [cat, setCat] = useState(categories[0].id);
  return (
    <div className="mt-5">
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {categories.map((c) => {
          const n = selected.filter((id) => dishes.find((d) => d.id === id)?.category === c.id).length;
          return (
            <button key={c.id} onClick={() => setCat(c.id)} className={`relative flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-bold transition-colors ${cat === c.id ? 'bg-char text-cream' : 'bg-paper text-brown'}`}>
              {c.emoji} {tx(c.name, lang)}
              {n > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-red px-1 text-[11px] text-cream">{n}</span>}
            </button>
          );
        })}
      </div>
      <motion.div key={cat} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-3 grid grid-cols-2 gap-2.5">
        {dishes.filter((d) => d.category === cat).map((d) => {
          const on = selected.includes(d.id);
          return (
            <motion.button key={d.id} whileTap={{ scale: 0.95 }} onClick={() => onToggle(d.id)} aria-pressed={on}
              className={`relative flex items-center gap-2 rounded-2xl border-2 p-2 pr-3 text-left transition-colors ${on ? 'border-red bg-red/5' : 'border-transparent bg-paper shadow-card'}`}>
              <FoodArt art={d.art} className="h-11 w-11 shrink-0" />
              <span className="text-[13px] font-bold leading-tight">{tx(d.name, lang)}</span>
              <AnimatePresence>{on && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-red text-cream"><Check className="h-3 w-3" strokeWidth={3} /></motion.span>}</AnimatePresence>
            </motion.button>
          );
        })}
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
  const [msg, setMsg] = useState(false);
  const cls = 'mx-auto mt-8 flex items-center gap-2 text-[13px] font-semibold text-brown underline-offset-4 hover:underline';
  return business.googleReviewUrl
    ? <a href={business.googleReviewUrl} target="_blank" rel="noopener noreferrer" className={cls}><GoogleG small />{t('write_own')}</a>
    : <><button onClick={() => setMsg(true)} className={cls}><GoogleG small />{t('write_own')}</button>{msg && <p className="mt-1 text-center text-xs text-brown">{t('gl_missing')}</p>}</>;
}

function Draft({ draft, text, setText, busy, onRegen }: { draft: Draft | null; text: string; setText: (s: string) => void; busy: boolean; onRegen: () => void }) {
  const { t } = useI18n();
  const [edit, setEdit] = useState(false);
  useEffect(() => setEdit(false), [draft]);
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
        <CopyBtn text={text} />
      </div>
    </div>
  );
}

function CopyBtn({ text }: { text: string }) {
  const { t } = useI18n();
  const [s, setS] = useState<'idle' | 'ok' | 'fail'>('idle');
  return (
    <button onClick={() => navigator.clipboard?.writeText(text).then(() => setS('ok'), () => setS('fail'))} className="flex flex-1 items-center justify-center gap-1.5 py-3 text-[13px] font-bold text-char">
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
    try {
      const r = await fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cats, score, msg, lang, id: crypto.randomUUID() }) });
      setState(r.ok ? 'ok' : 'na');
    } catch { setState('na'); }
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
