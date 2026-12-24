import { createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildOrderStatusTemplate,
  buildOrderStatusText,
  DEFAULT_WHATSAPP_EVENTS,
  evaluatePreDispatchEligibility,
  hashCanonicalMobile,
  isOptOutCommand,
  istDayStartIso,
  maskMobileLast4,
  normalizeIndianMobile,
  parseDispatchMode,
  parseMetaWebhookPayload,
  parsePhoneNumberStoreMap,
  sanitizeTemplateParam,
  toE164IndianMobile,
  verifyMetaWebhookSignature,
  verifyTimingSafeSecret,
} from '../api/_lib/whatsappCore.js';
import {
  createMetaCloudAdapter,
  getMetaAdapterConfigFromEnv,
  isValidGraphApiVersion,
} from '../api/_lib/metaCloudAdapter.js';
import { runWhatsAppDispatch } from '../api/_lib/whatsappDispatcher.js';
import dispatchHandler from '../api/whatsapp/dispatch.js';
import webhookHandler, {
  createWebhookHandler,
  processMetaWebhookEvents,
} from '../api/whatsapp/webhook.js';
import { createStaffSendHandler, type StaffSendDeps } from '../api/whatsapp/send.js';
import { createCustomSendHandler, type CustomSendDeps } from '../api/whatsapp/custom-send.js';
import type {
  CompleteNotificationInput,
  OrderNotificationSnapshot,
  OutboxNotificationRow,
  ParsedWebhookOptOut,
  ParsedWebhookStatus,
  StoreWhatsAppSettings,
  WhatsAppDispatchStore,
  WhatsAppEventType,
  WhatsAppProviderAdapter,
} from '../api/_lib/whatsappTypes.js';

const TEST_GRAPH_VERSION = 'v99.0'; // synthetic test version — not an assumed live Meta version

function makeOrder(overrides: Partial<OrderNotificationSnapshot> = {}): OrderNotificationSnapshot {
  return {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    store_id: 1,
    token_no: 7,
    status: 'ready',
    customer_name: 'Asha',
    mobile: '9876543210',
    order_type: 'dine_in',
    table_no: 'T-02',
    total_paise: 15000,
    cancel_reason: '',
    whatsapp_updates_opt_in: true,
    ...overrides,
  };
}

function makeSettings(overrides: Partial<StoreWhatsAppSettings> = {}): StoreWhatsAppSettings {
  return {
    id: 1,
    whatsapp_auto_enabled: true,
    whatsapp_events: {
      ...DEFAULT_WHATSAPP_EVENTS,
      ready: true,
      cancelled: true,
    },
    whatsapp_daily_cap: 0,
    ...overrides,
  };
}

class InMemoryDispatchStore implements WhatsAppDispatchStore {
  rows: OutboxNotificationRow[] = [];
  settings = new Map<number, StoreWhatsAppSettings>();
  orders = new Map<string, OrderNotificationSnapshot>();
  optOuts = new Set<string>();
  private dedupe = new Set<string>();

  enqueue(orderId: string, eventType: WhatsAppEventType, mobile: string, storeId = 1): boolean {
    const key = `${orderId}:${eventType}`;
    if (this.dedupe.has(key)) return false;
    this.dedupe.add(key);
    const nowIso = new Date().toISOString();
    this.rows.push({
      id: randomUUID(),
      store_id: storeId,
      order_id: orderId,
      event_type: eventType,
      mobile_hash: hashCanonicalMobile(mobile),
      mobile_last4: maskMobileLast4(mobile),
      status: 'pending',
      outcome_certainty: 'definite',
      provider: 'meta_cloud',
      template_name: '',
      provider_message_id: null,
      claim_token: '',
      claimed_at: null,
      attempts: 0,
      max_attempts: 3,
      next_retry_at: null,
      skip_reason: '',
      error_code: '',
      error_summary: '',
      created_at: nowIso,
      sent_at: null,
      delivered_at: null,
      read_at: null,
      updated_at: nowIso,
    });
    return true;
  }

  async claimBatch(limit: number, storeId?: number): Promise<OutboxNotificationRow[]> {
    const nowMs = Date.now();
    const claimed: OutboxNotificationRow[] = [];
    for (const row of this.rows) {
      if (claimed.length >= limit) break;
      if (storeId !== undefined && row.store_id !== storeId) continue;
      // Mirrors fixed SQL: next_retry_at must be NON-NULL and <= now() to re-claim failed rows.
      const eligiblePending = row.status === 'pending';
      const eligibleRetry =
        row.status === 'failed' &&
        row.outcome_certainty === 'definite' &&
        row.attempts < row.max_attempts &&
        row.next_retry_at !== null &&
        new Date(row.next_retry_at).getTime() <= nowMs;
      if (!eligiblePending && !eligibleRetry) continue;

      row.status = 'sending';
      row.claim_token = randomUUID();
      row.claimed_at = new Date(nowMs).toISOString();
      row.attempts += 1;
      claimed.push({ ...row });
    }
    return claimed;
  }

  async getStoreSettings(storeId: number): Promise<StoreWhatsAppSettings | null> {
    return this.settings.get(storeId) ?? null;
  }

  async getOrderSnapshot(orderId: string, storeId: number): Promise<OrderNotificationSnapshot | null> {
    const o = this.orders.get(orderId);
    return o && o.store_id === storeId ? o : null;
  }

  async isOptedOut(storeId: number, mobileHash: string): Promise<boolean> {
    return this.optOuts.has(`${storeId}:${mobileHash}`);
  }

  async getSentTodayCount(storeId: number, now: Date): Promise<number> {
    const dayStartMs = new Date(istDayStartIso(now)).getTime();
    return this.rows.filter(
      (r) =>
        r.store_id === storeId &&
        (r.status === 'sending' ||
          r.status === 'sent' ||
          r.status === 'delivered' ||
          r.status === 'read' ||
          r.status === 'ambiguous') &&
        r.claimed_at !== null &&
        new Date(r.claimed_at).getTime() >= dayStartMs
    ).length;
  }

  async complete(
    id: string,
    claimToken: string,
    input: CompleteNotificationInput
  ): Promise<boolean> {
    const row = this.rows.find((r) => r.id === id && r.claim_token === claimToken && r.status === 'sending');
    if (!row) return false;
    row.status = input.status;
    row.outcome_certainty = input.outcomeCertainty;
    if (input.templateName) row.template_name = input.templateName;
    if (input.providerMessageId) row.provider_message_id = input.providerMessageId;
    row.next_retry_at =
      input.status === 'failed' && input.outcomeCertainty === 'definite'
        ? (input.nextRetryAt ?? null)
        : null;
    row.skip_reason = input.skipReason ?? '';
    row.error_code = input.errorCode ?? '';
    row.error_summary = input.errorSummary ?? '';
    if (input.status === 'sent' && !row.sent_at) {
      row.sent_at = new Date().toISOString();
    }
    return true;
  }
}

function makeMockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let jsonBody: unknown = undefined;
  let textBody: string | undefined = undefined;
  const res = {
    setHeader(k: string, v: string) {
      headers[k.toLowerCase()] = v;
    },
    status(n: number) {
      statusCode = n;
      return res;
    },
    json(b: unknown) {
      jsonBody = b;
    },
    send(b: string) {
      textBody = b;
    },
    end(b?: string) {
      if (b !== undefined) textBody = b;
    },
  };
  return {
    res,
    get statusCode() {
      return statusCode;
    },
    get jsonBody() {
      return jsonBody;
    },
    get textBody() {
      return textBody;
    },
    headers,
  };
}

