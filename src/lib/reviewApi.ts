import { composeReview, type ReviewInput } from './composeReview';

let apiDown = false;
export type Draft = { text: string; source: 'ai' | 'smart'; seed: number };

/** Local drafts tried before giving up on finding an unused wording (each try is instant). */
const LOCAL_TRIES = 2000;

/** Try the server (Groq) first; fall back to the deterministic composer. AI never blocks the flow. */
/** `isTaken` rejects text this phone already copied/submitted or already showed this session — drafts never repeat. */
export async function generateReview(input: ReviewInput, seed: number, isTaken: (t: string) => boolean = () => false): Promise<Draft> {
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
        const t = typeof j.review === 'string' ? j.review.trim() : '';
        if (j.status === 'ok' && t.length > 10 && !isTaken(t)) return { text: t, source: 'ai', seed };
      } else if (res.status === 404 || res.status === 503) apiDown = true;
    } catch { /* network / timeout */ } finally { clearTimeout(timer); }
  }
  await new Promise((r) => setTimeout(r, 650)); // let the "crafting" moment breathe
  return { ...uniqueLocal(input, seed, isTaken), source: 'smart' };
}

/** First local wording (from `seed` on) that isn't taken. */
export function uniqueLocal(input: ReviewInput, seed: number, isTaken: (t: string) => boolean) {
  let text = '';
  for (let k = 0; k < LOCAL_TRIES; k++) {
    text = composeReview(input, seed + k);
    if (!isTaken(text)) return { text, seed: seed + k };
  }
  return { text, seed: seed + LOCAL_TRIES - 1 };
}
