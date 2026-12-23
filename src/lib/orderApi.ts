/**
 * Unified ordering, CRM, POS & feedback API for customer & staff UI.
 */
import { isSupabaseConfigured, supabase } from './supabase';
import {
  DemoOrderError,
  demoExpireStale,
  demoGetMenuItems,
  demoGetOrderStatus,
  demoGetSettings,
  demoListAllOrders,
  demoListCounterOrders,
  demoListFeedback,
  demoMarkOrderReviewSubmitted,
  demoPlaceCounterOrder,
  demoPlaceOrder,
  demoSubmitFeedback,
  demoToggleFeedbackResolved,
  demoToggleMenuItem,
  demoUpdateMenuItemPrice,
  demoUpdateOrder,
  demoUpdateSettings,
} from './demoOrders';
import {
  DEFAULT_STORE_SETTINGS,
  isActiveStatus,
  istDateString,
  maskMobile,
  type FeedbackItem,
  type LiveMenuItem,
  type OrderItem,
  type OrderRecord,
  type OrderSource,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
  type PlaceCounterOrderInput,
  type PlaceOrderInput,
  type RecentOrderRef,
  type StoreSettings,
} from './orderTypes';
import { store } from './storage';

export class OrderApiError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

const RECENT_KEY = 'recentOrders';
const PROFILE_KEY = 'orderProfile';

export function getSavedProfile(): { name: string; mobile: string } {
  return store.get<{ name: string; mobile: string }>(PROFILE_KEY) ?? { name: '', mobile: '' };
}

export function saveProfile(name: string, mobile: string): void {
  store.set(PROFILE_KEY, { name: name.trim(), mobile: mobile.trim() });
}

export function getRecentOrders(): RecentOrderRef[] {
  const list = store.get<RecentOrderRef[]>(RECENT_KEY) ?? [];
  return list.slice(0, 20);
}

export function saveRecentOrder(order: OrderRecord): void {
  const next: RecentOrderRef = {
    id: order.id,
    token_no: order.token_no,
    order_date: order.order_date,
    status: order.status,
    total_paise: order.total_paise,
    created_at: order.created_at,
    items: (order.items ?? []).map((it) => ({
      menu_item_id: it.menu_item_id,
      name: it.name_snapshot,
      qty: it.qty,
    })),
  };
  const rest = getRecentOrders().filter((o) => o.id !== order.id);
  store.set(RECENT_KEY, [next, ...rest].slice(0, 20));
}

export function getLatestActiveOrder(): RecentOrderRef | null {
  const today = istDateString();
  return getRecentOrders().find((o) => (o.order_date === today || isActiveStatus(o.status)) && isActiveStatus(o.status)) ?? null;
}

export async function placeOrder(input: PlaceOrderInput): Promise<OrderRecord> {
  if (!isSupabaseConfigured) {
    try {
      const order = demoPlaceOrder(input);
      saveRecentOrder(order);
      return order;
    } catch (e) {
      if (e instanceof DemoOrderError) throw new OrderApiError(e.code, e.message);
      throw new OrderApiError('unknown', 'Could not place order. Please try again.');
    }
  }

  let res: Response;
  try {
    res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  } catch {
    throw new OrderApiError('network', 'Network error. Please check your connection and try again.');
  }

  const body = (await res.json().catch(() => ({}))) as {
    status?: string;
    order?: OrderRecord;
    error?: { code?: string; message?: string };
  };

  if (!res.ok || !body.order) {
    const code = body.error?.code ?? 'order_failed';
    const message =
      body.error?.message ??
      (code === 'ordering_not_configured'
        ? 'Online ordering server is not configured yet. Please order at the counter.'
        : 'Could not place order. Please try again.');
    throw new OrderApiError(code, message);
  }

  saveRecentOrder(body.order);
  return body.order;
}