describe('whatsappCore helpers', () => {
  it('normalizes Indian mobile numbers, produces E.164 and canonical SHA-256 hash', () => {
    expect(normalizeIndianMobile('+91 98765-43210')).toBe('9876543210');
    expect(normalizeIndianMobile('09876543210')).toBe('9876543210');
    expect(normalizeIndianMobile('5123456789')).toBe('');
    expect(normalizeIndianMobile('')).toBe('');

    expect(toE164IndianMobile('9876543210')).toBe('919876543210');
    expect(hashCanonicalMobile('9876543210')).toBe(hashCanonicalMobile('+91 98765 43210'));
    expect(hashCanonicalMobile('9876543210')).toHaveLength(64);
    expect(hashCanonicalMobile('invalid')).toBe('');
    expect(maskMobileLast4('+91 98765 43210')).toBe('3210');
  });

  it('sanitizes template parameters and keeps templates factual with minimal PII', () => {
    expect(sanitizeTemplateParam('Line1\nLine2\t   extra', 40)).toBe('Line1 Line2 extra');
    const tpl = buildOrderStatusTemplate(
      'ready',
      makeOrder({ customer_name: 'Secret Name', mobile: '9876543210', token_no: 12, total_paise: 18550 })
    );
    expect(tpl.name).toBe('hh_order_ready');
    const serialized = JSON.stringify(tpl);
    expect(serialized).toContain('HH-012');
    expect(serialized).toContain('Rs 185.50');
    expect(serialized).not.toContain('9876543210');
    expect(serialized).not.toContain('Secret Name');

    // Built-in Meta `hello_world` template sends 0 parameters (omits components completely).
    const helloTpl = buildOrderStatusTemplate('ready', makeOrder(), {
      languageCode: 'en_US',
      templateNames: { ready: 'hello_world' },
      includeOrderUrlButton: true,
    });
    expect(helloTpl).toEqual({
      name: 'hello_world',
      language: { code: 'en_US' },
    });
    expect('components' in helloTpl).toBe(false);

    // Dispatch mode defaults safely to 'template' and accepts only exact 'text_24h'.
    expect(parseDispatchMode(undefined)).toBe('template');
    expect(parseDispatchMode('')).toBe('template');
    expect(parseDispatchMode('text')).toBe('template');
    expect(parseDispatchMode('text_24h')).toBe('text_24h');

    // Factual 24h-window order status text omits raw phone numbers, names, and promo wording.
    const sampleOrder = makeOrder({
      token_no: 7,
      order_type: 'dine_in',
      table_no: 'T-02',
      total_paise: 15000,
      cancel_reason: 'Item sold out',
      customer_name: 'Private Guest',
      mobile: '9876543210',
    });
    for (const evt of ['received', 'preparing', 'ready', 'completed', 'cancelled'] as const) {
      const msg = buildOrderStatusText(evt, sampleOrder);
      expect(msg).toContain('HH-007');
      expect(msg).not.toContain('9876543210');
      expect(msg).not.toContain('Private Guest');
    }
    expect(buildOrderStatusText('ready', sampleOrder)).toBe(
      'Your order HH-007 is ready at The Hunger Hub counter. Payable at counter: Rs 150.'
    );
  });

  it('enforces every pre-dispatch eligibility gate including exact milestone match', () => {
    expect(
      evaluatePreDispatchEligibility({
        envAutoEnabled: false,
        settings: makeSettings(),
        order: makeOrder(),
        eventType: 'ready',
        isOptedOut: false,
        sentTodayCount: 0,
      })
    ).toEqual({ eligible: false, skipReason: 'env_disabled' });

    expect(
      evaluatePreDispatchEligibility({
        envAutoEnabled: true,
        settings: makeSettings({ whatsapp_auto_enabled: false }),
        order: makeOrder(),
        eventType: 'ready',
        isOptedOut: false,
        sentTodayCount: 0,
      })
    ).toEqual({ eligible: false, skipReason: 'store_disabled' });

    expect(
      evaluatePreDispatchEligibility({
        envAutoEnabled: true,
        settings: makeSettings({ whatsapp_events: { ...DEFAULT_WHATSAPP_EVENTS, ready: false } }),
        order: makeOrder(),
        eventType: 'ready',
        isOptedOut: false,
        sentTodayCount: 0,
      })
    ).toEqual({ eligible: false, skipReason: 'event_disabled' });

    expect(
      evaluatePreDispatchEligibility({
        envAutoEnabled: true,
        settings: makeSettings(),
        order: makeOrder({ whatsapp_updates_opt_in: false }),
        eventType: 'ready',
        isOptedOut: false,
        sentTodayCount: 0,
      })
    ).toEqual({ eligible: false, skipReason: 'no_transactional_consent' });

    expect(
      evaluatePreDispatchEligibility({
        envAutoEnabled: true,
        settings: makeSettings(),
        order: makeOrder({ mobile: '' }),
        eventType: 'ready',
        isOptedOut: false,
        sentTodayCount: 0,
      })
    ).toEqual({ eligible: false, skipReason: 'invalid_mobile' });

    expect(
      evaluatePreDispatchEligibility({
        envAutoEnabled: true,
        settings: makeSettings(),
        order: makeOrder(),
        eventType: 'ready',
        isOptedOut: true,
        sentTodayCount: 0,
      })
    ).toEqual({ eligible: false, skipReason: 'opted_out' });

    // Stale milestone skipping across all transitions
    expect(
      evaluatePreDispatchEligibility({
        envAutoEnabled: true,
        settings: makeSettings({ whatsapp_events: { ...DEFAULT_WHATSAPP_EVENTS, received: true } }),
        order: makeOrder({ status: 'preparing' }),
        eventType: 'received',
        isOptedOut: false,
        sentTodayCount: 0,
      })
    ).toEqual({ eligible: false, skipReason: 'stale_status' });

    expect(
      evaluatePreDispatchEligibility({
        envAutoEnabled: true,
        settings: makeSettings({ whatsapp_events: { ...DEFAULT_WHATSAPP_EVENTS, preparing: true } }),
        order: makeOrder({ status: 'ready' }),
        eventType: 'preparing',
        isOptedOut: false,
        sentTodayCount: 0,
      })
    ).toEqual({ eligible: false, skipReason: 'stale_status' });

    expect(
      evaluatePreDispatchEligibility({
        envAutoEnabled: true,
        settings: makeSettings({ whatsapp_events: { ...DEFAULT_WHATSAPP_EVENTS, ready: true } }),
        order: makeOrder({ status: 'completed' }),
        eventType: 'ready',
        isOptedOut: false,
        sentTodayCount: 0,
      })
    ).toEqual({ eligible: false, skipReason: 'stale_status' });

    expect(
      evaluatePreDispatchEligibility({
        envAutoEnabled: true,
        settings: makeSettings({ whatsapp_daily_cap: 5 }),
        order: makeOrder(),
        eventType: 'ready',
        isOptedOut: false,
        sentTodayCount: 5,
      })
    ).toEqual({ eligible: false, skipReason: 'daily_cap_reached' });

    const ok = evaluatePreDispatchEligibility({
      envAutoEnabled: true,
      settings: makeSettings(),
      order: makeOrder(),
      eventType: 'ready',
      isOptedOut: false,
      sentTodayCount: 0,
    });
    expect(ok.eligible).toBe(true);
    if (ok.eligible) expect(ok.e164Mobile).toBe('919876543210');
  });

  it('validates WHATSAPP_PHONE_NUMBER_STORE_MAP strictly', () => {
    expect(parsePhoneNumberStoreMap(undefined)).toEqual({ ok: true, map: new Map() });
    expect(parsePhoneNumberStoreMap('  ')).toEqual({ ok: true, map: new Map() });

    const valid = parsePhoneNumberStoreMap('{"pn_1":1,"pn_2":2}');
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.map.get('pn_1')).toBe(1);
      expect(valid.map.get('pn_2')).toBe(2);
    }

    expect(parsePhoneNumberStoreMap('not-json').ok).toBe(false);
    expect(parsePhoneNumberStoreMap('["pn_1"]').ok).toBe(false);
    expect(parsePhoneNumberStoreMap('{"pn_1":0}').ok).toBe(false);
    expect(parsePhoneNumberStoreMap('{"pn_1":1.5}').ok).toBe(false);
    expect(parsePhoneNumberStoreMap('{"":1}').ok).toBe(false);
  });

  it('verifies timing-safe secrets, Meta HMAC signatures, and phone_number_id-tagged webhook parsing', () => {
    expect(verifyTimingSafeSecret('abc', 'abc')).toBe(true);
    expect(verifyTimingSafeSecret('abc', 'abd')).toBe(false);
    expect(verifyTimingSafeSecret('', 'abc')).toBe(false);

    const raw = Buffer.from(JSON.stringify({ hello: 'world' }), 'utf8');
    const secret = 'test-app-secret';
    const sig = 'sha256=' + createHmac('sha256', secret).update(raw).digest('hex');
    expect(verifyMetaWebhookSignature(raw, sig, secret)).toBe(true);
    expect(verifyMetaWebhookSignature(Buffer.from('{"hello":"tampered"}'), sig, secret)).toBe(false);
    expect(verifyMetaWebhookSignature(raw, 'sha256=bad', secret)).toBe(false);

    expect(isOptOutCommand('STOP')).toBe(true);
    expect(isOptOutCommand('  unsubscribe! ')).toBe(true);
    expect(isOptOutCommand('opt out')).toBe(true);
    expect(isOptOutCommand('where is my order')).toBe(false);

    const parsed = parseMetaWebhookPayload({
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: 'pn_store_1' },
                statuses: [
                  { id: 'wamid.1', status: 'delivered' },
                  {
                    id: 'wamid.2',
                    status: 'failed',
                    errors: [{ code: 131026, title: 'Message undeliverable for 9876543210' }],
                  },
                ],
                messages: [
                  { from: '919876543210', type: 'text', text: { body: 'STOP.' } },
                  { from: '919876543211', type: 'text', text: { body: 'Thanks!' } },
                ],
              },
            },
            {
              value: {
                metadata: { phone_number_id: 'pn_store_2' },
                messages: [
                  { from: '919876543210', type: 'text', text: { body: 'STOP' } },
                ],
              },
            },
          ],
        },
      ],
    });
    expect(parsed.statuses).toHaveLength(2);
    expect(parsed.statuses[0]).toEqual({
      phoneNumberId: 'pn_store_1',
      providerMessageId: 'wamid.1',
      status: 'delivered',
      errorCode: '',
      errorSummary: '',
    });
    expect(parsed.statuses[1].errorCode).toBe('131026');
    expect(parsed.statuses[1].errorSummary).not.toContain('9876543210');

    // Same mobile sending STOP to two different store phone_number_ids yields two distinct entries
    expect(parsed.optOuts).toHaveLength(2);
    expect(parsed.optOuts[0]).toEqual({
      phoneNumberId: 'pn_store_1',
      mobileHash: hashCanonicalMobile('9876543210'),
      mobileLast4: '3210',
      source: 'whatsapp_stop',
    });
    expect(parsed.optOuts[1].phoneNumberId).toBe('pn_store_2');
    // Non-STOP message opens 24h inbound window; STOP messages MUST NOT open a window.
    expect(parsed.inboundWindows).toEqual([
      {
        phoneNumberId: 'pn_store_1',
        mobileHash: hashCanonicalMobile('9876543211'),
        mobileLast4: '3211',
      },
    ]);
  });
});

