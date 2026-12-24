/**
 * Local Demo Mode ordering backend (used ONLY when Supabase env vars are not configured).
 * Persists in localStorage and syncs live across tabs via BroadcastChannel.
 */
import { categories, dishes } from '../data/menu';
import {
  DEFAULT_STORE_SETTINGS,
  DEFAULT_WHATSAPP_EVENTS,
  MAX_ACTIVE_PER_MOBILE,
  ORDER_EXPIRE_MINUTES,
  RATE_LIMIT_SECONDS,
  isActiveStatus,
  istDateString,
  maskMobile,
  normalizeMobile,
  validateOrderPayload,
  type FeedbackItem,
  type LiveMenuItem,
  type OrderRecord,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
  type PlaceCounterOrderInput,
  type PlaceOrderInput,
  type StoreSettings,
} from './orderTypes';

const ORDERS_KEY = 'hh.demo.orders.v1';
const SETTINGS_KEY = 'hh.demo.settings.v1';
const STOCK_KEY = 'hh.demo.stock.v1';
const PRICE_KEY = 'hh.demo.prices.v1';
const RATE_KEY = 'hh.demo.rate.v1';
const FEEDBACK_KEY = 'hh.demo.feedback.v1';
const CHANNEL_NAME = 'hh-demo-orders';

interface StoredOrder extends OrderRecord {
  idempotency_key: string;
  mobile: string;
}

type DemoEvent = {
  type: 'orders_changed' | 'settings_changed' | 'stock_changed' | 'feedback_changed';
  orderId?: string;
};

const memStorage = new Map<string, string>();
function readRaw(key: string): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : (memStorage.get(key) ?? null);
  } catch {
    return memStorage.get(key) ?? null;
  }
}
function writeRaw(key: string, val: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, val);
    else memStorage.set(key, val);
  } catch {
    memStorage.set(key, val);
  }
}

function getChannel(): BroadcastChannel | null {
  try {
    return typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;
  } catch {
    return null;
  }
}

function notify(evt: DemoEvent): void {
  const ch = getChannel();
  if (!ch) return;
  try {
    ch.postMessage(evt);
  } catch {
    // ignore
  } finally {
    ch.close();
  }
}

export function subscribeDemoEvents(cb: (evt: DemoEvent) => void): () => void {
  const ch = getChannel();
  const onStorage = (e: StorageEvent) => {
    if (e.key === ORDERS_KEY) cb({ type: 'orders_changed' });
    if (e.key === SETTINGS_KEY) cb({ type: 'settings_changed' });
    if (e.key === STOCK_KEY || e.key === PRICE_KEY) cb({ type: 'stock_changed' });
    if (e.key === FEEDBACK_KEY) cb({ type: 'feedback_changed' });
  };
  if (ch) {
    ch.onmessage = (m) => {
      if (m?.data?.type) cb(m.data as DemoEvent);
    };
  }
  if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);
  return () => {
    if (ch) ch.close();
    if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
  };
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function hydrateOrder(raw: Partial<StoredOrder>): StoredOrder {
  const total = raw.total_paise ?? 0;
  return {
    ...(raw as StoredOrder),
    subtotal_paise: raw.subtotal_paise && raw.subtotal_paise > 0 ? raw.subtotal_paise : total,
    discount_paise: raw.discount_paise ?? 0,
    perk_label: raw.perk_label ?? '',
    payment_method: raw.payment_method ?? (raw.payment_status === 'paid' ? 'cash' : 'pending'),
    payment_reference: raw.payment_reference ?? '',
    order_source: raw.order_source ?? 'qr',
    marketing_consent: Boolean(raw.marketing_consent),
    whatsapp_updates_opt_in: Boolean(raw.whatsapp_updates_opt_in),
    review_code: raw.review_code ?? '',
    review_submitted_at: raw.review_submitted_at ?? null,
    review_verified: Boolean(raw.review_verified),
  };
}

function loadOrders(): StoredOrder[] {
  try {
    const raw = readRaw(ORDERS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<StoredOrder>[]) : [];
    return Array.isArray(parsed) ? parsed.map(hydrateOrder) : [];
  } catch {
    return [];
  }
}

