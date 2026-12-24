/**
 * Shared ordering types, curated perk copy, pairing suggestions & CRM helpers.
 * No browser-only globals here so Vercel serverless Node functions can import directly.
 */
import { dishes, findVariant } from '../data/menu';

export type OrderStatus = 'received' | 'preparing' | 'ready' | 'completed' | 'cancelled';
export type PaymentStatus = 'unpaid' | 'paid';
export type PaymentMethod = 'pending' | 'cash' | 'upi';
export type OrderType = 'dine_in' | 'takeaway';
export type OrderSource = 'qr' | 'counter';
export type WhatsAppOrderEvent = OrderStatus;
export type WhatsAppEventToggles = Record<WhatsAppOrderEvent, boolean>;
export type WhatsAppNotificationStatus =
  | 'pending'
  | 'sending'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'failed'
  | 'ambiguous'
  | 'skipped';

export interface OrderWhatsAppNotification {
  id: string;
  order_id: string;
  event_type: OrderStatus;
  mobile_last4?: string;
  status: WhatsAppNotificationStatus;
  outcome_certainty: 'definite' | 'ambiguous';
  template_name: string;
  skip_reason: string;
  error_code: string;
  created_at?: string;
  sent_at: string | null;
  delivered_at: string | null;
  read_at: string | null;
  updated_at: string;
}

export interface WhatsAppOptOutSummary {
  mobile_last4: string;
  source: string;
  opted_out_at: string;
}

export interface WhatsAppActiveWindow {
  mobile_hash: string;
  mobile_last4: string;
  last_inbound_at: string;
  window_expires_at: string;
}

export interface CustomWhatsAppSendRecipient {
  mobile: string;
  message: string;
}

export interface CustomWhatsAppTemplateRecipient {
  mobile: string;
  params?: string[];
}

export interface CustomWhatsAppSendResult {
  mobileLast4: string;
  status: 'sent' | 'skipped' | 'failed' | 'ambiguous';
  reason?: string;
  errorCode?: string;
  errorSummary?: string;
  providerMessageId?: string;
}

export type CustomWhatsAppSendResponse =
  | {
      ok: true;
      summary: {
        total: number;
        sent: number;
        skipped: number;
        failed: number;
        ambiguous: number;
      };
      results: CustomWhatsAppSendResult[];
    }
  | {
      ok: false;
      code: string;
      message: string;
    };

export type SendOrderWhatsAppResult =
  | {
      ok: true;
      status: 'sent' | 'already_sent' | 'ambiguous';
      eventType: OrderStatus;
      notificationStatus: WhatsAppNotificationStatus;
      message: string;
    }
  | {
      ok: false;
      code: string;
      message: string;
    };

export const DEFAULT_WHATSAPP_EVENTS: WhatsAppEventToggles = {
  received: false,
  preparing: false,
  ready: false,
  completed: false,
  cancelled: false,
};

export interface OrderItem {
  id?: string;
  menu_item_id: string;
  name_snapshot: string;
  variant_snapshot: string;
  unit_price_paise: number;
  qty: number;
}

export interface OrderRecord {
  id: string;
  token_no: number;
  order_date: string; // YYYY-MM-DD (Asia/Kolkata)
  customer_name: string;
  mobile?: string | null; // only returned to authenticated staff
  mobile_masked: string;
  order_type: OrderType;
  table_no: string;
  note: string;
  subtotal_paise: number;
  discount_paise: number;
  perk_label: string;
  total_paise: number;
  status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod;
  payment_reference: string;
  order_source: OrderSource;
  marketing_consent: boolean;
  whatsapp_updates_opt_in?: boolean;
  review_code?: string;
  review_submitted_at?: string | null;
  review_verified?: boolean;
  cancel_reason: string;
  accepted_at?: string | null;
  ready_at?: string | null;
  completed_at?: string | null;
  cancelled_at?: string | null;
  expires_at: string;
  created_at: string;
  updated_at?: string;
  items: OrderItem[];
}

export interface PlaceOrderItemInput {
  menuItemId: string;
  qty: number;
}

export interface PlaceOrderInput {
  idempotencyKey: string;
  customerName: string;
  mobile: string;
  orderType: OrderType;
  tableNo?: string;
  note?: string;
  items: PlaceOrderItemInput[];
  claimPerk?: boolean;
  marketingConsent?: boolean;
  whatsappUpdatesOptIn?: boolean;
}