describe('createMetaCloudAdapter outcome classification', () => {
  const tpl = buildOrderStatusTemplate('ready', makeOrder());

  it('validates Graph API version strictly and never assumes an unverified default version', () => {
    expect(isValidGraphApiVersion('v99.0')).toBe(true);
    expect(isValidGraphApiVersion('')).toBe(false);
    expect(isValidGraphApiVersion('21.0')).toBe(false);
    expect(isValidGraphApiVersion('v21')).toBe(false);
    expect(getMetaAdapterConfigFromEnv({}).apiVersion).toBe('');
  });

  it('fails closed when credentials or Graph API version are missing/invalid', async () => {
    const missingCreds = createMetaCloudAdapter({ phoneNumberId: '', accessToken: '', apiVersion: TEST_GRAPH_VERSION });
    expect((await missingCreds.sendTemplate('919876543210', tpl)).kind).toBe('permanent_failure');

    const missingVersion = createMetaCloudAdapter({ phoneNumberId: '123', accessToken: 'tok' });
    const missingVersionRes = await missingVersion.sendTemplate('919876543210', tpl);
    expect(missingVersionRes.kind).toBe('permanent_failure');
    if (missingVersionRes.kind === 'permanent_failure') {
      expect(missingVersionRes.errorCode).toBe('ADAPTER_NOT_CONFIGURED');
    }

    const badVersion = createMetaCloudAdapter({ phoneNumberId: '123', accessToken: 'tok', apiVersion: 'latest' });
    expect((await badVersion.sendTemplate('919876543210', tpl)).kind).toBe('permanent_failure');
  });

  it('returns sent on 200 with message id using configured Graph API version', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ messages: [{ id: 'wamid.OK' }] }), { status: 200 }));
    const adapter = createMetaCloudAdapter(
      { phoneNumberId: '123', accessToken: 'tok', apiVersion: TEST_GRAPH_VERSION },
      fetchMock as typeof fetch
    );
    const res = await adapter.sendTemplate('919876543210', tpl);
    expect(res).toEqual({ kind: 'sent', providerMessageId: 'wamid.OK' });
    expect(fetchMock).toHaveBeenCalledWith(
      `https://graph.facebook.com/${TEST_GRAPH_VERSION}/123/messages`,
      expect.anything()
    );
  });

  it('treats 200 missing message id as ambiguous_outcome', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const adapter = createMetaCloudAdapter(
      { phoneNumberId: '123', accessToken: 'tok', apiVersion: TEST_GRAPH_VERSION },
      fetchMock as typeof fetch
    );
    const res = await adapter.sendTemplate('919876543210', tpl);
    expect(res.kind).toBe('ambiguous_outcome');
  });

  it('classifies 429 as retryable_failure, 400 as permanent_failure, and 502/503/504 as ambiguous_outcome', async () => {
    const adapter429 = createMetaCloudAdapter(
      { phoneNumberId: '123', accessToken: 'tok', apiVersion: TEST_GRAPH_VERSION },
      vi.fn(async () => new Response(JSON.stringify({ error: { code: 130429, message: 'Rate hit' } }), { status: 429 })) as typeof fetch
    );
    expect((await adapter429.sendTemplate('919876543210', tpl)).kind).toBe('retryable_failure');

    const adapter400 = createMetaCloudAdapter(
      { phoneNumberId: '123', accessToken: 'tok', apiVersion: TEST_GRAPH_VERSION },
      vi.fn(async () => new Response(JSON.stringify({ error: { code: 132001, message: 'Template missing' } }), { status: 400 })) as typeof fetch
    );
    expect((await adapter400.sendTemplate('919876543210', tpl)).kind).toBe('permanent_failure');

    const adapter503 = createMetaCloudAdapter(
      { phoneNumberId: '123', accessToken: 'tok', apiVersion: TEST_GRAPH_VERSION },
      vi.fn(async () => new Response('service unavailable', { status: 503 })) as typeof fetch
    );
    expect((await adapter503.sendTemplate('919876543210', tpl)).kind).toBe('ambiguous_outcome');

    const adapter504 = createMetaCloudAdapter(
      { phoneNumberId: '123', accessToken: 'tok', apiVersion: TEST_GRAPH_VERSION },
      vi.fn(async () => new Response('gateway timeout', { status: 504 })) as typeof fetch
    );
    expect((await adapter504.sendTemplate('919876543210', tpl)).kind).toBe('ambiguous_outcome');
  });

  it('classifies ECONNREFUSED as retryable_failure and AbortError/ECONNRESET as ambiguous_outcome', async () => {
    const refusedErr = Object.assign(new Error('refused'), { code: 'ECONNREFUSED' });
    const adapterRefused = createMetaCloudAdapter(
      { phoneNumberId: '123', accessToken: 'tok', apiVersion: TEST_GRAPH_VERSION },
      vi.fn(async () => {
        throw refusedErr;
      }) as typeof fetch
    );
    expect((await adapterRefused.sendTemplate('919876543210', tpl)).kind).toBe('retryable_failure');

    const abortErr = Object.assign(new Error('aborted'), { name: 'AbortError' });
    const adapterTimeout = createMetaCloudAdapter(
      { phoneNumberId: '123', accessToken: 'tok', apiVersion: TEST_GRAPH_VERSION },
      vi.fn(async () => {
        throw abortErr;
      }) as typeof fetch
    );
    expect((await adapterTimeout.sendTemplate('919876543210', tpl)).kind).toBe('ambiguous_outcome');

    const resetErr = Object.assign(new Error('reset'), { code: 'ECONNRESET' });
    const adapterReset = createMetaCloudAdapter(
      { phoneNumberId: '123', accessToken: 'tok', apiVersion: TEST_GRAPH_VERSION },
      vi.fn(async () => {
        throw resetErr;
      }) as typeof fetch
    );
    expect((await adapterReset.sendTemplate('919876543210', tpl)).kind).toBe('ambiguous_outcome');
  });

  it('sendText validates config/body, sends exact type=text payload, and classifies errors conservatively', async () => {
    const unconfigured = createMetaCloudAdapter({ phoneNumberId: '123', accessToken: 'tok' });
    const uncfgRes = await unconfigured.sendText?.('919876543210', 'Hi');
    expect(uncfgRes?.kind).toBe('permanent_failure');

    const adapterEmpty = createMetaCloudAdapter({
      phoneNumberId: '123',
      accessToken: 'tok',
      apiVersion: TEST_GRAPH_VERSION,
    });
    const emptyRes = await adapterEmpty.sendText?.('919876543210', '   ');
    expect(emptyRes).toEqual({
      kind: 'permanent_failure',
      errorCode: 'INVALID_TEXT_BODY',
      errorSummary: 'Text message body must be 1–4096 characters.',
    });
    const tooLongRes = await adapterEmpty.sendText?.('919876543210', 'x'.repeat(4097));
    expect(tooLongRes?.kind).toBe('permanent_failure');

    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ messages: [{ id: 'wamid.TEXT_OK' }] }), { status: 200 })
    );
    const adapterOk = createMetaCloudAdapter(
      { phoneNumberId: '123', accessToken: 'tok', apiVersion: TEST_GRAPH_VERSION },
      fetchMock as typeof fetch
    );
    const sentRes = await adapterOk.sendText?.('919876543210', ' Your momos are ready! ');
    expect(sentRes).toEqual({ kind: 'sent', providerMessageId: 'wamid.TEXT_OK' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const sentBody = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(sentBody).toEqual({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: '919876543210',
      type: 'text',
      text: {
        preview_url: false,
        body: 'Your momos are ready!',
      },
    });

    const adapterWindowClosed = createMetaCloudAdapter(
      { phoneNumberId: '123', accessToken: 'tok', apiVersion: TEST_GRAPH_VERSION },
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ error: { code: 131047, message: 'Re-engagement message' } }),
            { status: 400 }
          )
      ) as typeof fetch
    );
    expect((await adapterWindowClosed.sendText?.('919876543210', 'Hello'))?.kind).toBe(
      'permanent_failure'
    );

    const adapter504 = createMetaCloudAdapter(
      { phoneNumberId: '123', accessToken: 'tok', apiVersion: TEST_GRAPH_VERSION },
      vi.fn(async () => new Response('gateway timeout', { status: 504 })) as typeof fetch
    );
    expect((await adapter504.sendText?.('919876543210', 'Hello'))?.kind).toBe('ambiguous_outcome');

    const abortErr = Object.assign(new Error('aborted'), { name: 'AbortError' });
    const adapterAbort = createMetaCloudAdapter(
      { phoneNumberId: '123', accessToken: 'tok', apiVersion: TEST_GRAPH_VERSION },
      vi.fn(async () => {
        throw abortErr;
      }) as typeof fetch
    );
    expect((await adapterAbort.sendText?.('919876543210', 'Hello'))?.kind).toBe('ambiguous_outcome');
  });
});

