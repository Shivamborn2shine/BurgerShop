import { Download, MessageCircle, Phone, Printer, X } from 'lucide-react';
import { formatINR } from '../lib/money';
import {
  buildMarketingWhatsAppUrl,
  formatTimeIST,
  formatToken,
  istDateString,
  renderSegmentMessage,
  SEGMENT_LABELS,
  SEGMENT_TEMPLATES,
  toCsv,
  type CustomerProfile,
  type OrderRecord,
  type OrderStatus,
} from '../lib/orderTypes';

const STATUS_STYLE: Record<OrderStatus, string> = {
  received: 'bg-amber/30 text-[#6B3F06]',
  preparing: 'bg-blue-100 text-blue-900',
  ready: 'bg-leaf text-cream',
  completed: 'bg-line/70 text-char',
  cancelled: 'bg-char/15 text-brown',
};

function downloadCustomerCsv(customer: CustomerProfile) {
  const csv = toCsv(
    ['Date', 'Time', 'Token', 'Type', 'Table', 'Status', 'Payment', 'UTR', 'SubtotalINR', 'DiscountINR', 'TotalINR', 'Note', 'Items'],
    customer.orders.map((o) => [
      o.order_date,
      formatTimeIST(o.created_at),
      formatToken(o.token_no),
      o.order_type,
      o.table_no,
      o.status,
      o.payment_status === 'paid' ? `paid_${o.payment_method}` : 'unpaid',
      o.payment_reference,
      Math.round((o.subtotal_paise || o.total_paise) / 100),
      Math.round((o.discount_paise || 0) / 100),
      Math.round(o.total_paise / 100),
      o.note,
      o.items.map((it) => `${it.qty}x ${it.name_snapshot}`).join('; '),
    ])
  );
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `hunger-hub-customer-${customer.mobile}-${istDateString()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Full Customer Data & Order History slide-over drawer for /counter.
 */
export function CounterCustomerDrawer({
  customer,
  campaignTemplate,
  onClose,
  onPrintKot,
}: {
  customer: CustomerProfile;
  campaignTemplate?: string;
  onClose: () => void;
  onPrintKot: (order: OrderRecord) => void;
}) {
  const totalMode = customer.dineInCount + customer.takeawayCount;
  const dineInPct = totalMode ? Math.round((customer.dineInCount / totalMode) * 100) : 0;
  const maxDishQty = customer.topDishes[0]?.qty ?? 1;
  const bestSeg = customer.segments.includes('winback')
    ? 'winback'
    : customer.segments.includes('vip')
      ? 'vip'
      : 'all';
  const waMsg = renderSegmentMessage(campaignTemplate || SEGMENT_TEMPLATES[bestSeg], customer);
  const waUrl = buildMarketingWhatsAppUrl(customer.mobile, waMsg);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-char/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Customer profile: ${customer.name}`}
        onClick={(e) => e.stopPropagation()}
        className="flex h-dvh w-full max-w-xl flex-col bg-cream shadow-lift"
      >
        {/* Header */}
        <div className="border-b border-line bg-paper px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="h-display truncate text-2xl">{customer.name}</h2>
                {customer.marketingConsent && (
                  <span className="rounded-full bg-leaf/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-leaf">
                    WhatsApp Opt-in
                  </span>
                )}
              </div>
              <div className="mt-0.5 font-mono text-sm font-bold text-brown">
                +91 {customer.mobile}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {customer.segments
                  .filter((s) => s !== 'all' && s !== 'opted_in')
                  .map((s) => (
                    <span
                      key={s}
                      className="rounded-full bg-amber/20 px-2.5 py-0.5 text-[10px] font-extrabold text-[#6B3F06]"
                    >
                      {SEGMENT_LABELS[s]}
                    </span>
                  ))}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close customer profile"
              className="rounded-full bg-cream p-2 text-brown hover:text-char"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-red !min-h-[38px] flex-1 !py-1.5 !text-xs"
            >
              <MessageCircle className="h-4 w-4" /> WhatsApp Guest
            </a>
            <a
              href={`tel:+91${customer.mobile}`}
              className="btn-ghost !min-h-[38px] !px-3 !py-1.5 !text-xs"
            >
              <Phone className="h-4 w-4" /> Call
            </a>
            <button
              type="button"
              onClick={() => downloadCustomerCsv(customer)}
              className="btn-ghost !min-h-[38px] !px-3 !py-1.5 !text-xs"
            >
              <Download className="h-4 w-4" /> CSV
            </button>
          </div>
        </div>

        {/* Scrollable Intelligence Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* 4-Card Customer KPIs */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="card p-3">
              <div className="text-[10px] font-bold uppercase text-brown">Valid Visits</div>
              <div className="h-num mt-0.5 text-3xl leading-tight">{customer.visits}</div>
              <div className="text-[10px] text-brown">{customer.orders.length} total orders</div>
            </div>
            <div className="card p-3">
              <div className="text-[10px] font-bold uppercase text-brown">Lifetime Spend</div>
              <div className="h-num mt-0.5 text-3xl leading-tight text-red">
                {formatINR(customer.totalSpentPaise)}
              </div>
              <div className="text-[10px] text-brown">
                Saved {formatINR(customer.totalSavedPaise)} ({customer.perksUsedCount} perks)
              </div>
            </div>
            <div className="card p-3">
              <div className="text-[10px] font-bold uppercase text-brown">Avg Order</div>
              <div className="h-num mt-0.5 text-3xl leading-tight">
                {formatINR(customer.avgOrderPaise)}
              </div>
              <div className="text-[10px] text-brown">Per valid visit</div>
            </div>
            <div className="card p-3">
              <div className="text-[10px] font-bold uppercase text-brown">Preference</div>
              <div className="h-display mt-0.5 text-xl">{customer.preferredTimeSlot}</div>
              <div className="text-[10px] text-brown">
                {totalMode ? `${dineInPct}% Dine-in` : 'No valid visits'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap justify-between gap-2 rounded-2xl border border-line bg-paper px-4 py-2.5 text-xs font-semibold text-brown">
            <span>
              First visit: <strong className="text-char">{istDateString(new Date(customer.firstVisitIso))}</strong>
            </span>
            <span>
              Last visit:{' '}
              <strong className="text-char">
                {istDateString(new Date(customer.lastVisitIso))}
                {customer.daysSinceLastVisit === 0 ? ' (today)' : ` (${customer.daysSinceLastVisit}d ago)`}
              </strong>
            </span>
          </div>

          {/* Favourite Dishes Bar Breakdown */}
          {customer.topDishes.length > 0 && (
            <section className="card p-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-brown">
                Taste &amp; Dish Breakdown
              </h3>
              <ul className="mt-3 space-y-2">
                {customer.topDishes.map((d) => {
                  const pct = Math.max(10, Math.round((d.qty / maxDishQty) * 100));
                  return (
                    <li key={d.name}>
                      <div className="mb-1 flex items-center justify-between text-xs font-bold">
                        <span>{d.name}</span>
                        <span className="tabular-nums text-red">{d.qty}×</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-cream">
                        <div className="h-full rounded-full bg-red" style={{ width: `${pct}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Complete Order History Timeline */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-brown">
              Complete Order History ({customer.orders.length})
            </h3>
            {customer.orders.map((order) => (
              <article
                key={order.id}
                className={`card p-3.5 ${order.status === 'cancelled' ? 'opacity-70' : ''}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="h-num text-xl tracking-wide text-red">
                        {formatToken(order.token_no)}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${STATUS_STYLE[order.status]}`}>
                        {order.status}
                      </span>
                      <span className="rounded-full bg-cream px-2 py-0.5 text-[10px] font-bold text-char">
                        {order.order_type === 'dine_in'
                          ? `Dine-in${order.table_no ? ` · ${order.table_no}` : ''}`
                          : 'Takeaway'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] font-semibold text-brown">
                      {order.order_date} · {formatTimeIST(order.created_at)}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="h-num text-lg">
                      {formatINR(order.total_paise)}
                    </div>
                    <div className="text-[10px] font-extrabold uppercase text-brown">
                      {order.payment_status === 'paid'
                        ? `Paid (${order.payment_method === 'upi' ? 'UPI' : 'Cash'})`
                        : 'Unpaid'}
                    </div>
                  </div>
                </div>

                <ul className="mt-2 divide-y divide-line/60 rounded-xl bg-cream/60 px-2.5 py-1 text-xs">
                  {order.items.map((item, idx) => (
                    <li key={item.id ?? `${item.menu_item_id}-${idx}`} className="flex justify-between py-1">
                      <span>
                        <strong className="text-red">{item.qty}×</strong> {item.name_snapshot}
                        {item.variant_snapshot !== 'Regular' && ` (${item.variant_snapshot})`}
                      </span>
                      <span className="font-bold tabular-nums">
                        {formatINR(item.unit_price_paise * item.qty)}
                      </span>
                    </li>
                  ))}
                </ul>

                {order.discount_paise > 0 && (
                  <div className="mt-1.5 text-[11px] font-bold text-leaf">
                    {order.perk_label || 'Perk'}: −{formatINR(order.discount_paise)}
                  </div>
                )}
                {order.note && (
                  <div className="mt-1.5 text-[11px] font-semibold text-[#6B3F06]">
                    Note: {order.note}
                  </div>
                )}
                {order.status === 'cancelled' && order.cancel_reason && (
                  <div className="mt-1.5 text-[11px] font-semibold text-red">
                    Cancelled: {order.cancel_reason}
                  </div>
                )}

                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => onPrintKot(order)}
                    className="inline-flex items-center gap-1 rounded-full border border-line bg-paper px-2.5 py-1 text-[11px] font-bold text-char hover:border-red/40"
                  >
                    <Printer className="h-3 w-3" /> Print KOT
                  </button>
                </div>
              </article>
            ))}
          </section>
        </div>
      </aside>
    </div>
  );
}
