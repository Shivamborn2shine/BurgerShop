/**
 * Pure server-side helpers for transactional WhatsApp order-status notifications.
 * Uses Node built-in `node:crypto` only; zero third-party dependencies.
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type {
  MetaTemplateComponent,
  MetaTemplatePayload,
  OrderNotificationSnapshot,
  ParsedMetaWebhook,
  ParsedWebhookInboundWindow,
  ParsedWebhookOptOut,
  ParsedWebhookStatus,
  PreDispatchEligibility,
  StoreWhatsAppSettings,
  WhatsAppDispatchMode,
  WhatsAppEventToggles,
  WhatsAppEventType,
} from './whatsappTypes.js';

export const DEFAULT_WHATSAPP_EVENTS: WhatsAppEventToggles = {
  received: false,
  preparing: false,
  ready: false,
  completed: false,
  cancelled: false,
};

export const DEFAULT_TEMPLATE_NAMES: Record<WhatsAppEventType, string> = {
  received: 'hh_order_received',
  preparing: 'hh_order_preparing',
  ready: 'hh_order_ready',
  completed: 'hh_order_completed',
  cancelled: 'hh_order_cancelled',
};

const RETRY_DELAYS_MS = [30_000, 120_000, 600_000];
const OPT_OUT_COMMANDS = new Set([
  'stop',
  'unsubscribe',
  'opt out',
  'optout',
  'cancel updates',
]);

export function normalizeIndianMobile(raw: string): string {
  let digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : '';
}

export function toE164IndianMobile(raw: string): string {
  const local = normalizeIndianMobile(raw);
  return local ? `91${local}` : '';
}

export function hashCanonicalMobile(raw: string): string {
  const e164 = toE164IndianMobile(raw);
  if (!e164) return '';
  return createHash('sha256').update(e164, 'utf8').digest('hex');
}

export function maskMobileLast4(raw: string): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  return digits.length >= 4 ? digits.slice(-4) : '';
}

export function sanitizeTemplateParam(value: string, maxLen = 80): string {
  const cleaned = String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  return cleaned.slice(0, Math.max(0, maxLen - 1)).trim() + '…';
}

export function sanitizeErrorSummary(value: string, maxLen = 240): string {
  // Strip potential phone-like digit sequences and collapse whitespace before storing.
  return String(value ?? '')
    .replace(/\b(?:\+?91[\s-]?)?[6-9]\d{9}\b/g, '[redacted-number]')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function formatToken(tokenNo: number): string {
  const n = Math.max(1, Math.floor(Number(tokenNo) || 0));
  return `HH-${String(n).padStart(3, '0')}`;
}

export function formatRupees(paise: number): string {
  const safePaise = Math.max(0, Math.round(Number(paise) || 0));
  const rupees = safePaise / 100;
  return Number.isInteger(rupees) ? `Rs ${rupees}` : `Rs ${rupees.toFixed(2)}`;
}

export function normalizeEventToggles(
  raw: Partial<WhatsAppEventToggles> | null | undefined
): WhatsAppEventToggles {
  return {
    received: raw?.received === true,
    preparing: raw?.preparing === true,
    ready: raw?.ready === true,
    completed: raw?.completed === true,
    cancelled: raw?.cancelled === true,
  };
}

export function parseDispatchMode(raw: string | undefined): WhatsAppDispatchMode {
  return String(raw ?? '').trim() === 'text_24h' ? 'text_24h' : 'template';
}

export function getTemplateNamesFromEnv(
  env: Record<string, string | undefined> = process.env
): Record<WhatsAppEventType, string> {
  return {
    received: (env.WHATSAPP_TEMPLATE_RECEIVED || DEFAULT_TEMPLATE_NAMES.received).trim(),
    preparing: (env.WHATSAPP_TEMPLATE_PREPARING || DEFAULT_TEMPLATE_NAMES.preparing).trim(),
    ready: (env.WHATSAPP_TEMPLATE_READY || DEFAULT_TEMPLATE_NAMES.ready).trim(),
    completed: (env.WHATSAPP_TEMPLATE_COMPLETED || DEFAULT_TEMPLATE_NAMES.completed).trim(),
    cancelled: (env.WHATSAPP_TEMPLATE_CANCELLED || DEFAULT_TEMPLATE_NAMES.cancelled).trim(),
  };
}

/**
 * Strictly factual transactional templates only (no promos, coupons, or review incentives).
 */