export async function placeCounterOrder(input: PlaceCounterOrderInput): Promise<OrderRecord> {
  if (!isSupabaseConfigured || !supabase) {
    try {
      return demoPlaceCounterOrder(input);
    } catch (e) {
      if (e instanceof DemoOrderError) throw new OrderApiError(e.code, e.message);
      throw new OrderApiError('unknown', 'Could not create walk-in order.');
    }
  }

  const { data, error } = await supabase.rpc('place_counter_order', {
    p_customer_name: input.customerName ?? 'Walk-in',
    p_mobile: input.mobile ?? '',
    p_order_type: input.orderType,
    p_table_no: input.tableNo ?? '',
    p_note: input.note ?? '',
    p_items: input.items.map((it) => ({ menu_item_id: it.menuItemId, qty: it.qty })),
    p_payment_method: input.paymentMethod ?? 'pending',
    p_payment_reference: input.paymentReference ?? '',
  });

  if (error || !data) throw new OrderApiError('counter_order_failed', error?.message ?? 'Could not create order.');
  return data as OrderRecord;
}

export async function fetchOrderStatus(orderId: string): Promise<OrderRecord | null> {
  if (!isSupabaseConfigured || !supabase) {
    const o = demoGetOrderStatus(orderId);
    if (o) saveRecentOrder(o);
    return o;
  }

  const { data, error } = await supabase.rpc('get_order_status', { p_order_id: orderId });
  if (error || !data) return null;
  const order = data as OrderRecord;
  saveRecentOrder(order);
  return order;
}

export async function fetchStoreSettings(): Promise<StoreSettings> {
  if (!isSupabaseConfigured || !supabase) {
    return demoGetSettings();
  }
  const { data, error } = await supabase
    .from('store_settings')
    .select(
      'ordering_enabled, pause_message, whatsapp_number, perk_enabled, perk_discount_paise, perk_min_order_paise, perk_headline, opening_hours, updated_at'
    )
    .eq('id', 1)
    .maybeSingle();
  if (error || !data) return { ...DEFAULT_STORE_SETTINGS };
  return { ...DEFAULT_STORE_SETTINGS, ...(data as Partial<StoreSettings>) };
}

export async function updateStoreSettings(patch: Partial<StoreSettings>): Promise<StoreSettings> {
  if (!isSupabaseConfigured || !supabase) {
    return demoUpdateSettings(patch);
  }
  const { data, error } = await supabase
    .from('store_settings')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', 1)
    .select(
      'ordering_enabled, pause_message, whatsapp_number, perk_enabled, perk_discount_paise, perk_min_order_paise, perk_headline, opening_hours, updated_at'
    )
    .single();
  if (error || !data) throw new OrderApiError('update_failed', error?.message ?? 'Could not update settings.');
  return { ...DEFAULT_STORE_SETTINGS, ...(data as Partial<StoreSettings>) };
}

export async function fetchLiveMenuItems(): Promise<LiveMenuItem[]> {
  if (!isSupabaseConfigured || !supabase) {
    return demoGetMenuItems();
  }
  const { data, error } = await supabase
    .from('menu_items')
    .select('id, dish_id, name, category, variant_label, price_paise, available, sort_order')
    .order('sort_order', { ascending: true });
  if (error || !data) return [];
  return data as LiveMenuItem[];
}

