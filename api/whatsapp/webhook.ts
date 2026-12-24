/**
 * GET/POST /api/whatsapp/webhook — Meta WhatsApp Cloud API verification & status/STOP webhook.
 * Uses raw request bytes for strict HMAC-SHA256 verification (X-Hub-Signature-256).
 * Persists only delivery statuses and canonical SHA-256 opt-out hashes (minimal PII).
 * Fail-closed on multi-store routing: NEVER falls back to store_id = 1 for STOP opt-outs.
 */
import { createClient } from '@supabase/supabase-js';
import {
  parseMetaWebhookPayload,
  parsePhoneNumberStoreMap,
  verifyMetaWebhookSignature,
  verifyTimingSafeSecret,
} from '../_lib/whatsappCore.js';
import type {
  ParsedMetaWebhook,
  ParsedWebhookInboundWindow,
  ParsedWebhookOptOut,
  ParsedWebhookStatus,
} from '../_lib/whatsappTypes.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

type Req = {
  method?: string;
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
  headers: Record<string, string | string[] | undefined>;
  on?: (event: string, listener: (...args: unknown[]) => void) => unknown;
};

type Res = {
  status: (n: number) => Res;
  json: (b: unknown) => void;
  send?: (b: string) => void;
  end?: (b?: string) => void;
  setHeader: (k: string, v: string) => void;
};

export interface WebhookPersistenceDeps {
  phoneNumberStoreMap: Map<string, number>;
  resolveStoreByPhoneNumberId: (phoneNumberId: string) => Promise<number | null>;
  recordStatus: (status: ParsedWebhookStatus, storeId: number | null) => Promise<boolean>;
  recordOptOut: (optOut: ParsedWebhookOptOut, storeId: number) => Promise<boolean>;
  recordInboundWindow?: (win: ParsedWebhookInboundWindow, storeId: number) => Promise<boolean>;
}

export type WebhookProcessResult =
  | { ok: true; statusesProcessed: number; optOutsRecorded: number }
  | {
      ok: false;
      httpStatus: number;
      errorCode:
        | 'unmapped_store_for_opt_out'
        | 'unmapped_store_for_status'
        | 'opt_out_persistence_failed'
        | 'status_persistence_failed';
    };

export async function processMetaWebhookEvents(
  parsed: ParsedMetaWebhook,
  deps: WebhookPersistenceDeps
): Promise<WebhookProcessResult> {
  const storeCache = new Map<string, number | null>();

  const resolveStoreId = async (phoneNumberId: string): Promise<number | null> => {
    const clean = phoneNumberId.trim();
    if (!clean) return null;
    if (deps.phoneNumberStoreMap.has(clean)) {
      return deps.phoneNumberStoreMap.get(clean)!;
    }
    if (storeCache.has(clean)) {
      return storeCache.get(clean)!;
    }
    let resolved: number | null;
    try {
      resolved = await deps.resolveStoreByPhoneNumberId(clean);
    } catch {
      resolved = null;
    }
    const valid =
      typeof resolved === 'number' && Number.isInteger(resolved) && resolved > 0
        ? resolved
        : null;
    storeCache.set(clean, valid);
    return valid;
  };

  // Validate ALL opt-out AND status store mappings FIRST so we fail closed before any partial write.
  const resolvedOptOuts: { optOut: ParsedWebhookOptOut; storeId: number }[] = [];
  for (const opt of parsed.optOuts) {
    const storeId = await resolveStoreId(opt.phoneNumberId);
    if (storeId === null) {
      return {
        ok: false,
        httpStatus: 503,
        errorCode: 'unmapped_store_for_opt_out',
      };
    }
    resolvedOptOuts.push({ optOut: opt, storeId });
  }

  const resolvedStatuses: { status: ParsedWebhookStatus; storeId: number | null }[] = [];
  for (const st of parsed.statuses) {
    if (st.phoneNumberId) {
      const storeId = await resolveStoreId(st.phoneNumberId);
      if (storeId === null) {
        return {
          ok: false,
          httpStatus: 503,
          errorCode: 'unmapped_store_for_status',
        };
      }
      resolvedStatuses.push({ status: st, storeId });
    } else {
      resolvedStatuses.push({ status: st, storeId: null });
    }
  }

  let optOutsRecorded = 0;
  for (const { optOut, storeId } of resolvedOptOuts) {
    let saved = false;
    try {
      saved = await deps.recordOptOut(optOut, storeId);
    } catch {
      saved = false;
    }
    if (!saved) {
      return {
        ok: false,
        httpStatus: 503,
        errorCode: 'opt_out_persistence_failed',
      };
    }
    optOutsRecorded++;
  }

  let statusesProcessed = 0;
  for (const { status: st, storeId } of resolvedStatuses) {
    let saved = false;
    try {
      saved = await deps.recordStatus(st, storeId);
    } catch {
      saved = false;
    }
    if (!saved) {
      return {
        ok: false,
        httpStatus: 503,
        errorCode: 'status_persistence_failed',
      };
    }
    statusesProcessed++;
  }

  // Best-effort 24h window tracking for non-STOP inbound messages (never blocks STOP or status updates).
  if (deps.recordInboundWindow && Array.isArray(parsed.inboundWindows)) {
    for (const win of parsed.inboundWindows) {
      if (!win.phoneNumberId) continue;
      const storeId = await resolveStoreId(win.phoneNumberId);
      if (storeId === null) continue;
      try {
        await deps.recordInboundWindow(win, storeId);
      } catch {
        // Non-fatal: unmigrated DBs or transient errors must not fail STOP/status webhook ACK.
      }
    }
  }

  return { ok: true, statusesProcessed, optOutsRecorded };
}

