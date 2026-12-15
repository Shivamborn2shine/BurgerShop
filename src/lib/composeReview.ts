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
/* Big, equivalent phrase banks — every line only rephrases what the guest picked; none adds a new claim. */
const OPEN: Record<Lang, Record<Mood | 'none', string[]>> = {
  en: {
    loved: [`Absolutely loved my visit to ${N}!`, `${N} really hit the spot!`, `Such a great experience at ${N}.`, `Had a fantastic time at ${N}.`, `Really enjoyed ${N}!`,
      `${N} was a treat.`, `What a lovely visit to ${N}.`, `Loved everything about ${N} today.`, `Great time at ${N}!`, `${N} totally made my day.`, `So glad I went to ${N}.`, `Wonderful experience at ${N}.`],
    good: [`Had a good time at ${N}.`, `Nice experience at ${N}.`, `Enjoyed my visit to ${N}.`, `Good visit to ${N}.`, `Pleasant experience at ${N}.`, `${N} was a good choice.`,
      `Happy with my visit to ${N}.`, `A good meal at ${N}.`, `Visited ${N} and liked it.`, `Good experience overall at ${N}.`, `Stopped by ${N}, it was good.`],
    mixed: [`My visit to ${N} was a bit of a mixed bag.`, `Some things were great at ${N}, some could be better.`, `Mixed experience at ${N}.`, `${N} was good in parts.`, `My time at ${N} had its ups and downs.`],
    meh: [`My visit to ${N} didn’t quite meet my expectations.`, `Honestly, ${N} wasn’t at its best on my visit.`, `Expected a bit more from ${N} this time.`, `Not my best experience at ${N}.`],
    none: [`Visited ${N} recently.`, `Stopped by ${N}.`, `Went to ${N}.`, `Dropped in at ${N}.`],
  },
  hinglish: {
    loved: [`${N} ka experience ekdum zabardast tha!`, `${N} pe aake maza aa gaya!`, `${N} ne dil khush kar diya!`, `${N} pe bahut maza aaya!`, `${N} ekdum mast jagah hai!`,
      `Kya baat hai ${N}, full maza aaya!`, `${N} ka visit superb raha!`, `${N} pe time ekdum badhiya gaya!`, `${N} ne toh din bana diya!`],
    good: [`${N} pe achha time spend hua.`, `${N} ka experience achha raha.`, `${N} visit kiya, achha laga.`, `${N} pe achha laga.`, `Achha experience raha ${N} pe.`,
      `${N} ka khaana achha laga.`, `${N} gaye the, badhiya raha.`, `Overall ${N} achha laga.`, `${N} pe sab theek-thaak se badhiya raha.`],
    mixed: [`${N} ka experience thoda mixed raha.`, `${N} pe kuch cheezein badhiya thi, kuch better ho sakti thi.`, `${N} pe kuch achha, kuch theek raha.`, `Mixed feeling hai ${N} ko leke.`],
    meh: [`${N} ka experience is baar utna achha nahi raha.`, `Honestly, ${N} se thodi zyada umeed thi.`, `Is baar ${N} pe maza nahi aaya.`, `${N} se thoda disappoint hua.`],
    none: [`Recently ${N} gaye the.`, `${N} visit kiya.`, `${N} pe gaye the.`],
  },
  hi: {
    loved: [`${N} पर आकर बहुत मज़ा आया!`, `${N} का अनुभव शानदार रहा!`, `${N} ने दिल ख़ुश कर दिया!`, `${N} में बहुत अच्छा समय बीता!`, `${N} की विज़िट लाजवाब रही!`, `${N} पर आना सफल रहा!`],
    good: [`${N} पर अच्छा समय बीता।`, `${N} का अनुभव अच्छा रहा।`, `${N} जाना अच्छा रहा।`, `${N} में अच्छा अनुभव हुआ।`, `कुल मिलाकर ${N} अच्छा लगा।`, `${N} की विज़िट अच्छी रही।`],
    mixed: [`${N} का अनुभव मिला-जुला रहा।`, `${N} में कुछ चीज़ें बढ़िया थीं, कुछ बेहतर हो सकती थीं।`, `${N} का अनुभव कुछ अच्छा, कुछ ठीक रहा।`],
    meh: [`इस बार ${N} का अनुभव उम्मीद के मुताबिक नहीं रहा।`, `${N} से इस बार थोड़ी ज़्यादा उम्मीद थी।`, `इस बार ${N} में मज़ा नहीं आया।`],
    none: [`हाल ही में ${N} गया/गई।`, `${N} जाना हुआ।`],
  },
};
const TRIED: Record<Lang, string[]> = {
  en: ['I tried the {d}.', 'We ordered the {d}.', 'Went for the {d}.', 'Had the {d}.', 'Ordered the {d}.', 'Tried the {d} this time.', 'We had the {d}.', 'Got the {d}.', 'My order was the {d}.', 'We went with the {d}.'],
  hinglish: ['Humne {d} try kiye.', 'Maine {d} order kiya.', '{d} mangwaya tha.', 'Is baar {d} try kiya.', 'Humne {d} liya.', '{d} khaaya.', 'Order mein {d} tha.'],
  hi: ['मैंने {d} ट्राई किया।', 'हमने {d} ऑर्डर किया।', 'इस बार {d} लिया।', 'हमने {d} खाया।', '{d} मँगवाया था।'],
};
/** Opener and dishes in one sentence (used instead of the two separate ones). */
const OPEN_TRIED: Record<Lang, Record<'pos' | 'neg', string[]>> = {
  en: { pos: [`Tried the {d} at ${N}.`, `Went to ${N} for the {d}.`, `Had the {d} at ${N}.`, `Ordered the {d} at ${N}.`, `Stopped by ${N} for the {d}.`],
    neg: [`Tried the {d} at ${N}.`, `Ordered the {d} at ${N}.`] },
  hinglish: { pos: [`${N} pe {d} try kiye.`, `${N} se {d} mangwaya.`, `{d} khaane ${N} gaye the.`, `${N} pe {d} order kiya.`], neg: [`${N} pe {d} try kiye.`, `${N} se {d} order kiya.`] },
  hi: { pos: [`${N} में {d} ट्राई किया।`, `{d} खाने ${N} गए थे।`, `${N} से {d} ऑर्डर किया।`], neg: [`${N} में {d} ट्राई किया।`] },
};
/** Mood line without the restaurant name — used after a sentence that already named it. */
const MOOD_ONLY: Record<Lang, Record<'loved' | 'mixed' | 'meh', string[]>> = {
  en: { loved: ['Absolutely loved it!', 'Really hit the spot!', 'Such a treat.', 'Loved every bit.'], mixed: ['It was a bit of a mixed bag.', 'Good in parts.', 'Some things were great, some could be better.'],
    meh: ['Honestly, it didn’t quite meet my expectations.', 'Expected a bit more this time.'] },
  hinglish: { loved: ['Full maza aaya!', 'Ekdum zabardast!', 'Dil khush ho gaya!'], mixed: ['Experience thoda mixed raha.', 'Kuch achha, kuch theek raha.'], meh: ['Is baar utna maza nahi aaya.', 'Thodi zyada umeed thi.'] },
  hi: { loved: ['बहुत मज़ा आया!', 'दिल ख़ुश हो गया!'], mixed: ['अनुभव मिला-जुला रहा।'], meh: ['इस बार उम्मीद के मुताबिक नहीं रहा।'] },
};
const ALSO: Record<Lang, string[]> = { en: ['Also, ', 'On top of that, ', 'Plus, ', 'And ', 'Besides that, ', 'What’s more, '], hinglish: ['Aur haan, ', 'Saath hi, ', 'Plus, ', 'Aur ', 'Upar se '], hi: ['साथ ही, ', 'इसके अलावा, ', 'और '] };
const BUT: Record<Lang, string[]> = {
  en: ['That said, ', 'One thing to improve: ', 'On the downside, ', 'Only thing — ', 'If I’m honest, ', 'Room to improve: '],
  hinglish: ['Bas ek cheez — ', 'Thoda improvement chahiye: ', 'Lekin ', 'Ek baat — ', 'Haan, ', 'Bas '],
  hi: ['हालाँकि, ', 'एक बात सुधारी जा सकती है: ', 'बस ', 'लेकिन '],
};
const FIRST_GOOD: Record<Lang, string[]> = { en: ['', '', 'Honestly, ', 'Loved that ', 'Really liked that ', 'Must say, '], hinglish: ['', '', 'Sach mein, ', 'Achha laga ki '], hi: ['', '', 'सच में, '] };
/** Short positive wrap-up — only for good/loved visits, never a promise to return or a recommendation. */
const WRAP: Record<Lang, Record<'loved' | 'good', string[]>> = {
  en: { loved: ['Great experience overall.', 'Loved it overall.', 'All in all, a great visit.', 'Thoroughly enjoyed it.', 'Really happy with it.'],
    good: ['Good experience overall.', 'Satisfied overall.', 'All in all, a good visit.', 'Happy with it overall.'] },
  hinglish: { loved: ['Overall full maza aaya.', 'Kul milake zabardast experience.', 'Overall ekdum khush hoon.'], good: ['Overall achha raha.', 'Kul milake satisfied hoon.', 'Overall khush hoon.'] },
  hi: { loved: ['कुल मिलाकर शानदार अनुभव।', 'कुल मिलाकर बहुत मज़ा आया।'], good: ['कुल मिलाकर अच्छा अनुभव।', 'कुल मिलाकर संतुष्ट हूँ।'] },
};
const WHERE: Record<Lang, string[]> = {
  en: ['It’s on Sahastradhara Road, near IT Park.', 'You’ll find it on Sahastradhara Road near IT Park.', 'Handy spot near IT Park on Sahastradhara Road.'],
  hinglish: ['Sahastradhara Road pe, IT Park ke paas hai.', 'IT Park ke paas, Sahastradhara Road pe hai.'],
  hi: ['सहस्रधारा रोड पर, आईटी पार्क के पास है।'],
};