export async function toggleMenuItemAvailability(id: string, available: boolean): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    demoToggleMenuItem(id, available);
    return;
  }
  const { error } = await supabase
    .from('menu_items')
    .update({ available, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw new OrderApiError('update_failed', error.message);
}

export async function updateMenuItemPrice(id: string, pricePaise: number): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    demoUpdateMenuItemPrice(id, pricePaise);
    return;
  }
  const { error } = await supabase
    .from('menu_items')
    .update({ price_paise: Math.max(100, Math.round(pricePaise)), updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw new OrderApiError('update_failed', error.message);
}

export async function checkStaffMembership(userId: string): Promise<{ displayName: string; role: string } | null> {
  if (!isSupabaseConfigured || !supabase) {
    return { displayName: 'Demo Staff', role: 'admin' };
  }
  const { data, error } = await supabase
    .from('staff_users')
    .select('display_name, role')
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return { displayName: data.display_name as string, role: data.role as string };
}

interface RawOrderRow {
  id: string;
  token_no: number;
  order_date: string;
  customer_name: string;
  mobile: string;
  order_type: 'dine_in' | 'takeaway';
  table_no: string;
  note: string;
  subtotal_paise?: number;
  discount_paise?: number;
  perk_label?: string;
  total_paise: number;
  status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method?: PaymentMethod;
  payment_reference?: string;
  order_source?: OrderSource;
  marketing_consent?: boolean;
  review_code?: string;
  review_submitted_at?: string | null;
  review_verified?: boolean;
  cancel_reason: string;
  accepted_at: string | null;
  ready_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  expires_at: string;
  created_at: string;
  updated_at: string;
  order_items?: OrderItem[];
}

const ORDER_SELECT =
  'id, token_no, order_date, customer_name, mobile, order_type, table_no, note, subtotal_paise, discount_paise, perk_label, total_paise, status, payment_status, payment_method, payment_reference, order_source, marketing_consent, review_code, review_submitted_at, review_verified, cancel_reason, accepted_at, ready_at, completed_at, cancelled_at, expires_at, created_at, updated_at, order_items(id, menu_item_id, name_snapshot, variant_snapshot, unit_price_paise, qty)';

function mapStaffRow(row: RawOrderRow): OrderRecord {
  const subtotal = row.subtotal_paise && row.subtotal_paise > 0 ? row.subtotal_paise : row.total_paise;
  return {
    id: row.id,
    token_no: row.token_no,
    order_date: row.order_date,
    customer_name: row.customer_name,
    mobile: row.mobile,
    mobile_masked: maskMobile(row.mobile),
    order_type: row.order_type,
    table_no: row.table_no,
    note: row.note,
    subtotal_paise: subtotal,
    discount_paise: row.discount_paise ?? 0,
    perk_label: row.perk_label ?? '',
    total_paise: row.total_paise,
    status: row.status,
    payment_status: row.payment_status,
    payment_method: row.payment_method ?? (row.payment_status === 'paid' ? 'cash' : 'pending'),
    payment_reference: row.payment_reference ?? '',
    order_source: row.order_source ?? 'qr',
    marketing_consent: Boolean(row.marketing_consent),
    review_code: row.review_code ?? '',
    review_submitted_at: row.review_submitted_at ?? null,
    review_verified: Boolean(row.review_verified),
    cancel_reason: row.cancel_reason,
    accepted_at: row.accepted_at,
    ready_at: row.ready_at,
    completed_at: row.completed_at,
    cancelled_at: row.cancelled_at,
    expires_at: row.expires_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    items: (row.order_items ?? []).slice().sort((a, b) => a.name_snapshot.localeCompare(b.name_snapshot)),
  };
}

export async function expireStaleOrders(): Promise<number> {
  if (!isSupabaseConfigured || !supabase) return demoExpireStale();
  const { data, error } = await supabase.rpc('expire_stale_orders');
  if (error) return 0;
  return Number(data ?? 0);
}

export async function fetchCounterOrders(): Promise<OrderRecord[]> {
  if (!isSupabaseConfigured || !supabase) return demoListCounterOrders();
  const today = istDateString();
  const { data, error } = await supabase
    .from('orders')
    .select(ORDER_SELECT)
    .or(`order_date.eq.${today},status.in.(received,preparing,ready)`)
    .order('created_at', { ascending: false });

  if (error || !data) throw new OrderApiError('fetch_failed', error?.message ?? 'Failed to load orders.');
  return (data as unknown as RawOrderRow[]).map(mapStaffRow);
}

export async function fetchOrdersByDateRange(fromDate?: string, toDate?: string): Promise<OrderRecord[]> {
  if (!isSupabaseConfigured || !supabase) return demoListAllOrders(fromDate, toDate);
  let q = supabase.from('orders').select(ORDER_SELECT).order('created_at', { ascending: false }).limit(2000);
  if (fromDate) q = q.gte('order_date', fromDate);
  if (toDate) q = q.lte('order_date', toDate);
  const { data, error } = await q;
  if (error || !data) throw new OrderApiError('fetch_failed', error?.message ?? 'Failed to load orders.');
  return (data as unknown as RawOrderRow[]).map(mapStaffRow);
}

export async function broadcastOrderUpdate(orderId: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  try {
    const channel = supabase.channel(`order:${orderId}`);
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        supabase?.removeChannel(channel);
        resolve();
      }, 1500);
      channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          channel
            .send({ type: 'broadcast', event: 'status_updated', payload: { orderId, at: Date.now() } })
            .catch(() => {})
            .finally(() => {
              clearTimeout(timer);
              setTimeout(() => supabase?.removeChannel(channel), 250);
              resolve();
            });
        }
      });
    });
  } catch {
    // Non-fatal: customer page polls every 10s
  }
}

