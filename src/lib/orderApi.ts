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
  DEFAULT_WHATSAPP_EVENTS,
  isActiveStatus,
  istDateString,
  maskMobile,
  validateOrderPayload,
  type CustomWhatsAppSendRecipient,
  type CustomWhatsAppSendResponse,
  type CustomWhatsAppTemplateRecipient,
  type FeedbackItem,
  type LiveMenuItem,
  type OrderItem,
  type OrderRecord,
  type OrderSource,
  type OrderStatus,
  type OrderWhatsAppNotification,
  type PaymentMethod,
  type PaymentStatus,
  type PlaceCounterOrderInput,
  type PlaceOrderInput,
  type RecentOrderRef,
  type SendOrderWhatsAppResult,
  type StoreSettings,
  type WhatsAppActiveWindow,
  type WhatsAppOptOutSummary,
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

function mapRpcErrorMessage(message: string): { code: string; message: string } {
  if (message.includes('ORDERING_PAUSED')) {
    return { code: 'ordering_paused', message: 'Online ordering is temporarily paused. Please order at the counter.' };
  }
  if (message.includes('RATE_LIMITED')) {
    return { code: 'rate_limited', message: 'Please wait 30 seconds before placing another order.' };
  }
  if (message.includes('MAX_ACTIVE_ORDERS')) {
    return { code: 'max_active_orders', message: 'This mobile number already has 3 active orders. Please wait for one to finish.' };
  }
  if (message.includes('ITEM_UNAVAILABLE')) {
    const item = message.split('ITEM_UNAVAILABLE:')[1]?.trim() || 'An item';
    return { code: 'item_unavailable', message: `${item} is currently sold out. Please remove it from your tray and try again.` };
  }
  if (message.includes('INVALID_ITEMS')) {
    return { code: 'invalid_items', message: 'Some items in your tray are invalid. Please refresh the menu and try again.' };
  }
  if (message.includes('INVALID_INPUT')) {
    return { code: 'invalid_input', message: 'Please check your name, mobile number, and order details.' };
  }
  return { code: 'order_failed', message: message || 'Could not place order. Please try again.' };
}

function getDeviceKey(): string {
  const existing = store.get<string>('deviceKey');
  if (existing) return existing;
  const created =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `dev:${crypto.randomUUID()}`
      : `dev:${Math.random().toString(36).slice(2)}-${Date.now()}`;
  store.set('deviceKey', created);
  return created;
}

