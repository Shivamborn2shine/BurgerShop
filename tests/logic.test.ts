import { describe, expect, it } from 'vitest';
import { composeReview, hasSubstance, type ReviewInput } from '../src/lib/composeReview';
import { matchCravings } from '../src/lib/craving';
import { dishes } from '../src/data/menu';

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
    const r = matchCravings(dishes, { tags: [], diet: null, budgetPaise: 8000 });
    expect(r.every((m) => m.variant.available && m.variant.pricePaise <= 8000)).toBe(true);
    expect(r.some((m) => m.dish.id === 'b4')).toBe(false);
  });
  it('respects diet strictly and ranks by tag matches deterministically', () => {
    const a = matchCravings(dishes, { tags: ['spicy', 'crispy'], diet: 'veg', budgetPaise: null });
    expect(a.every((m) => m.dish.diet === 'veg')).toBe(true);
    expect(a[0].matched.length).toBe(2);
    expect(matchCravings(dishes, { tags: ['spicy', 'crispy'], diet: 'veg', budgetPaise: null })).toEqual(a);
  });
});
