/**
 * POST /api/whatsapp/custom-send — Staff-authenticated custom 24h-window WhatsApp text sender.
 * Supports single-customer and small customer-group sends (max 25 recipients per call).
 * Strictly enforces STOP opt-outs, daily caps, minimal PII audit logging, and 24h service windows.
 * Disabled unless WHATSAPP_AUTO_DISPATCH_ENABLED === 'true' or WHATSAPP_MANUAL_API_SEND_ENABLED === 'true'.
 */
import { createClient } from '@supabase/supabase-js';
import {
  createMetaCloudAdapter,
  getMetaAdapterConfigFromEnv,
  isValidGraphApiVersion,
} from '../_lib/metaCloudAdapter.js';
import {
  hashCanonicalMobile,
  istDayStartIso,
  maskMobileLast4,
  sanitizeTemplateParam,
  toE164IndianMobile,
} from '../_lib/whatsappCore.js';
import type {
  MetaTemplatePayload,
  StoreWhatsAppSettings,
  WhatsAppProviderAdapter,
} from '../_lib/whatsappTypes.js';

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

export interface CustomSendStaff {
  userId: string;
  storeId: number;
  role: string;
}

export type WindowCheckResult = true | false | 'unknown';

export interface CustomSendAuditRecord {
  storeId: number;
  sentBy: string;
  mobileHash: string;
  mobileLast4: string;
  messageChars: number;
  status: 'sent' | 'failed' | 'ambiguous';
  providerMessageId?: string | null;
  errorCode?: string;
  errorSummary?: string;
}

export interface CustomSendDeps {
  authenticateStaff: (
    bearerToken: string
  ) => Promise<{ ok: true; staff: CustomSendStaff } | { ok: false; status: 401 | 403 }>;
  getStoreSettings: (storeId: number) => Promise<StoreWhatsAppSettings | null>;
  isOptedOut: (storeId: number, mobileHash: string) => Promise<boolean>;
  hasActive24hWindow: (
    storeId: number,
    mobileHash: string,
    now: Date
  ) => Promise<WindowCheckResult>;
  getSentTodayCount: (storeId: number, now: Date) => Promise<number>;
  recordCustomSend: (entry: CustomSendAuditRecord) => Promise<void>;
  createAdapter: (env: Record<string, string | undefined>) => WhatsAppProviderAdapter;
}

export type CustomSendDepsFactory = (
  env: Record<string, string | undefined>
) => CustomSendDeps | null;

export interface CustomSendRecipientResult {
  mobileLast4: string;
  status: 'sent' | 'skipped' | 'failed' | 'ambiguous';
  reason?: string;
  errorCode?: string;
  errorSummary?: string;
  providerMessageId?: string;
}

const MAX_RECIPIENTS = 25;
const MAX_MESSAGE_LEN = 1000;
const MAX_TEMPLATE_PARAMS = 10;
const TEMPLATE_NAME_RE = /^[a-z0-9_]{1,128}$/;
const LANGUAGE_CODE_RE = /^[a-z]{2}(?:_[A-Z]{2})?$/;

function readHeader(req: Req, name: string): string {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(req.headers ?? {})) {
    if (k.toLowerCase() !== lower) continue;
    if (Array.isArray(v)) return String(v[0] ?? '').trim();
    return String(v ?? '').trim();
  }
  return '';
}

function readBearerToken(req: Req): string {
  const auth = readHeader(req, 'authorization');
  if (auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice('bearer '.length).trim();
  }
  return '';
}

function parseJsonBody(body: unknown): Record<string, unknown> | null {
  if (typeof body === 'string') {
    try {
      const parsed = JSON.parse(body || '{}');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    return body as Record<string, unknown>;
  }
  return null;
}

function isMissingTableError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code || '');
  const msg = String(err.message || '');
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

