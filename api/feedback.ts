/**
 * POST /api/feedback — private owner feedback stored in Supabase `public.feedback`.
 * Returns 503 if Supabase server env vars are not connected yet.
 */
import { createClient } from '@supabase/supabase-js';

type Req = {
  method?: string;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
};
type Res = {
  status: (n: number) => Res;
  json: (b: unknown) => void;
  setHeader: (k: string, v: string) => void;
};

const hits = new Map<string, number[]>();

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    return res.status(405).json({ error: { code: 'method_not_allowed' } });
  }

  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const key = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !key) {
    return res.status(503).json({ error: { code: 'feedback_not_configured' } });
  }

  const ip = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() || 'anon';
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
  if (recent.length >= 8) {
    return res.status(429).json({ error: { code: 'rate_limited' } });
  }
  hits.set(ip, [...recent, now]);

  let body: Record<string, unknown> = {};
  try {
    body = (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body ?? {}) as Record<
      string,
      unknown
    >;
  } catch {
    return res.status(400).json({ error: { code: 'invalid_json' } });
  }

  const categories = Array.isArray(body.cats)
    ? body.cats.filter((c): c is string => typeof c === 'string').slice(0, 10)
    : [];
  const rawScore = body.score;
  const score =
    typeof rawScore === 'number' && Number.isInteger(rawScore) && rawScore >= 1 && rawScore <= 5
      ? rawScore
      : null;
  const message = typeof body.msg === 'string' ? body.msg.trim().slice(0, 1000) : '';
  const lang = body.lang === 'hi' || body.lang === 'hinglish' ? body.lang : 'en';

  if (!categories.length && score === null && message.length < 3) {
    return res.status(400).json({ error: { code: 'empty_feedback' } });
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { error } = await supabase.from('feedback').insert({
    categories,
    score,
    message,
    lang,
    resolved: false,
  });

  if (error) {
    return res.status(500).json({ error: { code: 'save_failed' } });
  }

  return res.status(201).json({ status: 'ok' });
}