describe('runWhatsAppDispatch durable outbox behavior', () => {
  it('stays completely idle when env master switch is false', async () => {
    const store = new InMemoryDispatchStore();
    const order = makeOrder();
    store.settings.set(1, makeSettings());
    store.orders.set(order.id, order);
    store.enqueue(order.id, 'ready', order.mobile);

    const adapter: WhatsAppProviderAdapter = {
      providerName: 'mock',
      sendTemplate: vi.fn(async () => ({ kind: 'sent' as const, providerMessageId: 'wamid.1' })),
    };

    const summary = await runWhatsAppDispatch({ envAutoEnabled: false, store, adapter });
    expect(summary.status).toBe('disabled');
    expect(adapter.sendTemplate).not.toHaveBeenCalled();
    expect(store.rows[0].status).toBe('pending');
  });

  it('deduplicates (order_id, event_type) and prevents double sends across concurrent workers', async () => {
    const store = new InMemoryDispatchStore();
    const order = makeOrder();
    store.settings.set(1, makeSettings());
    store.orders.set(order.id, order);
    expect(store.enqueue(order.id, 'ready', order.mobile)).toBe(true);
    expect(store.enqueue(order.id, 'ready', order.mobile)).toBe(false);

    const sendTemplate = vi.fn(async () => ({ kind: 'sent' as const, providerMessageId: 'wamid.UNIQUE' }));
    const adapter: WhatsAppProviderAdapter = { providerName: 'mock', sendTemplate };

    const [a, b] = await Promise.all([
      runWhatsAppDispatch({ envAutoEnabled: true, store, adapter }),
      runWhatsAppDispatch({ envAutoEnabled: true, store, adapter }),
    ]);

    expect(a.sent + b.sent).toBe(1);
    expect(sendTemplate).toHaveBeenCalledTimes(1);
    expect(store.rows[0].status).toBe('sent');
    expect(store.rows[0].provider_message_id).toBe('wamid.UNIQUE');
  });

  it('retries definite retryable failures, never retries permanent failures, and never retries ambiguous outcomes', async () => {
    const store = new InMemoryDispatchStore();
    const order1 = makeOrder({ id: '11111111-1111-4111-8111-111111111111' });
    const order2 = makeOrder({ id: '22222222-2222-4222-8222-222222222222' });
    const order3 = makeOrder({ id: '33333333-3333-4333-8333-333333333333' });
    store.settings.set(1, makeSettings());
    store.orders.set(order1.id, order1);
    store.orders.set(order2.id, order2);
    store.orders.set(order3.id, order3);
    store.enqueue(order1.id, 'ready', order1.mobile);
    store.enqueue(order2.id, 'ready', order2.mobile);
    store.enqueue(order3.id, 'ready', order3.mobile);

    let call = 0;
    const adapter: WhatsAppProviderAdapter = {
      providerName: 'mock',
      sendTemplate: vi.fn(async () => {
        call++;
        if (call === 1) return { kind: 'retryable_failure' as const, errorCode: '429', errorSummary: 'rate limited' };
        if (call === 2) return { kind: 'ambiguous_outcome' as const, errorCode: 'TIMEOUT', errorSummary: 'timed out' };
        if (call === 3) return { kind: 'permanent_failure' as const, errorCode: '132001', errorSummary: 'bad template' };
        return { kind: 'sent' as const, providerMessageId: 'wamid.RETRY_OK' };
      }),
    };

    const run1 = await runWhatsAppDispatch({ envAutoEnabled: true, store, adapter });
    expect(run1.retryScheduled).toBe(1);
    expect(run1.ambiguous).toBe(1);
    expect(run1.failed).toBe(1);
    expect(store.rows[0].next_retry_at).not.toBeNull();
    expect(store.rows[1].status).toBe('ambiguous');
    expect(store.rows[1].next_retry_at).toBeNull();
    expect(store.rows[2].status).toBe('failed');
    expect(store.rows[2].next_retry_at).toBeNull();

    // Advance eligibility for retryable row only — permanent & ambiguous MUST NOT be re-claimed.
    store.rows[0].next_retry_at = new Date(Date.now() - 1000).toISOString();
    const run2 = await runWhatsAppDispatch({ envAutoEnabled: true, store, adapter });
    expect(run2.claimed).toBe(1);
    expect(run2.sent).toBe(1);
    expect(store.rows[0].status).toBe('sent');
    expect(store.rows[1].attempts).toBe(1);
    expect(store.rows[2].attempts).toBe(1);
  });

  it('rechecks opt-out and skips already-enqueued rows right before dispatch', async () => {
    const store = new InMemoryDispatchStore();
    const order = makeOrder();
    store.settings.set(1, makeSettings());
    store.orders.set(order.id, order);
    store.enqueue(order.id, 'ready', order.mobile);
    store.optOuts.add(`1:${hashCanonicalMobile(order.mobile)}`);

    const adapter: WhatsAppProviderAdapter = {
      providerName: 'mock',
      sendTemplate: vi.fn(async () => ({ kind: 'sent' as const, providerMessageId: 'wamid.NEVER' })),
    };

    const summary = await runWhatsAppDispatch({ envAutoEnabled: true, store, adapter });
    expect(summary.skipped).toBe(1);
    expect(adapter.sendTemplate).not.toHaveBeenCalled();
    expect(store.rows[0].status).toBe('skipped');
    expect(store.rows[0].skip_reason).toBe('opted_out');
  });

  it('enforces daily cap for pre-existing ambiguous rows and mid-batch attempts', async () => {
    const o1 = makeOrder({ id: '11111111-1111-4111-8111-111111111111' });
    const o2 = makeOrder({ id: '22222222-2222-4222-8222-222222222222' });

    // Case 1: Pre-existing ambiguous row (claimed_at today, sent_at = null) blocks new send when cap = 1.
    const preStore = new InMemoryDispatchStore();
    preStore.settings.set(1, makeSettings({ whatsapp_daily_cap: 1 }));
    preStore.orders.set(o1.id, o1);
    preStore.enqueue(o1.id, 'ready', o1.mobile);
    preStore.rows[0].status = 'ambiguous';
    preStore.rows[0].outcome_certainty = 'ambiguous';
    preStore.rows[0].claimed_at = new Date().toISOString();
    preStore.rows[0].sent_at = null;
    preStore.orders.set(o2.id, o2);
    preStore.enqueue(o2.id, 'ready', o2.mobile);

    const noCallAdapter: WhatsAppProviderAdapter = {
      providerName: 'mock',
      sendTemplate: vi.fn(async () => ({
        kind: 'sent' as const,
        providerMessageId: 'wamid.SHOULD_NOT_SEND',
      })),
    };

    const preSummary = await runWhatsAppDispatch({ envAutoEnabled: true, store: preStore, adapter: noCallAdapter });
    expect(preSummary.claimed).toBe(1);
    expect(preSummary.skipped).toBe(1);
    expect(preStore.rows[1].skip_reason).toBe('daily_cap_reached');
    expect(noCallAdapter.sendTemplate).not.toHaveBeenCalled();

    // Case 2: Mid-batch enforcement using completed/ambiguous count only (even when 'sending' isn't pre-counted).
    const midStore = new InMemoryDispatchStore();
    midStore.settings.set(1, makeSettings({ whatsapp_daily_cap: 1 }));
    midStore.orders.set(o1.id, o1);
    midStore.orders.set(o2.id, o2);
    midStore.enqueue(o1.id, 'ready', o1.mobile);
    midStore.enqueue(o2.id, 'ready', o2.mobile);
    midStore.getSentTodayCount = async (storeId: number, now: Date) => {
      const dayStartMs = new Date(istDayStartIso(now)).getTime();
      return midStore.rows.filter(
        (r) =>
          r.store_id === storeId &&
          (r.status === 'sent' || r.status === 'delivered' || r.status === 'read' || r.status === 'ambiguous') &&
          r.claimed_at !== null &&
          new Date(r.claimed_at).getTime() >= dayStartMs
      ).length;
    };

    const midAdapter: WhatsAppProviderAdapter = {
      providerName: 'mock',
      sendTemplate: vi.fn(async () => ({
        kind: 'ambiguous_outcome' as const,
        errorCode: 'TIMEOUT',
        errorSummary: 'timed out',
      })),
    };

    const midSummary = await runWhatsAppDispatch({ envAutoEnabled: true, store: midStore, adapter: midAdapter });
    expect(midSummary.claimed).toBe(2);
    expect(midSummary.ambiguous).toBe(1);
    expect(midSummary.skipped).toBe(1);
    expect(midAdapter.sendTemplate).toHaveBeenCalledTimes(1);
    expect(midStore.rows[0].status).toBe('ambiguous');
    expect(midStore.rows[1].status).toBe('skipped');
    expect(midStore.rows[1].skip_reason).toBe('daily_cap_reached');
  });

  it('sends 0-parameter hello_world template when configured via templateNames', async () => {
    const store = new InMemoryDispatchStore();
    const order = makeOrder();
    store.settings.set(1, makeSettings());
    store.orders.set(order.id, order);
    store.enqueue(order.id, 'ready', order.mobile);

    const sendTemplate = vi.fn(async () => ({ kind: 'sent' as const, providerMessageId: 'wamid.HELLO' }));
    const summary = await runWhatsAppDispatch({
      envAutoEnabled: true,
      store,
      adapter: { providerName: 'mock', sendTemplate },
      languageCode: 'en_US',
      templateNames: { ready: 'hello_world' },
      dispatchMode: 'template',
    });

    expect(summary.sent).toBe(1);
    expect(sendTemplate).toHaveBeenCalledWith('919876543210', {
      name: 'hello_world',
      language: { code: 'en_US' },
    });
    expect(store.rows[0].status).toBe('sent');
    expect(store.rows[0].template_name).toBe('hello_world');
  });

  it('supports opt-in text_24h mode calling sendText only, respecting opt-out and no-retry failures', async () => {
    const store = new InMemoryDispatchStore();
    const o1 = makeOrder({ id: '11111111-1111-4111-8111-111111111111', token_no: 7, total_paise: 15000 });
    const o2 = makeOrder({ id: '22222222-2222-4222-8222-222222222222', mobile: '9876543211' });
    const o3 = makeOrder({ id: '33333333-3333-4333-8333-333333333333', mobile: '9876543212' });
    store.settings.set(1, makeSettings());
    store.orders.set(o1.id, o1);
    store.orders.set(o2.id, o2);
    store.orders.set(o3.id, o3);
    store.enqueue(o1.id, 'ready', o1.mobile);
    store.enqueue(o2.id, 'ready', o2.mobile);
    store.enqueue(o3.id, 'ready', o3.mobile);
    store.optOuts.add(`1:${hashCanonicalMobile(o2.mobile)}`);

    const sendTemplate = vi.fn(async () => ({ kind: 'sent' as const, providerMessageId: 'wamid.UNUSED' }));
    const sendText = vi.fn(async (to: string) => {
      if (to === '919876543212') {
        return {
          kind: 'permanent_failure' as const,
          errorCode: '131047',
          errorSummary: 'Re-engagement message',
        };
      }
      return { kind: 'sent' as const, providerMessageId: 'wamid.TEXT_READY' };
    });

    const summary = await runWhatsAppDispatch({
      envAutoEnabled: true,
      store,
      adapter: { providerName: 'mock', sendTemplate, sendText },
      dispatchMode: 'text_24h',
    });

    expect(sendTemplate).not.toHaveBeenCalled();
    expect(sendText).toHaveBeenCalledTimes(2);
    expect(sendText).toHaveBeenNthCalledWith(
      1,
      '919876543210',
      'Your order HH-007 is ready at The Hunger Hub counter. Payable at counter: Rs 150.'
    );
    expect(summary.sent).toBe(1);
    expect(summary.skipped).toBe(1);
    expect(summary.failed).toBe(1);
    expect(store.rows[0].status).toBe('sent');
    expect(store.rows[0].template_name).toBe('text_24h');
    expect(store.rows[1].status).toBe('skipped');
    expect(store.rows[1].skip_reason).toBe('opted_out');
    expect(store.rows[2].status).toBe('failed');
    expect(store.rows[2].error_code).toBe('131047');
    expect(store.rows[2].next_retry_at).toBeNull();
  });
});

