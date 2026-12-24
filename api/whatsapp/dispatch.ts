/**
 * POST /api/whatsapp/dispatch — authenticated server-only outbox worker endpoint.
 * Disabled by default unless WHATSAPP_AUTO_DISPATCH_ENABLED === 'true'.
 * Requires WHATSAPP_DISPATCH_SECRET and server-only Supabase service/secret key.
 */
import { createClient } from '@supabase/supabase-js';
import {
  createMetaCloudAdapter,
  getMetaAdapterConfigFromEnv,
  isValidGraphApiVersion,
} from '../_lib/metaCloudAdapter.js';
import {
  getTemplateNamesFromEnv,
  parseDispatchMode,
  verifyTimingSafeSecret,
} from '../_lib/whatsappCore.js';
import {
  createSupabaseDispatchStore,
  runWhatsAppDispatch,
} from '../_lib/whatsappDispatcher.js';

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

function readHeader(req: Req, name: string): string {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(req.headers ?? {})) {
    if (k.toLowerCase() !== lower) continue;
    if (Array.isArray(v)) return String(v[0] ?? '').trim();
    return String(v ?? '').trim();
  }
  return '';
}

function readDispatchToken(req: Req): string {
  const direct = readHeader(req, 'x-whatsapp-dispatch-secret');
  if (direct) return direct;
  const auth = readHeader(req, 'authorization');
  if (auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice('bearer '.length).trim();
  }
  return '';
}

function parseBody(body: unknown): { limit: number; storeId?: number } {
  let obj: Record<string, unknown> = {};
  if (typeof body === 'string' && body.trim()) {
    try {
      obj = JSON.parse(body) as Record<string, unknown>;
    } catch {
      obj = {};
    }
  } else if (body && typeof body === 'object') {
    obj = body as Record<string, unknown>;
  }

  const rawLimit = Number(obj.limit);
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(25, Math.floor(rawLimit)))
    : 10;

  const rawStoreId = Number(obj.storeId);
  const storeId =
    Number.isInteger(rawStoreId) && rawStoreId > 0 ? rawStoreId : undefined;

  return { limit, storeId };
}

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: { code: 'method_not_allowed' } });
  }

  const expectedSecret = (process.env.WHATSAPP_DISPATCH_SECRET || '').trim();
  if (!expectedSecret) {
    return res.status(503).json({
      error: { code: 'dispatch_not_configured' },
    });
  }

  const providedSecret = readDispatchToken(req);
  if (!verifyTimingSafeSecret(providedSecret, expectedSecret)) {
    return res.status(401).json({
      error: { code: 'unauthorized' },
    });
  }

  // Disabled-by-default master env gate — returns cleanly before requiring provider credentials.
  if (process.env.WHATSAPP_AUTO_DISPATCH_ENABLED !== 'true') {
    return res.status(200).json({ status: 'disabled', processed: 0 });
  }

  const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
  const serviceKey = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ''
  ).trim();
  if (!supabaseUrl || !serviceKey) {
    return res.status(503).json({
      error: { code: 'database_not_configured' },
    });
  }

  const metaConfig = getMetaAdapterConfigFromEnv(process.env);
  if (
    !metaConfig.phoneNumberId ||
    !metaConfig.accessToken ||
    !isValidGraphApiVersion(metaConfig.apiVersion || '')
  ) {
    return res.status(503).json({
      error: { code: 'provider_not_configured' },
    });
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { limit, storeId } = parseBody(req.body);
  const store = createSupabaseDispatchStore(supabase);
  const adapter = createMetaCloudAdapter(metaConfig);

  const summary = await runWhatsAppDispatch({
    envAutoEnabled: true,
    store,
    adapter,
    limit,
    storeId,
    languageCode: (process.env.WHATSAPP_TEMPLATE_LANGUAGE || 'en').trim() || 'en',
    templateNames: getTemplateNamesFromEnv(process.env),
    includeOrderUrlButton: process.env.WHATSAPP_INCLUDE_ORDER_URL_BUTTON === 'true',
    dispatchMode: parseDispatchMode(process.env.WHATSAPP_DISPATCH_MODE),
  });

  return res.status(200).json({
    ...summary,
    processed: summary.claimed,
  });
}