export function buildOrderStatusTemplate(
  eventType: WhatsAppEventType,
  order: OrderNotificationSnapshot,
  options: {
    languageCode?: string;
    templateNames?: Partial<Record<WhatsAppEventType, string>>;
    includeOrderUrlButton?: boolean;
  } = {}
): MetaTemplatePayload {
  const languageCode = (options.languageCode || 'en').trim() || 'en';
  const name =
    options.templateNames?.[eventType]?.trim() || DEFAULT_TEMPLATE_NAMES[eventType];

  // Built-in Meta `hello_world` template declares 0 parameters — omit `components` completely.
  if (name === 'hello_world') {
    return {
      name: 'hello_world',
      language: { code: languageCode },
    };
  }

  const token = formatToken(order.token_no);
  const serviceLabel =
    order.order_type === 'dine_in'
      ? order.table_no
        ? `Dine-in ${sanitizeTemplateParam(order.table_no, 16)}`
        : 'Dine-in'
      : 'Takeaway';
  const amount = formatRupees(order.total_paise);
  const cancelReason = sanitizeTemplateParam(
    order.cancel_reason || 'Cancelled at counter',
    80
  );

  let bodyParams: string[];
  switch (eventType) {
    case 'received':
      bodyParams = [token, serviceLabel, amount];
      break;
    case 'preparing':
      bodyParams = [token, serviceLabel];
      break;
    case 'ready':
      bodyParams = [token, amount];
      break;
    case 'completed':
      bodyParams = [token, amount];
      break;
    case 'cancelled':
      bodyParams = [token, cancelReason];
      break;
  }

  const components: MetaTemplateComponent[] = [
    {
      type: 'body',
      parameters: bodyParams.map((text) => ({
        type: 'text',
        text: sanitizeTemplateParam(text, 80) || '-',
      })),
    },
  ];

  // Dynamic URL button suffix carries only the unguessable order UUID (opt-in if Meta template defines it).
  if (
    options.includeOrderUrlButton &&
    (eventType === 'received' || eventType === 'preparing')
  ) {
    components.push({
      type: 'button',
      sub_type: 'url',
      index: '0',
      parameters: [{ type: 'text', text: sanitizeTemplateParam(order.id, 64) }],
    });
  }

  return {
    name,
    language: { code: languageCode },
    components,
  };
}

/**
 * Strictly factual transactional text for opt-in 24h-window staging tests (`WHATSAPP_DISPATCH_MODE=text_24h`).
 * Minimal PII: token, service label, amount, or cancel reason only — never raw phone, name, or notes.
 */
export function buildOrderStatusText(
  eventType: WhatsAppEventType,
  order: OrderNotificationSnapshot
): string {
  const token = formatToken(order.token_no);
  const serviceLabel =
    order.order_type === 'dine_in'
      ? order.table_no
        ? `Dine-in ${sanitizeTemplateParam(order.table_no, 16)}`
        : 'Dine-in'
      : 'Takeaway';
  const amount = formatRupees(order.total_paise);
  const cancelReason = sanitizeTemplateParam(
    order.cancel_reason || 'Cancelled at counter',
    80
  );

  switch (eventType) {
    case 'received':
      return `Your order ${token} at The Hunger Hub is received (${serviceLabel}). Total: ${amount}. Please wait for counter confirmation.`;
    case 'preparing':
      return `Your order ${token} is now being prepared at The Hunger Hub (${serviceLabel}).`;
    case 'ready':
      return `Your order ${token} is ready at The Hunger Hub counter. Payable at counter: ${amount}.`;
    case 'completed':
      return `Your order ${token} at The Hunger Hub is completed. Total: ${amount}.`;
    case 'cancelled':
      return `Your order ${token} at The Hunger Hub was cancelled (${cancelReason}). Please check with the counter if you need help.`;
  }
}

