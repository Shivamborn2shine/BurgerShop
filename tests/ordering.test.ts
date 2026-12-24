import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildCustomerProfiles,
  buildCustomerWhatsAppUrl,
  buildDailyWhatsAppReport,
  buildReviewInviteWhatsAppUrl,
  formatToken,
  getCompanionSuggestions,
  maskMobile,
  normalizeMobile,
  renderSegmentMessage,
  toCsv,
  validateOrderPayload,
} from '../src/lib/orderTypes';
import {
  DemoOrderError,
  demoExpireStale,
  demoGetOrderStatus,
  demoListCounterOrders,
  demoListFeedback,
  demoMarkOrderReviewSubmitted,
  demoPlaceCounterOrder,
  demoPlaceOrder,
  demoResetAll,
  demoSubmitFeedback,
  demoToggleFeedbackResolved,
  demoToggleMenuItem,
  demoUpdateOrder,
  demoUpdateSettings,
} from '../src/lib/demoOrders';

const UUID_1 = '11111111-1111-4111-8111-111111111111';
const UUID_2 = '22222222-2222-4222-8222-222222222222';
const UUID_3 = '33333333-3333-4333-8333-333333333333';
const UUID_4 = '44444444-4444-4444-8444-444444444444';

describe('order helpers', () => {
  it('formats daily tokens with HH- prefix and 3-digit padding', () => {
    expect(formatToken(1)).toBe('HH-001');
    expect(formatToken(42)).toBe('HH-042');
    expect(formatToken(128)).toBe('HH-128');
  });

  it('normalizes and validates Indian 10-digit mobile numbers', () => {
    expect(normalizeMobile('9876543210')).toBe('9876543210');
    expect(normalizeMobile('+91 98765 43210')).toBe('9876543210');
    expect(normalizeMobile('09876543210')).toBe('9876543210');
    expect(normalizeMobile('1234567890')).toBe('');
    expect(normalizeMobile('98765')).toBe('');
  });

  it('masks mobile numbers for public token responses', () => {
    expect(maskMobile('9876543210')).toBe('••••••3210');
    expect(maskMobile('')).toBe('Walk-in');
  });

  it('validates order payloads and merges duplicate lines', () => {
    const ok = validateOrderPayload({
      idempotencyKey: UUID_1,
      customerName: '  Rahul   Sharma ',
      mobile: '+91 98765 43210',
      orderType: 'dine_in',
      tableNo: 't-03',
      note: 'Less spicy',
      claimPerk: true,
      marketingConsent: true,
      items: [
        { menuItemId: 'm1-5', qty: 1 },
        { menuItemId: 'm1-5', qty: 2 },
      ],
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.data.customerName).toBe('Rahul Sharma');
      expect(ok.data.mobile).toBe('9876543210');
      expect(ok.data.tableNo).toBe('T-03');
      expect(ok.data.claimPerk).toBe(true);
      expect(ok.data.marketingConsent).toBe(true);
      expect(ok.data.items).toEqual([{ menu_item_id: 'm1-5', qty: 3 }]);
    }

    const bad = validateOrderPayload({
      idempotencyKey: 'not-a-uuid',
      customerName: 'Rahul',
      mobile: '9876543210',
      orderType: 'dine_in',
      items: [{ menuItemId: 'm1-5', qty: 1 }],
    });
    expect(bad.ok).toBe(false);
  });

  it('builds zero-cost wa.me ready notification links', () => {
    const url = buildCustomerWhatsAppUrl('9876543210', 'HH-007', 'Asha', 'ready');
    expect(url.startsWith('https://wa.me/919876543210?text=')).toBe(true);
    expect(decodeURIComponent(url)).toContain('HH-007');
    expect(decodeURIComponent(url)).toContain('READY');
  });

  it('suggests smart companion pairings not already in tray', () => {
    const pairs = getCompanionSuggestions(['m1-5'], () => true);
    expect(pairs.length).toBeGreaterThan(0);
    expect(pairs.length).toBeLessThanOrEqual(3);
    expect(pairs.some((p) => p.dishId === 'm1')).toBe(false);
  });

  it('segments customers, computes enriched intelligence, renders WhatsApp templates, CSV, and daily report', () => {
    const o1 = demoPlaceOrder(
      {
        idempotencyKey: UUID_1,
        customerName: 'Asha',
        mobile: '9876543210',
        orderType: 'dine_in',
        tableNo: 'T-01',
        claimPerk: true,
        marketingConsent: true,
        items: [{ menuItemId: 'm1-10', qty: 1 }], // ₹80 - ₹10 perk = ₹70
      },
      new Date('2026-12-01T13:00:00.000Z') // 18:30 IST = Evening
    );
    const o2 = demoPlaceOrder(
      {
        idempotencyKey: UUID_2,
        customerName: 'Asha',
        mobile: '9876543210',
        orderType: 'takeaway',
        items: [{ menuItemId: 'p1-r', qty: 2 }], // ₹40
      },
      new Date('2026-12-02T13:00:00.000Z')
    );
    const oCancelled = demoPlaceOrder(
      {
        idempotencyKey: UUID_3,
        customerName: 'Asha',
        mobile: '9876543210',
        orderType: 'takeaway',
        items: [{ menuItemId: 'p1-r', qty: 1 }],
      },
      new Date('2026-12-03T13:00:00.000Z')
    );
    const profiles = buildCustomerProfiles(
      [
        { ...o1, mobile: '9876543210' },
        { ...o2, mobile: '9876543210' },
        { ...oCancelled, mobile: '9876543210', status: 'cancelled' },
      ],
      new Date('2026-12-20T10:00:00.000Z')
    );
    expect(profiles.length).toBe(1);
    const p = profiles[0];
    expect(p.visits).toBe(2); // cancelled excluded from visits
    expect(p.orders.length).toBe(3); // cancelled kept in audit history
    expect(p.totalSpentPaise).toBe(11000); // ₹70 + ₹40
    expect(p.avgOrderPaise).toBe(5500);
    expect(p.dineInCount).toBe(1);
    expect(p.takeawayCount).toBe(1);
    expect(p.preferredTimeSlot).toBe('Evening');
    expect(p.perksUsedCount).toBe(1);
    expect(p.totalSavedPaise).toBe(1000);
    expect(p.topDishes[0].name).toBe('Chai');
    expect(p.segments).toContain('momos');
    expect(p.segments).toContain('winback');
    expect(p.segments).toContain('opted_in');

    const msg = renderSegmentMessage('Hi {name}, miss {dish}?', p);
    expect(msg).toBe('Hi Asha, miss Chai?');

    const csv = toCsv(['Name', 'Dish'], [['Asha', 'Steamed Momos, Spicy']]);
    expect(csv).toContain('"Steamed Momos, Spicy"');

    const report = buildDailyWhatsAppReport(
      [{ ...o1, mobile: '9876543210', payment_status: 'paid', payment_method: 'upi' }],
      'Today'
    );
    expect(report).toContain('UPI Paid');
    expect(report).toContain('Steamed Momos');
  });
});