function saveOrders(orders: StoredOrder[]): void {
  writeRaw(ORDERS_KEY, JSON.stringify(orders));
}

function loadMap<T>(key: string): Record<string, T> {
  try {
    const raw = readRaw(key);
    return raw ? (JSON.parse(raw) as Record<string, T>) : {};
  } catch {
    return {};
  }
}

export function demoGetMenuItems(): LiveMenuItem[] {
  const stockOverrides = loadMap<boolean>(STOCK_KEY);
  const priceOverrides = loadMap<number>(PRICE_KEY);
  const catOrder = new Map(categories.map((c, i) => [c.id, i]));
  const ordered = [...dishes].sort((a, b) => (catOrder.get(a.category) ?? 99) - (catOrder.get(b.category) ?? 99));
  const out: LiveMenuItem[] = [];
  let sort = 1;
  for (const d of ordered) {
    for (const v of d.variants) {
      out.push({
        id: v.id,
        dish_id: d.id,
        name: d.name.en,
        category: d.category,
        variant_label: v.label.en,
        price_paise: v.id in priceOverrides ? priceOverrides[v.id] : v.pricePaise,
        available: v.id in stockOverrides ? stockOverrides[v.id] : v.available,
        sort_order: sort++,
      });
    }
  }
  return out;
}

export function demoToggleMenuItem(id: string, available: boolean): void {
  const overrides = loadMap<boolean>(STOCK_KEY);
  overrides[id] = available;
  writeRaw(STOCK_KEY, JSON.stringify(overrides));
  notify({ type: 'stock_changed' });
}

export function demoUpdateMenuItemPrice(id: string, pricePaise: number): void {
  const overrides = loadMap<number>(PRICE_KEY);
  overrides[id] = Math.max(100, Math.round(pricePaise));
  writeRaw(PRICE_KEY, JSON.stringify(overrides));
  notify({ type: 'stock_changed' });
}

export function demoGetSettings(): StoreSettings {
  try {
    const raw = readRaw(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoreSettings>;
      return {
        ...DEFAULT_STORE_SETTINGS,
        ...parsed,
        whatsapp_events: {
          ...DEFAULT_WHATSAPP_EVENTS,
          ...(parsed.whatsapp_events ?? {}),
        },
      };
    }
  } catch {
    // ignore
  }
  return {
    ...DEFAULT_STORE_SETTINGS,
    whatsapp_events: { ...DEFAULT_WHATSAPP_EVENTS },
  };
}

export function demoUpdateSettings(patch: Partial<StoreSettings>): StoreSettings {
  const next: StoreSettings = { ...demoGetSettings(), ...patch, updated_at: new Date().toISOString() };
  writeRaw(SETTINGS_KEY, JSON.stringify(next));
  notify({ type: 'settings_changed' });
  return next;
}

function expireInPlace(orders: StoredOrder[], nowMs: number): boolean {
  let changed = false;
  for (const o of orders) {
    if (o.status === 'received' && new Date(o.expires_at).getTime() <= nowMs) {
      o.status = 'cancelled';
      o.cancel_reason = 'Auto-expired (not accepted within 15 min)';
      o.cancelled_at = new Date(nowMs).toISOString();
      o.updated_at = o.cancelled_at;
      changed = true;
    }
  }
  return changed;
}

function toPublic(o: StoredOrder): OrderRecord {
  const { idempotency_key: _k, mobile: _m, ...rest } = o;
  return { ...rest, mobile: null };
}

function toStaff(o: StoredOrder): OrderRecord {
  const { idempotency_key: _k, ...rest } = o;
  return { ...rest };
}

export class DemoOrderError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export function demoPlaceOrder(input: PlaceOrderInput, now: Date = new Date()): OrderRecord {
  const parsed = validateOrderPayload(input);
  if (!parsed.ok) throw new DemoOrderError('invalid_input', parsed.message);

  const d = parsed.data;
  const nowMs = now.getTime();
  const orders = loadOrders();

  const existing = orders.find((o) => o.idempotency_key === d.idempotencyKey);
  if (existing) {
    if (expireInPlace(orders, nowMs)) saveOrders(orders);
    return toPublic(existing);
  }