function createSupabaseCustomSendDeps(
  env: Record<string, string | undefined>
): CustomSendDeps | null {
  const supabaseUrl = (env.SUPABASE_URL || '').trim();
  const serviceKey = (
    env.SUPABASE_SECRET_KEY ||
    env.SUPABASE_SERVICE_ROLE_KEY ||
    ''
  ).trim();
  if (!supabaseUrl || !serviceKey) return null;

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return {
    async authenticateStaff(bearerToken: string) {
      const { data: userData, error: userErr } = await supabase.auth.getUser(bearerToken);
      if (userErr || !userData?.user?.id) return { ok: false, status: 401 };
      const { data: staffRow, error: staffErr } = await supabase
        .from('staff_users')
        .select('user_id, role')
        .eq('user_id', userData.user.id)
        .maybeSingle();
      if (staffErr || !staffRow) return { ok: false, status: 403 };
      return {
        ok: true,
        staff: {
          userId: String(staffRow.user_id),
          storeId: 1,
          role: String(staffRow.role || 'counter'),
        },
      };
    },

    async getStoreSettings(storeId: number) {
      const { data, error } = await supabase
        .from('store_settings')
        .select('id, whatsapp_auto_enabled, whatsapp_events, whatsapp_daily_cap')
        .eq('id', storeId)
        .maybeSingle();
      if (error || !data) return null;
      return data as StoreWhatsAppSettings;
    },

    async isOptedOut(storeId: number, mobileHash: string) {
      const { data, error } = await supabase
        .from('whatsapp_opt_outs')
        .select('mobile_hash')
        .eq('store_id', storeId)
        .eq('mobile_hash', mobileHash)
        .maybeSingle();
      // Fail closed on lookup error, except when the opt-outs table does not exist yet
      if (error) {
        if (isMissingTableError(error)) return false;
        return true;
      }
      return Boolean(data);
    },

    async hasActive24hWindow(storeId: number, mobileHash: string, now: Date) {
      const { data, error } = await supabase
        .from('whatsapp_service_windows')
        .select('window_expires_at')
        .eq('store_id', storeId)
        .eq('mobile_hash', mobileHash)
        .maybeSingle();
      if (error) {
        if (isMissingTableError(error)) return 'unknown';
        return false;
      }
      if (!data?.window_expires_at) return false;
      return new Date(String(data.window_expires_at)).getTime() > now.getTime();
    },

    async getSentTodayCount(storeId: number, now: Date) {
      const dayStart = istDayStartIso(now);
      const { count: autoCount, error: autoErr } = await supabase
        .from('whatsapp_notifications')
        .select('id', { count: 'exact', head: true })
        .eq('store_id', storeId)
        .in('status', ['sending', 'sent', 'delivered', 'read', 'ambiguous'])
        .gte('claimed_at', dayStart);
      if (autoErr) return Number.MAX_SAFE_INTEGER;

      const { count: customCount, error: customErr } = await supabase
        .from('whatsapp_custom_sends')
        .select('id', { count: 'exact', head: true })
        .eq('store_id', storeId)
        .in('status', ['sent', 'ambiguous'])
        .gte('created_at', dayStart);
      if (customErr && !isMissingTableError(customErr)) {
        return Number.MAX_SAFE_INTEGER;
      }
      return (autoCount ?? 0) + (customCount ?? 0);
    },

    async recordCustomSend(entry: CustomSendAuditRecord) {
      await supabase.from('whatsapp_custom_sends').insert({
        store_id: entry.storeId,
        sent_by: entry.sentBy,
        mobile_hash: entry.mobileHash,
        mobile_last4: entry.mobileLast4,
        message_chars: entry.messageChars,
        status: entry.status,
        provider_message_id: entry.providerMessageId ?? null,
        error_code: (entry.errorCode ?? '').slice(0, 64),
        error_summary: (entry.errorSummary ?? '').slice(0, 240),
      });
    },

    createAdapter(currentEnv: Record<string, string | undefined>) {
      return createMetaCloudAdapter(getMetaAdapterConfigFromEnv(currentEnv));
    },
  };
}