const say = (r: () => number, c: Chip, lang: Lang) => pick(r, c.say[lang]?.length ? c.say[lang] : c.say.en);
const byIds = (list: Chip[], ids: string[]) => list.filter((c) => ids.includes(c.id));
const SAME = /great experience|good experience|enjoyed|loved|satisfied|maza|achha raha|achha laga|शानदार|अच्छा अनुभव|संतुष्ट/i;

export function composeReview(i: ReviewInput, seed: number): string {
  const r = rng(seed * 9973 + 17);
  const L = i.lang;
  const short = i.length === 'short';
  const positive = i.mood === 'loved' || i.mood === 'good' || (!i.mood && !i.bad.length);
  const s: string[] = [];

  const names = i.dishIds.map((id) => dishById(id)).filter(Boolean).map((d) => tx(d!.name, L));
  const dishList = names.length ? join(shuffle(r, names).slice(0, short ? 3 : 8), L) : '';

  // 1. opener (+ dishes), in one of a few shapes
  const combine = dishList && r() < 0.35;
  if (combine) {
    s.push(pick(r, OPEN_TRIED[L][positive ? 'pos' : 'neg']).replace('{d}', dishList));
    if (i.mood && i.mood !== 'good' && (i.mood !== 'loved' || r() < 0.6)) s.push(pick(r, MOOD_ONLY[L][i.mood])); // keep the mood visible, without repeating the name
  } else {
    const open = pick(r, OPEN[L][i.mood ?? 'none']);
    const tried = dishList ? pick(r, TRIED[L]).replace('{d}', dishList) : '';
    if (tried && r() < 0.25) s.push(tried, open); else s.push(open, ...(tried ? [tried] : []));
  }

  // 2. what was good — dish highlights and general likes, in either order, as lists or separate sentences
  const firsts = positive ? FIRST_GOOD[L] : [''];
  const hl = shuffle(r, byIds(Object.values(HIGHLIGHTS).flat(), i.highlights)).map((c) => say(r, c, L)).slice(0, short ? 1 : 4);
  const good = shuffle(r, byIds(GOOD, i.good)).map((c) => say(r, c, L)).slice(0, short ? 2 : 6);
  const blocks = r() < 0.5 ? [hl, good] : [good, hl];
  let said = 0;
  for (const b of blocks) {
    if (!b.length) continue;
    const lead = said ? pick(r, ALSO[L]) : pick(r, firsts);
    if (!short && b.length >= 3 && r() < 0.5) {
      // split into two sentences
      s.push(end(cap(lead + join(b.slice(0, 2), L)), L));
      s.push(end(pick(r, ALSO[L]) + join(b.slice(2), L), L).replace(/^([a-z])/, (m) => m.toUpperCase()));
    } else if (!short && b.length >= 2 && r() < 0.3) {
      // one short sentence each
      b.forEach((c, k) => s.push(end(cap(k ? c : lead + c), L)));
    } else s.push(end(cap(lead + join(b, L)), L));
    said++;
  }

  // 3. honest criticism stays in
  const bad = shuffle(r, byIds(BAD, i.bad)).map((c) => say(r, c, L)).slice(0, short ? 2 : 7);
  if (bad.length) s.push(end(pick(r, BUT[L]) + join(bad, L), L));

  // 4. the guest's own words, verbatim
  const note = i.note.trim().replace(/\s+/g, ' ');
  if (note) s.push(end(cap(note), L));

  // 5. optional location line and wrap-up — never repeating what the opener already said
  const text = () => s.join(' ');
  if (!short && r() < 0.35) s.push(pick(r, WHERE[L]));
  const closers = byIds(CLOSERS, i.good).map((c) => say(r, c, L));
  if (closers.length) s.push(end(closers.join(L === 'en' ? ' and ' : ', '), L).replace(/ and ([A-Z])/, (_, c) => ' and ' + c.toLowerCase()));
  else if ((i.mood === 'loved' || i.mood === 'good') && !bad.length && r() < (short ? 0.3 : 0.6)) {
    const wraps = WRAP[L][i.mood].filter((w) => !(SAME.test(w) && SAME.test(text())));
    if (wraps.length) s.push(pick(r, wraps));
  }
  return s.join(' ');
}