describe('multi-store webhook routing (fail-closed)', () => {
  it('routes STOP opt-outs to exact mapped stores and rejects unmapped/missing phone_number_id', async () => {
    const optOutsWritten: { storeId: number; optOut: ParsedWebhookOptOut }[] = [];
    const statusesWritten: { storeId: number | null; status: ParsedWebhookStatus }[] = [];

    const deps = {
      phoneNumberStoreMap: new Map<string, number>([['pn_env_1', 1]]),
      async resolveStoreByPhoneNumberId(id: string) {
        if (id === 'pn_db_2') return 2;
        return null;
      },
      async recordStatus(status: ParsedWebhookStatus, storeId: number | null) {
        statusesWritten.push({ status, storeId });
        return true;
      },
      async recordOptOut(optOut: ParsedWebhookOptOut, storeId: number) {
        optOutsWritten.push({ storeId, optOut });
        return true;
      },
    };

    const ok = await processMetaWebhookEvents(
      {
        statuses: [{ phoneNumberId: 'pn_db_2', providerMessageId: 'wamid.2', status: 'read', errorCode: '', errorSummary: '' }],
        optOuts: [
          { phoneNumberId: 'pn_env_1', mobileHash: hashCanonicalMobile('9876543210'), mobileLast4: '3210', source: 'whatsapp_stop' },
          { phoneNumberId: 'pn_db_2', mobileHash: hashCanonicalMobile('9876543211'), mobileLast4: '3211', source: 'whatsapp_stop' },
        ],
      },
      deps
    );
    expect(ok).toEqual({ ok: true, statusesProcessed: 1, optOutsRecorded: 2 });
    expect(optOutsWritten.map((o) => o.storeId)).toEqual([1, 2]);
    expect(statusesWritten[0].storeId).toBe(2);

    // Unmapped phone_number_id MUST fail closed with zero partial opt-outs written
    optOutsWritten.length = 0;
    const unmapped = await processMetaWebhookEvents(
      {
        statuses: [],
        optOuts: [
          { phoneNumberId: 'pn_env_1', mobileHash: hashCanonicalMobile('9876543210'), mobileLast4: '3210', source: 'whatsapp_stop' },
          { phoneNumberId: 'pn_unknown', mobileHash: hashCanonicalMobile('9876543212'), mobileLast4: '3212', source: 'whatsapp_stop' },
        ],
      },
      deps
    );
    expect(unmapped).toEqual({ ok: false, httpStatus: 503, errorCode: 'unmapped_store_for_opt_out' });
    expect(optOutsWritten).toHaveLength(0);

    // Missing metadata.phone_number_id MUST fail closed
    const missing = await processMetaWebhookEvents(
      {
        statuses: [],
        optOuts: [
          { phoneNumberId: '', mobileHash: hashCanonicalMobile('9876543213'), mobileLast4: '3213', source: 'whatsapp_stop' },
        ],
      },
      deps
    );
    expect(missing).toEqual({ ok: false, httpStatus: 503, errorCode: 'unmapped_store_for_opt_out' });

    // Unmapped status phone_number_id MUST fail closed before any write
    optOutsWritten.length = 0;
    statusesWritten.length = 0;
    const unmappedStatus = await processMetaWebhookEvents(
      {
        statuses: [{ phoneNumberId: 'pn_unknown_status', providerMessageId: 'wamid.X', status: 'read', errorCode: '', errorSummary: '' }],
        optOuts: [{ phoneNumberId: 'pn_env_1', mobileHash: hashCanonicalMobile('9876543210'), mobileLast4: '3210', source: 'whatsapp_stop' }],
      },
      deps
    );
    expect(unmappedStatus).toEqual({ ok: false, httpStatus: 503, errorCode: 'unmapped_store_for_status' });
    expect(optOutsWritten).toHaveLength(0);
    expect(statusesWritten).toHaveLength(0);
  });

  it('fails closed on RPC false returns and thrown exceptions', async () => {
    const baseOpt: ParsedWebhookOptOut = {
      phoneNumberId: 'pn_lookup',
      mobileHash: hashCanonicalMobile('9876543210'),
      mobileLast4: '3210',
      source: 'whatsapp_stop',
    };
    const baseStatus: ParsedWebhookStatus = {
      phoneNumberId: 'pn_lookup',
      providerMessageId: 'wamid.E1',
      status: 'delivered',
      errorCode: '',
      errorSummary: '',
    };

    const resolveThrow = await processMetaWebhookEvents(
      { statuses: [], optOuts: [baseOpt] },
      {
        phoneNumberStoreMap: new Map(),
        resolveStoreByPhoneNumberId: async () => {
          throw new Error('DB timeout');
        },
        recordStatus: async () => true,
        recordOptOut: async () => true,
      }
    );
    expect(resolveThrow).toEqual({ ok: false, httpStatus: 503, errorCode: 'unmapped_store_for_opt_out' });

    const optOutFalse = await processMetaWebhookEvents(
      { statuses: [], optOuts: [baseOpt] },
      {
        phoneNumberStoreMap: new Map([['pn_lookup', 1]]),
        resolveStoreByPhoneNumberId: async () => 1,
        recordStatus: async () => true,
        recordOptOut: async () => false,
      }
    );
    expect(optOutFalse).toEqual({ ok: false, httpStatus: 503, errorCode: 'opt_out_persistence_failed' });

    const optOutThrow = await processMetaWebhookEvents(
      { statuses: [], optOuts: [baseOpt] },
      {
        phoneNumberStoreMap: new Map([['pn_lookup', 1]]),
        resolveStoreByPhoneNumberId: async () => 1,
        recordStatus: async () => true,
        recordOptOut: async () => {
          throw new Error('write failed');
        },
      }
    );
    expect(optOutThrow).toEqual({ ok: false, httpStatus: 503, errorCode: 'opt_out_persistence_failed' });

    const statusFalse = await processMetaWebhookEvents(
      { statuses: [baseStatus], optOuts: [] },
      {
        phoneNumberStoreMap: new Map([['pn_lookup', 1]]),
        resolveStoreByPhoneNumberId: async () => 1,
        recordStatus: async () => false,
        recordOptOut: async () => true,
      }
    );
    expect(statusFalse).toEqual({ ok: false, httpStatus: 503, errorCode: 'status_persistence_failed' });

    const statusThrow = await processMetaWebhookEvents(
      { statuses: [baseStatus], optOuts: [] },
      {
        phoneNumberStoreMap: new Map([['pn_lookup', 1]]),
        resolveStoreByPhoneNumberId: async () => 1,
        recordStatus: async () => {
          throw new Error('status rpc boom');
        },
        recordOptOut: async () => true,
      }
    );
    expect(statusThrow).toEqual({ ok: false, httpStatus: 503, errorCode: 'status_persistence_failed' });
  });
});

