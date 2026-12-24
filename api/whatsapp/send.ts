/**
 * POST /api/whatsapp/send — Staff-authenticated on-demand WhatsApp order-status send.
 * Reuses the exact same safety gates, canonical hashing, atomic outbox dedupe,
 * and ambiguous-outcome protection as the automatic dispatcher.
 * Disabled unless WHATSAPP_AUTO_DISPATCH_ENABLED === 'true' or WHATSAPP_MANUAL_API_SEND_ENABLED === 'true'.
 */
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import {
  createMetaCloudAdapter,
  getMetaAdapterConfigFromEnv,
  isValidGraphApiVersion,
} from '../_lib/metaCloudAdapter.js';
import {
  buildOrderStatusTemplate,
  buildOrderStatusText,
  getTemplateNamesFromEnv,
  hashCanonicalMobile,
  istDayStartIso,
  maskMobileLast4,
  parseDispatchMode,
  toE164IndianMobile,
} from '../_lib/whatsappCore.js';
import type {
  CompleteNotificationInput,
  OrderNotificationSnapshot,
  ProviderSendResult,
  StoreWhatsAppSettings,
  WhatsAppEventType,
  WhatsAppNotificationStatus,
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

export interface StaffIdentity {
  userId: string;
  storeId: number;
  role: string;
}

export type ClaimManualResult =
  | {
      kind: 'claimed';
      id: string;
      claimToken: string;
    }
  | {
      kind: 'already_sent';
      notificationStatus: 'sent' | 'delivered' | 'read';
      providerMessageId: string | null;
    }
  | {
      kind: 'ambiguous_or_in_flight';
      notificationStatus: 'sending' | 'ambiguous';
    }
  | {
      kind: 'error';
      errorSummary: string;
    };

export interface StaffSendDeps {
  authenticateStaff: (
    bearerToken: string
  ) => Promise<{ ok: true; staff: StaffIdentity } | { ok: false; status: 401 | 403 }>;
  getOrderSnapshot: (orderId: string, storeId: number) => Promise<OrderNotificationSnapshot | null>;
  getStoreSettings: (storeId: number) => Promise<StoreWhatsAppSettings | null>;
  isOptedOut: (storeId: number, mobileHash: string) => Promise<boolean>;
  getSentTodayCount: (storeId: number, now: Date) => Promise<number>;
  prepareAndClaimNotification: (params: {
    storeId: number;
    orderId: string;
    eventType: WhatsAppEventType;
    mobileHash: string;
    mobileLast4: string;
  }) => Promise<ClaimManualResult>;
  completeNotification: (
    id: string,
    claimToken: string,
    input: CompleteNotificationInput
  ) => Promise<boolean>;
  createAdapter: (env: Record<string, string | undefined>) => WhatsAppProviderAdapter;
}

export type StaffSendDepsFactory = (env: Record<string, string | undefined>) => StaffSendDeps | null;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_EVENTS = new Set<WhatsAppEventType>([
  'received',
  'preparing',
  'ready',
  'completed',
  'cancelled',
]);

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

function createSupabaseStaffSendDeps(env: Record<string, string | undefined>): StaffSendDeps | null {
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
      if (userErr || !userData?.user?.id) {
        return { ok: false, status: 401 };
      }
      const { data: staffRow, error: staffErr } = await supabase
        .from('staff_users')
        .select('user_id, store_id, role')
        .eq('user_id', userData.user.id)
        .maybeSingle();
      if (staffErr || !staffRow) {
        return { ok: false, status: 403 };
      }
      return {
        ok: true,
        staff: {
          userId: String(staffRow.user_id),
          storeId: Number(staffRow.store_id) > 0 ? Number(staffRow.store_id) : 1,
          role: String(staffRow.role || 'counter'),
        },
      };
    },

    async getOrderSnapshot(orderId: string, storeId: number) {
      const { data, error } = await supabase
        .from('orders')
        .select(
          'id, store_id, token_no, status, customer_name, mobile, order_type, table_no, total_paise, cancel_reason, whatsapp_updates_opt_in'
        )
        .eq('id', orderId)
        .eq('store_id', storeId)
        .maybeSingle();
      if (error || !data) return null;
      return data as OrderNotificationSnapshot;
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
      // Fail closed on opt-out lookup error
      if (error) return true;
      return Boolean(data);
    },

    async getSentTodayCount(storeId: number, now: Date) {
      const dayStart = istDayStartIso(now);
      const { count, error } = await supabase
        .from('whatsapp_notifications')
        .select('id', { count: 'exact', head: true })
        .eq('store_id', storeId)
        .in('status', ['sending', 'sent', 'delivered', 'read', 'ambiguous'])
        .gte('claimed_at', dayStart);
      if (error) return Number.MAX_SAFE_INTEGER;
      return count ?? 0;
    },

    async prepareAndClaimNotification({ storeId, orderId, eventType, mobileHash, mobileLast4 }) {
      const nowIso = new Date().toISOString();
      const claimToken = randomUUID();

      // Check for existing row for (order_id, event_type)
      const { data: existing, error: readErr } = await supabase
        .from('whatsapp_notifications')
        .select('id, status, provider_message_id, attempts')
        .eq('order_id', orderId)
        .eq('event_type', eventType)
        .maybeSingle();

      if (readErr) {
        return { kind: 'error', errorSummary: 'Could not read WhatsApp notification ledger.' };
      }

      if (existing) {
        const st = String(existing.status) as WhatsAppNotificationStatus;
        if (st === 'sent' || st === 'delivered' || st === 'read') {
          return {
            kind: 'already_sent',
            notificationStatus: st,
            providerMessageId: (existing.provider_message_id as string | null) ?? null,
          };
        }
        if (st === 'sending' || st === 'ambiguous') {
          return {
            kind: 'ambiguous_or_in_flight',
            notificationStatus: st,
          };
        }
        // Atomic transition only if status is still retry-eligible for manual send
        const { data: updated, error: updErr } = await supabase
          .from('whatsapp_notifications')
          .update({
            status: 'sending',
            outcome_certainty: 'definite',
            claim_token: claimToken,
            claimed_at: nowIso,
            attempts: (Number(existing.attempts) || 0) + 1,
            next_retry_at: null,
            skip_reason: '',
            mobile_hash: mobileHash,
            mobile_last4: mobileLast4,
            updated_at: nowIso,
          })
          .eq('id', existing.id)
          .in('status', ['pending', 'skipped', 'failed'])
          .select('id')
          .maybeSingle();

        if (updErr) {
          return { kind: 'error', errorSummary: 'Could not claim existing notification row.' };
        }
        if (!updated) {
          return {
            kind: 'ambiguous_or_in_flight',
            notificationStatus: 'sending',
          };
        }
        return { kind: 'claimed', id: String(updated.id), claimToken };
      }

      // Insert fresh row already marked 'sending' atomically
      const { data: inserted, error: insErr } = await supabase
        .from('whatsapp_notifications')
        .insert({
          store_id: storeId,
          order_id: orderId,
          event_type: eventType,
          mobile_hash: mobileHash,
          mobile_last4: mobileLast4,
          status: 'sending',
          outcome_certainty: 'definite',
          provider: 'meta_cloud',
          claim_token: claimToken,
          claimed_at: nowIso,
          attempts: 1,
          updated_at: nowIso,
        })
        .select('id')
        .single();

      if (insErr || !inserted) {
        // Race condition: another worker or DB trigger inserted the row concurrently.
        return {
          kind: 'ambiguous_or_in_flight',
          notificationStatus: 'sending',
        };
      }

      return { kind: 'claimed', id: String(inserted.id), claimToken };
    },

    async completeNotification(id: string, claimToken: string, input: CompleteNotificationInput) {
      const { data, error } = await supabase.rpc('complete_whatsapp_notification', {
        p_id: id,
        p_claim_token: claimToken,
        p_status: input.status,
        p_outcome_certainty: input.outcomeCertainty,
        p_template_name: input.templateName ?? '',
        p_provider_message_id: input.providerMessageId ?? null,
        p_next_retry_at: input.nextRetryAt ?? null,
        p_skip_reason: input.skipReason ?? '',
        p_error_code: input.errorCode ?? '',
        p_error_summary: input.errorSummary ?? '',
      });
      if (error) return false;
      return Boolean(data);
    },

    createAdapter(currentEnv: Record<string, string | undefined>) {
      return createMetaCloudAdapter(getMetaAdapterConfigFromEnv(currentEnv));
    },
  };
}