  const settings = demoGetSettings();
  if (!settings.ordering_enabled) {
    throw new DemoOrderError(
      'ordering_paused',
      settings.pause_message || 'Online ordering is temporarily paused. Please order at the counter.'
    );
  }

  if (expireInPlace(orders, nowMs)) saveOrders(orders);

  const lastRaw = readRaw(RATE_KEY);
  const lastMs = lastRaw ? Number(lastRaw) : 0;
  if (lastMs > 0 && nowMs - lastMs < RATE_LIMIT_SECONDS * 1000) {
    const waitSec = Math.ceil((RATE_LIMIT_SECONDS * 1000 - (nowMs - lastMs)) / 1000);
    throw new DemoOrderError('rate_limited', `Please wait ${waitSec}s before placing another order.`);
  }

  const activeCount = orders.filter((o) => o.mobile === d.mobile && isActiveStatus(o.status)).length;
  if (activeCount >= MAX_ACTIVE_PER_MOBILE) {
    throw new DemoOrderError(
      'max_active_orders',
      `This mobile number already has ${MAX_ACTIVE_PER_MOBILE} active orders. Please wait for one to finish.`
    );
  }

  const catalog = new Map(demoGetMenuItems().map((m) => [m.id, m]));
  let subtotalPaise = 0;
  const items = d.items.map((line) => {
    const m = catalog.get(line.menu_item_id);
    if (!m) throw new DemoOrderError('invalid_items', 'One of the items in your tray is no longer on the menu.');
    if (!m.available) throw new DemoOrderError('item_unavailable', `${m.name} is currently sold out.`);
    subtotalPaise += m.price_paise * line.qty;
    return {
      id: makeUuid(),
      menu_item_id: m.id,
      name_snapshot: m.name,
      variant_snapshot: m.variant_label,
      unit_price_paise: m.price_paise,
      qty: line.qty,
    };
  });

  // Authoritative perk discount check
  let discountPaise = 0;
  let perkLabel = '';
  if (
    d.claimPerk &&
    settings.perk_enabled &&
    settings.perk_discount_paise > 0 &&
    subtotalPaise >= settings.perk_min_order_paise
  ) {
    discountPaise = Math.min(settings.perk_discount_paise, subtotalPaise - 100);
    perkLabel = 'Regulars Perk';
  }

  const today = istDateString(now);
  const maxToken = orders
    .filter((o) => o.order_date === today)
    .reduce((max, o) => Math.max(max, o.token_no), 0);

  const createdIso = now.toISOString();
  const order: StoredOrder = {
    id: makeUuid(),
    idempotency_key: d.idempotencyKey,
    token_no: maxToken + 1,
    order_date: today,
    customer_name: d.customerName,
    mobile: d.mobile,
    mobile_masked: maskMobile(d.mobile),
    order_type: d.orderType,
    table_no: d.tableNo,
    note: d.note,
    subtotal_paise: subtotalPaise,
    discount_paise: discountPaise,
    perk_label: perkLabel,
    total_paise: subtotalPaise - discountPaise,
    status: 'received',
    payment_status: 'unpaid',
    payment_method: 'pending',
    payment_reference: '',
    order_source: 'qr',
    marketing_consent: d.marketingConsent,
    whatsapp_updates_opt_in: Boolean(d.whatsappUpdatesOptIn),
    review_code: '',
    review_submitted_at: null,
    review_verified: false,
    cancel_reason: '',
    accepted_at: null,
    ready_at: null,
    completed_at: null,
    cancelled_at: null,
    expires_at: new Date(nowMs + ORDER_EXPIRE_MINUTES * 60_000).toISOString(),
    created_at: createdIso,
    updated_at: createdIso,
    items,
  };

  orders.unshift(order);
  saveOrders(orders);
  writeRaw(RATE_KEY, String(nowMs));
  notify({ type: 'orders_changed', orderId: order.id });
  return toPublic(order);
}

