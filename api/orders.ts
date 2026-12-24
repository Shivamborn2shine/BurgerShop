/**
 * /api/orders — Vercel serverless function (Node runtime).
 * Self-contained (zero relative TS imports) so Vercel Node ESM always resolves cleanly.
 */
import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

type Req = {
  method?: string;
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
  headers: Record<string, string | string[] | undefined>;
};
type Res = {
  status: (n: number) => Res;
  json: (b: unknown) => void;
  setHeader: (k: string, v: string) => void;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: string) => UUID_RE.test(v.trim());

function normalizeMobile(raw: string): string {
  let digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : '';
}

function validatePayload(input: unknown) {
  if (!input || typeof input !== 'object') {
    return { ok: false as const, field: 'body', message: 'Invalid order request.' };
  }
  const b = input as Record<string, unknown>;
  const idempotencyKey = typeof b.idempotencyKey === 'string' ? b.idempotencyKey.trim() : '';
  if (!isUuid(idempotencyKey)) {
    return { ok: false as const, field: 'idempotencyKey', message: 'Missing or invalid order key. Please retry.' };
  }
  const customerName = typeof b.customerName === 'string' ? b.customerName.trim().replace(/\s+/g, ' ') : '';
  if (customerName.length < 1 || customerName.length > 80) {
    return { ok: false as const, field: 'customerName', message: 'Please enter your name (1–80 characters).' };
  }
  const mobile = normalizeMobile(typeof b.mobile === 'string' ? b.mobile : '');
  if (!mobile) {
    return { ok: false as const, field: 'mobile', message: 'Please enter a valid 10-digit Indian mobile number.' };
  }
  const orderType = b.orderType === 'dine_in' || b.orderType === 'takeaway' ? b.orderType : null;
  if (!orderType) {
    return { ok: false as const, field: 'orderType', message: 'Choose Dine-in or Takeaway.' };
  }
  const rawTable = typeof b.tableNo === 'string' ? b.tableNo.trim().toUpperCase() : '';
  const tableNo = orderType === 'dine_in' ? rawTable.slice(0, 16) : '';
  const note = typeof b.note === 'string' ? b.note.trim().slice(0, 250) : '';
  const claimPerk = Boolean(b.claimPerk);
  const marketingConsent = Boolean(b.marketingConsent);
  // Explicit separate transactional opt-in; NEVER derive from marketingConsent.
  const whatsappUpdatesOptIn = b.whatsappUpdatesOptIn === true;

  if (!Array.isArray(b.items) || b.items.length === 0) {
    return { ok: false as const, field: 'items', message: 'Your tray is empty.' };
  }
  if (b.items.length > 30) {
    return { ok: false as const, field: 'items', message: 'Too many separate items in one order (max 30).' };
  }

  const merged = new Map<string, number>();
  for (const raw of b.items) {
    if (!raw || typeof raw !== 'object') {
      return { ok: false as const, field: 'items', message: 'Invalid item in tray.' };
    }
    const line = raw as Record<string, unknown>;
    const id =
      typeof line.menuItemId === 'string'
        ? line.menuItemId.trim()
        : typeof line.menu_item_id === 'string'
          ? line.menu_item_id.trim()
          : '';
    const qty = Number(line.qty);
    if (!id || !Number.isInteger(qty) || qty < 1 || qty > 20) {
      return { ok: false as const, field: 'items', message: 'Each item must have a valid quantity (1–20).' };
    }
    const nextQty = (merged.get(id) ?? 0) + qty;
    if (nextQty > 20) {
      return { ok: false as const, field: 'items', message: 'Maximum quantity per item is 20.' };
    }
    merged.set(id, nextQty);
  }

  return {
    ok: true as const,
    data: {
      idempotencyKey,
      customerName,
      mobile,
      orderType,
      tableNo,
      note,
      claimPerk,
      marketingConsent,
      whatsappUpdatesOptIn,
      items: Array.from(merged.entries()).map(([menu_item_id, qty]) => ({ menu_item_id, qty })),
    },
  };
}

function getServerClient() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const key = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function hashClientIp(req: Req): string {
  const forwarded = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
  const realIp = String(req.headers['x-real-ip'] ?? '').trim();
  const ip = forwarded || realIp || 'unknown';
  const salt = process.env.ORDER_RATE_LIMIT_SALT || 'hunger-hub-orders-v1';
  return createHash('sha256').update(`${salt}:${ip}`).digest('hex').slice(0, 32);
}