export interface PlaceCounterOrderInput {
  customerName?: string;
  mobile?: string;
  orderType: OrderType;
  tableNo?: string;
  note?: string;
  items: PlaceOrderItemInput[];
  paymentMethod?: PaymentMethod;
  paymentReference?: string;
  whatsappUpdatesOptIn?: boolean;
}

export interface RecentOrderRef {
  id: string;
  token_no: number;
  order_date: string;
  status: OrderStatus;
  total_paise: number;
  created_at: string;
  items?: { menu_item_id: string; name: string; qty: number }[];
}

export interface StoreSettings {
  ordering_enabled: boolean;
  pause_message: string;
  whatsapp_number: string;
  perk_enabled: boolean;
  perk_discount_paise: number;
  perk_min_order_paise: number;
  perk_headline: string;
  opening_hours: string;
  whatsapp_auto_enabled?: boolean;
  whatsapp_events?: WhatsAppEventToggles;
  whatsapp_daily_cap?: number;
  updated_at?: string;
}

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  ordering_enabled: true,
  pause_message: '',
  whatsapp_number: '',
  perk_enabled: true,
  perk_discount_paise: 1000, // ₹10 off
  perk_min_order_paise: 8000, // min ₹80
  perk_headline: 'Good food deserves loud love — claim ₹10 off & share your honest bite while we cook!',
  opening_hours: '',
  whatsapp_auto_enabled: false,
  whatsapp_events: { ...DEFAULT_WHATSAPP_EVENTS },
  whatsapp_daily_cap: 0,
};

/** 5 curated catchy headlines the owner can switch between in /counter. */
export const PERK_HEADLINES: string[] = [
  'Good food deserves loud love — claim ₹10 off & share your honest bite while we cook!',
  'Plot twist: your food tastes even better with ₹10 off. Unlock it & tell Dehradun how we did!',
  'Your table’s secret perk just unlocked — ₹10 off today, zero hassle, pure crunch.',
  'Fresh momos, warm vibes, lighter bill! Grab ₹10 off & drop your honest review while it sizzles.',
  'Become a Hunger Hub regular in 20 seconds — take ₹10 off & help other foodies find us!',
];

export interface LiveMenuItem {
  id: string;
  dish_id: string;
  name: string;
  category: string;
  variant_label: string;
  price_paise: number;
  available: boolean;
  sort_order: number;
}

export interface FeedbackItem {
  id: string;
  categories: string[];
  score: number | null;
  message: string;
  lang: string;
  resolved: boolean;
  created_at: string;
}

export const ORDER_EXPIRE_MINUTES = 15;
export const MAX_ACTIVE_PER_MOBILE = 3;
export const RATE_LIMIT_SECONDS = 30;
export const TABLE_OPTIONS = ['T-01', 'T-02', 'T-03', 'T-04'];
export const CANCEL_REASONS = [
  'Customer did not confirm',
  'Item sold out',
  'Duplicate order',
  'Kitchen closing',
];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value.trim());
}

export function formatToken(tokenNo: number): string {
  const n = Math.max(1, Math.floor(Number(tokenNo) || 0));
  return `HH-${String(n).padStart(3, '0')}`;
}

export function normalizeMobile(raw: string): string {
  let digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : '';
}

export function maskMobile(mobile: string): string {
  const digits = String(mobile ?? '').replace(/\D/g, '');
  return digits.length >= 4 ? `••••••${digits.slice(-4)}` : 'Walk-in';
}