export async function placeOrder(input: PlaceOrderInput): Promise<OrderRecord> {
  if (!isSupabaseConfigured || !supabase) {
    try {
      const order = demoPlaceOrder(input);
      saveRecentOrder(order);
      return order;
    } catch (e) {
      if (e instanceof DemoOrderError) throw new OrderApiError(e.code, e.message);
      throw new OrderApiError('unknown', 'Could not place order. Please try again.');
    }
  }

  // Try /api/orders first (gets real client IP hashing on Vercel).
  // Automatically fall back to direct Supabase RPC when /api/orders isn't mounted (e.g. Vite dev server)
  // or isn't configured with SUPABASE_SECRET_KEY.
  let shouldFallback = false;
  try {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const body = (await res.json().catch(() => ({}))) as {
        status?: string;
        order?: OrderRecord;
        error?: { code?: string; message?: string };
      };
      if (res.ok && body.order) {
        saveRecentOrder(body.order);
        return body.order;
      }
      const code = body.error?.code ?? '';
      if (
        code === 'ordering_not_configured' ||
        res.status === 404 ||
        res.status === 405 ||
        res.status >= 500
      ) {
        shouldFallback = true;
      } else {
        throw new OrderApiError(
          code || 'order_failed',
          body.error?.message ?? 'Could not place order. Please try again.'
        );
      }
    } else {
      shouldFallback = true;
    }
  } catch (err) {
    if (err instanceof OrderApiError) throw err;
    shouldFallback = true;
  }

  if (!shouldFallback) {
    throw new OrderApiError('order_failed', 'Could not place order. Please try again.');
  }

  const validation = validateOrderPayload(input);
  if (!validation.ok) {
    throw new OrderApiError('invalid_input', validation.message);
  }
  const d = validation.data;
  const baseRpcArgs = {
    p_idempotency_key: d.idempotencyKey,
    p_customer_name: d.customerName,
    p_mobile: d.mobile,
    p_order_type: d.orderType,
    p_table_no: d.tableNo,
    p_note: d.note,
    p_items: d.items,
    p_ip_hash: getDeviceKey(),
    p_claim_perk: d.claimPerk,
    p_marketing_consent: d.marketingConsent,
  };

  let { data, error } = await supabase.rpc('place_order', {
    ...baseRpcArgs,
    p_whatsapp_updates_opt_in: d.whatsappUpdatesOptIn,
  });

  // Backward compatibility with unmigrated databases lacking p_whatsapp_updates_opt_in.
  if (
    error &&
    (error.code === 'PGRST202' || String(error.message || '').includes('Could not find the function'))
  ) {
    ({ data, error } = await supabase.rpc('place_order', baseRpcArgs));
  }

  if (error || !data) {
    const mapped = mapRpcErrorMessage(error?.message || '');
    throw new OrderApiError(mapped.code, mapped.message);
  }

  const order = data as OrderRecord;
  saveRecentOrder(order);
  return order;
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

  const baseCounterArgs = {
    p_customer_name: input.customerName ?? 'Walk-in',
    p_mobile: input.mobile ?? '',
    p_order_type: input.orderType,
    p_table_no: input.tableNo ?? '',
    p_note: input.note ?? '',
    p_items: input.items.map((it) => ({ menu_item_id: it.menuItemId, qty: it.qty })),
    p_payment_method: input.paymentMethod ?? 'pending',
    p_payment_reference: input.paymentReference ?? '',
  };

  let { data, error } = await supabase.rpc('place_counter_order', {
    ...baseCounterArgs,
    p_whatsapp_updates_opt_in: input.whatsappUpdatesOptIn === true,
  });

  // Backward compatibility with unmigrated databases lacking p_whatsapp_updates_opt_in.
  if (
    error &&
    (error.code === 'PGRST202' || String(error.message || '').includes('Could not find the function'))
  ) {
    ({ data, error } = await supabase.rpc('place_counter_order', baseCounterArgs));
  }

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

const SETTINGS_SELECT_BASE =
  'ordering_enabled, pause_message, whatsapp_number, perk_enabled, perk_discount_paise, perk_min_order_paise, perk_headline, opening_hours, updated_at';
const SETTINGS_SELECT_WITH_WA =
  `${SETTINGS_SELECT_BASE}, whatsapp_auto_enabled, whatsapp_events, whatsapp_daily_cap`;