export function demoPlaceCounterOrder(input: PlaceCounterOrderInput, now: Date = new Date()): OrderRecord {
  if (!input.items.length) throw new DemoOrderError('invalid_items', 'Add at least one item.');
  const cleanMobile = input.mobile ? normalizeMobile(input.mobile) : '';
  if (input.mobile?.trim() && !cleanMobile) {
    throw new DemoOrderError('invalid_input', 'Enter a valid 10-digit mobile or leave it blank.');
  }

  const catalog = new Map(demoGetMenuItems().map((m) => [m.id, m]));
  let subtotalPaise = 0;
  const items = input.items.map((line) => {
    const m = catalog.get(line.menuItemId);
    if (!m) throw new DemoOrderError('invalid_items', 'Invalid menu item.');
    subtotalPaise += m.price_paise * line.qty;
    return {
      id: makeUuid(),
      menu_item_id: m.id,
      name_snapshot: m.name,
      variant_snapshot: m.variant_label,
      unit_price_paise: m.price_paise,
      qty: line.qty,
    };
  });

  const orders = loadOrders();
  const today = istDateString(now);
  const maxToken = orders
    .filter((o) => o.order_date === today)
    .reduce((max, o) => Math.max(max, o.token_no), 0);

  const payMethod: PaymentMethod =
    input.paymentMethod === 'cash' || input.paymentMethod === 'upi' ? input.paymentMethod : 'pending';
  const payStatus: PaymentStatus = payMethod === 'pending' ? 'unpaid' : 'paid';
  const iso = now.toISOString();

  const order: StoredOrder = {
    id: makeUuid(),
    idempotency_key: makeUuid(),
    token_no: maxToken + 1,
    order_date: today,
    customer_name: input.customerName?.trim() || 'Walk-in',
    mobile: cleanMobile,
    mobile_masked: maskMobile(cleanMobile),
    order_type: input.orderType,
    table_no: input.orderType === 'dine_in' ? (input.tableNo ?? '').trim().toUpperCase() : '',
    note: (input.note ?? '').trim().slice(0, 250),
    subtotal_paise: subtotalPaise,
    discount_paise: 0,
    perk_label: '',
    total_paise: subtotalPaise,
    status: 'preparing',
    payment_status: payStatus,
    payment_method: payMethod,
    payment_reference: (input.paymentReference ?? '').trim().slice(0, 60),
    order_source: 'counter',
    marketing_consent: false,
    whatsapp_updates_opt_in: Boolean(cleanMobile && input.whatsappUpdatesOptIn === true),
    review_code: '',
    review_submitted_at: null,
    review_verified: false,
    cancel_reason: '',
    accepted_at: iso,
    ready_at: null,
    completed_at: null,
    cancelled_at: null,
    expires_at: new Date(now.getTime() + ORDER_EXPIRE_MINUTES * 60_000).toISOString(),
    created_at: iso,
    updated_at: iso,
    items,
  };

  orders.unshift(order);
  saveOrders(orders);
  notify({ type: 'orders_changed', orderId: order.id });
  return toStaff(order);
}

export function demoGetOrderStatus(orderId: string, now: Date = new Date()): OrderRecord | null {
  const orders = loadOrders();
  if (expireInPlace(orders, now.getTime())) saveOrders(orders);
  const found = orders.find((o) => o.id === orderId);
  return found ? toPublic(found) : null;
}

export function demoListCounterOrders(now: Date = new Date()): OrderRecord[] {
  const orders = loadOrders();
  if (expireInPlace(orders, now.getTime())) saveOrders(orders);
  const today = istDateString(now);
  return orders
    .filter((o) => o.order_date === today || isActiveStatus(o.status))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .map(toStaff);
}

export function demoListAllOrders(fromDate?: string, toDate?: string): OrderRecord[] {
  const orders = loadOrders();
  return orders
    .filter((o) => {
      if (fromDate && o.order_date < fromDate) return false;
      if (toDate && o.order_date > toDate) return false;
      return true;
    })
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .map(toStaff);
}

