import type { Diet, Dish, Variant } from '../data/menu';

export interface CravingInput { tags: string[]; diet: Diet | null; budgetPaise: number | null }
export interface CravingMatch { dish: Dish; variant: Variant; matched: string[]; score: number }

/** Deterministic, explainable matching. Unknown diet never satisfies a diet filter. */
export function matchCravings(all: Dish[], input: CravingInput): CravingMatch[] {
  const out: CravingMatch[] = [];
  all.forEach((dish) => {
    if (input.diet && dish.diet !== input.diet) return;
    const eligible = dish.variants
      .filter((v) => v.available && (input.budgetPaise == null || v.pricePaise <= input.budgetPaise))
      .sort((a, b) => a.pricePaise - b.pricePaise);
    if (!eligible.length) return;
    const matched = input.tags.filter((t) => dish.tags.includes(t));
    out.push({ dish, variant: eligible[0], matched, score: matched.length });
  });
  const order = new Map(all.map((d, i) => [d.id, i]));
  // tags rank results; if nothing shares a tag, fall back to every eligible dish rather than an empty screen
  const pool = input.tags.length && out.some((m) => m.score > 0) ? out.filter((m) => m.score > 0) : out;
  return pool.sort((a, b) => b.score - a.score || order.get(a.dish.id)! - order.get(b.dish.id)! || a.dish.id.localeCompare(b.dish.id));
}