export function isStaleEventForStatus(
  eventType: WhatsAppEventType,
  currentStatus: WhatsAppEventType
): boolean {
  return eventType !== currentStatus;
}

export function evaluatePreDispatchEligibility(params: {
  envAutoEnabled: boolean;
  settings: StoreWhatsAppSettings | null;
  order: OrderNotificationSnapshot | null;
  eventType: WhatsAppEventType;
  isOptedOut: boolean;
  sentTodayCount: number;
}): PreDispatchEligibility {
  if (!params.envAutoEnabled) {
    return { eligible: false, skipReason: 'env_disabled' };
  }

  if (!params.settings || params.settings.whatsapp_auto_enabled !== true) {
    return { eligible: false, skipReason: 'store_disabled' };
  }

  const toggles = normalizeEventToggles(params.settings.whatsapp_events);
  if (!toggles[params.eventType]) {
    return { eligible: false, skipReason: 'event_disabled' };
  }

  if (!params.order) {
    return { eligible: false, skipReason: 'order_not_found' };
  }

  // Separate transactional consent strictly enforced — never checks marketing_consent.
  if (params.order.whatsapp_updates_opt_in !== true) {
    return { eligible: false, skipReason: 'no_transactional_consent' };
  }

  const e164Mobile = toE164IndianMobile(params.order.mobile);
  if (!e164Mobile) {
    return { eligible: false, skipReason: 'invalid_mobile' };
  }

  if (params.isOptedOut) {
    return { eligible: false, skipReason: 'opted_out' };
  }

  if (isStaleEventForStatus(params.eventType, params.order.status)) {
    return { eligible: false, skipReason: 'stale_status' };
  }

  const cap = Number(params.settings.whatsapp_daily_cap) || 0;
  if (cap > 0 && params.sentTodayCount >= cap) {
    return { eligible: false, skipReason: 'daily_cap_reached' };
  }

  return {
    eligible: true,
    e164Mobile,
    mobileHash: createHash('sha256').update(e164Mobile, 'utf8').digest('hex'),
  };
}

export function computeRetryDelayMs(attempts: number): number {
  const idx = Math.max(0, Math.min(RETRY_DELAYS_MS.length - 1, Math.floor(attempts) - 1));
  return RETRY_DELAYS_MS[idx];
}

export function istDayStartIso(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return new Date(`${year}-${month}-${day}T00:00:00+05:30`).toISOString();
}

export function verifyTimingSafeSecret(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = createHash('sha256').update(provided, 'utf8').digest();
  const b = createHash('sha256').update(expected, 'utf8').digest();
  return timingSafeEqual(a, b);
}

export function verifyMetaWebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string,
  appSecret: string
): boolean {
  if (!appSecret || !signatureHeader) return false;
  const trimmed = signatureHeader.trim();
  if (!trimmed.startsWith('sha256=')) return false;
  const providedHex = trimmed.slice('sha256='.length).trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(providedHex)) return false;

  const expectedHex = createHmac('sha256', appSecret)
    .update(rawBody)
    .digest('hex')
    .toLowerCase();

  const a = Buffer.from(providedHex, 'hex');
  const b = Buffer.from(expectedHex, 'hex');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function isOptOutCommand(text: string): boolean {
  const normalized = String(text ?? '')
    .trim()
    .toLowerCase()
    .replace(/[.!?,;:]+$/g, '')
    .replace(/\s{2,}/g, ' ');
  return OPT_OUT_COMMANDS.has(normalized);
}

export function parsePhoneNumberStoreMap(
  raw: string | undefined
): { ok: true; map: Map<string, number> } | { ok: false; error: string } {
  const map = new Map<string, number>();
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) {
    return { ok: true, map };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: 'WHATSAPP_PHONE_NUMBER_STORE_MAP is not valid JSON.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'WHATSAPP_PHONE_NUMBER_STORE_MAP must be a JSON object.' };
  }

  for (const [phoneId, storeIdVal] of Object.entries(parsed as Record<string, unknown>)) {
    const cleanPhoneId = phoneId.trim();
    const storeId = Number(storeIdVal);
    if (!cleanPhoneId || !Number.isInteger(storeId) || storeId <= 0) {
      return {
        ok: false,
        error: 'Each entry in WHATSAPP_PHONE_NUMBER_STORE_MAP must map a non-empty phone_number_id to a positive integer store_id.',
      };
    }
    map.set(cleanPhoneId, storeId);
  }

  return { ok: true, map };
}

