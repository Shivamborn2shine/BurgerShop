import { business } from '../data/business';
import { dishById, tx, type Lang } from '../data/menu';
import { BAD, CLOSERS, GOOD, HIGHLIGHTS, type Mood } from '../data/reviewChips';

export interface ReviewInput {
  dishIds: string[]; mood: Mood | null; good: string[]; bad: string[]; highlights: string[];
  note: string; lang: Lang; length: 'short' | 'detailed';
}

import {createComposer,pick,shuffle,join} from '../../../src/core/composeReview';
export {hasSubstance} from '../../../src/core/composeReview';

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
function opening(i:ReviewInput,r:()=>number) {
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

  return s;
}
export const composeReview = createComposer<ReviewInput>({GOOD,BAD,CLOSERS,HIGHLIGHTS,FIRST_GOOD,ALSO,BUT,opening});