function mapRpcError(message: string): { status: number; code: string; message: string } {
  if (message.includes('ORDERING_PAUSED')) {
    return { status: 503, code: 'ordering_paused', message: 'Online ordering is temporarily paused. Please order at the counter.' };
  }
  if (message.includes('RATE_LIMITED')) {
    return { status: 429, code: 'rate_limited', message: 'Please wait 30 seconds before placing another order.' };
  }
  if (message.includes('MAX_ACTIVE_ORDERS')) {
    return { status: 429, code: 'max_active_orders', message: 'This mobile number already has 3 active orders. Please wait for one to finish.' };
  }
  if (message.includes('ITEM_UNAVAILABLE')) {
    const item = message.split('ITEM_UNAVAILABLE:')[1]?.trim() || 'An item';
    return { status: 409, code: 'item_unavailable', message: `${item} is currently sold out. Please remove it from your tray and try again.` };
  }
  if (message.includes('INVALID_ITEMS')) {
    return { status: 400, code: 'invalid_items', message: 'Some items in your tray are invalid. Please refresh the menu and try again.' };
  }
  if (message.includes('INVALID_INPUT')) {
    return { status: 400, code: 'invalid_input', message: 'Please check your name, mobile number, and order details.' };
  }
  return { status: 500, code: 'order_failed', message: 'Could not place your order right now. Please try again or order at the counter.' };
}

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store');

  const supabase = getServerClient();
  if (!supabase) {
    return res.status(503).json({
      error: { code: 'ordering_not_configured', message: 'Ordering backend is not connected yet.' },
    });
  }

  if (req.method === 'GET') {
    const rawId = Array.isArray(req.query?.id) ? req.query?.id[0] : req.query?.id;
    const id = typeof rawId === 'string' ? rawId.trim() : '';
    if (!isUuid(id)) {
      return res.status(400).json({ error: { code: 'invalid_id', message: 'Invalid order ID.' } });
    }
    const { data, error } = await supabase.rpc('get_order_status', { p_order_id: id });
    if (error) {
      return res.status(500).json({ error: { code: 'lookup_failed', message: 'Could not load order.' } });
    }
    if (!data) {
      return res.status(404).json({ error: { code: 'not_found', message: 'Order not found.' } });
    }
    return res.status(200).json({ status: 'ok', order: data });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: { code: 'method_not_allowed', message: 'Method not allowed.' } });
  }

  let parsedBody: unknown = req.body;
  if (typeof req.body === 'string') {
    try {
      parsedBody = JSON.parse(req.body || '{}');
    } catch {
      return res.status(400).json({ error: { code: 'invalid_json', message: 'Invalid JSON body.' } });
    }
  }

  const validation = validatePayload(parsedBody);
  if (!validation.ok) {
    return res.status(400).json({
      error: { code: 'invalid_input', field: validation.field, message: validation.message },
    });
  }

  const d = validation.data;
  const ipHash = hashClientIp(req);

  const baseRpcArgs = {
    p_idempotency_key: d.idempotencyKey,
    p_customer_name: d.customerName,
    p_mobile: d.mobile,
    p_order_type: d.orderType,
    p_table_no: d.tableNo,
    p_note: d.note,
    p_items: d.items,
    p_ip_hash: ipHash,
    p_claim_perk: d.claimPerk,
    p_marketing_consent: d.marketingConsent,
  };

  let { data, error } = await supabase.rpc('place_order', {
    ...baseRpcArgs,
    p_whatsapp_updates_opt_in: d.whatsappUpdatesOptIn,
  });

  // Backward compatibility with unmigrated databases lacking p_whatsapp_updates_opt_in.
  if (
    error &&
    (error.code === 'PGRST202' || String(error.message || '').includes('Could not find the function'))
  ) {
    ({ data, error } = await supabase.rpc('place_order', baseRpcArgs));
  }

  if (error) {
    const mapped = mapRpcError(error.message || '');
    return res.status(mapped.status).json({ error: { code: mapped.code, message: mapped.message } });
  }

  return res.status(201).json({ status: 'ok', order: data });
}