export function parseMetaWebhookPayload(payload: unknown): ParsedMetaWebhook {
  const statuses: ParsedWebhookStatus[] = [];
  const optOuts: ParsedWebhookOptOut[] = [];
  const inboundWindows: ParsedWebhookInboundWindow[] = [];
  const seenOptOuts = new Set<string>();
  const seenInbound = new Set<string>();

  if (!payload || typeof payload !== 'object') {
    return { statuses, optOuts, inboundWindows };
  }

  const root = payload as { entry?: unknown };
  if (!Array.isArray(root.entry)) {
    return { statuses, optOuts, inboundWindows };
  }

  for (const entry of root.entry) {
    if (!entry || typeof entry !== 'object') continue;
    const changes = (entry as { changes?: unknown }).changes;
    if (!Array.isArray(changes)) continue;

    for (const change of changes) {
      if (!change || typeof change !== 'object') continue;
      const value = (change as { value?: unknown }).value;
      if (!value || typeof value !== 'object') continue;
      const val = value as {
        metadata?: { phone_number_id?: unknown };
        statuses?: unknown;
        messages?: unknown;
      };
      const phoneNumberId =
        typeof val.metadata?.phone_number_id === 'string'
          ? val.metadata.phone_number_id.trim()
          : '';

      if (Array.isArray(val.statuses)) {
        for (const st of val.statuses) {
          if (!st || typeof st !== 'object') continue;
          const s = st as {
            id?: unknown;
            status?: unknown;
            errors?: unknown;
          };
          const id = typeof s.id === 'string' ? s.id.trim() : '';
          const status = s.status;
          if (
            !id ||
            (status !== 'sent' &&
              status !== 'delivered' &&
              status !== 'read' &&
              status !== 'failed')
          ) {
            continue;
          }

          let errorCode = '';
          let errorSummary = '';
          if (status === 'failed' && Array.isArray(s.errors) && s.errors[0] && typeof s.errors[0] === 'object') {
            const firstErr = s.errors[0] as { code?: unknown; title?: unknown; message?: unknown };
            errorCode =
              firstErr.code !== undefined && firstErr.code !== null
                ? String(firstErr.code).slice(0, 64)
                : '';
            const rawMsg =
              typeof firstErr.title === 'string'
                ? firstErr.title
                : typeof firstErr.message === 'string'
                  ? firstErr.message
                  : '';
            errorSummary = sanitizeErrorSummary(rawMsg);
          }

          statuses.push({
            phoneNumberId,
            providerMessageId: id,
            status,
            errorCode,
            errorSummary,
          });
        }
      }

      if (Array.isArray(val.messages)) {
        for (const msg of val.messages) {
          if (!msg || typeof msg !== 'object') continue;
          const m = msg as { from?: unknown; type?: unknown; text?: { body?: unknown } };
          const from = typeof m.from === 'string' ? m.from : '';
          const mobileHash = hashCanonicalMobile(from);
          if (!mobileHash) continue;
          const body = m.type === 'text' && typeof m.text?.body === 'string' ? m.text.body : '';
          const dedupeKey = `${phoneNumberId}:${mobileHash}`;
          if (m.type === 'text' && isOptOutCommand(body)) {
            if (!seenOptOuts.has(dedupeKey)) {
              seenOptOuts.add(dedupeKey);
              optOuts.push({
                phoneNumberId,
                mobileHash,
                mobileLast4: maskMobileLast4(from),
                source: 'whatsapp_stop',
              });
            }
            // STOP messages must NOT open a 24h messaging window.
            continue;
          }
          if (!seenInbound.has(dedupeKey)) {
            seenInbound.add(dedupeKey);
            inboundWindows.push({
              phoneNumberId,
              mobileHash,
              mobileLast4: maskMobileLast4(from),
            });
          }
        }
      }
    }
  }

  return { statuses, optOuts, inboundWindows };
}