export function createStaffSendHandler(
  depsFactory: StaffSendDepsFactory = createSupabaseStaffSendDeps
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

    let authResult: { ok: true; staff: StaffIdentity } | { ok: false; status: 401 | 403 };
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
    if (!body) {
      return res.status(400).json({
        error: { code: 'invalid_json', message: 'Invalid request body.' },
      });
    }

    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    if (!UUID_RE.test(orderId)) {
      return res.status(400).json({
        error: { code: 'invalid_order_id', message: 'Valid order ID is required.' },
      });
    }

    let requestedEvent: WhatsAppEventType | undefined;
    if (body.eventType !== undefined && body.eventType !== null && body.eventType !== '') {
      if (typeof body.eventType !== 'string' || !VALID_EVENTS.has(body.eventType as WhatsAppEventType)) {
        return res.status(400).json({
          error: { code: 'invalid_event_type', message: 'Invalid order status event.' },
        });
      }
      requestedEvent = body.eventType as WhatsAppEventType;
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

    const { staff } = authResult;
    const order = await deps.getOrderSnapshot(orderId, staff.storeId);
    if (!order) {
      return res.status(404).json({
        error: { code: 'order_not_found', message: 'Order not found.' },
      });
    }

    // Separate transactional opt-in strictly enforced — never checks marketing_consent.
    if (order.whatsapp_updates_opt_in !== true) {
      return res.status(409).json({
        error: {
          code: 'no_transactional_consent',
          message: 'Customer did not opt in to WhatsApp order status updates.',
        },
      });
    }

    const e164Mobile = toE164IndianMobile(order.mobile);
    const mobileHash = hashCanonicalMobile(order.mobile);
    if (!e164Mobile || !mobileHash) {
      return res.status(400).json({
        error: {
          code: 'invalid_mobile',
          message: 'Order does not have a valid 10-digit Indian mobile number.',
        },
      });
    }

    const isOptedOut = await deps.isOptedOut(staff.storeId, mobileHash);
    if (isOptedOut) {
      return res.status(409).json({
        error: {
          code: 'opted_out',
          message: 'Customer opted out of WhatsApp updates (STOP).',
        },
      });
    }

    const settings = await deps.getStoreSettings(staff.storeId);
    const cap = Number(settings?.whatsapp_daily_cap) || 0;
    if (cap > 0) {
      const sentToday = await deps.getSentTodayCount(staff.storeId, new Date());
      if (sentToday >= cap) {
        return res.status(429).json({
          error: {
            code: 'daily_cap_reached',
            message: 'Daily WhatsApp send cap has been reached.',
          },
        });
      }
    }

    const targetEvent: WhatsAppEventType = requestedEvent ?? order.status;
    const claim = await deps.prepareAndClaimNotification({
      storeId: staff.storeId,
      orderId: order.id,
      eventType: targetEvent,
      mobileHash,
      mobileLast4: maskMobileLast4(order.mobile),
    });

    if (claim.kind === 'already_sent') {
      return res.status(200).json({
        status: 'already_sent',
        eventType: targetEvent,
        notificationStatus: claim.notificationStatus,
        providerMessageId: claim.providerMessageId,
      });
    }

    if (claim.kind === 'ambiguous_or_in_flight') {
      return res.status(409).json({
        error: {
          code: 'ambiguous_or_in_flight',
          message:
            claim.notificationStatus === 'ambiguous'
              ? 'Previous send outcome is uncertain. Check WhatsApp before retrying.'
              : 'A WhatsApp message for this status is already sending.',
        },
      });
    }

    if (claim.kind === 'error') {
      return res.status(503).json({
        error: { code: 'claim_failed', message: claim.errorSummary },
      });
    }

    const adapter = deps.createAdapter(process.env);
    const dispatchMode = parseDispatchMode(process.env.WHATSAPP_DISPATCH_MODE);
    let templateLabel: string;
    let result: ProviderSendResult;

    if (dispatchMode === 'text_24h') {
      templateLabel = 'text_24h';
      const text = buildOrderStatusText(targetEvent, order);
      result = adapter.sendText
        ? await adapter.sendText(e164Mobile, text)
        : {
            kind: 'permanent_failure',
            errorCode: 'TEXT_NOT_SUPPORTED',
            errorSummary: 'Configured WhatsApp adapter does not support 24h free-form text.',
          };
    } else {
      const template = buildOrderStatusTemplate(targetEvent, order, {
        languageCode: (process.env.WHATSAPP_TEMPLATE_LANGUAGE || 'en').trim() || 'en',
        templateNames: getTemplateNamesFromEnv(process.env),
        includeOrderUrlButton: process.env.WHATSAPP_INCLUDE_ORDER_URL_BUTTON === 'true',
      });
      templateLabel = template.name;
      result = await adapter.sendTemplate(e164Mobile, template);
    }

    if (result.kind === 'sent') {
      await deps.completeNotification(claim.id, claim.claimToken, {
        status: 'sent',
        outcomeCertainty: 'definite',
        templateName: templateLabel,
        providerMessageId: result.providerMessageId,
      });
      return res.status(200).json({
        status: 'sent',
        eventType: targetEvent,
        templateName: templateLabel,
        notificationStatus: 'sent',
        providerMessageId: result.providerMessageId,
      });
    }

    if (result.kind === 'ambiguous_outcome') {
      await deps.completeNotification(claim.id, claim.claimToken, {
        status: 'ambiguous',
        outcomeCertainty: 'ambiguous',
        templateName: templateLabel,
        nextRetryAt: null,
        errorCode: result.errorCode,
        errorSummary: result.errorSummary,
      });
      return res.status(200).json({
        status: 'ambiguous',
        eventType: targetEvent,
        templateName: templateLabel,
        notificationStatus: 'ambiguous',
        errorCode: result.errorCode,
        errorSummary: result.errorSummary,
      });
    }

    await deps.completeNotification(claim.id, claim.claimToken, {
      status: 'failed',
      outcomeCertainty: 'definite',
      templateName: templateLabel,
      nextRetryAt: null,
      errorCode: result.errorCode,
      errorSummary: result.errorSummary,
    });
    return res.status(502).json({
      error: {
        code: result.errorCode,
        message: result.errorSummary,
      },
      eventType: targetEvent,
      templateName: templateLabel,
      notificationStatus: 'failed',
    });
  };
}

export default createStaffSendHandler();
