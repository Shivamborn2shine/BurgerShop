import { composeReview, type ReviewInput } from './composeReview';

let apiDown = false;
export type Draft = { text: string; source: 'ai' | 'smart' };

/** Try the server (Groq) first; fall back to the deterministic composer. AI never blocks the flow. */
export async function generateReview(input: ReviewInput, seed: number): Promise<Draft> {
  if (!apiDown) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    try {
      const res = await fetch('/api/review', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal,
        body: JSON.stringify({ ...input, seed }),
      });
      if (res.ok && (res.headers.get('content-type') ?? '').includes('json')) {
        const j = (await res.json()) as { status?: string; review?: string };
        if (j.status === 'ok' && typeof j.review === 'string' && j.review.trim().length > 10) return { text: j.review.trim(), source: 'ai' };
      } else if (res.status === 404 || res.status === 503) apiDown = true;
    } catch { /* network / timeout */ } finally { clearTimeout(timer); }
  }
  await new Promise((r) => setTimeout(r, 650)); // let the "crafting" moment breathe
  return { text: composeReview(input, seed), source: 'smart' };
}