export async function markOrderReviewSubmitted(orderId: string): Promise<OrderRecord | null> {
  if (!orderId) return null;
  if (!isSupabaseConfigured || !supabase) {
    return demoMarkOrderReviewSubmitted(orderId);
  }
  const { data, error } = await supabase.rpc('mark_order_review_submitted', { p_order_id: orderId });
  if (error || !data) return null;
  void broadcastOrderUpdate(orderId);
  return data as OrderRecord;
}

export async function updateCounterOrder(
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
  }
): Promise<OrderRecord> {
  if (!isSupabaseConfigured || !supabase) {
    const updated = demoUpdateOrder(orderId, patch);
    if (!updated) throw new OrderApiError('not_found', 'Order not found.');
    return updated;
  }

  const now = new Date().toISOString();
  const payload: Record<string, unknown> = { updated_at: now };
  if (patch.status) {
    payload.status = patch.status;
    if (patch.status === 'preparing') payload.accepted_at = now;
    if (patch.status === 'ready') payload.ready_at = now;
    if (patch.status === 'completed') payload.completed_at = now;
    if (patch.status === 'cancelled') payload.cancelled_at = now;
  }
  if (patch.payment_status) payload.payment_status = patch.payment_status;
  if (patch.payment_method) payload.payment_method = patch.payment_method;
  if (patch.payment_reference !== undefined) payload.payment_reference = patch.payment_reference;
  if (patch.discount_paise !== undefined) payload.discount_paise = patch.discount_paise;
  if (patch.perk_label !== undefined) payload.perk_label = patch.perk_label;
  if (patch.total_paise !== undefined) payload.total_paise = patch.total_paise;
  if (patch.review_verified !== undefined) payload.review_verified = patch.review_verified;
  if (patch.cancel_reason !== undefined) payload.cancel_reason = patch.cancel_reason;

  const { data, error } = await supabase
    .from('orders')
    .update(payload)
    .eq('id', orderId)
    .select(ORDER_SELECT)
    .single();

  if (error || !data) throw new OrderApiError('update_failed', error?.message ?? 'Could not update order.');
  void broadcastOrderUpdate(orderId);
  return mapStaffRow(data as unknown as RawOrderRow);
}

// ── Private Feedback API ──
export async function submitFeedback(input: {
  cats: string[];
  score: number | null;
  msg: string;
  lang: string;
}): Promise<boolean> {
  if (!isSupabaseConfigured) {
    demoSubmitFeedback(input);
    return true;
  }
  try {
    const res = await fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchFeedbackItems(): Promise<FeedbackItem[]> {
  if (!isSupabaseConfigured || !supabase) return demoListFeedback();
  const { data, error } = await supabase
    .from('feedback')
    .select('id, categories, score, message, lang, resolved, created_at')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error || !data) return [];
  return data as FeedbackItem[];
}

export async function toggleFeedbackResolved(id: string, resolved: boolean): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    demoToggleFeedbackResolved(id, resolved);
    return;
  }
  const { error } = await supabase.from('feedback').update({ resolved }).eq('id', id);
  if (error) throw new OrderApiError('update_failed', error.message);
}
