import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, Copy, ExternalLink, Lock, Pencil, RefreshCw, Sparkles, Wand2, X } from 'lucide-react';
import { useI18n, LANGS } from '../i18n/I18n';
import { categories, dishes, findVariant, tx, type Lang } from '../data/menu';
import { BAD, CLOSERS, GOOD, HIGHLIGHTS, MOODS, MOOD_EMOJI, type Chip, type Mood } from '../data/reviewChips';
import { hasSubstance, type ReviewInput } from '../lib/composeReview';
import { generateReview, type Draft } from '../lib/reviewApi';
import { business } from '../data/business';
import { useTray } from '../lib/tray';
import { ART_BG, FoodArt } from '../components/FoodArt';
import type { Key } from '../i18n/strings';

const STEPS: Key[] = ['s1', 's2', 's3'];

export default function Review() {
  const { t, lang } = useI18n();
  const [params] = useSearchParams();
  const { lines } = useTray();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [dishIds, setDishIds] = useState<string[]>(() => { const d = params.get('dish'); return d && dishes.some((x) => x.id === d) ? [d] : []; });
  const [mood, setMood] = useState<Mood | null>(null);
  const [good, setGood] = useState<string[]>([]);
  const [bad, setBad] = useState<string[]>([]);
  const [hl, setHl] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [rLang, setRLang] = useState<Lang>(lang);
  const [length, setLength] = useState<'short' | 'detailed'>('short');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e6));
  const [fbOpen, setFbOpen] = useState(false);
  const [showBad, setShowBad] = useState(false);
  useEffect(() => { setRLang(lang); }, [lang]);
  useEffect(() => { if (mood === 'mixed' || mood === 'meh') setShowBad(true); }, [mood]);

  const trayDishIds = useMemo(() => [...new Set(Object.keys(lines).map((v) => findVariant(v)?.dish.id).filter(Boolean) as string[])], [lines]);
  const triedCats = useMemo(() => [...new Set(dishIds.map((id) => dishes.find((d) => d.id === id)!.category))], [dishIds]);
  const hlChips = triedCats.flatMap((c) => HIGHLIGHTS[c] ?? []);
  useEffect(() => { setHl((h) => h.filter((id) => hlChips.some((c) => c.id === id))); }, [triedCats.join()]); // eslint-disable-line

  const input: ReviewInput = { dishIds, mood, good, bad, highlights: hl, note, lang: rLang, length };
  const ready = hasSubstance(input);
  const go = (n: number) => { setDir(n > step ? 1 : -1); setStep(n); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const tog = (set: React.Dispatch<React.SetStateAction<string[]>>) => (id: string) => set((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const run = async (nextSeed: number) => {
    if (!ready) return;
    setBusy(true);
    let d = await generateReview(input, nextSeed);
    for (let i = 1; i < 5 && draft && d.text === text; i++) d = await generateReview(input, nextSeed + i); // ensure a visibly new version
    setDraft(d); setText(d.text); setSeed(nextSeed); setBusy(false);
  };

  return (
    <div className="mx-auto max-w-2xl px-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="eyebrow flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5" />OneScan360 Review Studio</div>
          <h1 className="h-display mt-1 text-[28px] leading-tight sm:text-[34px]">{t('rv_title')}</h1>
          <p className="mt-1 text-sm text-brown">{t('rv_sub')}</p>
        </div>
      </div>
      <GoogleDirect />

      {/* stepper */}
      <ol className="mt-6 grid grid-cols-3 gap-2" aria-label="Steps">
        {STEPS.map((k, i) => (
          <li key={k}>
            <button onClick={() => (i < 2 || ready) && go(i)} className="w-full text-left" aria-current={step === i ? 'step' : undefined}>
              <div className="h-1.5 overflow-hidden rounded-full bg-line">
                <motion.div className="h-full rounded-full bg-red" initial={false} animate={{ width: step >= i ? '100%' : '0%' }} transition={{ duration: 0.4 }} />
              </div>
              <div className={`mt-1.5 truncate text-[11px] font-extrabold uppercase tracking-wider ${step >= i ? 'text-char' : 'text-brown/60'}`}>0{i + 1} · {t(k)}</div>
            </button>
          </li>
        ))}
      </ol>

      <div className="relative mt-5 overflow-x-clip">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.div key={step} custom={dir}
            variants={{ in: (d: number) => ({ x: d * 40, opacity: 0 }), on: { x: 0, opacity: 1 }, out: (d: number) => ({ x: d * -40, opacity: 0 }) }}
            initial="in" animate="on" exit="out" transition={{ duration: 0.25, ease: 'easeOut' }}>
            {step === 0 && (
              <section>
                <h2 className="h-display text-xl sm:text-2xl">{t('step_tried')}</h2>
                <p className="text-sm text-brown">{t('step_tried_sub')}</p>
                {trayDishIds.length > 0 && (
                  <button onClick={() => setDishIds((s) => [...new Set([...s, ...trayDishIds])])} className="mt-3 inline-flex items-center gap-2 rounded-full bg-amber/25 px-3.5 py-2 text-sm font-bold text-[#6B3F06] tap">
                    🧺 + {trayDishIds.length} from {t('tray_title')}
                  </button>
                )}
                {categories.map((c) => (
                  <div key={c.id} className="mt-5">
                    <div className="mb-2 text-xs font-extrabold uppercase tracking-wider text-brown">{c.emoji} {tx(c.name, lang)}</div>
                    <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                      {dishes.filter((d) => d.category === c.id).map((d) => {
                        const on = dishIds.includes(d.id);
                        return (
                          <button key={d.id} onClick={() => tog(setDishIds)(d.id)} aria-pressed={on}
                            className={`relative flex flex-col items-center rounded-xl border-2 p-1.5 pb-2 text-center sm:rounded-2xl sm:p-2 transition-all tap ${on ? 'border-red bg-red/5' : 'border-transparent bg-paper shadow-card'}`}>
                            <div className={`grid h-12 w-full place-items-center rounded-lg bg-gradient-to-br ${ART_BG[d.category]} sm:h-16`}><FoodArt art={d.art} className="h-11 w-11 sm:h-14 sm:w-14" /></div>
                            <span className="mt-1 line-clamp-2 text-[10.5px] font-bold leading-tight sm:text-[12px]">{tx(d.name, lang)}</span>
                            <AnimatePresence>{on && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-red text-cream shadow-lift"><Check className="h-3.5 w-3.5" strokeWidth={3} /></motion.span>}</AnimatePresence>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
                <StepNav next={() => go(1)} nextLabel={dishIds.length ? `${t('s2')} (${dishIds.length})` : t('skip')} />
              </section>
            )}

            {step === 1 && (
              <section>
                <h2 className="h-display text-xl sm:text-2xl">{t('step_mood')}</h2>
                <div className="mt-3 grid grid-cols-4 gap-2" role="radiogroup">
                  {MOODS.map((m) => (
                    <button key={m} role="radio" aria-checked={mood === m} onClick={() => setMood(mood === m ? null : m)}
                      className={`flex flex-col items-center gap-1 rounded-2xl border-2 px-1 py-3 transition-all tap ${mood === m ? 'border-red bg-red/5' : 'border-transparent bg-paper shadow-card'}`}>
                      <motion.span animate={mood === m ? { scale: [1, 1.35, 1.15], rotate: [0, -10, 0] } : { scale: 1 }} className="text-2xl sm:text-3xl">{MOOD_EMOJI[m]}</motion.span>
                      <span className="text-[12px] font-bold leading-tight">{t(`mood_${m}` as Key)}</span>
                    </button>
                  ))}
                </div>

                {hlChips.length > 0 && (
                  <ChipGroup title={t('step_highlights')} chips={hlChips} sel={hl} onTog={tog(setHl)} lang={lang} />
                )}
                <ChipGroup title={t('step_good')} sub={t('step_good_sub')} chips={[...GOOD, ...CLOSERS]} sel={good} onTog={tog(setGood)} lang={lang} />

                <div className="mt-6 rounded-3xl border border-line bg-paper/60 p-4">
                  <button onClick={() => setShowBad((s) => !s)} aria-expanded={showBad} className="flex w-full items-center justify-between text-left">
                    <span><span className="block font-bold">{t('step_bad')}</span><span className="text-xs text-brown">{t('step_bad_sub')}</span></span>
                    <motion.span animate={{ rotate: showBad ? 45 : 0 }} className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-cream text-lg font-bold">+</motion.span>
                  </button>
                  <AnimatePresence initial={false}>
                    {showBad && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                        <div className="flex flex-wrap gap-2 pt-3">
                          {BAD.map((c) => <button key={c.id} onClick={() => tog(setBad)(c.id)} aria-pressed={bad.includes(c.id)} className="chip chip-bad"><span>{c.emoji}</span>{c.label[lang]}</button>)}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <label className="mt-6 block">
                  <span className="font-bold">{t('step_note')} <span className="text-xs font-semibold text-brown">· optional</span></span>
                  <textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 300))} rows={3} placeholder={t('note_ph')}
                    className="mt-2 w-full resize-none rounded-2xl border border-line bg-paper p-3.5 text-[16px] outline-none focus:border-red" />
                  <span className="block text-right text-xs text-brown">{note.length}/300</span>
                </label>

                <StepNav back={() => go(0)} next={() => go(2)} disabled={!ready} hint={!ready ? t('need_more') : undefined} nextLabel={t('s3')} />
              </section>
            )}

            {step === 2 && (
              <section>
                <div className="card p-4">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-brown">{t('lang_label')}</div>
                  <div className="mt-2 grid grid-cols-3 gap-1 rounded-2xl bg-cream p-1">
                    {LANGS.map((l) => (
                      <button key={l.id} onClick={() => setRLang(l.id)} aria-pressed={rLang === l.id} className="relative rounded-xl py-2.5 text-sm font-bold">
                        {rLang === l.id && <motion.span layoutId="rlang" className="absolute inset-0 rounded-xl bg-paper shadow-card" />}
                        <span className={`relative ${rLang === l.id ? 'text-red' : 'text-brown'}`}>{l.label}</span>
                      </button>
                    ))}
                  </div>
                  <div className="mt-3 text-xs font-extrabold uppercase tracking-wider text-brown">{t('step_style')}</div>
                  <div className="mt-2 grid grid-cols-2 gap-1 rounded-2xl bg-cream p-1">
                    {(['short', 'detailed'] as const).map((l) => (
                      <button key={l} onClick={() => setLength(l)} aria-pressed={length === l} className="relative rounded-xl py-2.5 text-sm font-bold">
                        {length === l && <motion.span layoutId="rlen" className="absolute inset-0 rounded-xl bg-paper shadow-card" />}
                        <span className={`relative ${length === l ? 'text-red' : 'text-brown'}`}>{t(l === 'short' ? 'len_short' : 'len_detailed')}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {!draft && (
                  <motion.button whileTap={{ scale: 0.97 }} onClick={() => run(seed)} disabled={busy || !ready} className="btn-red mt-5 w-full sm:py-4 sm:text-lg">
                    {busy ? <Cooking /> : <><Wand2 className="h-5 w-5" />{t('generate')}</>}
                  </motion.button>
                )}
                <p className="mt-3 flex gap-2 text-xs text-brown"><Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />{t('privacy_ai')}</p>

                <AnimatePresence>
                  {draft && <ResultCard key="res" draft={draft} text={text} setText={setText} busy={busy}
                    onRegen={() => run(seed + 1)} onBack={() => go(1)} />}
                </AnimatePresence>
                {!draft && <StepNav back={() => go(1)} />}
              </section>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <button onClick={() => setFbOpen(true)} className="mt-10 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line py-4 text-sm font-bold text-brown hover:text-char">
        <Lock className="h-4 w-4" />{t('private_fb')}
      </button>
      <AnimatePresence>{fbOpen && <FeedbackSheet onClose={() => setFbOpen(false)} />}</AnimatePresence>
    </div>
  );
}

function GoogleDirect() {
  const { t } = useI18n();
  const [msg, setMsg] = useState(false);
  if (business.googleReviewUrl)
    return <a href={business.googleReviewUrl} target="_blank" rel="noopener noreferrer" className="mt-4 flex items-center justify-between rounded-2xl bg-paper px-4 py-3 shadow-card tap"><span><span className="block text-sm font-bold">{t('rv_direct')}</span><span className="text-xs text-brown">{t('rv_direct_sub')}</span></span><GoogleG /></a>;
  return (
    <button onClick={() => setMsg(true)} className="mt-4 flex w-full items-center justify-between rounded-2xl bg-paper px-4 py-3 text-left shadow-card">
      <span><span className="block text-sm font-bold">{t('rv_direct')}</span><span className="text-xs text-brown">{msg ? t('gl_missing') : t('rv_direct_sub')}</span></span><GoogleG />
    </button>
  );
}
const GoogleG = () => (
  <svg viewBox="0 0 48 48" className="h-7 w-7 shrink-0" aria-hidden><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
);

function ChipGroup({ title, sub, chips, sel, onTog, lang }: { title: string; sub?: string; chips: Chip[]; sel: string[]; onTog: (id: string) => void; lang: Lang }) {
  return (
    <div className="mt-6">
      <div className="font-bold">{title}</div>
      {sub && <div className="text-xs text-brown">{sub}</div>}
      <div className="mt-2.5 flex flex-wrap gap-2">
        {chips.map((c) => (
          <motion.button key={c.id} layout whileTap={{ scale: 0.92 }} onClick={() => onTog(c.id)} aria-pressed={sel.includes(c.id)} className="chip">
            <span>{c.emoji}</span>{c.label[lang]}
          </motion.button>
        ))}
      </div>
    </div>
  );
}

function StepNav({ back, next, nextLabel, disabled, hint }: { back?: () => void; next?: () => void; nextLabel?: string; disabled?: boolean; hint?: string }) {
  return (
    <div className="sticky bottom-[72px] z-20 mt-8 md:bottom-4">
      {hint && <p className="mb-2 rounded-xl bg-paper/95 px-3 py-2 text-center text-xs font-semibold text-brown shadow-card">{hint}</p>}
      <div className="flex gap-2">
        {back && <button onClick={back} className="btn-ghost" aria-label="Back"><ArrowLeft className="h-5 w-5" /></button>}
        {next && <button onClick={next} disabled={disabled} className="btn-red flex-1">{nextLabel}<ArrowRight className="h-5 w-5" /></button>}
      </div>
    </div>
  );
}

function Cooking() {
  const { t } = useI18n();
  return (
    <span className="flex items-center gap-2">
      <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: 'linear' }} className="inline-block">🍳</motion.span>
      {t('generating')}
    </span>
  );
}

function ResultCard({ draft, text, setText, busy, onRegen, onBack }: { draft: Draft; text: string; setText: (s: string) => void; busy: boolean; onRegen: () => void; onBack: () => void }) {
  const { t } = useI18n();
  const [edit, setEdit] = useState(false);
  const [copy, setCopy] = useState<'idle' | 'ok' | 'fail'>('idle');
  const [glMsg, setGlMsg] = useState(false);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const words = draft.text.split(' ');
  useEffect(() => { setEdit(false); setCopy('idle'); }, [draft]);

  const doCopy = async () => {
    try { await navigator.clipboard.writeText(text); setCopy('ok'); return true; }
    catch { setCopy('fail'); setEdit(true); setTimeout(() => taRef.current?.select(), 50); return false; }
  };
  const copyOpen = () => {
    const p = doCopy();
    if (business.googleReviewUrl) window.open(business.googleReviewUrl, '_blank', 'noopener,noreferrer'); // same gesture
    else { setGlMsg(true); void p; }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 22 }} className="mt-5">
      <div className="relative overflow-hidden rounded-[26px] bg-paper shadow-lift ring-1 ring-red/10">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-red text-sm font-extrabold text-cream">You</span>
            <div className="leading-tight"><div className="text-sm font-bold">{t('your_review')}</div><div className="text-[11px] text-brown">{business.name}</div></div>
          </div>
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold ${draft.source === 'ai' ? 'bg-char text-cream' : 'bg-amber/25 text-[#6B3F06]'}`}>✦ {t(draft.source === 'ai' ? 'ai_badge' : 'smart_badge')}</span>
        </div>
        <div className="relative min-h-[140px] p-4">
          {busy && <div className="absolute inset-0 z-10 grid place-items-center bg-paper/80 backdrop-blur-sm"><span className="font-bold text-red"><Cooking /></span></div>}
          {edit ? (
            <textarea ref={taRef} value={text} onChange={(e) => setText(e.target.value)} rows={Math.max(5, Math.ceil(text.length / 38))}
              className="w-full resize-none rounded-xl border border-line bg-cream/40 p-3 text-[16px] leading-relaxed outline-none focus:border-red" aria-label={t('your_review')} />
          ) : (
            <p className="text-[16px] leading-relaxed" onClick={() => setEdit(true)}>
              {text === draft.text ? words.map((w, i) => (
                <motion.span key={`${draft.text.length}-${i}`} initial={{ opacity: 0, filter: 'blur(4px)' }} animate={{ opacity: 1, filter: 'blur(0px)' }} transition={{ delay: i * 0.025, duration: 0.25 }}>{w} </motion.span>
              )) : text}
            </p>
          )}
          <div className="mt-3 flex items-center justify-between text-xs text-brown">
            <span>{t('edit_hint')}</span>
            {!edit && <button onClick={() => setEdit(true)} className="inline-flex items-center gap-1 font-bold text-char"><Pencil className="h-3.5 w-3.5" />Edit</button>}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 border-t border-line p-3">
          <button onClick={onRegen} disabled={busy} className="btn-ghost text-sm"><motion.span animate={busy ? { rotate: 360 } : {}} transition={{ repeat: Infinity, duration: 0.8, ease: 'linear' }}><RefreshCw className="h-4 w-4" /></motion.span>{t('regenerate')}</button>
          <button onClick={doCopy} className="btn-ghost text-sm">{copy === 'ok' ? <><Check className="h-4 w-4 text-leaf" />{t('copied')}</> : <><Copy className="h-4 w-4" />{t('copy')}</>}</button>
        </div>
      </div>

      {copy === 'fail' && <p role="alert" className="mt-2 text-sm font-semibold text-red">{t('copy_fail')}</p>}
      <motion.button whileTap={{ scale: 0.97 }} onClick={copyOpen} className="btn-red mt-4 w-full sm:py-4 sm:text-lg"><GoogleG />{t('copy_open')}<ExternalLink className="h-4 w-4" /></motion.button>
      {glMsg && <p role="status" className="mt-2 text-center text-sm font-semibold text-brown">{copy === 'ok' ? `${t('copied')} ` : ''}{t('gl_missing')}</p>}
      <p className="mt-2 text-center text-xs text-brown">⭐ {t('stars_note')}</p>
      <button onClick={onBack} className="mx-auto mt-3 flex items-center gap-1 text-sm font-bold text-brown hover:text-char"><ArrowLeft className="h-4 w-4" />{t('step_mood')}</button>
    </motion.div>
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
