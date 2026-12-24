import { describe, expect, it } from 'vitest';
import { composeReview, hasSubstance, type ReviewInput } from '../merchants/hunger-hub/lib/composeReview';
import { matchCravings } from '../merchants/hunger-hub/lib/craving';
import { dishes } from '../merchants/hunger-hub/data/menu';

const base: ReviewInput = { dishIds: [], mood: null, good: [], bad: [], highlights: [], note: '', lang: 'en', length: 'short' };

describe('review composer', () => {
  it('refuses to draft from nothing', () => { expect(hasSubstance(base)).toBe(false); });
  it('dish selection alone is not an experience', () => { expect(hasSubstance({ ...base, dishIds: ['b1'] })).toBe(false); });
  it('keeps negatives in a negative review', () => {
    const r = composeReview({ ...base, mood: 'meh', bad: ['slow', 'temp'] }, 1);
    expect(r).toMatch(/wait|longer/); expect(r).toMatch(/hotter|cold/);
    expect(r).not.toMatch(/amazing|loved|recommend|come back/i);
  });
  it('never adds intent to return unless chosen', () => {
    for (let s = 0; s < 30; s++) expect(composeReview({ ...base, mood: 'loved', good: ['taste', 'service'] }, s)).not.toMatch(/come back|recommend|be back/i);
    expect(composeReview({ ...base, mood: 'loved', good: ['comeback'] }, 3)).toMatch(/come back|be back/i);
  });
  it('regenerate yields variety', () => {
    const i = { ...base, mood: 'loved' as const, good: ['taste', 'fresh', 'service', 'value'], dishIds: ['b1', 'm1'], highlights: ['h-patty'] };
    expect(new Set(Array.from({ length: 8 }, (_, s) => composeReview(i, s))).size).toBeGreaterThan(3);
  });
  it('writes hinglish and hindi', () => {
    expect(composeReview({ ...base, mood: 'good', good: ['taste'], lang: 'hinglish' }, 2)).toMatch(/tha|thi|hua|raha/);
    expect(composeReview({ ...base, mood: 'good', good: ['taste'], lang: 'hi' }, 2)).toMatch(/[ऀ-ॿ]/);
  });
  it('includes the guest note verbatim', () => {
    expect(composeReview({ ...base, note: 'came with my college friends' }, 1)).toContain('Came with my college friends.');
  });
});

describe('craving engine', () => {
  it('never returns sold-out or over-budget variants', () => {
    const r = matchCravings(dishes, { tags: [], diet: null, budgetPaise: 5000 });
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((m) => m.variant.available && m.variant.pricePaise <= 5000)).toBe(true);
  });
  it('ranks by tag matches deterministically', () => {
    const a = matchCravings(dishes, { tags: ['spicy', 'crispy'], diet: null, budgetPaise: null });
    expect(a[0].matched.length).toBe(2);
    expect(matchCravings(dishes, { tags: ['spicy', 'crispy'], diet: null, budgetPaise: null })).toEqual(a);
  });
  it('falls back to all eligible dishes when no tag matches (e.g. drinks)', () => {
    const drinks = dishes.filter((d) => d.tags.includes('drink') && d.variants.some((v) => v.available));
    expect(matchCravings(drinks, { tags: ['spicy'], diet: null, budgetPaise: null }).length).toBe(drinks.length);
  });
});

describe('menu data', () => {
  it('is pure veg with unique ids/slugs and integer paise prices', () => {
    expect(dishes.every((d) => d.diet === 'veg')).toBe(true);
    expect(new Set(dishes.map((d) => d.id)).size).toBe(dishes.length);
    expect(new Set(dishes.map((d) => d.slug)).size).toBe(dishes.length);
    const vs = dishes.flatMap((d) => d.variants);
    expect(new Set(vs.map((v) => v.id)).size).toBe(vs.length);
    expect(vs.every((v) => Number.isInteger(v.pricePaise) && v.pricePaise > 0)).toBe(true);
  });
  it('matches printed prices for a few spot checks', () => {
    const price = (slug: string) => dishes.find((d) => d.slug === slug)!.variants.map((v) => v.pricePaise / 100);
    expect(price('steamed-momos')).toEqual([40, 80]);
    expect(price('kurkure-momos')).toEqual([60, 110]);
    expect(price('veg-noodles')).toEqual([40, 70]);
    expect(price('classic-veg-burger')).toEqual([40]);
    expect(price('loaded-veg-cheese-burger')).toEqual([60]);
    expect(price('pindi-chana-chole-sandwich')).toEqual([50]);
    expect(price('veg-spring-roll')).toEqual([40, 70]);
    expect(price('chilli-paneer')).toEqual([120]);
    expect(price('manchurian-bowl')).toEqual([100, 100]);
    expect(price('black-coffee')).toEqual([30]);
    expect(price('vegetable-soup')).toEqual([40]);
    expect(price('chai')).toEqual([20]);
  });
  it('follows the printed card: 11 sections, 48 dishes, everything served', () => {
    expect(categories.map((c) => c.id)).toEqual(['momos', 'chinese', 'pasta', 'burgers', 'wraps', 'sandwiches', 'specials', 'fries', 'bowls', 'breakfast', 'soup']);
    expect(dishes.length).toBe(48);
    expect(categories.every((c) => dishes.some((d) => d.category === c.id))).toBe(true);
    expect(dishes.every((d) => !d.comingSoon && d.variants.every((v) => v.available))).toBe(true);
    expect(dishes.some((d) => /shake|cold-coffee|thali/.test(d.slug))).toBe(false);
    expect(dishes.find((d) => d.slug === 'potato-sandwich')!.variants[0]).toMatchObject({ pricePaise: 7000, available: true });
  });
});

