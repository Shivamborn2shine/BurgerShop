/**
 * /api/orders — Vercel serverless function (Node runtime).
 * POST /api/orders  → Validates payload, hashes client IP, calls Supabase `place_order` RPC
 *                     using the server-only secret key (prices & token computed inside Postgres).
 * GET  /api/orders?id=<uuid> → Public lookup of a single order by UUID (mobile masked).
 */
import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { isUuid, validateOrderPayload } from '../src/lib/orderTypes';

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

function getServerClient() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const key = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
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
    return {
      status: 503,
      code: 'ordering_paused',
      message: 'Online ordering is temporarily paused. Please order at the counter.',
    };
  }
  if (message.includes('RATE_LIMITED')) {
    return {
      status: 429,
      code: 'rate_limited',
      message: 'Please wait 30 seconds before placing another order.',
    };
  }
  if (message.includes('MAX_ACTIVE_ORDERS')) {
    return {
      status: 429,
      code: 'max_active_orders',
      message: 'This mobile number already has 3 active orders. Please wait for one to finish.',
    };
  }
  if (message.includes('ITEM_UNAVAILABLE')) {
    const item = message.split('ITEM_UNAVAILABLE:')[1]?.trim() || 'An item';
    return {
      status: 409,
      code: 'item_unavailable',
      message: `${item} is currently sold out. Please remove it from your tray and try again.`,
    };
  }
  if (message.includes('INVALID_ITEMS')) {
    return {
      status: 400,
      code: 'invalid_items',
      message: 'Some items in your tray are invalid. Please refresh the menu and try again.',
    };
  }
  if (message.includes('INVALID_INPUT')) {
    return {
      status: 400,
      code: 'invalid_input',
      message: 'Please check your name, mobile number, and order details.',
    };
  }
  return {
    status: 500,
    code: 'order_failed',
    message: 'Could not place your order right now. Please try again or order at the counter.',
  };
}

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store');

  const supabase = getServerClient();
  if (!supabase) {
    return res.status(503).json({
      error: {
        code: 'ordering_not_configured',
        message: 'Ordering backend is not connected yet.',
      },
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

  const validation = validateOrderPayload(parsedBody);
  if (!validation.ok) {
    return res.status(400).json({
      error: { code: 'invalid_input', field: validation.field, message: validation.message },
    });
  }

  const d = validation.data;
  const ipHash = hashClientIp(req);

  const { data, error } = await supabase.rpc('place_order', {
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
  });

  if (error) {
    const mapped = mapRpcError(error.message || '');
    return res.status(mapped.status).json({ error: { code: mapped.code, message: mapped.message } });
  }

  return res.status(201).json({ status: 'ok', order: data });
}