describe('HTTP endpoint handlers (dispatch & webhook)', () => {
  const savedEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.WHATSAPP_DISPATCH_SECRET;
    delete process.env.WHATSAPP_AUTO_DISPATCH_ENABLED;
    delete process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
    delete process.env.WHATSAPP_APP_SECRET;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    delete process.env.WHATSAPP_META_API_VERSION;
    delete process.env.WHATSAPP_PHONE_NUMBER_STORE_MAP;
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  });

  afterEach(() => {
    for (const k of Object.keys(process.env)) {
      if (!(k in savedEnv)) delete process.env[k];
    }
    Object.assign(process.env, savedEnv);
  });

  it('dispatch handler enforces method, secret, disabled default, and verified API version', async () => {
    const r405 = makeMockRes();
    await dispatchHandler({ method: 'GET', headers: {} }, r405.res);
    expect(r405.statusCode).toBe(405);

    const r503 = makeMockRes();
    await dispatchHandler({ method: 'POST', headers: {} }, r503.res);
    expect(r503.statusCode).toBe(503);

    process.env.WHATSAPP_DISPATCH_SECRET = 'super-secret';
    const r401 = makeMockRes();
    await dispatchHandler(
      { method: 'POST', headers: { 'x-whatsapp-dispatch-secret': 'wrong' } },
      r401.res
    );
    expect(r401.statusCode).toBe(401);

    const rDisabled = makeMockRes();
    await dispatchHandler(
      { method: 'POST', headers: { authorization: 'Bearer super-secret' } },
      rDisabled.res
    );
    expect(rDisabled.statusCode).toBe(200);
    expect(rDisabled.jsonBody).toEqual({ status: 'disabled', processed: 0 });

    // Even when env switch & DB/token are set, missing WHATSAPP_META_API_VERSION fails closed (503).
    process.env.WHATSAPP_AUTO_DISPATCH_ENABLED = 'true';
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SECRET_KEY = 'secret-key';
    process.env.WHATSAPP_PHONE_NUMBER_ID = 'pn_1';
    process.env.WHATSAPP_ACCESS_TOKEN = 'tok';
    const rNoVersion = makeMockRes();
    await dispatchHandler(
      { method: 'POST', headers: { authorization: 'Bearer super-secret' } },
      rNoVersion.res
    );
    expect(rNoVersion.statusCode).toBe(503);
    expect(rNoVersion.jsonBody).toEqual({ error: { code: 'provider_not_configured' } });
  });

  it('webhook handler verifies GET challenge, HMAC, empty 200, and fails closed without DB', async () => {
    const r503 = makeMockRes();
    await webhookHandler({ method: 'GET', headers: {}, query: {} }, r503.res);
    expect(r503.statusCode).toBe(503);

    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = 'verify-me';
    const r403 = makeMockRes();
    await webhookHandler(
      {
        method: 'GET',
        headers: {},
        query: { 'hub.mode': 'subscribe', 'hub.verify_token': 'nope', 'hub.challenge': 'ch1' },
      },
      r403.res
    );
    expect(r403.statusCode).toBe(403);

    const rChallenge = makeMockRes();
    await webhookHandler(
      {
        method: 'GET',
        headers: {},
        query: { 'hub.mode': 'subscribe', 'hub.verify_token': 'verify-me', 'hub.challenge': 'ch123' },
      },
      rChallenge.res
    );
    expect(rChallenge.statusCode).toBe(200);
    expect(rChallenge.textBody).toBe('ch123');

    process.env.WHATSAPP_APP_SECRET = 'meta-app-secret';
    const payload = JSON.stringify({
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: 'pn_1' },
                statuses: [{ id: 'wamid.1', status: 'read' }],
                messages: [{ from: '919876543210', type: 'text', text: { body: 'STOP' } }],
              },
            },
          ],
        },
      ],
    });
    const sig = 'sha256=' + createHmac('sha256', 'meta-app-secret').update(payload).digest('hex');

    const rTampered = makeMockRes();
    await webhookHandler(
      {
        method: 'POST',
        headers: { 'x-hub-signature-256': sig },
        body: payload + ' ',
      },
      rTampered.res
    );
    expect(rTampered.statusCode).toBe(401);

    // Non-empty event webhook WITHOUT DB credentials MUST fail closed with 503 (never fake 200!).
    const rNoDb = makeMockRes();
    await webhookHandler(
      {
        method: 'POST',
        headers: { 'x-hub-signature-256': sig },
        body: payload,
      },
      rNoDb.res
    );
    expect(rNoDb.statusCode).toBe(503);
    expect(rNoDb.jsonBody).toEqual({ error: { code: 'database_not_configured' } });

    // Empty no-op webhook returns 200 cleanly.
    const emptyBody = JSON.stringify({ entry: [] });
    const emptySig = 'sha256=' + createHmac('sha256', 'meta-app-secret').update(emptyBody).digest('hex');
    const rEmpty = makeMockRes();
    await webhookHandler(
      {
        method: 'POST',
        headers: { 'x-hub-signature-256': emptySig },
        body: emptyBody,
      },
      rEmpty.res
    );
    expect(rEmpty.statusCode).toBe(200);
    expect(rEmpty.jsonBody).toEqual({
      status: 'ok',
      statusesProcessed: 0,
      optOutsRecorded: 0,
    });

    // Malformed WHATSAPP_PHONE_NUMBER_STORE_MAP fails closed with 503 invalid_store_map.
    process.env.WHATSAPP_PHONE_NUMBER_STORE_MAP = '{bad-json';
    const rBadMap = makeMockRes();
    await webhookHandler(
      {
        method: 'POST',
        headers: { 'x-hub-signature-256': sig },
        body: payload,
      },
      rBadMap.res
    );
    expect(rBadMap.statusCode).toBe(503);
    expect(rBadMap.jsonBody).toEqual({ error: { code: 'invalid_store_map' } });
  });

  it('handles HTTP partial persistence retry idempotently and preserves monotonic status progression', async () => {
    process.env.WHATSAPP_APP_SECRET = 'meta-app-secret';
    process.env.WHATSAPP_PHONE_NUMBER_STORE_MAP = JSON.stringify({ pn_store_1: 1, pn_store_2: 2 });

    const optOutSet = new Set<string>();
    const statusMap = new Map<string, string>();
    const rank: Record<string, number> = { sent: 1, delivered: 2, read: 3 };
    let failSecondOptOut = true;
    let failSecondStatus = true;

    const handler = createWebhookHandler((_env, storeMap) => ({
      phoneNumberStoreMap: storeMap,
      async resolveStoreByPhoneNumberId() {
        return null;
      },
      async recordOptOut(opt, storeId) {
        const key = `${storeId}:${opt.mobileHash}`;
        if (storeId === 2 && failSecondOptOut) {
          failSecondOptOut = false;
          return false;
        }
        optOutSet.add(key);
        return true;
      },
      async recordStatus(st, _storeId) {
        if (st.providerMessageId === 'wamid.B' && failSecondStatus) {
          failSecondStatus = false;
          return false;
        }
        const prev = statusMap.get(st.providerMessageId);
        if (!prev || (rank[st.status] ?? 0) >= (rank[prev] ?? 0)) {
          statusMap.set(st.providerMessageId, st.status);
        }
        return true;
      },
    }));

    const sign = (body: string) =>
      'sha256=' + createHmac('sha256', 'meta-app-secret').update(body).digest('hex');

    // Scenario A: 2 STOP opt-outs; #1 persists, #2 fails → 503; retry succeeds idempotently.
    const twoStops = JSON.stringify({
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: 'pn_store_1' },
                messages: [{ from: '919876543210', type: 'text', text: { body: 'STOP' } }],
              },
            },
            {
              value: {
                metadata: { phone_number_id: 'pn_store_2' },
                messages: [{ from: '919876543211', type: 'text', text: { body: 'STOP' } }],
              },
            },
          ],
        },
      ],
    });
    const rStop1 = makeMockRes();
    await handler({ method: 'POST', headers: { 'x-hub-signature-256': sign(twoStops) }, body: twoStops }, rStop1.res);
    expect(rStop1.statusCode).toBe(503);
    expect(rStop1.jsonBody).toEqual({ error: { code: 'opt_out_persistence_failed' } });
    expect(optOutSet.size).toBe(1);

    const rStopRetry = makeMockRes();
    await handler({ method: 'POST', headers: { 'x-hub-signature-256': sign(twoStops) }, body: twoStops }, rStopRetry.res);
    expect(rStopRetry.statusCode).toBe(200);
    expect(rStopRetry.jsonBody).toEqual({ status: 'ok', statusesProcessed: 0, optOutsRecorded: 2 });
    expect(optOutSet.size).toBe(2);

    // Scenario B: 1 STOP + 2 statuses (wamid.A=read, wamid.B=delivered); wamid.B fails → 503;
    // retry succeeds idempotently and never downgrades wamid.A from read.
    const mixed = JSON.stringify({
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: 'pn_store_1' },
                messages: [{ from: '919876543212', type: 'text', text: { body: 'STOP' } }],
                statuses: [
                  { id: 'wamid.A', status: 'read' },
                  { id: 'wamid.B', status: 'delivered' },
                ],
              },
            },
          ],
        },
      ],
    });
    const rMixed1 = makeMockRes();
    await handler({ method: 'POST', headers: { 'x-hub-signature-256': sign(mixed) }, body: mixed }, rMixed1.res);
    expect(rMixed1.statusCode).toBe(503);
    expect(rMixed1.jsonBody).toEqual({ error: { code: 'status_persistence_failed' } });
    expect(statusMap.get('wamid.A')).toBe('read');
    expect(statusMap.has('wamid.B')).toBe(false);

    // Retry succeeds and wamid.A stays 'read'
    const rMixedRetry = makeMockRes();
    await handler({ method: 'POST', headers: { 'x-hub-signature-256': sign(mixed) }, body: mixed }, rMixedRetry.res);
    expect(rMixedRetry.statusCode).toBe(200);
    expect(rMixedRetry.jsonBody).toEqual({ status: 'ok', statusesProcessed: 2, optOutsRecorded: 1 });
    expect(statusMap.get('wamid.A')).toBe('read');
    expect(statusMap.get('wamid.B')).toBe('delivered');
    expect(optOutSet.size).toBe(3);

    // An out-of-order older 'delivered' update for wamid.A cannot downgrade 'read'.
    const downgrade = JSON.stringify({
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: 'pn_store_1' },
                statuses: [{ id: 'wamid.A', status: 'delivered' }],
              },
            },
          ],
        },
      ],
    });
    const rDowngrade = makeMockRes();
    await handler({ method: 'POST', headers: { 'x-hub-signature-256': sign(downgrade) }, body: downgrade }, rDowngrade.res);
    expect(rDowngrade.statusCode).toBe(200);
    expect(statusMap.get('wamid.A')).toBe('read');
  });

  it('rejects unmapped phone_number_id over HTTP POST and suppresses only the opted-out store after STOP', async () => {
    process.env.WHATSAPP_APP_SECRET = 'meta-app-secret';
    process.env.WHATSAPP_PHONE_NUMBER_STORE_MAP = JSON.stringify({ pn_store_1: 1, pn_store_2: 2 });

    const sharedStore = new InMemoryDispatchStore();
    sharedStore.settings.set(1, makeSettings({ id: 1 }));
    sharedStore.settings.set(2, makeSettings({ id: 2 }));

    const orderStore1 = makeOrder({ id: '11111111-1111-4111-8111-111111111111', store_id: 1, mobile: '9876543210' });
    const orderStore2 = makeOrder({ id: '22222222-2222-4222-8222-222222222222', store_id: 2, mobile: '9876543210' });
    sharedStore.orders.set(orderStore1.id, orderStore1);
    sharedStore.orders.set(orderStore2.id, orderStore2);
    sharedStore.enqueue(orderStore1.id, 'ready', orderStore1.mobile, 1);
    sharedStore.enqueue(orderStore2.id, 'ready', orderStore2.mobile, 2);

    const handler = createWebhookHandler((_env, storeMap) => ({
      phoneNumberStoreMap: storeMap,
      async resolveStoreByPhoneNumberId() {
        return null;
      },
      async recordStatus() {
        return true;
      },
      async recordOptOut(opt, storeId) {
        sharedStore.optOuts.add(`${storeId}:${opt.mobileHash}`);
        return true;
      },
    }));

    const sign = (body: string) =>
      'sha256=' + createHmac('sha256', 'meta-app-secret').update(body).digest('hex');

    // Unmapped phone_number_id over HTTP POST MUST fail closed with zero opt-outs persisted.
    const unmappedBody = JSON.stringify({
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: 'pn_unmapped' },
                messages: [{ from: '919876543210', type: 'text', text: { body: 'STOP' } }],
              },
            },
          ],
        },
      ],
    });
    const rUnmapped = makeMockRes();
    await handler(
      { method: 'POST', headers: { 'x-hub-signature-256': sign(unmappedBody) }, body: unmappedBody },
      rUnmapped.res
    );
    expect(rUnmapped.statusCode).toBe(503);
    expect(rUnmapped.jsonBody).toEqual({ error: { code: 'unmapped_store_for_opt_out' } });
    expect(sharedStore.optOuts.size).toBe(0);

    // Valid STOP for Store 1 writes hashed opt-out for Store 1 ONLY.
    const stopStore1Body = JSON.stringify({
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: 'pn_store_1' },
                messages: [{ from: '919876543210', type: 'text', text: { body: 'STOP' } }],
              },
            },
          ],
        },
      ],
    });
    const rStop1 = makeMockRes();
    await handler(
      { method: 'POST', headers: { 'x-hub-signature-256': sign(stopStore1Body) }, body: stopStore1Body },
      rStop1.res
    );
    expect(rStop1.statusCode).toBe(200);
    expect(rStop1.jsonBody).toEqual({ status: 'ok', statusesProcessed: 0, optOutsRecorded: 1 });
    expect(sharedStore.optOuts.has(`1:${hashCanonicalMobile('9876543210')}`)).toBe(true);
    expect(sharedStore.optOuts.has(`2:${hashCanonicalMobile('9876543210')}`)).toBe(false);

    // Dispatch: Store 1 MUST be suppressed (opted_out); Store 2 MUST still send cleanly.
    const sendTemplate = vi.fn(async () => ({ kind: 'sent' as const, providerMessageId: 'wamid.STORE2' }));
    const summary = await runWhatsAppDispatch({
      envAutoEnabled: true,
      store: sharedStore,
      adapter: { providerName: 'mock', sendTemplate },
    });
    expect(summary.skipped).toBe(1);
    expect(summary.sent).toBe(1);
    expect(sendTemplate).toHaveBeenCalledTimes(1);
    expect(sharedStore.rows[0].status).toBe('skipped');
    expect(sharedStore.rows[0].skip_reason).toBe('opted_out');
    expect(sharedStore.rows[1].status).toBe('sent');
    expect(sharedStore.rows[1].provider_message_id).toBe('wamid.STORE2');
  });
});