function isMissingColumnOrTableError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code || '');
  const msg = String(err.message || '');
  return (
    code === '42703' ||
    code === '42P01' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

function hydrateStoreSettings(raw: Partial<StoreSettings> | null | undefined): StoreSettings {
  return {
    ...DEFAULT_STORE_SETTINGS,
    ...(raw ?? {}),
    whatsapp_auto_enabled: raw?.whatsapp_auto_enabled === true,
    whatsapp_events: {
      ...DEFAULT_WHATSAPP_EVENTS,
      ...(raw?.whatsapp_events ?? {}),
    },
    whatsapp_daily_cap: Math.max(0, Number(raw?.whatsapp_daily_cap) || 0),
  };
}

export async function fetchStoreSettings(): Promise<StoreSettings> {
  if (!isSupabaseConfigured || !supabase) {
    return demoGetSettings();
  }
  let { data, error } = await supabase
    .from('store_settings')
    .select(SETTINGS_SELECT_WITH_WA)
    .eq('id', 1)
    .maybeSingle();

  if (error && isMissingColumnOrTableError(error)) {
    ({ data, error } = await supabase
      .from('store_settings')
      .select(SETTINGS_SELECT_BASE)
      .eq('id', 1)
      .maybeSingle());
  }

  if (error || !data) return hydrateStoreSettings(null);
  return hydrateStoreSettings(data as Partial<StoreSettings>);
}

export async function updateStoreSettings(patch: Partial<StoreSettings>): Promise<StoreSettings> {
  if (!isSupabaseConfigured || !supabase) {
    return demoUpdateSettings(patch);
  }
  const hasWaFields =
    patch.whatsapp_auto_enabled !== undefined ||
    patch.whatsapp_events !== undefined ||
    patch.whatsapp_daily_cap !== undefined;

  let { data, error } = await supabase
    .from('store_settings')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', 1)
    .select(SETTINGS_SELECT_WITH_WA)
    .single();

  if (error && isMissingColumnOrTableError(error) && !hasWaFields) {
    ({ data, error } = await supabase
      .from('store_settings')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', 1)
      .select(SETTINGS_SELECT_BASE)
      .single());
  }

  if (error || !data) {
    throw new OrderApiError(
      'update_failed',
      error?.message ?? 'Could not update settings.'
    );
  }
  return hydrateStoreSettings(data as Partial<StoreSettings>);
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
  whatsapp_updates_opt_in?: boolean;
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

const ORDER_SELECT_BASE =
  'id, token_no, order_date, customer_name, mobile, order_type, table_no, note, subtotal_paise, discount_paise, perk_label, total_paise, status, payment_status, payment_method, payment_reference, order_source, marketing_consent, review_code, review_submitted_at, review_verified, cancel_reason, accepted_at, ready_at, completed_at, cancelled_at, expires_at, created_at, updated_at, order_items(id, menu_item_id, name_snapshot, variant_snapshot, unit_price_paise, qty)';
const ORDER_SELECT_WITH_WA =
  'id, token_no, order_date, customer_name, mobile, order_type, table_no, note, subtotal_paise, discount_paise, perk_label, total_paise, status, payment_status, payment_method, payment_reference, order_source, marketing_consent, whatsapp_updates_opt_in, review_code, review_submitted_at, review_verified, cancel_reason, accepted_at, ready_at, completed_at, cancelled_at, expires_at, created_at, updated_at, order_items(id, menu_item_id, name_snapshot, variant_snapshot, unit_price_paise, qty)';
const ORDER_SELECT = ORDER_SELECT_WITH_WA;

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
    whatsapp_updates_opt_in: Boolean(row.whatsapp_updates_opt_in),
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
  let { data, error } = await supabase
    .from('orders')
    .select(ORDER_SELECT_WITH_WA)
    .or(`order_date.eq.${today},status.in.(received,preparing,ready)`)
    .order('created_at', { ascending: false });

  if (error && isMissingColumnOrTableError(error)) {
    const fallback = await supabase
      .from('orders')
      .select(ORDER_SELECT_BASE)
      .or(`order_date.eq.${today},status.in.(received,preparing,ready)`)
      .order('created_at', { ascending: false });
    if (fallback.error || !fallback.data) {
      throw new OrderApiError('fetch_failed', fallback.error?.message ?? 'Failed to load orders.');
    }
    return (fallback.data as unknown as RawOrderRow[]).map(mapStaffRow);
  }

  if (error || !data) throw new OrderApiError('fetch_failed', error?.message ?? 'Failed to load orders.');
  return (data as unknown as RawOrderRow[]).map(mapStaffRow);
}

export async function fetchOrdersByDateRange(fromDate?: string, toDate?: string): Promise<OrderRecord[]> {
  if (!isSupabaseConfigured || !supabase) return demoListAllOrders(fromDate, toDate);
  const runQuery = (selectCols: string) => {
    let q = supabase!.from('orders').select(selectCols).order('created_at', { ascending: false }).limit(2000);
    if (fromDate) q = q.gte('order_date', fromDate);
    if (toDate) q = q.lte('order_date', toDate);
    return q;
  };
  let { data, error } = await runQuery(ORDER_SELECT_WITH_WA);
  if (error && isMissingColumnOrTableError(error)) {
    ({ data, error } = await runQuery(ORDER_SELECT_BASE));
  }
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

  if (error && isMissingColumnOrTableError(error)) {
    const fallback = await supabase
      .from('orders')
      .update(payload)
      .eq('id', orderId)
      .select(ORDER_SELECT_BASE)
      .single();
    if (fallback.error || !fallback.data) {
      throw new OrderApiError('update_failed', fallback.error?.message ?? 'Could not update order.');
    }
    void broadcastOrderUpdate(orderId);
    return mapStaffRow(fallback.data as unknown as RawOrderRow);
  }

  if (error || !data) throw new OrderApiError('update_failed', error?.message ?? 'Could not update order.');
  void broadcastOrderUpdate(orderId);
  return mapStaffRow(data as unknown as RawOrderRow);
}

// ── WhatsApp Order-Status Notifications (Counter Background API) ──
export async function fetchOrderWhatsAppNotifications(
  orderIds: string[]
): Promise<Record<string, OrderWhatsAppNotification[]>> {
  if (!isSupabaseConfigured || !supabase || !orderIds.length) return {};
  const { data, error } = await supabase
    .from('whatsapp_notifications')
    .select(
      'id, order_id, event_type, mobile_last4, status, outcome_certainty, template_name, skip_reason, error_code, created_at, sent_at, delivered_at, read_at, updated_at'
    )
    .in('order_id', orderIds)
    .order('updated_at', { ascending: false });

  if (error || !data) return {};
  const grouped: Record<string, OrderWhatsAppNotification[]> = {};
  for (const row of data as OrderWhatsAppNotification[]) {
    if (!grouped[row.order_id]) grouped[row.order_id] = [];
    grouped[row.order_id].push(row);
  }
  return grouped;
}

export async function fetchRecentWhatsAppNotifications(
  limit = 30
): Promise<OrderWhatsAppNotification[]> {
  if (!isSupabaseConfigured || !supabase) return [];
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  const { data, error } = await supabase
    .from('whatsapp_notifications')
    .select(
      'id, order_id, event_type, mobile_last4, status, outcome_certainty, template_name, skip_reason, error_code, created_at, sent_at, delivered_at, read_at, updated_at'
    )
    .order('created_at', { ascending: false })
    .limit(safeLimit);

  if (error || !data) return [];
  return data as OrderWhatsAppNotification[];
}

export async function fetchWhatsAppOptOuts(
  limit = 30
): Promise<WhatsAppOptOutSummary[]> {
  if (!isSupabaseConfigured || !supabase) return [];
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  const { data, error } = await supabase
    .from('whatsapp_opt_outs')
    .select('mobile_last4, source, opted_out_at')
    .order('opted_out_at', { ascending: false })
    .limit(safeLimit);

  if (error || !data) return [];
  return data as WhatsAppOptOutSummary[];
}

export async function fetchActiveWhatsAppWindows(
  limit = 100
): Promise<WhatsAppActiveWindow[]> {
  if (!isSupabaseConfigured || !supabase) return [];
  const nowIso = new Date().toISOString();
  const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
  const { data, error } = await supabase
    .from('whatsapp_service_windows')
    .select('mobile_hash, mobile_last4, last_inbound_at, window_expires_at')
    .gt('window_expires_at', nowIso)
    .order('window_expires_at', { ascending: false })
    .limit(safeLimit);

  if (error || !data) return [];
  return data as WhatsAppActiveWindow[];
}

export async function sendCustomWhatsAppViaApi(
  recipients: CustomWhatsAppSendRecipient[],
  allowUnrecordedSingleTest = false
): Promise<CustomWhatsAppSendResponse> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      code: 'demo_mode',
      message: 'Custom API sending is unavailable in local Demo Mode. Use the free WA App queue instead.',
    };
  }
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token ?? '';
  if (!accessToken) {
    return {
      ok: false,
      code: 'unauthorized',
      message: 'Please sign in as counter staff first.',
    };
  }

  try {
    const res = await fetch('/api/whatsapp/custom-send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        recipients,
        allowUnrecordedSingleTest: Boolean(allowUnrecordedSingleTest),
      }),
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        code: 'endpoint_unavailable',
        message: 'Custom WhatsApp API endpoint is not running here (use deployed Vercel Preview/Production).',
      };
    }

    const body = (await res.json().catch(() => ({}))) as {
      status?: string;
      summary?: {
        total: number;
        sent: number;
        skipped: number;
        failed: number;
        ambiguous: number;
      };
      results?: {
        mobileLast4: string;
        status: 'sent' | 'skipped' | 'failed' | 'ambiguous';
        reason?: string;
        errorCode?: string;
        errorSummary?: string;
        providerMessageId?: string;
      }[];
      error?: { code?: string; message?: string };
    };

    if (res.ok && body.status === 'ok' && body.summary && Array.isArray(body.results)) {
      return {
        ok: true,
        summary: body.summary,
        results: body.results,
      };
    }

    return {
      ok: false,
      code: body.error?.code || 'send_failed',
      message: body.error?.message || 'Could not send custom WhatsApp message right now.',
    };
  } catch {
    return {
      ok: false,
      code: 'network_error',
      message: 'Network error while calling custom WhatsApp API.',
    };
  }
}