describe('demo ordering engine (mirrors Postgres rules)', () => {
  const baseTime = new Date('2026-12-22T10:00:00.000Z');

  beforeEach(() => {
    demoResetAll();
  });

  it('assigns sequential daily tokens and computes authoritative server-side totals', () => {
    const o1 = demoPlaceOrder(
      {
        idempotencyKey: UUID_1,
        customerName: 'Asha',
        mobile: '9876543210',
        orderType: 'dine_in',
        tableNo: 'T-02',
        items: [{ menuItemId: 'm1-5', qty: 2 }],
      },
      baseTime
    );
    expect(o1.token_no).toBe(1);
    expect(o1.total_paise).toBe(8000);
    expect(o1.mobile).toBeNull();
    expect(o1.mobile_masked).toBe('••••••3210');

    const o2 = demoPlaceOrder(
      {
        idempotencyKey: UUID_2,
        customerName: 'Ravi',
        mobile: '9876543211',
        orderType: 'takeaway',
        items: [{ menuItemId: 'p1-r', qty: 1 }],
      },
      new Date(baseTime.getTime() + 35_000)
    );
    expect(o2.token_no).toBe(2);
    expect(o2.total_paise).toBe(2000);
  });

  it('applies perk discount only when eligible and enabled', () => {
    demoUpdateSettings({ perk_enabled: true, perk_discount_paise: 1000, perk_min_order_paise: 8000 });
    const eligible = demoPlaceOrder(
      {
        idempotencyKey: UUID_1,
        customerName: 'Asha',
        mobile: '9876543210',
        orderType: 'dine_in',
        claimPerk: true,
        items: [{ menuItemId: 'm1-10', qty: 1 }], // ₹80
      },
      baseTime
    );
    expect(eligible.subtotal_paise).toBe(8000);
    expect(eligible.discount_paise).toBe(1000);
    expect(eligible.total_paise).toBe(7000);

    const belowMin = demoPlaceOrder(
      {
        idempotencyKey: UUID_2,
        customerName: 'Ravi',
        mobile: '9876543211',
        orderType: 'takeaway',
        claimPerk: true,
        items: [{ menuItemId: 'p1-r', qty: 1 }], // ₹20
      },
      new Date(baseTime.getTime() + 35_000)
    );
    expect(belowMin.discount_paise).toBe(0);
    expect(belowMin.total_paise).toBe(2000);
  });

  it('supports walk-in counter orders without phone number and instant payment', () => {
    const walkIn = demoPlaceCounterOrder(
      {
        orderType: 'takeaway',
        paymentMethod: 'cash',
        items: [{ menuItemId: 'p1-r', qty: 2 }],
      },
      baseTime
    );
    expect(walkIn.token_no).toBe(1);
    expect(walkIn.order_source).toBe('counter');
    expect(walkIn.payment_status).toBe('paid');
    expect(walkIn.payment_method).toBe('cash');
    expect(walkIn.status).toBe('preparing');
    expect(walkIn.total_paise).toBe(4000);
  });

  it('deduplicates double-taps using idempotencyKey', () => {
    const first = demoPlaceOrder(
      {
        idempotencyKey: UUID_1,
        customerName: 'Asha',
        mobile: '9876543210',
        orderType: 'takeaway',
        items: [{ menuItemId: 'p1-r', qty: 1 }],
      },
      baseTime
    );
    const second = demoPlaceOrder(
      {
        idempotencyKey: UUID_1,
        customerName: 'Asha',
        mobile: '9876543210',
        orderType: 'takeaway',
        items: [{ menuItemId: 'p1-r', qty: 1 }],
      },
      new Date(baseTime.getTime() + 2000)
    );
    expect(second.id).toBe(first.id);
    expect(second.token_no).toBe(1);
    expect(demoListCounterOrders(baseTime).length).toBe(1);
  });

  it('enforces 30s rate limit per device', () => {
    demoPlaceOrder(
      {
        idempotencyKey: UUID_1,
        customerName: 'Asha',
        mobile: '9876543210',
        orderType: 'takeaway',
        items: [{ menuItemId: 'p1-r', qty: 1 }],
      },
      baseTime
    );

    expect(() =>
      demoPlaceOrder(
        {
          idempotencyKey: UUID_2,
          customerName: 'Asha',
          mobile: '9876543210',
          orderType: 'takeaway',
          items: [{ menuItemId: 'p1-r', qty: 1 }],
        },
        new Date(baseTime.getTime() + 10_000)
      )
    ).toThrow(DemoOrderError);
  });

  it('enforces max 3 active orders per mobile', () => {
    for (const [idx, key] of [UUID_1, UUID_2, UUID_3].entries()) {
      demoPlaceOrder(
        {
          idempotencyKey: key,
          customerName: 'Asha',
          mobile: '9876543210',
          orderType: 'takeaway',
          items: [{ menuItemId: 'p1-r', qty: 1 }],
        },
        new Date(baseTime.getTime() + idx * 35_000)
      );
    }

    expect(() =>
      demoPlaceOrder(
        {
          idempotencyKey: UUID_4,
          customerName: 'Asha',
          mobile: '9876543210',
          orderType: 'takeaway',
          items: [{ menuItemId: 'p1-r', qty: 1 }],
        },
        new Date(baseTime.getTime() + 120_000)
      )
    ).toThrow(/3 active orders/);
  });

  it('auto-expires unaccepted orders after 15 minutes and never reuses cancelled tokens', () => {
    const o1 = demoPlaceOrder(
      {
        idempotencyKey: UUID_1,
        customerName: 'Asha',
        mobile: '9876543210',
        orderType: 'takeaway',
        items: [{ menuItemId: 'p1-r', qty: 1 }],
      },
      baseTime
    );

    const after16Min = new Date(baseTime.getTime() + 16 * 60_000);
    expect(demoExpireStale(after16Min)).toBe(1);
    expect(demoGetOrderStatus(o1.id, after16Min)?.status).toBe('cancelled');

    const o2 = demoPlaceOrder(
      {
        idempotencyKey: UUID_2,
        customerName: 'Ravi',
        mobile: '9876543211',
        orderType: 'takeaway',
        items: [{ menuItemId: 'p1-r', qty: 1 }],
      },
      after16Min
    );
    expect(o2.token_no).toBe(2);

    demoUpdateOrder(o2.id, { status: 'cancelled', cancel_reason: 'Duplicate' }, after16Min);
    const o3 = demoPlaceOrder(
      {
        idempotencyKey: UUID_3,
        customerName: 'Meera',
        mobile: '9876543212',
        orderType: 'takeaway',
        items: [{ menuItemId: 'p1-r', qty: 1 }],
      },
      new Date(after16Min.getTime() + 35_000)
    );
    expect(o3.token_no).toBe(3);
  });

  it('rejects orders when ordering is paused or an item is sold out', () => {
    demoUpdateSettings({ ordering_enabled: false, pause_message: 'Closed right now.' });
    expect(() =>
      demoPlaceOrder(
        {
          idempotencyKey: UUID_1,
          customerName: 'Asha',
          mobile: '9876543210',
          orderType: 'takeaway',
          items: [{ menuItemId: 'p1-r', qty: 1 }],
        },
        baseTime
      )
    ).toThrow(/Closed right now/);

    demoUpdateSettings({ ordering_enabled: true });
    demoToggleMenuItem('p1-r', false);
    expect(() =>
      demoPlaceOrder(
        {
          idempotencyKey: UUID_1,
          customerName: 'Asha',
          mobile: '9876543210',
          orderType: 'takeaway',
          items: [{ menuItemId: 'p1-r', qty: 1 }],
        },
        baseTime
      )
    ).toThrow(/sold out/);
  });

  it('stores and resolves private feedback items in demo mode', () => {
    const f = demoSubmitFeedback({ cats: ['slow'], score: 3, msg: 'Chutney was great though', lang: 'en' });
    expect(demoListFeedback().length).toBe(1);
    expect(demoListFeedback()[0].resolved).toBe(false);
    demoToggleFeedbackResolved(f.id, true);
    expect(demoListFeedback()[0].resolved).toBe(true);
  });

  it('builds curated post-meal review WhatsApp invite, issues REV-XXXX code, and applies verified discount at counter', () => {
    const o = demoPlaceOrder(
      {
        idempotencyKey: UUID_1,
        customerName: 'Shivam',
        mobile: '9876543210',
        orderType: 'dine_in',
        tableNo: 'T-01',
        items: [
          { menuItemId: 'm1-10', qty: 1 }, // ₹80
          { menuItemId: 'p1-r', qty: 1 }, // ₹20
        ],
      },
      baseTime
    );
    expect(o.total_paise).toBe(10000);
    expect(o.review_code).toBe('');

    const waUrl = buildReviewInviteWhatsAppUrl(
      { ...o, mobile: '9876543210' },
      'https://thehungerhub.vercel.app',
      1000
    );
    const decoded = decodeURIComponent(waUrl);
    expect(decoded).toContain('Hey Shivam! 💛');
    expect(decoded).toContain('How was your *Steamed Momos & Chai* at The Hunger Hub?');
    expect(decoded).toContain('*₹10 OFF your bill!*');
    expect(decoded).toContain(`code *HH-001* at the counter to claim your reward.`);
    expect(decoded).toContain(`orderId=${o.id}`);

    const submitted = demoMarkOrderReviewSubmitted(o.id, baseTime);
    expect(submitted?.review_code).toMatch(/^REV-[A-F0-9]{4}$/);

    // Idempotent second call returns same code
    const submittedAgain = demoMarkOrderReviewSubmitted(o.id, baseTime);
    expect(submittedAgain?.review_code).toBe(submitted?.review_code);

    // Counter verifies and deducts ₹10
    const verified = demoUpdateOrder(o.id, {
      discount_paise: 1000,
      perk_label: 'Review Verified',
      total_paise: 9000,
      review_verified: true,
    });
    expect(verified?.review_verified).toBe(true);
    expect(verified?.discount_paise).toBe(1000);
    expect(verified?.total_paise).toBe(9000);
  });

  it('keeps transactional whatsappUpdatesOptIn unchecked by default and decoupled from marketingConsent', () => {
    const validatedMarketingOnly = validateOrderPayload({
      idempotencyKey: UUID_1,
      customerName: 'Asha',
      mobile: '9876543210',
      orderType: 'dine_in',
      marketingConsent: true,
      items: [{ menuItemId: 'm1-5', qty: 1 }],
    });
    expect(validatedMarketingOnly.ok).toBe(true);
    if (validatedMarketingOnly.ok) {
      expect(validatedMarketingOnly.data.marketingConsent).toBe(true);
      expect(validatedMarketingOnly.data.whatsappUpdatesOptIn).toBe(false);
    }

    const qrOrder = demoPlaceOrder(
      {
        idempotencyKey: UUID_2,
        customerName: 'Asha',
        mobile: '9876543210',
        orderType: 'takeaway',
        marketingConsent: true,
        items: [{ menuItemId: 'p1-r', qty: 1 }],
      },
      baseTime
    );
    expect(qrOrder.marketing_consent).toBe(true);
    expect(qrOrder.whatsapp_updates_opt_in).toBe(false);

    const qrOptedIn = demoPlaceOrder(
      {
        idempotencyKey: UUID_3,
        customerName: 'Ravi',
        mobile: '9876543211',
        orderType: 'takeaway',
        marketingConsent: false,
        whatsappUpdatesOptIn: true,
        items: [{ menuItemId: 'p1-r', qty: 1 }],
      },
      new Date(baseTime.getTime() + 35_000)
    );
    expect(qrOptedIn.marketing_consent).toBe(false);
    expect(qrOptedIn.whatsapp_updates_opt_in).toBe(true);

    const walkInBlank = demoPlaceCounterOrder(
      {
        orderType: 'takeaway',
        mobile: '',
        whatsappUpdatesOptIn: true,
        items: [{ menuItemId: 'p1-r', qty: 1 }],
      },
      baseTime
    );
    expect(walkInBlank.whatsapp_updates_opt_in).toBe(false);

    const walkInWithMobile = demoPlaceCounterOrder(
      {
        orderType: 'takeaway',
        mobile: '9876543212',
        whatsappUpdatesOptIn: true,
        items: [{ menuItemId: 'p1-r', qty: 1 }],
      },
      baseTime
    );
    expect(walkInWithMobile.whatsapp_updates_opt_in).toBe(true);
  });
});