describe('POST /api/whatsapp/send (staff-authenticated 1-tap Counter send)', () => {
  const savedEnv = { ...process.env };
  const ORDER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

  beforeEach(() => {
    delete process.env.WHATSAPP_AUTO_DISPATCH_ENABLED;
    delete process.env.WHATSAPP_MANUAL_API_SEND_ENABLED;
    delete process.env.WHATSAPP_DISPATCH_MODE;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    delete process.env.WHATSAPP_META_API_VERSION;
    delete process.env.WHATSAPP_TEMPLATE_READY;
    delete process.env.WHATSAPP_TEMPLATE_LANGUAGE;
  });

  afterEach(() => {
    for (const k of Object.keys(process.env)) {
      if (!(k in savedEnv)) delete process.env[k];
    }
    Object.assign(process.env, savedEnv);
  });

  function makeMockDeps(overrides: Partial<StaffSendDeps> = {}): StaffSendDeps {
    return {
      authenticateStaff: async () => ({
        ok: true,
        staff: { userId: 'staff-1', storeId: 1, role: 'counter' },
      }),
      getOrderSnapshot: async () => makeOrder({ id: ORDER_ID, status: 'ready' }),
      getStoreSettings: async () => makeSettings({ whatsapp_daily_cap: 0 }),
      isOptedOut: async () => false,
      getSentTodayCount: async () => 0,
      prepareAndClaimNotification: async () => ({
        kind: 'claimed',
        id: 'notif-1',
        claimToken: 'claim-1',
      }),
      completeNotification: async () => true,
      createAdapter: () => ({
        providerName: 'mock',
        sendTemplate: vi.fn(async () => ({ kind: 'sent' as const, providerMessageId: 'wamid.STAFF_OK' })),
        sendText: vi.fn(async () => ({ kind: 'sent' as const, providerMessageId: 'wamid.STAFF_TXT' })),
      }),
      ...overrides,
    };
  }

  function enableManualEnv() {
    process.env.WHATSAPP_MANUAL_API_SEND_ENABLED = 'true';
    process.env.WHATSAPP_PHONE_NUMBER_ID = '123456';
    process.env.WHATSAPP_ACCESS_TOKEN = 'tok';
    process.env.WHATSAPP_META_API_VERSION = TEST_GRAPH_VERSION;
  }

  it('enforces method, disabled default, auth, non-staff forbidden, and provider config', async () => {
    const handler = createStaffSendHandler(() => makeMockDeps());

    const r405 = makeMockRes();
    await handler({ method: 'GET', headers: {} }, r405.res);
    expect(r405.statusCode).toBe(405);

    const rDisabled = makeMockRes();
    await handler({ method: 'POST', headers: { authorization: 'Bearer jwt' }, body: { orderId: ORDER_ID } }, rDisabled.res);
    expect(rDisabled.statusCode).toBe(503);
    expect((rDisabled.jsonBody as { error: { code: string } }).error.code).toBe('whatsapp_send_disabled');

    process.env.WHATSAPP_MANUAL_API_SEND_ENABLED = 'true';
    const rNoJwt = makeMockRes();
    await handler({ method: 'POST', headers: {}, body: { orderId: ORDER_ID } }, rNoJwt.res);
    expect(rNoJwt.statusCode).toBe(401);

    const forbiddenHandler = createStaffSendHandler(() =>
      makeMockDeps({ authenticateStaff: async () => ({ ok: false, status: 403 }) })
    );
    const r403 = makeMockRes();
    await forbiddenHandler({ method: 'POST', headers: { authorization: 'Bearer jwt' }, body: { orderId: ORDER_ID } }, r403.res);
    expect(r403.statusCode).toBe(403);

    const rNoProvider = makeMockRes();
    await handler({ method: 'POST', headers: { authorization: 'Bearer jwt' }, body: { orderId: ORDER_ID } }, rNoProvider.res);
    expect(rNoProvider.statusCode).toBe(503);
    expect((rNoProvider.jsonBody as { error: { code: string } }).error.code).toBe('provider_not_configured');
  });

  it('blocks unconsented, opted-out, daily-capped, and ambiguous/in-flight sends, and dedupes already_sent', async () => {
    enableManualEnv();

    const rNoConsent = makeMockRes();
    await createStaffSendHandler(() =>
      makeMockDeps({
        getOrderSnapshot: async () => makeOrder({ id: ORDER_ID, whatsapp_updates_opt_in: false }),
      })
    )({ method: 'POST', headers: { authorization: 'Bearer jwt' }, body: { orderId: ORDER_ID } }, rNoConsent.res);
    expect(rNoConsent.statusCode).toBe(409);
    expect((rNoConsent.jsonBody as { error: { code: string } }).error.code).toBe('no_transactional_consent');

    const rOptOut = makeMockRes();
    await createStaffSendHandler(() =>
      makeMockDeps({ isOptedOut: async () => true })
    )({ method: 'POST', headers: { authorization: 'Bearer jwt' }, body: { orderId: ORDER_ID } }, rOptOut.res);
    expect(rOptOut.statusCode).toBe(409);
    expect((rOptOut.jsonBody as { error: { code: string } }).error.code).toBe('opted_out');

    const rCap = makeMockRes();
    await createStaffSendHandler(() =>
      makeMockDeps({
        getStoreSettings: async () => makeSettings({ whatsapp_daily_cap: 2 }),
        getSentTodayCount: async () => 2,
      })
    )({ method: 'POST', headers: { authorization: 'Bearer jwt' }, body: { orderId: ORDER_ID } }, rCap.res);
    expect(rCap.statusCode).toBe(429);

    const rAlready = makeMockRes();
    await createStaffSendHandler(() =>
      makeMockDeps({
        prepareAndClaimNotification: async () => ({
          kind: 'already_sent',
          notificationStatus: 'delivered',
          providerMessageId: 'wamid.OLD',
        }),
      })
    )({ method: 'POST', headers: { authorization: 'Bearer jwt' }, body: { orderId: ORDER_ID } }, rAlready.res);
    expect(rAlready.statusCode).toBe(200);
    expect((rAlready.jsonBody as { status: string }).status).toBe('already_sent');

    const rAmbig = makeMockRes();
    await createStaffSendHandler(() =>
      makeMockDeps({
        prepareAndClaimNotification: async () => ({
          kind: 'ambiguous_or_in_flight',
          notificationStatus: 'ambiguous',
        }),
      })
    )({ method: 'POST', headers: { authorization: 'Bearer jwt' }, body: { orderId: ORDER_ID } }, rAmbig.res);
    expect(rAmbig.statusCode).toBe(409);
    expect((rAmbig.jsonBody as { error: { code: string } }).error.code).toBe('ambiguous_or_in_flight');
  });

  it('sends template (hello_world) and text_24h, and records ambiguous/failure outcomes cleanly', async () => {
    enableManualEnv();
    process.env.WHATSAPP_TEMPLATE_READY = 'hello_world';
    process.env.WHATSAPP_TEMPLATE_LANGUAGE = 'en_US';

    const completeMock = vi.fn(async () => true);
    const sendTemplate = vi.fn(async () => ({ kind: 'sent' as const, providerMessageId: 'wamid.HELLO_1' }));
    const sendText = vi.fn(async () => ({ kind: 'sent' as const, providerMessageId: 'wamid.TXT_1' }));

    const rHello = makeMockRes();
    await createStaffSendHandler(() =>
      makeMockDeps({
        completeNotification: completeMock,
        createAdapter: () => ({ providerName: 'mock', sendTemplate, sendText }),
      })
    )({ method: 'POST', headers: { authorization: 'Bearer jwt' }, body: { orderId: ORDER_ID } }, rHello.res);
    expect(rHello.statusCode).toBe(200);
    expect(sendTemplate).toHaveBeenCalledWith('919876543210', {
      name: 'hello_world',
      language: { code: 'en_US' },
    });
    expect(completeMock).toHaveBeenCalledWith('notif-1', 'claim-1', {
      status: 'sent',
      outcomeCertainty: 'definite',
      templateName: 'hello_world',
      providerMessageId: 'wamid.HELLO_1',
    });

    // Switch to text_24h mode
    process.env.WHATSAPP_DISPATCH_MODE = 'text_24h';
    const rText = makeMockRes();
    await createStaffSendHandler(() =>
      makeMockDeps({
        createAdapter: () => ({ providerName: 'mock', sendTemplate, sendText }),
      })
    )({ method: 'POST', headers: { authorization: 'Bearer jwt' }, body: { orderId: ORDER_ID } }, rText.res);
    expect(rText.statusCode).toBe(200);
    expect(sendText).toHaveBeenCalledTimes(1);
    expect((rText.jsonBody as { templateName: string }).templateName).toBe('text_24h');

    // Provider error -> 502 with definite failed & nextRetryAt=null
    const failComplete = vi.fn(async () => true);
    const rFail = makeMockRes();
    await createStaffSendHandler(() =>
      makeMockDeps({
        completeNotification: failComplete,
        createAdapter: () => ({
          providerName: 'mock',
          sendTemplate,
          sendText: vi.fn(async () => ({
            kind: 'permanent_failure' as const,
            errorCode: '131047',
            errorSummary: 'Window closed',
          })),
        }),
      })
    )({ method: 'POST', headers: { authorization: 'Bearer jwt' }, body: { orderId: ORDER_ID } }, rFail.res);
    expect(rFail.statusCode).toBe(502);
    expect(failComplete).toHaveBeenCalledWith('notif-1', 'claim-1', {
      status: 'failed',
      outcomeCertainty: 'definite',
      templateName: 'text_24h',
      nextRetryAt: null,
      errorCode: '131047',
      errorSummary: 'Window closed',
    });
  });
});