export async function sendTemplateWhatsAppViaApi(input: {
  templateName: string;
  languageCode: string;
  recipients: CustomWhatsAppTemplateRecipient[];
}): Promise<CustomWhatsAppSendResponse> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      code: 'demo_mode',
      message: 'Template API sending is unavailable in local Demo Mode.',
    };
  }
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token ?? '';
  if (!accessToken) {
    return {
      ok: false,
      code: 'unauthorized',
      message: 'Please sign in as counter staff first.',
    };
  }

  try {
    const res = await fetch('/api/whatsapp/custom-send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        mode: 'template',
        templateName: input.templateName.trim(),
        languageCode: input.languageCode.trim() || 'en',
        recipients: input.recipients,
      }),
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        code: 'endpoint_unavailable',
        message: 'WhatsApp API endpoint is not running here (use deployed Vercel Preview/Production).',
      };
    }

    const body = (await res.json().catch(() => ({}))) as {
      status?: string;
      summary?: {
        total: number;
        sent: number;
        skipped: number;
        failed: number;
        ambiguous: number;
      };
      results?: {
        mobileLast4: string;
        status: 'sent' | 'skipped' | 'failed' | 'ambiguous';
        reason?: string;
        errorCode?: string;
        errorSummary?: string;
        providerMessageId?: string;
      }[];
      error?: { code?: string; message?: string };
    };

    if (res.ok && body.status === 'ok' && body.summary && Array.isArray(body.results)) {
      return {
        ok: true,
        summary: body.summary,
        results: body.results,
      };
    }

    return {
      ok: false,
      code: body.error?.code || 'send_failed',
      message: body.error?.message || 'Could not send WhatsApp template right now.',
    };
  } catch {
    return {
      ok: false,
      code: 'network_error',
      message: 'Network error while calling WhatsApp template API.',
    };
  }
}