export function demoUpdateOrder(
  orderId: string,
  patch: {
    status?: OrderStatus;
    payment_status?: PaymentStatus;
    payment_method?: PaymentMethod;
    payment_reference?: string;
    discount_paise?: number;
    perk_label?: string;
    total_paise?: number;
    review_verified?: boolean;
    cancel_reason?: string;
  },
  now: Date = new Date()
): OrderRecord | null {
  const orders = loadOrders();
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx < 0) return null;
  const o = orders[idx];
  const iso = now.toISOString();
  if (patch.status && patch.status !== o.status) {
    o.status = patch.status;
    if (patch.status === 'preparing') o.accepted_at = iso;
    if (patch.status === 'ready') o.ready_at = iso;
    if (patch.status === 'completed') o.completed_at = iso;
    if (patch.status === 'cancelled') {
      o.cancelled_at = iso;
      if (patch.cancel_reason !== undefined) o.cancel_reason = patch.cancel_reason;
    }
  }
  if (patch.payment_status) o.payment_status = patch.payment_status;
  if (patch.payment_method) o.payment_method = patch.payment_method;
  if (patch.payment_reference !== undefined) o.payment_reference = patch.payment_reference;
  if (patch.discount_paise !== undefined) o.discount_paise = patch.discount_paise;
  if (patch.perk_label !== undefined) o.perk_label = patch.perk_label;
  if (patch.total_paise !== undefined) o.total_paise = patch.total_paise;
  if (patch.review_verified !== undefined) o.review_verified = patch.review_verified;
  if (patch.status === 'cancelled' && patch.cancel_reason !== undefined) {
    o.cancel_reason = patch.cancel_reason;
  }
  o.updated_at = iso;
  saveOrders(orders);
  notify({ type: 'orders_changed', orderId: o.id });
  return toStaff(o);
}

export function demoMarkOrderReviewSubmitted(orderId: string, now: Date = new Date()): OrderRecord | null {
  const orders = loadOrders();
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx < 0) return null;
  const o = orders[idx];
  if (!o.review_code) {
    const suffix = o.id.replace(/[^a-f0-9]/gi, '').slice(0, 4).toUpperCase().padEnd(4, 'X');
    o.review_code = `REV-${suffix}`;
    o.review_submitted_at = now.toISOString();
    o.updated_at = o.review_submitted_at;
    saveOrders(orders);
    notify({ type: 'orders_changed', orderId: o.id });
  }
  return toPublic(o);
}

export function demoExpireStale(now: Date = new Date()): number {
  const orders = loadOrders();
  let count = 0;
  const nowMs = now.getTime();
  for (const o of orders) {
    if (o.status === 'received' && new Date(o.expires_at).getTime() <= nowMs) {
      o.status = 'cancelled';
      o.cancel_reason = 'Auto-expired (not accepted within 15 min)';
      o.cancelled_at = now.toISOString();
      o.updated_at = o.cancelled_at;
      count++;
    }
  }
  if (count > 0) {
    saveOrders(orders);
    notify({ type: 'orders_changed' });
  }
  return count;
}

// ── Demo Private Feedback Inbox ──
export function demoSubmitFeedback(input: {
  cats: string[];
  score: number | null;
  msg: string;
  lang: string;
}): FeedbackItem {
  const list = demoListFeedback();
  const item: FeedbackItem = {
    id: makeUuid(),
    categories: input.cats,
    score: input.score,
    message: input.msg.trim().slice(0, 1000),
    lang: input.lang,
    resolved: false,
    created_at: new Date().toISOString(),
  };
  writeRaw(FEEDBACK_KEY, JSON.stringify([item, ...list].slice(0, 200)));
  notify({ type: 'feedback_changed' });
  return item;
}

export function demoListFeedback(): FeedbackItem[] {
  try {
    const raw = readRaw(FEEDBACK_KEY);
    const parsed = raw ? (JSON.parse(raw) as FeedbackItem[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function demoToggleFeedbackResolved(id: string, resolved: boolean): void {
  const list = demoListFeedback().map((f) => (f.id === id ? { ...f, resolved } : f));
  writeRaw(FEEDBACK_KEY, JSON.stringify(list));
  notify({ type: 'feedback_changed' });
}

export function demoResetAll(): void {
  writeRaw(ORDERS_KEY, '[]');
  writeRaw(RATE_KEY, '0');
  writeRaw(STOCK_KEY, '{}');
  writeRaw(PRICE_KEY, '{}');
  writeRaw(FEEDBACK_KEY, '[]');
  writeRaw(SETTINGS_KEY, JSON.stringify(DEFAULT_STORE_SETTINGS));
  notify({ type: 'orders_changed' });
  notify({ type: 'stock_changed' });
  notify({ type: 'settings_changed' });
  notify({ type: 'feedback_changed' });
}