const MAX_WEBHOOK_BYTES = 1024 * 1024; // 1 MiB

function readHeader(req: Req, name: string): string {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(req.headers ?? {})) {
    if (k.toLowerCase() !== lower) continue;
    if (Array.isArray(v)) return String(v[0] ?? '').trim();
    return String(v ?? '').trim();
  }
  return '';
}

function readQuery(req: Req, key: string): string {
  const val = req.query?.[key];
  if (Array.isArray(val)) return String(val[0] ?? '');
  return typeof val === 'string' ? val : '';
}

function sendPlain(res: Res, code: number, text: string): void {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  const r = res.status(code);
  if (typeof r.send === 'function') {
    r.send(text);
  } else if (typeof r.end === 'function') {
    r.end(text);
  } else {
    r.json({ challenge: text });
  }
}

async function readRawBody(req: Req): Promise<Buffer | null> {
  if (Buffer.isBuffer(req.body)) {
    return req.body.length <= MAX_WEBHOOK_BYTES ? req.body : null;
  }
  if (typeof req.body === 'string') {
    const buf = Buffer.from(req.body, 'utf8');
    return buf.length <= MAX_WEBHOOK_BYTES ? buf : null;
  }
  if (typeof req.on === 'function') {
    return new Promise<Buffer | null>((resolve) => {
      const chunks: Buffer[] = [];
      let total = 0;
      let done = false;
      const finish = (result: Buffer | null) => {
        if (done) return;
        done = true;
        resolve(result);
      };
      req.on!('data', (chunk: unknown) => {
        const buf = Buffer.isBuffer(chunk)
          ? chunk
          : Buffer.from(typeof chunk === 'string' ? chunk : '');
        total += buf.length;
        if (total > MAX_WEBHOOK_BYTES) {
          finish(null);
          return;
        }
        chunks.push(buf);
      });
      req.on!('end', () => finish(Buffer.concat(chunks)));
      req.on!('error', () => finish(null));
    });
  }
  // Reject already-parsed objects without raw bytes so HMAC can never be bypassed.
  return null;
}

export type WebhookDepsFactory = (
  env: Record<string, string | undefined>,
  storeMap: Map<string, number>
) => WebhookPersistenceDeps | null;