describe('POST /api/whatsapp/custom-send (single + group 24h custom text)', () => {
  const savedEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.WHATSAPP_AUTO_DISPATCH_ENABLED;
    delete process.env.WHATSAPP_MANUAL_API_SEND_ENABLED;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    delete process.env.WHATSAPP_META_API_VERSION;
  });

  afterEach(() => {
    for (const k of Object.keys(process.env)) {
      if (!(k in savedEnv)) delete process.env[k];
    }
    Object.assign(process.env, savedEnv);
  });

  function enableEnv() {
    process.env.WHATSAPP_MANUAL_API_SEND_ENABLED = 'true';
    process.env.WHATSAPP_PHONE_NUMBER_ID = '123456';
    process.env.WHATSAPP_ACCESS_TOKEN = 'tok';
    process.env.WHATSAPP_META_API_VERSION = TEST_GRAPH_VERSION;
  }

  function makeDeps(overrides: Partial<CustomSendDeps> = {}): CustomSendDeps {
    return {
      authenticateStaff: async () => ({
        ok: true,
        staff: { userId: 'staff-1', storeId: 1, role: 'counter' },
      }),
      getStoreSettings: async () => makeSettings({ whatsapp_daily_cap: 0 }),
      isOptedOut: async () => false,
      hasActive24hWindow: async () => true,
      getSentTodayCount: async () => 0,
      recordCustomSend: async () => {},
      createAdapter: () => ({
        providerName: 'mock',
        sendTemplate: vi.fn(async () => ({ kind: 'sent' as const, providerMessageId: 'wamid.UNUSED' })),
        sendText: vi.fn(async () => ({ kind: 'sent' as const, providerMessageId: 'wamid.CUST_1' })),
      }),
      ...overrides,
    };
  }

  it('enforces method, disabled default, auth, and recipient bounds', async () => {
    const handler = createCustomSendHandler(() => makeDeps());

    const r405 = makeMockRes();
    await handler({ method: 'GET', headers: {} }, r405.res);
    expect(r405.statusCode).toBe(405);

    const rDisabled = makeMockRes();
    await handler(
      { method: 'POST', headers: { authorization: 'Bearer jwt' }, body: { recipients: [{ mobile: '9876543210', message: 'Hi' }] } },
      rDisabled.res
    );
    expect(rDisabled.statusCode).toBe(503);

    enableEnv();
    const r401 = makeMockRes();
    await handler({ method: 'POST', headers: {}, body: { recipients: [{ mobile: '9876543210', message: 'Hi' }] } }, r401.res);
    expect(r401.statusCode).toBe(401);

    const r400Empty = makeMockRes();
    await handler({ method: 'POST', headers: { authorization: 'Bearer jwt' }, body: { recipients: [] } }, r400Empty.res);
    expect(r400Empty.statusCode).toBe(400);

    const tooMany = Array.from({ length: 26 }, (_, i) => ({
      mobile: `98765432${String(i).padStart(2, '0')}`,
      message: 'Hi',
    }));
    const r400Many = makeMockRes();
    await handler({ method: 'POST', headers: { authorization: 'Bearer jwt' }, body: { recipients: tooMany } }, r400Many.res);
    expect(r400Many.statusCode).toBe(400);
  });

  it('enforces strict 24h window for groups, STOP opt-out, daily cap, dedupe, and minimal-PII audit', async () => {
    enableEnv();
    const optedOutHash = hashCanonicalMobile('9876543211');
    const openWindowHash = hashCanonicalMobile('9876543210');
    const audits: { mobileHash: string; status: string; messageChars: number }[] = [];
    const sendText = vi.fn(async () => ({ kind: 'sent' as const, providerMessageId: 'wamid.GRP_OK' }));

    const handler = createCustomSendHandler(() =>
      makeDeps({
        getStoreSettings: async () => makeSettings({ whatsapp_daily_cap: 1 }),
        isOptedOut: async (_storeId, h) => h === optedOutHash,
        hasActive24hWindow: async (_storeId, h) => h === openWindowHash,
        recordCustomSend: async (entry) => {
          audits.push({ mobileHash: entry.mobileHash, status: entry.status, messageChars: entry.messageChars });
        },
        createAdapter: () => ({
          providerName: 'mock',
          sendTemplate: vi.fn(async () => ({ kind: 'sent' as const, providerMessageId: 'wamid.UNUSED' })),
          sendText,
        }),
      })
    );

    const rGroup = makeMockRes();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer jwt' },
        body: {
          recipients: [
            { mobile: '9876543210', message: 'Secret text for guest 1' },
            { mobile: '+91 98765 43210', message: 'Duplicate' },
            { mobile: '9876543211', message: 'Blocked STOP' },
            { mobile: '9876543212', message: 'No 24h window' },
          ],
        },
      },
      rGroup.res
    );

    expect(rGroup.statusCode).toBe(200);
    const json = rGroup.jsonBody as {
      summary: { total: number; sent: number; skipped: number; failed: number; ambiguous: number };
      results: { mobileLast4: string; status: string; reason?: string }[];
    };
    expect(json.summary).toEqual({ total: 4, sent: 1, skipped: 3, failed: 0, ambiguous: 0 });
    expect(json.results[0].status).toBe('sent');
    expect(json.results[1].reason).toBe('duplicate_recipient');
    expect(json.results[2].reason).toBe('opted_out');
    expect(json.results[3].reason).toBe('no_active_24h_window');
    expect(sendText).toHaveBeenCalledTimes(1);

    // Ensure response and audit contain zero raw phone numbers or message bodies.
    const serialized = JSON.stringify(rGroup.jsonBody);
    expect(serialized).not.toContain('9876543210');
    expect(serialized).not.toContain('Secret text for guest 1');
    expect(audits).toHaveLength(1);
    expect(audits[0].mobileHash).toBe(openWindowHash);
    expect(audits[0].messageChars).toBe('Secret text for guest 1'.length);
  });

  it('tracks non-STOP inbound windows in webhook and verifies new migration SQL safety', async () => {
    const windows: { storeId: number; last4: string }[] = [];
    const res = await processMetaWebhookEvents(
      {
        statuses: [],
        optOuts: [],
        inboundWindows: [
          { phoneNumberId: 'pn_1', mobileHash: hashCanonicalMobile('9876543215'), mobileLast4: '3215' },
        ],
      },
      {
        phoneNumberStoreMap: new Map([['pn_1', 1]]),
        resolveStoreByPhoneNumberId: async () => null,
        recordStatus: async () => true,
        recordOptOut: async () => true,
        recordInboundWindow: async (w, storeId) => {
          windows.push({ storeId, last4: w.mobileLast4 });
          return true;
        },
      }
    );
    expect(res).toEqual({ ok: true, statusesProcessed: 0, optOutsRecorded: 0 });
    expect(windows).toEqual([{ storeId: 1, last4: '3215' }]);

    const sql = readFileSync(
      resolve(process.cwd(), 'supabase/migrations/20261225034000_whatsapp_custom_24h_windows.sql'),
      'utf8'
    );
    expect(sql).toContain('alter table public.whatsapp_service_windows enable row level security');
    expect(sql).toContain('alter table public.whatsapp_custom_sends enable row level security');
    expect(sql).toContain('public.record_whatsapp_inbound_window');
    expect(sql).toContain('private.is_staff_for_store(store_id)');
    expect(sql).not.toContain('message_body');
  });

  it('supports mode=template for pre-approved templates (hello_world 0-param and parameterized) without requiring 24h window', async () => {
    enableEnv();
    const optedOutHash = hashCanonicalMobile('9876543211');
    const sendTemplate = vi.fn(async () => ({ kind: 'sent' as const, providerMessageId: 'wamid.TPL_OK' }));
    const sendText = vi.fn(async () => ({ kind: 'sent' as const, providerMessageId: 'wamid.UNUSED' }));

    const handler = createCustomSendHandler(() =>
      makeDeps({
        getStoreSettings: async () => makeSettings({ whatsapp_daily_cap: 2 }),
        isOptedOut: async (_storeId, h) => h === optedOutHash,
        // Even with NO open 24h window, approved templates MUST send!
        hasActive24hWindow: async () => false,
        createAdapter: () => ({ providerName: 'mock', sendTemplate, sendText }),
      })
    );

    const badName = makeMockRes();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer jwt' },
        body: { mode: 'template', templateName: 'BAD NAME!', recipients: [{ mobile: '9876543210' }] },
      },
      badName.res
    );
    expect(badName.statusCode).toBe(400);

    const badLang = makeMockRes();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer jwt' },
        body: { mode: 'template', templateName: 'hello_world', languageCode: 'english', recipients: [{ mobile: '9876543210' }] },
      },
      badLang.res
    );
    expect(badLang.statusCode).toBe(400);

    // 0-param hello_world omits components and skips STOP opt-outs
    const rHello = makeMockRes();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer jwt' },
        body: {
          mode: 'template',
          templateName: 'hello_world',
          languageCode: 'en_US',
          recipients: [{ mobile: '9876543210' }, { mobile: '9876543211' }],
        },
      },
      rHello.res
    );
    expect(rHello.statusCode).toBe(200);
    expect(sendText).not.toHaveBeenCalled();
    expect(sendTemplate).toHaveBeenCalledTimes(1);
    expect(sendTemplate).toHaveBeenCalledWith('919876543210', {
      name: 'hello_world',
      language: { code: 'en_US' },
    });
    expect((rHello.jsonBody as { summary: { sent: number; skipped: number } }).summary).toEqual({
      total: 2,
      sent: 1,
      skipped: 1,
      failed: 0,
      ambiguous: 0,
    });

    // Parameterized template hh_order_ready sends sanitized body params
    sendTemplate.mockClear();
    const rReady = makeMockRes();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer jwt' },
        body: {
          mode: 'template',
          templateName: 'hh_order_ready',
          languageCode: 'en',
          recipients: [{ mobile: '9876543210', params: ['HH-007\n', 'Rs  150'] }],
        },
      },
      rReady.res
    );
    expect(rReady.statusCode).toBe(200);
    expect(sendTemplate).toHaveBeenCalledWith('919876543210', {
      name: 'hh_order_ready',
      language: { code: 'en' },
      components: [
        {
          type: 'body',
          parameters: [
            { type: 'text', text: 'HH-007' },
            { type: 'text', text: 'Rs 150' },
          ],
        },
      ],
    });
  });
});

describe('additive SQL migration safety checks', () => {
  it('enforces disabled defaults, non-null retry claim, phone_number_id routing, admin-only opt-out delete, stale recovery, and ignores marketing_consent', () => {
    const sqlPath = resolve(
      process.cwd(),
      'supabase/migrations/20261224094500_whatsapp_order_notifications.sql'
    );
    const sql = readFileSync(sqlPath, 'utf8');

    expect(sql).toContain('whatsapp_auto_enabled boolean not null default false');
    expect(sql).toContain('"received":false,"preparing":false,"ready":false,"completed":false,"cancelled":false');
    expect(sql).toContain('whatsapp_updates_opt_in boolean not null default false');
    expect(sql).toContain("whatsapp_phone_number_id text not null default ''");
    expect(sql).toContain('unique (order_id, event_type)');
    expect(sql).toContain('for update skip locked');
    expect(sql).toContain('and n.next_retry_at is not null');
    expect(sql).not.toContain('n.next_retry_at is null or n.next_retry_at <= now()');
    expect(sql).toContain('public.resolve_store_by_whatsapp_phone_number_id');
    expect(sql).toContain('public.mark_stale_sending_ambiguous');
    expect(sql).toContain("su.role = 'admin'");
    expect(sql).toContain('after insert or update of status on public.orders');
    expect(sql).toContain('alter table public.whatsapp_notifications enable row level security');
    expect(sql).toContain('alter table public.whatsapp_opt_outs enable row level security');
    expect(sql).toContain('private.is_staff_for_store(store_id)');

    const triggerStart = sql.indexOf('create or replace function public.enqueue_order_whatsapp_notification()');
    const triggerEnd = sql.indexOf('drop trigger if exists trg_orders_enqueue_whatsapp');
    const triggerBody = sql.slice(triggerStart, triggerEnd);
    expect(triggerBody).toContain('NEW.whatsapp_updates_opt_in');
    expect(triggerBody).not.toContain('NEW.marketing_consent');
  });
});
