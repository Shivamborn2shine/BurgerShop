export type Lang = 'en' | 'hi' | 'hinglish';
type Mood = 'good' | 'loved' | 'mixed' | 'meh';
type Chip = { id: string; say: Record<Lang, string[]> };
export interface ReviewInput {
  mood: Mood | null;
  good: string[];
  bad: string[];
  highlights: string[];
  note: string;
  lang: Lang;
  length: 'short' | 'detailed';
}

export const hasSubstance = <I extends ReviewInput>(i: I) =>
  !!i.mood ||
  i.good.length > 0 ||
  i.bad.length > 0 ||
  i.highlights.length > 0 ||
  i.note.trim().split(/\s+/).filter(Boolean).length >= 3;

/** Small seeded PRNG so "Try another version" gives a different but deterministic draft. */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pick = <T>(r: () => number, a: T[]) => a[Math.floor(r() * a.length)];
export const shuffle = <T>(r: () => number, a: T[]) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const AND: Record<Lang, string> = { en: 'and', hi: 'और', hinglish: 'aur' };
export const join = (parts: string[], lang: Lang) =>
  parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} ${AND[lang]} ${parts[parts.length - 1]}`;
const end = (s: string, lang: Lang) => {
  const t = s.trim();
  if (!t) return '';
  return /[.!?।]$/.test(t) ? t : t + (lang === 'hi' ? '।' : '.');
};

const say = (r: () => number, c: Chip, lang: Lang) => pick(r, c.say[lang]?.length ? c.say[lang] : c.say.en);
const byIds = (list: Chip[], ids: string[]) => list.filter((c) => ids.includes(c.id));

type Bank = Record<Lang, string[]>;
interface Vocabulary<I> {
  GOOD: Chip[];
  BAD: Chip[];
  CLOSERS: Chip[];
  HIGHLIGHTS: Record<string, Chip[]>;
  FIRST_GOOD: Bank;
  ALSO: Bank;
  BUT: Bank;
  opening: (input: I, random: () => number) => string[];
}
export function createComposer<I extends ReviewInput>({
  GOOD,
  BAD,
  CLOSERS,
  HIGHLIGHTS,
  FIRST_GOOD,
  ALSO,
  BUT,
  opening,
}: Vocabulary<I>) {
  return function composeReview(i: I, seed: number) {
    const r = rng(seed * 9973 + 17);
    const L = i.lang;
    const short = i.length === 'short';
    const s = opening(i, r);
    const first = i.mood === 'meh' || i.mood === 'mixed' || i.bad.length ? [''] : FIRST_GOOD[L];
    const hl = shuffle(r, byIds(Object.values(HIGHLIGHTS).flat(), i.highlights)).map((c) => say(r, c, L));
    const good = shuffle(r, byIds(GOOD, i.good)).map((c) => say(r, c, L));
    const bad = byIds(BAD, i.bad).map((c) => say(r, c, L));
    const closers = byIds(CLOSERS, i.good).map((c) => say(r, c, L));

    const hlUse = hl.slice(0, short ? 1 : 4);
    const goodUse = good.slice(0, short ? 2 : 6);
    if (hlUse.length) s.push(end(cap(pick(r, first) + join(hlUse, L)), L));
    if (goodUse.length) {
      if (short || goodUse.length <= 3)
        s.push(end(cap((hlUse.length ? pick(r, ALSO[L]) : pick(r, first)) + join(goodUse, L)), L));
      else {
        s.push(end(cap(join(goodUse.slice(0, 3), L)), L));
        s.push(end(pick(r, ALSO[L]) + join(goodUse.slice(3), L), L));
      }
    }
    if (bad.length) s.push(end(pick(r, BUT[L]) + join(bad, L), L));

    const note = i.note.trim().replace(/\s+/g, ' ');
    if (note) s.push(end(cap(note), /[\u0900-\u097F]/.test(note) ? 'hi' : 'en')); // punctuate in the note's own script

    if (closers.length)
      s.push(
        end(closers.join(L === 'en' ? ' and ' : ', '), L).replace(/ and ([A-Z])/, (_, c) => ' and ' + c.toLowerCase()),
      );
    return s.join(' ');
  };
}