export function createCustomSendHandler(
  depsFactory: CustomSendDepsFactory = createSupabaseCustomSendDeps
) {
  return async function handler(req: Req, res: Res) {
    res.setHeader('Cache-Control', 'no-store');

    if (req.method !== 'POST') {
      return res.status(405).json({ error: { code: 'method_not_allowed' } });
    }

    const enabled =
      process.env.WHATSAPP_AUTO_DISPATCH_ENABLED === 'true' ||
      process.env.WHATSAPP_MANUAL_API_SEND_ENABLED === 'true';
    if (!enabled) {
      return res.status(503).json({
        error: {
          code: 'whatsapp_send_disabled',
          message: 'WhatsApp API sending is currently disabled on the server.',
        },
      });
    }

    const bearer = readBearerToken(req);
    if (!bearer) {
      return res.status(401).json({
        error: { code: 'unauthorized', message: 'Missing staff session token.' },
      });
    }

    const deps = depsFactory(process.env);
    if (!deps) {
      return res.status(503).json({
        error: { code: 'database_not_configured', message: 'Database is not configured.' },
      });
    }

    let authResult: { ok: true; staff: CustomSendStaff } | { ok: false; status: 401 | 403 };
    try {
      authResult = await deps.authenticateStaff(bearer);
    } catch {
      return res.status(401).json({
        error: { code: 'unauthorized', message: 'Could not verify staff session.' },
      });
    }
    if (!authResult.ok) {
      return res.status(authResult.status).json({
        error: {
          code: authResult.status === 403 ? 'forbidden' : 'unauthorized',
          message:
            authResult.status === 403
              ? 'Account is not authorized as counter staff.'
              : 'Invalid or expired staff session.',
        },
      });
    }

    const body = parseJsonBody(req.body);
    if (!body || !Array.isArray(body.recipients) || body.recipients.length === 0) {
      return res.status(400).json({
        error: {
          code: 'invalid_recipients',
          message: 'Provide 1 to 25 recipients with mobile and message.',
        },
      });
    }
    if (body.recipients.length > MAX_RECIPIENTS) {
      return res.status(400).json({
        error: {
          code: 'invalid_recipients',
          message: `Maximum ${MAX_RECIPIENTS} recipients per custom API send.`,
        },
      });
    }

    const metaConfig = getMetaAdapterConfigFromEnv(process.env);
    if (
      !metaConfig.phoneNumberId ||
      !metaConfig.accessToken ||
      !isValidGraphApiVersion(metaConfig.apiVersion || '')
    ) {
      return res.status(503).json({
        error: {
          code: 'provider_not_configured',
          message: 'Meta WhatsApp API credentials or Graph API version are not configured.',
        },
      });
    }

    const isTemplateMode = body.mode === 'template';
    let templateName = '';
    let languageCode = 'en';
    if (isTemplateMode) {
      templateName = typeof body.templateName === 'string' ? body.templateName.trim() : '';
      if (!TEMPLATE_NAME_RE.test(templateName)) {
        return res.status(400).json({
          error: {
            code: 'invalid_template_name',
            message: 'Template name must use lowercase letters, numbers, and underscores only.',
          },
        });
      }
      languageCode =
        typeof body.languageCode === 'string' && body.languageCode.trim()
          ? body.languageCode.trim()
          : 'en';
      if (!LANGUAGE_CODE_RE.test(languageCode)) {
        return res.status(400).json({
          error: {
            code: 'invalid_language_code',
            message: 'Language code must look like "en", "en_US", or "hi".',
          },
        });
      }
    }

    const { staff } = authResult;
    const isSingle = body.recipients.length === 1;
    const allowUnrecordedSingleTest =
      !isTemplateMode && isSingle && body.allowUnrecordedSingleTest === true;
    const now = new Date();
    const settings = await deps.getStoreSettings(staff.storeId);
    const cap = Number(settings?.whatsapp_daily_cap) || 0;
    const initialSentToday = cap > 0 ? await deps.getSentTodayCount(staff.storeId, now) : 0;
    let batchAttempted = 0;

    const adapter = deps.createAdapter(process.env);
    const seenHashes = new Set<string>();
    const results: CustomSendRecipientResult[] = [];
    let sent = 0;
    let skipped = 0;
    let failed = 0;
    let ambiguous = 0;

    for (const raw of body.recipients) {
      const item = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
      const rawMobile = typeof item.mobile === 'string' ? item.mobile : '';
      const rawMessage = typeof item.message === 'string' ? item.message.trim() : '';
      const rawParams = Array.isArray(item.params)
        ? item.params.slice(0, MAX_TEMPLATE_PARAMS).map((p) => String(p ?? ''))
        : [];
      const last4 = maskMobileLast4(rawMobile);
      const e164 = toE164IndianMobile(rawMobile);
      const mobileHash = hashCanonicalMobile(rawMobile);

      if (!e164 || !mobileHash) {
        results.push({ mobileLast4: last4, status: 'skipped', reason: 'invalid_mobile' });
        skipped++;
        continue;
      }

      if (seenHashes.has(mobileHash)) {
        results.push({ mobileLast4: last4, status: 'skipped', reason: 'duplicate_recipient' });
        skipped++;
        continue;
      }
      seenHashes.add(mobileHash);

      if (!isTemplateMode && (!rawMessage || rawMessage.length > MAX_MESSAGE_LEN)) {
        results.push({ mobileLast4: last4, status: 'skipped', reason: 'invalid_message' });
        skipped++;
        continue;
      }

      const optedOut = await deps.isOptedOut(staff.storeId, mobileHash);
      if (optedOut) {
        results.push({ mobileLast4: last4, status: 'skipped', reason: 'opted_out' });
        skipped++;
        continue;
      }

      // Pre-approved templates bypass the 24h customer service window check.
      if (!isTemplateMode) {
        const winStatus = await deps.hasActive24hWindow(staff.storeId, mobileHash, now);
        if (!isSingle && winStatus !== true) {
          results.push({ mobileLast4: last4, status: 'skipped', reason: 'no_active_24h_window' });
          skipped++;
          continue;
        }
        if (isSingle && winStatus === false && !allowUnrecordedSingleTest) {
          results.push({ mobileLast4: last4, status: 'skipped', reason: 'no_active_24h_window' });
          skipped++;
          continue;
        }
      }

      if (cap > 0 && initialSentToday + batchAttempted >= cap) {
        results.push({ mobileLast4: last4, status: 'skipped', reason: 'daily_cap_reached' });
        skipped++;
        continue;
      }

      let messageChars = Math.max(1, rawMessage.length);
      let sendRes;
      if (isTemplateMode) {
        messageChars = Math.max(1, templateName.length);
        const templatePayload: MetaTemplatePayload =
          rawParams.length === 0
            ? {
                name: templateName,
                language: { code: languageCode },
              }
            : {
                name: templateName,
                language: { code: languageCode },
                components: [
                  {
                    type: 'body',
                    parameters: rawParams.map((p) => ({
                      type: 'text',
                      text: sanitizeTemplateParam(p, 80) || '-',
                    })),
                  },
                ],
              };
        sendRes = await adapter.sendTemplate(e164, templatePayload);
      } else {
        sendRes = adapter.sendText
          ? await adapter.sendText(e164, rawMessage)
          : {
              kind: 'permanent_failure' as const,
              errorCode: 'TEXT_NOT_SUPPORTED',
              errorSummary: 'Configured adapter does not support free-form text.',
            };
      }

      if (sendRes.kind === 'sent') {
        batchAttempted++;
        sent++;
        try {
          await deps.recordCustomSend({
            storeId: staff.storeId,
            sentBy: staff.userId,
            mobileHash,
            mobileLast4: last4,
            messageChars,
            status: 'sent',
            providerMessageId: sendRes.providerMessageId,
          });
        } catch {
          // Non-fatal audit write failure
        }
        results.push({
          mobileLast4: last4,
          status: 'sent',
          providerMessageId: sendRes.providerMessageId,
        });
        continue;
      }

      if (sendRes.kind === 'ambiguous_outcome') {
        batchAttempted++;
        ambiguous++;
        try {
          await deps.recordCustomSend({
            storeId: staff.storeId,
            sentBy: staff.userId,
            mobileHash,
            mobileLast4: last4,
            messageChars,
            status: 'ambiguous',
            errorCode: sendRes.errorCode,
            errorSummary: sendRes.errorSummary,
          });
        } catch {
          // Non-fatal
        }
        results.push({
          mobileLast4: last4,
          status: 'ambiguous',
          errorCode: sendRes.errorCode,
          errorSummary: sendRes.errorSummary,
        });
        continue;
      }

      failed++;
      try {
        await deps.recordCustomSend({
          storeId: staff.storeId,
          sentBy: staff.userId,
          mobileHash,
          mobileLast4: last4,
          messageChars,
          status: 'failed',
          errorCode: sendRes.errorCode,
          errorSummary: sendRes.errorSummary,
        });
      } catch {
        // Non-fatal
      }
      results.push({
        mobileLast4: last4,
        status: 'failed',
        errorCode: sendRes.errorCode,
        errorSummary: sendRes.errorSummary,
      });
    }

    return res.status(200).json({
      status: 'ok',
      summary: {
        total: body.recipients.length,
        sent,
        skipped,
        failed,
        ambiguous,
      },
      results,
    });
  };
}

export default createCustomSendHandler();
