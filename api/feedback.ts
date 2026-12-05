/**
 * POST /api/feedback — private owner feedback.
 * Not connected yet: returns 503 so the UI tells guests honestly to speak to staff.
 * Next step: validate payload and insert into Supabase `feedback` (see PRD §5.6).
 */
type Res = { status: (n: number) => Res; json: (b: unknown) => void; setHeader: (k: string, v: string) => void };
export default function handler(_req: unknown, res: Res) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(503).json({ error: { code: 'feedback_not_configured' } });
}