export async function sendOrderWhatsAppViaApi(
  orderId: string,
  eventType?: OrderStatus
): Promise<SendOrderWhatsAppResult> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      code: 'demo_mode',
      message: 'WhatsApp API is unavailable in local Demo Mode. Use the WA button instead.',
    };
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token ?? '';
  if (!accessToken) {
    return {
      ok: false,
      code: 'unauthorized',
      message: 'Please sign in as counter staff first.',
    };
  }

  try {
    const res = await fetch('/api/whatsapp/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ orderId, eventType }),
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        code: 'endpoint_unavailable',
        message: 'WhatsApp API endpoint is not running here (use deployed Vercel Preview/Production).',
      };
    }

    const body = (await res.json().catch(() => ({}))) as {
      status?: string;
      eventType?: OrderStatus;
      notificationStatus?: OrderWhatsAppNotification['status'];
      error?: { code?: string; message?: string };
    };

    if (res.ok && body.status) {
      if (body.status === 'already_sent') {
        return {
          ok: true,
          status: 'already_sent',
          eventType: body.eventType ?? eventType ?? 'ready',
          notificationStatus: body.notificationStatus ?? 'sent',
          message: 'WhatsApp update was already sent for this status.',
        };
      }
      if (body.status === 'ambiguous') {
        return {
          ok: true,
          status: 'ambiguous',
          eventType: body.eventType ?? eventType ?? 'ready',
          notificationStatus: 'ambiguous',
          message: 'WhatsApp send status is unconfirmed — check before retrying.',
        };
      }
      return {
        ok: true,
        status: 'sent',
        eventType: body.eventType ?? eventType ?? 'ready',
        notificationStatus: 'sent',
        message: 'WhatsApp update sent!',
      };
    }

    return {
      ok: false,
      code: body.error?.code || 'send_failed',
      message: body.error?.message || 'Could not send WhatsApp update right now.',
    };
  } catch {
    return {
      ok: false,
      code: 'network_error',
      message: 'Network error while sending WhatsApp update.',
    };
  }
}

// ── Private Feedback API ──
export async function submitFeedback(input: {
  cats: string[];
  score: number | null;
  msg: string;
  lang: string;
}): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) {
    demoSubmitFeedback(input);
    return true;
  }
  try {
    const res = await fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (res.ok) return true;
  } catch {
    // fallback to RPC below
  }
  const { error } = await supabase.rpc('submit_feedback', {
    p_categories: input.cats,
    p_score: input.score,
    p_message: input.msg,
    p_lang: input.lang,
  });
  return !error;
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
