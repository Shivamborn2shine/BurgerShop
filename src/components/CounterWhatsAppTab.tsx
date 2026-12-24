import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  MessageCircle,
  RefreshCw,
  Send,
  ShieldBan,
  Sparkles,
} from 'lucide-react';
import {
  buildCustomerWhatsAppUrl,
  buildReviewInviteWhatsAppUrl,
  DEFAULT_WHATSAPP_EVENTS,
  formatTimeIST,
  formatToken,
  istDateString,
  type CustomerProfile,
  type OrderRecord,
  type OrderStatus,
  type OrderWhatsAppNotification,
  type StoreSettings,
  type WhatsAppActiveWindow,
  type WhatsAppOptOutSummary,
} from '../lib/orderTypes';
import { formatINR } from '../lib/money';
import { CounterWhatsAppComposer } from './CounterWhatsAppComposer';

const EVENT_OPTIONS: OrderStatus[] = [
  'received',
  'preparing',
  'ready',
  'completed',
  'cancelled',
];

function waStatusMeta(status: OrderWhatsAppNotification['status']): {
  label: string;
  cls: string;
} {
  switch (status) {
    case 'read':
      return { label: '✓✓ Read', cls: 'bg-leaf text-cream' };
    case 'delivered':
      return { label: '✓✓ Delivered', cls: 'bg-leaf/85 text-cream' };
    case 'sent':
      return { label: '✓ Sent', cls: 'bg-leaf/15 text-leaf' };
    case 'failed':
      return { label: 'Failed', cls: 'bg-red/15 text-red' };
    case 'ambiguous':
      return { label: 'Check', cls: 'bg-amber/30 text-[#6B3F06]' };
    case 'skipped':
      return { label: 'Skipped', cls: 'bg-char/10 text-brown' };
    case 'sending':
    case 'pending':
      return { label: 'Sending…', cls: 'bg-amber/20 text-[#6B3F06]' };
  }
}