export function istDateString(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function isActiveStatus(status: OrderStatus): boolean {
  return status === 'received' || status === 'preparing' || status === 'ready';
}

export function formatTimeIST(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function formatElapsed(iso: string, nowMs: number = Date.now()): { label: string; minutes: number } {
  const minutes = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return { label: 'Just now', minutes: 0 };
  if (minutes < 60) return { label: `${minutes}m`, minutes };
  return { label: `${Math.floor(minutes / 60)}h ${minutes % 60}m`, minutes };
}

export type ValidationResult =
  | {
      ok: true;
      data: {
        idempotencyKey: string;
        customerName: string;
        mobile: string;
        orderType: OrderType;
        tableNo: string;
        note: string;
        claimPerk: boolean;
        marketingConsent: boolean;
        whatsappUpdatesOptIn: boolean;
        items: { menu_item_id: string; qty: number }[];
      };
    }
  | { ok: false; field: string; message: string };

export function validateOrderPayload(input: unknown): ValidationResult {
  if (!input || typeof input !== 'object') {
    return { ok: false, field: 'body', message: 'Invalid order request.' };
  }
  const b = input as Record<string, unknown>;

  const idempotencyKey = typeof b.idempotencyKey === 'string' ? b.idempotencyKey.trim() : '';
  if (!isUuid(idempotencyKey)) {
    return { ok: false, field: 'idempotencyKey', message: 'Missing or invalid order key. Please retry.' };
  }

  const customerName = typeof b.customerName === 'string' ? b.customerName.trim().replace(/\s+/g, ' ') : '';
  if (customerName.length < 1 || customerName.length > 80) {
    return { ok: false, field: 'customerName', message: 'Please enter your name (1–80 characters).' };
  }

  const mobile = normalizeMobile(typeof b.mobile === 'string' ? b.mobile : '');
  if (!mobile) {
    return { ok: false, field: 'mobile', message: 'Please enter a valid 10-digit Indian mobile number.' };
  }

  const orderType = b.orderType === 'dine_in' || b.orderType === 'takeaway' ? b.orderType : null;
  if (!orderType) {
    return { ok: false, field: 'orderType', message: 'Choose Dine-in or Takeaway.' };
  }

  const rawTable = typeof b.tableNo === 'string' ? b.tableNo.trim().toUpperCase() : '';
  const tableNo = orderType === 'dine_in' ? rawTable.slice(0, 16) : '';
  const note = typeof b.note === 'string' ? b.note.trim().slice(0, 250) : '';
  const claimPerk = Boolean(b.claimPerk);
  const marketingConsent = Boolean(b.marketingConsent);
  // Explicit separate transactional opt-in; NEVER derive from marketingConsent.
  const whatsappUpdatesOptIn = b.whatsappUpdatesOptIn === true;

  if (!Array.isArray(b.items) || b.items.length === 0) {
    return { ok: false, field: 'items', message: 'Your tray is empty.' };
  }
  if (b.items.length > 30) {
    return { ok: false, field: 'items', message: 'Too many separate items in one order (max 30).' };
  }

  const merged = new Map<string, number>();
  for (const raw of b.items) {
    if (!raw || typeof raw !== 'object') {
      return { ok: false, field: 'items', message: 'Invalid item in tray.' };
    }
    const line = raw as Record<string, unknown>;
    const id = typeof line.menuItemId === 'string'
      ? line.menuItemId.trim()
      : typeof line.menu_item_id === 'string'
        ? line.menu_item_id.trim()
        : '';
    const qty = Number(line.qty);
    if (!id || !Number.isInteger(qty) || qty < 1 || qty > 20) {
      return { ok: false, field: 'items', message: 'Each item must have a valid quantity (1–20).' };
    }
    const nextQty = (merged.get(id) ?? 0) + qty;
    if (nextQty > 20) {
      return { ok: false, field: 'items', message: 'Maximum quantity per item is 20.' };
    }
    merged.set(id, nextQty);
  }

  return {
    ok: true,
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

export function buildCustomerWhatsAppUrl(
  mobile: string,
  tokenCode: string,
  customerName: string,
  status: OrderStatus
): string {
  const clean = normalizeMobile(mobile);
  if (!clean) return '';
  const name = customerName.trim() || 'there';
  let text = `Hi ${name}, update on your The Hunger Hub order ${tokenCode}.`;
  if (status === 'received') {
    text = `Hi ${name}, we received your order ${tokenCode} at The Hunger Hub. Please confirm at the counter so we can start preparing it!`;
  } else if (status === 'preparing') {
    text = `Hi ${name}, your order ${tokenCode} at The Hunger Hub is being prepared fresh right now!`;
  } else if (status === 'ready') {
    text = `Hi ${name}, your order ${tokenCode} is READY at The Hunger Hub counter! Please collect it and pay at the counter. Enjoy your meal!`;
  } else if (status === 'completed') {
    text = `Thanks for ordering from The Hunger Hub (${tokenCode}), ${name}! Hope you enjoyed it.`;
  } else if (status === 'cancelled') {
    text = `Hi ${name}, your order ${tokenCode} at The Hunger Hub was cancelled. Please speak with our counter staff if you need help.`;
  }
  return `https://wa.me/91${clean}?text=${encodeURIComponent(text)}`;
}

/**
 * Curated post-meal WhatsApp invite listing the guest's exact ordered dishes,
 * the counter discount amount, and their pre-filled 4-step /review link.
 */
export function buildReviewInviteWhatsAppUrl(
  order: OrderRecord,
  origin: string,
  discountPaise: number
): string {
  const clean = normalizeMobile(order.mobile ?? '');
  if (!clean) return '';
  const name = order.customer_name.trim() || 'friend';
  const token = formatToken(order.token_no);
  const dishNames = order.items.map((it) => it.name_snapshot);
  const dishSummary =
    dishNames.length === 0
      ? 'your order'
      : dishNames.length === 1
        ? dishNames[0]
        : `${dishNames.slice(0, -1).join(', ')} & ${dishNames[dishNames.length - 1]}`;

  const dishIds = [
    ...new Set(
      order.items
        .map((it) => findVariant(it.menu_item_id)?.dish.id)
        .filter((x): x is string => Boolean(x))
    ),
  ];
  const baseOrigin = (origin || 'https://thehungerhub.vercel.app').replace(/\/$/, '');
  const reviewUrl = dishIds.length
    ? `${baseOrigin}/review?dishes=${encodeURIComponent(dishIds.join(','))}&from=order&token=${encodeURIComponent(token)}&orderId=${encodeURIComponent(order.id)}`
    : `${baseOrigin}/review?orderId=${encodeURIComponent(order.id)}&token=${encodeURIComponent(token)}`;

  const discountRupees = Math.max(0, Math.round(discountPaise / 100));
  const rewardLine =
    discountRupees > 0
      ? `Take a few seconds to share your honest feedback and get *₹${discountRupees} OFF your bill!* 🎉`
      : 'Take a few seconds to share your honest feedback! 🎉';

  const text = [
    `Hey ${name}! 💛`,
    '',
    `How was your *${dishSummary}* at The Hunger Hub?`,
    '',
    rewardLine,
    '',
    `⭐ Review here: ${reviewUrl}`,
    '',
    discountRupees > 0
      ? `Show your submitted review and code *${token}* at the counter to claim your reward.`
      : `Thank you for dining with us (${token})!`,
  ].join('\n');

  return `https://wa.me/91${clean}?text=${encodeURIComponent(text)}`;
}

// ── Smart Pre-Confirm Companion Pairing Suggestions ──
export interface CompanionSuggestion {
  variantId: string;
  dishId: string;
  name: string;
  category: string;
  variantLabel: string;
  pricePaise: number;
  reason: string;
}

export function getCompanionSuggestions(
  trayVariantIds: string[],
  isAvailable: (variantId: string, fallback?: boolean) => boolean,
  getPricePaise?: (variantId: string, fallback: number) => number,
  maxItems = 3
): CompanionSuggestion[] {
  const inTrayDishes = new Set<string>();
  const inTrayCats = new Set<string>();
  for (const vid of trayVariantIds) {
    const f = findVariant(vid);
    if (f) {
      inTrayDishes.add(f.dish.id);
      inTrayCats.add(f.dish.category);
    }
  }

  const hasDrink = inTrayCats.has('breakfast') && trayVariantIds.some((id) => ['p1-r', 'p2-r', 'p10-r', 'p3-r'].includes(id));
  const hasFries = inTrayCats.has('fries');
  const hasMomos = inTrayCats.has('momos');
  const hasSoup = inTrayCats.has('soup');

  const candidateIds: { dishId: string; variantId: string; reason: string }[] = [];

  if (!hasDrink) {
    candidateIds.push(
      { dishId: 'p2', variantId: 'p2-r', reason: 'Best with snacks' },
      { dishId: 'p1', variantId: 'p1-r', reason: '₹20 classic add-on' },
      { dishId: 'p3', variantId: 'p3-r', reason: 'Hot pick' }
    );
  }
  if (!hasFries && (hasMomos || inTrayCats.has('burgers') || inTrayCats.has('wraps') || inTrayCats.has('sandwiches'))) {
    candidateIds.push(
      { dishId: 's4', variantId: 's4-r', reason: 'Crispy favourite' },
      { dishId: 's3', variantId: 's3-r', reason: 'Great to share' }
    );
  }
  if (!hasMomos) {
    candidateIds.push(
      { dishId: 'm1', variantId: 'm1-5', reason: 'Most ordered' },
      { dishId: 'm5', variantId: 'm5-5', reason: 'Extra crunchy' }
    );
  }
  if (!hasSoup && (inTrayCats.has('chinese') || inTrayCats.has('bowls'))) {
    candidateIds.push({ dishId: 'u1', variantId: 'u1-r', reason: 'Warm starter' });
  }
  if (candidateIds.length < 3) {
    candidateIds.push(
      { dishId: 'b1', variantId: 'b1-r', reason: 'Quick bite' },
      { dishId: 'x1', variantId: 'x1-h', reason: 'Crispy side' }
    );
  }

  const out: CompanionSuggestion[] = [];
  const seen = new Set<string>();
  for (const c of candidateIds) {
    if (out.length >= maxItems) break;
    if (inTrayDishes.has(c.dishId) || seen.has(c.dishId)) continue;
    const dish = dishes.find((d) => d.id === c.dishId);
    const variant = dish?.variants.find((v) => v.id === c.variantId);
    if (!dish || !variant || !isAvailable(variant.id, variant.available)) continue;
    seen.add(c.dishId);
    out.push({
      variantId: variant.id,
      dishId: dish.id,
      name: dish.name.en,
      category: dish.category,
      variantLabel: variant.label.en,
      pricePaise: getPricePaise ? getPricePaise(variant.id, variant.pricePaise) : variant.pricePaise,
      reason: c.reason,
    });
  }
  return out;
}

// ── Customer Intelligence & Psychological WhatsApp Marketing ──
export type CustomerSegment =
  | 'all'
  | 'momos'
  | 'chinese'
  | 'burgers_fries'
  | 'chai_snacks'
  | 'vip'
  | 'winback'
  | 'opted_in';

export type TimeSlot = 'Morning' | 'Afternoon' | 'Evening' | 'Night';

export interface CustomerProfile {
  mobile: string;
  name: string;
  visits: number;
  totalSpentPaise: number;
  avgOrderPaise: number;
  firstVisitIso: string;
  lastVisitIso: string;
  daysSinceLastVisit: number;
  dineInCount: number;
  takeawayCount: number;
  preferredTimeSlot: TimeSlot;
  perksUsedCount: number;
  totalSavedPaise: number;
  favoriteDish: string;
  favoriteCategory: string;
  topDishes: { name: string; qty: number }[];
  segments: CustomerSegment[];
  marketingConsent: boolean;
  orders: OrderRecord[];
}

export const SEGMENT_LABELS: Record<CustomerSegment, string> = {
  all: 'All Guests',
  momos: 'Momo Lovers',
  chinese: 'Noodles & Chinese',
  burgers_fries: 'Burgers & Fries',
  chai_snacks: 'Chai & Snacks',
  vip: 'Repeat VIPs (3+)',
  winback: 'Win-Back (14d+)',
  opted_in: 'WhatsApp Opt-In',
};

export const SEGMENT_TEMPLATES: Record<CustomerSegment, string> = {
  all: 'Hey {name}! Evening cravings calling? Fresh {dish} is sizzling right now at The Hunger Hub. Drop by today & say hi!',
  momos: 'Hey {name}! That steaming plate of {dish} with spicy chutney is calling your name tonight at The Hunger Hub. Swing by with friends!',
  chinese: 'Hi {name}! Hot wok alert at The Hunger Hub — fresh {dish} is ready to toss on demand. Ready for a proper spice kick tonight?',
  burgers_fries: 'Hey {name}! Crispy, cheesy, fresh off the griddle — your favourite {dish} is waiting at The Hunger Hub. Treat yourself today!',
  chai_snacks: 'Hey {name}! Nothing beats hot chai & fresh {dish} after a long day. Your usual table at The Hunger Hub is calling!',
  vip: 'Hey {name}! Thank you for being one of our favourite regulars at The Hunger Hub ❤️ Show this message on your next visit for a special VIP treat with your {dish}!',
  winback: 'Hey {name}, we missed you at The Hunger Hub! It’s been a while since your last {dish} — come back this week and get ₹15 off on orders above ₹100 (show this text at counter)!',
  opted_in: 'Hi {name}! Hunger Hub Insider drop: fresh {dish} & hot snacks ready all evening. Bring a friend and turn a regular evening into a great one!',
};

function getIstTimeSlot(iso: string): TimeSlot {
  try {
    const hourStr = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      hour12: false,
    }).format(new Date(iso));
    const h = Number(hourStr) % 24;
    if (h >= 5 && h < 12) return 'Morning';
    if (h >= 12 && h < 17) return 'Afternoon';
    if (h >= 17 && h < 22) return 'Evening';
    return 'Night';
  } catch {
    return 'Evening';
  }
}

export function buildCustomerProfiles(orders: OrderRecord[], now: Date = new Date()): CustomerProfile[] {
  const map = new Map<
    string,
    {
      name: string;
      visits: number;
      totalSpentPaise: number;
      firstVisitIso: string;
      lastVisitIso: string;
      dineInCount: number;
      takeawayCount: number;
      perksUsedCount: number;
      totalSavedPaise: number;
      consent: boolean;
      dishCounts: Map<string, number>;
      catCounts: Map<string, number>;
      slotCounts: Map<TimeSlot, number>;
      orders: OrderRecord[];
    }
  >();

  for (const o of orders) {
    const mobile = normalizeMobile(o.mobile ?? '');
    if (!mobile) continue;
    let entry = map.get(mobile);
    if (!entry) {
      entry = {
        name: o.customer_name || 'Guest',
        visits: 0,
        totalSpentPaise: 0,
        firstVisitIso: o.created_at,
        lastVisitIso: o.created_at,
        dineInCount: 0,
        takeawayCount: 0,
        perksUsedCount: 0,
        totalSavedPaise: 0,
        consent: false,
        dishCounts: new Map(),
        catCounts: new Map(),
        slotCounts: new Map(),
        orders: [],
      };
      map.set(mobile, entry);
    }

    // Keep ALL orders (including cancelled) on the customer's audit history timeline
    entry.orders.push(o);
    if (o.marketing_consent) entry.consent = true;

    const orderMs = new Date(o.created_at).getTime();
    if (orderMs < new Date(entry.firstVisitIso).getTime()) {
      entry.firstVisitIso = o.created_at;
    }
    if (orderMs >= new Date(entry.lastVisitIso).getTime()) {
      entry.lastVisitIso = o.created_at;
      if (o.customer_name) entry.name = o.customer_name;
    }

    // Exclude cancelled orders from spend, visits & preference analytics
    if (o.status === 'cancelled') continue;

    entry.visits += 1;
    entry.totalSpentPaise += o.total_paise;
    if (o.order_type === 'dine_in') entry.dineInCount += 1;
    else entry.takeawayCount += 1;
    if (o.discount_paise > 0) {
      entry.perksUsedCount += 1;
      entry.totalSavedPaise += o.discount_paise;
    }
    const slot = getIstTimeSlot(o.created_at);
    entry.slotCounts.set(slot, (entry.slotCounts.get(slot) ?? 0) + 1);

    for (const item of o.items) {
      entry.dishCounts.set(item.name_snapshot, (entry.dishCounts.get(item.name_snapshot) ?? 0) + item.qty);
      const found = findVariant(item.menu_item_id);
      if (found) {
        const cat = found.dish.category;
        entry.catCounts.set(cat, (entry.catCounts.get(cat) ?? 0) + item.qty);
      }
    }
  }

  const nowMs = now.getTime();
  const profiles: CustomerProfile[] = [];
  for (const [mobile, entry] of map.entries()) {
    const topDishes = Array.from(entry.dishCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, qty]) => ({ name, qty }));
    const favoriteDish = topDishes[0]?.name ?? 'Momos';
    const favoriteCategory =
      Array.from(entry.catCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'momos';
    const preferredTimeSlot: TimeSlot =
      Array.from(entry.slotCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Evening';
    const daysSinceLastVisit = Math.max(
      0,
      Math.floor((nowMs - new Date(entry.lastVisitIso).getTime()) / (24 * 60 * 60_000))
    );

    const segments: CustomerSegment[] = ['all'];
    if (entry.catCounts.has('momos')) segments.push('momos');
    if (entry.catCounts.has('chinese') || entry.catCounts.has('bowls') || entry.catCounts.has('pasta')) {
      segments.push('chinese');
    }
    if (
      entry.catCounts.has('burgers') ||
      entry.catCounts.has('fries') ||
      entry.catCounts.has('wraps') ||
      entry.catCounts.has('sandwiches')
    ) {
      segments.push('burgers_fries');
    }
    if (entry.catCounts.has('breakfast') || entry.catCounts.has('soup') || entry.catCounts.has('specials')) {
      segments.push('chai_snacks');
    }
    if (entry.visits >= 3) segments.push('vip');
    if (entry.visits > 0 && daysSinceLastVisit >= 14) segments.push('winback');
    if (entry.consent) segments.push('opted_in');

    const sortedOrders = entry.orders
      .slice()
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    profiles.push({
      mobile,
      name: entry.name,
      visits: entry.visits,
      totalSpentPaise: entry.totalSpentPaise,
      avgOrderPaise: entry.visits > 0 ? Math.round(entry.totalSpentPaise / entry.visits) : 0,
      firstVisitIso: entry.firstVisitIso,
      lastVisitIso: entry.lastVisitIso,
      daysSinceLastVisit,
      dineInCount: entry.dineInCount,
      takeawayCount: entry.takeawayCount,
      preferredTimeSlot,
      perksUsedCount: entry.perksUsedCount,
      totalSavedPaise: entry.totalSavedPaise,
      favoriteDish,
      favoriteCategory,
      topDishes,
      segments,
      marketingConsent: entry.consent,
      orders: sortedOrders,
    });
  }

  return profiles.sort((a, b) => b.totalSpentPaise - a.totalSpentPaise || b.orders.length - a.orders.length);
}

export function renderSegmentMessage(template: string, profile: Pick<CustomerProfile, 'name' | 'favoriteDish'>): string {
  return template
    .replace(/\{name\}/g, profile.name.trim() || 'friend')
    .replace(/\{dish\}/g, profile.favoriteDish || 'Momos');
}

export function buildMarketingWhatsAppUrl(mobile: string, message: string): string {
  const clean = normalizeMobile(mobile);
  if (!clean) return '';
  return `https://wa.me/91${clean}?text=${encodeURIComponent(message)}`;
}

function escapeCsvCell(val: string | number | boolean): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(headers: string[], rows: (string | number | boolean)[][]): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return lines.join('\r\n');
}

export function buildDailyWhatsAppReport(orders: OrderRecord[], label: string): string {
  const valid = orders.filter((o) => o.status !== 'cancelled');
  const cancelled = orders.length - valid.length;
  const cash = valid
    .filter((o) => o.payment_status === 'paid' && o.payment_method === 'cash')
    .reduce((s, o) => s + o.total_paise, 0);
  const upi = valid
    .filter((o) => o.payment_status === 'paid' && o.payment_method === 'upi')
    .reduce((s, o) => s + o.total_paise, 0);
  const otherPaid = valid
    .filter((o) => o.payment_status === 'paid' && o.payment_method === 'pending')
    .reduce((s, o) => s + o.total_paise, 0);
  const unpaid = valid
    .filter((o) => o.payment_status === 'unpaid')
    .reduce((s, o) => s + o.total_paise, 0);
  const discounts = valid.reduce((s, o) => s + (o.discount_paise || 0), 0);
  const total = cash + upi + otherPaid + unpaid;

  const itemMap = new Map<string, number>();
  for (const o of valid) {
    for (const it of o.items) itemMap.set(it.name_snapshot, (itemMap.get(it.name_snapshot) ?? 0) + it.qty);
  }
  const top3 = Array.from(itemMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, qty]) => `• ${name} (${qty})`)
    .join('\n');

  const fmt = (p: number) => `₹${Math.round(p / 100).toLocaleString('en-IN')}`;
  return [
    `📊 *The Hunger Hub — ${label} Report*`,
    `Orders: ${valid.length} valid (${cancelled} cancelled)`,
    `Gross Sales: ${fmt(total)}`,
    `• Cash Paid: ${fmt(cash)}`,
    `• UPI Paid: ${fmt(upi)}`,
    unpaid > 0 ? `• Unpaid/Pending: ${fmt(unpaid)}` : '',
    discounts > 0 ? `• Perks Given: ${fmt(discounts)}` : '',
    top3 ? `\n🔥 *Top Sellers*\n${top3}` : '',
    `\n— Sent via OneScan360 Counter`,
  ]
    .filter(Boolean)
    .join('\n');
}