function createSupabaseWebhookDeps(
  env: Record<string, string | undefined>,
  storeMap: Map<string, number>
): WebhookPersistenceDeps | null {
  const supabaseUrl = (env.SUPABASE_URL || '').trim();
  const serviceKey = (
    env.SUPABASE_SECRET_KEY ||
    env.SUPABASE_SERVICE_ROLE_KEY ||
    ''
  ).trim();
  if (!supabaseUrl || !serviceKey) {
    return null;
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return {
    phoneNumberStoreMap: storeMap,
    async resolveStoreByPhoneNumberId(phoneNumberId: string): Promise<number | null> {
      const { data, error } = await supabase.rpc('resolve_store_by_whatsapp_phone_number_id', {
        p_phone_number_id: phoneNumberId,
      });
      if (error || data === null || data === undefined) return null;
      const n = Number(data);
      return Number.isInteger(n) && n > 0 ? n : null;
    },
    async recordStatus(st: ParsedWebhookStatus, storeId: number | null): Promise<boolean> {
      const { error } = await supabase.rpc('record_whatsapp_webhook_status', {
        p_provider_message_id: st.providerMessageId,
        p_status: st.status,
        p_error_code: st.errorCode,
        p_error_summary: st.errorSummary,
        p_store_id: storeId,
      });
      return !error;
    },
    async recordOptOut(opt: ParsedWebhookOptOut, storeId: number): Promise<boolean> {
      const { error } = await supabase.rpc('record_whatsapp_opt_out', {
        p_store_id: storeId,
        p_mobile_hash: opt.mobileHash,
        p_mobile_last4: opt.mobileLast4,
        p_source: opt.source,
      });
      return !error;
    },
    async recordInboundWindow(win: ParsedWebhookInboundWindow, storeId: number): Promise<boolean> {
      const { error } = await supabase.rpc('record_whatsapp_inbound_window', {
        p_store_id: storeId,
        p_mobile_hash: win.mobileHash,
        p_mobile_last4: win.mobileLast4,
        p_inbound_at: new Date().toISOString(),
      });
      if (error && (error.code === 'PGRST202' || String(error.message || '').includes('Could not find the function'))) {
        return true;
      }
      return !error;
    },
  };
}

export function createWebhookHandler(
  depsFactory: WebhookDepsFactory = createSupabaseWebhookDeps
) {
  return async function handler(req: Req, res: Res) {
    res.setHeader('Cache-Control', 'no-store');

    if (req.method === 'GET') {
      const verifyToken = (process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || '').trim();
      if (!verifyToken) {
        return res.status(503).json({ error: { code: 'webhook_not_configured' } });
      }
      const mode = readQuery(req, 'hub.mode');
      const token = readQuery(req, 'hub.verify_token');
      const challenge = readQuery(req, 'hub.challenge');
      if (mode !== 'subscribe' || !verifyTimingSafeSecret(token, verifyToken)) {
        return res.status(403).json({ error: { code: 'verification_failed' } });
      }
      sendPlain(res, 200, challenge);
      return;
    }

    if (req.method !== 'POST') {
      return res.status(405).json({ error: { code: 'method_not_allowed' } });
    }

    const appSecret = (process.env.WHATSAPP_APP_SECRET || '').trim();
    if (!appSecret) {
      return res.status(503).json({ error: { code: 'webhook_not_configured' } });
    }

    const rawBody = await readRawBody(req);
    if (!rawBody) {
      return res.status(400).json({ error: { code: 'raw_body_required' } });
    }

    const signature = readHeader(req, 'x-hub-signature-256');
    if (!verifyMetaWebhookSignature(rawBody, signature, appSecret)) {
      return res.status(401).json({ error: { code: 'invalid_signature' } });
    }

    let parsedPayload: unknown;
    try {
      parsedPayload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      return res.status(400).json({ error: { code: 'invalid_json' } });
    }

    const parsed = parseMetaWebhookPayload(parsedPayload);
    const hasInboundWindows = Array.isArray(parsed.inboundWindows) && parsed.inboundWindows.length > 0;
    if (parsed.statuses.length === 0 && parsed.optOuts.length === 0 && !hasInboundWindows) {
      return res.status(200).json({
        status: 'ok',
        statusesProcessed: 0,
        optOutsRecorded: 0,
      });
    }

    const storeMapResult = parsePhoneNumberStoreMap(process.env.WHATSAPP_PHONE_NUMBER_STORE_MAP);
    if (!storeMapResult.ok) {
      return res.status(503).json({ error: { code: 'invalid_store_map' } });
    }

    const deps = depsFactory(process.env, storeMapResult.map);
    if (!deps) {
      return res.status(503).json({ error: { code: 'database_not_configured' } });
    }

    const result = await processMetaWebhookEvents(parsed, deps);
    if (!result.ok) {
      return res.status(result.httpStatus).json({ error: { code: result.errorCode } });
    }

    return res.status(200).json({
      status: 'ok',
      statusesProcessed: result.statusesProcessed,
      optOutsRecorded: result.optOutsRecorded,
    });
  };
}

export default createWebhookHandler();