export function CounterWhatsAppTab({
  orders,
  customers,
  settings,
  onChangeSettings,
  onSaveSettings,
  waNotifsByOrder,
  recentNotifs,
  optOuts,
  activeWindows,
  waSendingId,
  onSendOrderWa,
  onRefreshLogs,
  isLiveBackend,
}: {
  orders: OrderRecord[];
  customers: CustomerProfile[];
  settings: StoreSettings;
  onChangeSettings: (next: StoreSettings) => void;
  onSaveSettings: (patch: Partial<StoreSettings>, msg?: string) => void;
  waNotifsByOrder: Record<string, OrderWhatsAppNotification[]>;
  recentNotifs: OrderWhatsAppNotification[];
  optOuts: WhatsAppOptOutSummary[];
  activeWindows: WhatsAppActiveWindow[];
  waSendingId: string | null;
  onSendOrderWa: (order: OrderRecord, eventType?: OrderStatus) => void;
  onRefreshLogs: () => void;
  isLiveBackend: boolean;
}) {
  const [sendFilter, setSendFilter] = useState<'opted_in' | 'all_mobile'>('opted_in');
  const [selectedEvents, setSelectedEvents] = useState<Record<string, OrderStatus>>({});

  const orderById = useMemo(
    () => new Map(orders.map((o) => [o.id, o])),
    [orders]
  );

  const today = istDateString();
  const sentTodayCount = useMemo(
    () =>
      recentNotifs.filter((n) => {
        if (!n.sent_at) return false;
        const d = istDateString(new Date(n.sent_at));
        return d === today && (n.status === 'sent' || n.status === 'delivered' || n.status === 'read');
      }).length,
    [recentNotifs, today]
  );

  const confirmedCount = useMemo(
    () =>
      recentNotifs.filter((n) => n.status === 'delivered' || n.status === 'read').length,
    [recentNotifs]
  );

  const sendableOrders = useMemo(
    () =>
      orders.filter((o) => {
        if (!o.mobile) return false;
        if (sendFilter === 'opted_in') return Boolean(o.whatsapp_updates_opt_in);
        return true;
      }),
    [orders, sendFilter]
  );

  const optedInCount = useMemo(
    () => orders.filter((o) => Boolean(o.mobile && o.whatsapp_updates_opt_in)).length,
    [orders]
  );

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://thehungerhub.vercel.app';

  return (
    <div className="space-y-4">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card p-4">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-brown">
            Auto Updates
          </div>
          <div
            className={`h-num mt-1 text-3xl leading-none ${
              settings.whatsapp_auto_enabled ? 'text-leaf' : 'text-brown'
            }`}
          >
            {settings.whatsapp_auto_enabled ? 'ON' : 'OFF'}
          </div>
          <div className="mt-1 text-[11px] text-brown">
            {isLiveBackend ? 'Cloud API connected mode' : 'Demo mode (wa.me only)'}
          </div>
        </div>

        <div className="card p-4">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-brown">
            Sent Today
          </div>
          <div className="h-num mt-1 text-3xl leading-none text-char">
            {sentTodayCount}
            {(settings.whatsapp_daily_cap ?? 0) > 0 && (
              <span className="ml-1 text-base text-brown">/ {settings.whatsapp_daily_cap}</span>
            )}
          </div>
          <div className="mt-1 text-[11px] text-brown">
            {(settings.whatsapp_daily_cap ?? 0) > 0 ? 'Daily cap active' : 'No daily cap set'}
          </div>
        </div>

        <div className="card p-4">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-brown">
            Delivered / Read
          </div>
          <div className="h-num mt-1 text-3xl leading-none text-leaf">{confirmedCount}</div>
          <div className="mt-1 text-[11px] text-brown">From recent {recentNotifs.length} logs</div>
        </div>

        <div className="card p-4">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-brown">
            STOP Opt-Outs
          </div>
          <div className="h-num mt-1 text-3xl leading-none text-red">{optOuts.length}</div>
          <div className="mt-1 text-[11px] text-brown">Suppressed automatically</div>
        </div>
      </div>

      {/* Custom Message Composer (Single Customer + Customer Group) */}
      <CounterWhatsAppComposer
        customers={customers}
        optOuts={optOuts}
        activeWindows={activeWindows}
        isLiveBackend={isLiveBackend}
        onAfterApiSend={onRefreshLogs}
      />

      {/* Automation Settings Card */}
      <section className="card space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageCircle className="h-5 w-5 text-leaf" />
            <h2 className="h-display text-xl">WhatsApp Automation Settings</h2>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
              settings.whatsapp_auto_enabled
                ? 'bg-leaf/15 text-leaf'
                : 'bg-char/10 text-brown'
            }`}
          >
            {settings.whatsapp_auto_enabled ? 'Auto On' : 'Auto Off'}
          </span>
        </div>

        <p className="text-xs text-brown">
          Automatic and 1-tap API sends go only to guests who checked the order-status WhatsApp opt-in (never marketing opt-in or STOP opted-out guests). Manual <strong>WA App</strong> links work for everyone at ₹0.
        </p>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-cream/60 px-3 py-2 text-sm font-bold">
            <input
              type="checkbox"
              checked={Boolean(settings.whatsapp_auto_enabled)}
              onChange={(e) =>
                onChangeSettings({
                  ...settings,
                  whatsapp_auto_enabled: e.target.checked,
                })
              }
              className="h-4 w-4 accent-red"
            />
            Enable Auto Updates
          </label>

          <div>
            <label className="block text-[11px] font-bold uppercase text-brown">
              Daily Send Cap (0 = no limit)
            </label>
            <input
              type="number"
              min={0}
              max={10000}
              value={settings.whatsapp_daily_cap ?? 0}
              onChange={(e) =>
                onChangeSettings({
                  ...settings,
                  whatsapp_daily_cap: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                })
              }
              className="mt-0.5 h-10 w-full rounded-xl border border-line bg-cream/60 px-3 text-sm font-bold tabular-nums"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-brown">
              Owner WhatsApp (Day Report)
            </label>
            <input
              type="tel"
              value={settings.whatsapp_number}
              onChange={(e) =>
                onChangeSettings({
                  ...settings,
                  whatsapp_number: e.target.value,
                })
              }
              placeholder="9198XXXXXXXX"
              className="mt-0.5 h-10 w-full rounded-xl border border-line bg-cream/60 px-3 text-sm tabular-nums"
            />
          </div>
        </div>

        <div>
          <div className="mb-1.5 text-[11px] font-bold uppercase text-brown">
            Auto-send on statuses (recommended: Ready + Cancelled)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {EVENT_OPTIONS.map((evt) => {
              const active = Boolean(settings.whatsapp_events?.[evt]);
              return (
                <button
                  key={evt}
                  type="button"
                  onClick={() =>
                    onChangeSettings({
                      ...settings,
                      whatsapp_events: {
                        ...DEFAULT_WHATSAPP_EVENTS,
                        ...(settings.whatsapp_events ?? {}),
                        [evt]: !active,
                      },
                    })
                  }
                  className={`rounded-full border px-3 py-1.5 text-xs font-extrabold capitalize tap ${
                    active
                      ? 'border-leaf bg-leaf text-cream'
                      : 'border-line bg-cream text-brown'
                  }`}
                >
                  {active ? `✓ ${evt}` : evt}
                </button>
              );
            })}
          </div>
        </div>

        <p className="text-[11px] font-semibold text-brown">
          Server env kill-switch (<code className="rounded bg-cream px-1">WHATSAPP_AUTO_DISPATCH_ENABLED</code> or <code className="rounded bg-cream px-1">WHATSAPP_MANUAL_API_SEND_ENABLED</code>) must also be <code className="rounded bg-cream px-1">true</code> on Vercel. Production defaults remain OFF.
        </p>

        <button
          type="button"
          onClick={() =>
            onSaveSettings(
              {
                whatsapp_auto_enabled: Boolean(settings.whatsapp_auto_enabled),
                whatsapp_events: {
                  ...DEFAULT_WHATSAPP_EVENTS,
                  ...(settings.whatsapp_events ?? {}),
                },
                whatsapp_daily_cap: Math.max(0, Math.floor(settings.whatsapp_daily_cap ?? 0)),
                whatsapp_number: settings.whatsapp_number,
              },
              'WhatsApp settings saved!'
            )
          }
          className="btn !min-h-[42px] bg-leaf !py-2 !text-sm text-cream"
        >
          <CheckCircle2 className="h-4 w-4" /> Save WhatsApp Settings
        </button>
      </section>

      {/* 1-Tap Send Console */}
      <section className="card space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="h-display text-xl">Quick Send Console</h2>
            <p className="text-xs text-brown">
              Send any order status via WhatsApp API in 1 tap (or use free <strong>WA App</strong> / <strong>Review WA</strong> links).
            </p>
          </div>
          <div className="inline-flex rounded-full border border-line bg-cream p-1">
            <button
              type="button"
              onClick={() => setSendFilter('opted_in')}
              className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                sendFilter === 'opted_in' ? 'bg-char text-cream' : 'text-brown hover:text-char'
              }`}
            >
              Opted-In ({optedInCount})
            </button>
            <button
              type="button"
              onClick={() => setSendFilter('all_mobile')}
              className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                sendFilter === 'all_mobile' ? 'bg-char text-cream' : 'text-brown hover:text-char'
              }`}
            >
              All w/ Mobile ({orders.filter((o) => Boolean(o.mobile)).length})
            </button>
          </div>
        </div>

        {!sendableOrders.length ? (
          <div className="rounded-2xl bg-cream/60 p-6 text-center text-sm text-brown">
            {sendFilter === 'opted_in'
              ? 'No active/today orders have opted in to WhatsApp API updates yet. Switch to "All w/ Mobile" for zero-cost WA App links.'
              : 'No orders with a mobile number yet today.'}
          </div>
        ) : (
          <div className="divide-y divide-line">
            {sendableOrders.map((order) => {
              const token = formatToken(order.token_no);
              const chosenEvent = selectedEvents[order.id] ?? order.status;
              const orderNotifs = waNotifsByOrder[order.id] ?? [];
              const matchingNotif = orderNotifs.find((n) => n.event_type === chosenEvent);
              const alreadySent =
                matchingNotif?.status === 'sent' ||
                matchingNotif?.status === 'delivered' ||
                matchingNotif?.status === 'read';
              const inFlightOrAmbig =
                matchingNotif?.status === 'sending' ||
                matchingNotif?.status === 'ambiguous';
              const sending = waSendingId === order.id;

              const waUrl = order.mobile
                ? buildCustomerWhatsAppUrl(order.mobile, token, order.customer_name, chosenEvent)
                : '';
              const reviewUrl = order.mobile
                ? buildReviewInviteWhatsAppUrl(
                    order,
                    origin,
                    settings.perk_enabled ? settings.perk_discount_paise : 0
                  )
                : '';

              return (
                <div
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="h-num text-2xl leading-none text-red">{token}</span>
                      <span className="rounded-full bg-cream px-2 py-0.5 text-[10px] font-extrabold uppercase text-char">
                        {order.status}
                      </span>
                      <span className="text-xs font-bold text-char">{order.customer_name}</span>
                      <span className="text-xs font-semibold tabular-nums text-brown">
                        · {order.mobile_masked} · {formatINR(order.total_paise)}
                      </span>
                      {order.whatsapp_updates_opt_in && (
                        <span className="rounded-full bg-leaf/10 px-2 py-0.5 text-[10px] font-bold text-leaf">
                          API Opt-In
                        </span>
                      )}
                      {matchingNotif && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${waStatusMeta(matchingNotif.status).cls}`}
                        >
                          {waStatusMeta(matchingNotif.status).label}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <select
                      aria-label={`Select WhatsApp status for ${token}`}
                      value={chosenEvent}
                      onChange={(e) =>
                        setSelectedEvents((prev) => ({
                          ...prev,
                          [order.id]: e.target.value as OrderStatus,
                        }))
                      }
                      className="h-9 rounded-full border border-line bg-cream px-3 text-xs font-bold capitalize outline-none focus:border-red"
                    >
                      {EVENT_OPTIONS.map((evt) => (
                        <option key={evt} value={evt}>
                          {evt}
                        </option>
                      ))}
                    </select>

                    {isLiveBackend && order.whatsapp_updates_opt_in && (
                      <button
                        type="button"
                        disabled={sending || alreadySent || inFlightOrAmbig}
                        onClick={() => onSendOrderWa(order, chosenEvent)}
                        className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-extrabold tap disabled:cursor-not-allowed disabled:opacity-65 ${
                          alreadySent
                            ? 'border-leaf/30 bg-leaf/10 text-leaf'
                            : inFlightOrAmbig
                              ? 'border-amber/50 bg-amber/15 text-[#6B3F06]'
                              : 'border-leaf bg-leaf text-cream'
                        }`}
                      >
                        <Send className="h-3.5 w-3.5" />
                        {sending
                          ? 'Sending…'
                          : alreadySent
                            ? 'Sent'
                            : matchingNotif?.status === 'ambiguous'
                              ? 'Check WA'
                              : matchingNotif?.status === 'sending'
                                ? 'Pending'
                                : 'Send WA (API)'}
                      </button>
                    )}

                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-ghost !min-h-[36px] !px-3 !py-1.5 !text-xs !text-leaf"
                      >
                        <MessageCircle className="h-3.5 w-3.5" /> WA App
                      </a>
                    )}

                    {reviewUrl && order.status !== 'cancelled' && !order.review_verified && (
                      <a
                        href={reviewUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-ghost !min-h-[36px] !px-3 !py-1.5 !text-xs"
                      >
                        <Sparkles className="h-3.5 w-3.5" /> Review WA
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Delivery Log & STOP Opt-Outs */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card space-y-3 p-5 lg:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="h-display text-xl">Recent API Delivery Log</h2>
            <button
              type="button"
              onClick={onRefreshLogs}
              className="btn-ghost !min-h-[34px] !px-3 !py-1 !text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>

          {!recentNotifs.length ? (
            <div className="rounded-2xl bg-cream/60 p-6 text-center text-sm text-brown">
              {isLiveBackend
                ? 'No WhatsApp API notifications logged yet.'
                : 'Delivery logs appear when connected to live Supabase.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-line text-[10px] font-extrabold uppercase tracking-wider text-brown">
                    <th className="py-2 pr-2">Token</th>
                    <th className="py-2 pr-2">Event</th>
                    <th className="py-2 pr-2">Guest</th>
                    <th className="py-2 pr-2">Template</th>
                    <th className="py-2 pr-2">Status</th>
                    <th className="py-2 pr-2">Detail</th>
                    <th className="py-2 text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {recentNotifs.map((n) => {
                    const matched = orderById.get(n.order_id);
                    const meta = waStatusMeta(n.status);
                    const detail = n.error_code
                      ? n.error_code
                      : n.skip_reason
                        ? n.skip_reason
                        : '—';
                    return (
                      <tr key={n.id}>
                        <td className="py-2 pr-2 font-extrabold text-red">
                          {matched ? formatToken(matched.token_no) : n.order_id.slice(0, 6)}
                        </td>
                        <td className="py-2 pr-2 capitalize font-semibold">{n.event_type}</td>
                        <td className="py-2 pr-2 tabular-nums text-brown">
                          ••••••{n.mobile_last4 || '????'}
                        </td>
                        <td className="py-2 pr-2 font-mono text-[11px] text-brown">
                          {n.template_name || '—'}
                        </td>
                        <td className="py-2 pr-2">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${meta.cls}`}>
                            {meta.label}
                          </span>
                        </td>
                        <td className="py-2 pr-2 font-mono text-[11px] text-brown">{detail}</td>
                        <td className="py-2 text-right text-brown">
                          {formatTimeIST(n.sent_at || n.created_at || n.updated_at)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card space-y-3 p-5">
          <div className="flex items-center gap-2">
            <ShieldBan className="h-5 w-5 text-red" />
            <h2 className="h-display text-xl">STOP Opt-Outs</h2>
          </div>
          <p className="text-xs text-brown">
            Hashed mobile last-4 only (no raw phone numbers stored). Guests listed here are automatically blocked from API messages.
          </p>
          {!optOuts.length ? (
            <div className="rounded-2xl bg-cream/60 p-5 text-center text-xs text-brown">
              No STOP opt-outs recorded.
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {optOuts.map((oo, idx) => (
                <li
                  key={`${oo.mobile_last4}-${oo.opted_out_at}-${idx}`}
                  className="flex items-center justify-between py-2 text-xs"
                >
                  <div>
                    <div className="font-bold tabular-nums text-char">
                      ••••••{oo.mobile_last4 || '????'}
                    </div>
                    <div className="text-[10px] uppercase text-brown">{oo.source}</div>
                  </div>
                  <span className="text-[11px] text-brown">
                    {formatTimeIST(oo.opted_out_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