import { androidIntent, iosAppUrl } from '../merchants/hunger-hub/lib/googleReview';
import { business } from '../merchants/hunger-hub/data/business';
describe('google review handoff', () => {
  it('builds an Android intent for the Maps app with a web review fallback', () => {
    const u = androidIntent();
    expect(u.startsWith('intent://www.google.com/maps/place/The+Hunger+Hub/')).toBe(true);
    expect(u).toContain('package=com.google.android.apps.maps');
    expect(u).toContain(`S.browser_fallback_url=${encodeURIComponent(business.googleReviewUrl)}`);
    expect(u.endsWith(';end')).toBe(true);
  });
  it('builds the iOS Google Maps app link for the same place', () => {
    expect(iosAppUrl()).toBe(business.mapsPlaceUrl.replace('https://', 'comgooglemapsurl://'));
    expect(business.mapsPlaceUrl).toContain('0x437d269b68021cfd'); // hex of CID 4863085621536759037
    expect(BigInt('0x437d269b68021cfd').toString()).toBe(business.cid);
  });
});

import { categories, popularDishes } from '../merchants/hunger-hub/data/menu';
describe('popular ordering', () => {
  it('lists momos → noodles → pasta, all servable', () => {
    const p = popularDishes();
    const kinds = p.map((d) => (d.category === 'momos' ? 'momo' : /pasta/.test(d.slug) ? 'pasta' : 'noodles'));
    expect([...new Set(kinds)]).toEqual(['momo', 'noodles', 'pasta']);
    expect(p.every((d) => !d.comingSoon)).toBe(true);
  });
  it('puts popular dishes first inside their category and keeps the rest in printed order', () => {
    const chinese = dishes.filter((d) => d.category === 'chinese').map((d) => d.slug);
    expect(chinese.slice(0, 3)).toEqual(['hakka-noodles', 'veg-noodles', 'chilli-garlic-noodles']);
    expect(chinese[3]).toBe('veg-fried-rice');
    expect(categories.slice(0, 3).map((c) => c.id)).toEqual(['momos', 'chinese', 'pasta']);
  });
});

import { fingerprint } from '../merchants/hunger-hub/lib/reviewMemory';
import { uniqueLocal } from '../merchants/hunger-hub/lib/reviewApi';
describe('review variety & never-repeat', () => {
  const same: ReviewInput = { ...base, mood: 'loved', dishIds: ['m5', 'c3'], good: ['taste', 'service'], highlights: ['h-wrap'] };
  it('gives many different wordings for the very same picks, in every language', () => {
    for (const lang of ['en', 'hinglish', 'hi'] as const) {
      for (const length of ['short', 'detailed'] as const) {
        const texts = Array.from({ length: 300 }, (_, s) => composeReview({ ...same, lang, length }, s));
        expect(new Set(texts.map(fingerprint)).size).toBeGreaterThan(lang === 'hi' ? 100 : 150);
      }
    }
  });
  it('stays honest across hundreds of variations', () => {
    for (let s = 0; s < 300; s++) {
      const pos = composeReview({ ...same, length: s % 2 ? 'short' : 'detailed' }, s);
      expect(pos).toContain('The Hunger Hub');
      expect(pos).not.toMatch(/come back|be back|recommend|₹|best in/i);
      const neg = composeReview({ ...base, mood: 'meh', bad: ['slow', 'pricey'], length: s % 2 ? 'short' : 'detailed' }, s);
      expect(neg).toMatch(/wait|longer/); expect(neg).toMatch(/pricey|lower/);
      expect(neg).not.toMatch(/loved|amazing|fantastic|great experience|Must say/i);
    }
  });
  it('never repeats a wording that was already used', () => {
    const taken = new Set<string>();
    for (let n = 0; n < 200; n++) {
      const { text } = uniqueLocal(same, 7, (t) => taken.has(fingerprint(t)));
      expect(taken.has(fingerprint(text))).toBe(false);
      taken.add(fingerprint(text));
    }
    expect(taken.size).toBe(200);
  });
  it('fingerprints ignore case, spacing and punctuation', () => {
    expect(fingerprint('Loved the momos at The Hunger Hub!')).toBe(fingerprint('loved the  momos at the hunger hub.'));
  });
});
