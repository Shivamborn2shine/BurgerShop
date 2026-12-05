import { business } from '../data/business';
import { dishById, tx, type Lang } from '../data/menu';
import { BAD, CLOSERS, GOOD, HIGHLIGHTS, type Chip, type Mood } from '../data/reviewChips';

export interface ReviewInput {
  dishIds: string[]; mood: Mood | null; good: string[]; bad: string[]; highlights: string[];
  note: string; lang: Lang; length: 'short' | 'detailed';
}

export const hasSubstance = (i: ReviewInput) =>
  !!i.mood || i.good.length > 0 || i.bad.length > 0 || i.highlights.length > 0 || i.note.trim().split(/\s+/).filter(Boolean).length >= 3;

/** Small seeded PRNG so "Try another version" gives a different but deterministic draft. */
function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = <T,>(r: () => number, a: T[]) => a[Math.floor(r() * a.length)];
const shuffle = <T,>(r: () => number, a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const AND: Record<Lang, string> = { en: 'and', hi: 'और', hinglish: 'aur' };
const join = (parts: string[], lang: Lang) => parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} ${AND[lang]} ${parts[parts.length - 1]}`;
const end = (s: string, lang: Lang) => { const t = s.trim(); if (!t) return ''; return /[.!?।]$/.test(t) ? t : t + (lang === 'hi' ? '।' : '.'); };

const N = business.name;
const OPEN: Record<Lang, Record<Mood | 'none', string[]>> = {
  en: {
    loved: [`Absolutely loved my visit to ${N}!`, `${N} really hit the spot!`, `Such a great experience at ${N}.`],
    good: [`Had a good time at ${N}.`, `Nice experience at ${N}.`, `Enjoyed my visit to ${N}.`],
    mixed: [`My visit to ${N} was a bit of a mixed bag.`, `Some things were great at ${N}, some could be better.`],
    meh: [`My visit to ${N} didn’t quite meet my expectations.`, `Honestly, ${N} wasn’t at its best on my visit.`],
    none: [`Visited ${N} recently.`, `Stopped by ${N}.`],
  },
  hinglish: {
    loved: [`${N} ka experience ekdum zabardast tha!`, `${N} pe aake maza aa gaya!`, `${N} ne dil khush kar diya!`],
    good: [`${N} pe achha time spend hua.`, `${N} ka experience achha raha.`],
    mixed: [`${N} ka experience thoda mixed raha.`, `${N} pe kuch cheezein badhiya thi, kuch better ho sakti thi.`],
    meh: [`${N} ka experience is baar utna achha nahi raha.`, `Honestly, ${N} se thodi zyada umeed thi.`],
    none: [`Recently ${N} gaye the.`, `${N} visit kiya.`],
  },
  hi: {
    loved: [`${N} पर आकर बहुत मज़ा आया!`, `${N} का अनुभव शानदार रहा!`],
    good: [`${N} पर अच्छा समय बीता।`, `${N} का अनुभव अच्छा रहा।`],
    mixed: [`${N} का अनुभव मिला-जुला रहा।`, `${N} में कुछ चीज़ें बढ़िया थीं, कुछ बेहतर हो सकती थीं।`],
    meh: [`इस बार ${N} का अनुभव उम्मीद के मुताबिक नहीं रहा।`],
    none: [`हाल ही में ${N} गया/गई।`],
  },
};
const TRIED: Record<Lang, string[]> = {
  en: ['I tried the {d}.', 'We ordered the {d}.', 'Went for the {d}.'],
  hinglish: ['Humne {d} try kiye.', 'Maine {d} order kiya.'],
  hi: ['मैंने {d} ट्राई किया।', 'हमने {d} ऑर्डर किया।'],
};
const ALSO: Record<Lang, string[]> = { en: ['Also, ', 'On top of that, ', 'Plus, '], hinglish: ['Aur haan, ', 'Saath hi, ', 'Plus, '], hi: ['साथ ही, ', 'इसके अलावा, '] };
const BUT: Record<Lang, string[]> = {
  en: ['That said, ', 'One thing to improve: ', 'On the downside, '],
  hinglish: ['Bas ek cheez — ', 'Thoda improvement chahiye: ', 'Lekin '],
  hi: ['हालाँकि, ', 'एक बात सुधारी जा सकती है: '],
};
const FIRST_GOOD: Record<Lang, string[]> = { en: ['', 'Honestly, ', 'Loved that '], hinglish: ['', 'Sach mein, '], hi: ['', 'सच में, '] };

const say = (r: () => number, c: Chip, lang: Lang) => pick(r, c.say[lang]?.length ? c.say[lang] : c.say.en);
const byIds = (list: Chip[], ids: string[]) => list.filter((c) => ids.includes(c.id));

export function composeReview(i: ReviewInput, seed: number): string {
  const r = rng(seed * 9973 + 17);
  const L = i.lang;
  const short = i.length === 'short';
  const s: string[] = [];

  s.push(pick(r, OPEN[L][i.mood ?? 'none']));

  const names = i.dishIds.map((id) => dishById(id)).filter(Boolean).map((d) => tx(d!.name, L));
  if (names.length) s.push(pick(r, TRIED[L]).replace('{d}', join(short ? names.slice(0, 3) : names, L)));

  const hl = shuffle(r, byIds(Object.values(HIGHLIGHTS).flat(), i.highlights)).map((c) => say(r, c, L));
  const good = shuffle(r, byIds(GOOD, i.good)).map((c) => say(r, c, L));
  const bad = byIds(BAD, i.bad).map((c) => say(r, c, L));
  const closers = byIds(CLOSERS, i.good).map((c) => say(r, c, L));

  const goodLimit = short ? 2 : 6;
  const hlLimit = short ? 1 : 4;
  const hlUse = hl.slice(0, hlLimit);
  const goodUse = good.slice(0, goodLimit);

  if (hlUse.length) {
    if (short || hlUse.length <= 2) s.push(end(cap(pick(r, FIRST_GOOD[L]) + join(hlUse, L)), L));
    else { s.push(end(cap(join(hlUse.slice(0, 2), L)), L)); s.push(end(pick(r, ALSO[L]) + join(hlUse.slice(2), L), L)); }
  }
  if (goodUse.length) {
    if (short || goodUse.length <= 3) s.push(end((hlUse.length ? pick(r, ALSO[L]) : cap(pick(r, FIRST_GOOD[L]))) + join(goodUse, L), L).replace(/^([a-z])/, (m) => m.toUpperCase()));
    else { s.push(end(cap(join(goodUse.slice(0, 3), L)), L)); s.push(end(pick(r, ALSO[L]) + join(goodUse.slice(3), L), L)); }
  }
  if (bad.length) s.push(end(pick(r, BUT[L]) + join(short ? bad.slice(0, 2) : bad, L), L));

  const note = i.note.trim().replace(/\s+/g, ' ');
  if (note) s.push(end(cap(note), L));

  if (closers.length) s.push(end(closers.join(L === 'en' ? ' and ' : ', '), L).replace(/ and ([A-Z])/, (_, c) => ' and ' + c.toLowerCase()));
  return s.join(' ');
}
