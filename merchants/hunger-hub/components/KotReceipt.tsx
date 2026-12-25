import { formatINR } from '../lib/money';
import { formatTimeIST, formatToken, type OrderRecord } from '../lib/orderTypes';

/**
 * 80mm thermal Kitchen Order Ticket (KOT).
 * Hidden on screen and shown exclusively inside @media print via #kot-print-root.
 * Works with any browser-visible 80mm thermal printer (no special driver required).
 */
export function KotReceipt({ order }: { order: OrderRecord | null }) {
  if (!order) return null;
  const token = formatToken(order.token_no);
  const typeLabel =
    order.order_type === 'dine_in'
      ? `DINE-IN${order.table_no ? ` · ${order.table_no}` : ''}`
      : 'TAKEAWAY';

  return (
    <div id="kot-print-root" className="hidden" aria-hidden="true">
      <div className="kot-ticket">
        <div className="kot-center">
          <div className="kot-brand">THE HUNGER HUB</div>
          <div className="kot-sub">KITCHEN ORDER TICKET</div>
        </div>

        <hr className="kot-hr" />

        <div className="kot-center">
          <div className="kot-token">{token}</div>
          <div className="kot-badge">{typeLabel}</div>
        </div>

        <div className="kot-meta">
          <div>
            <span>Date:</span> <strong>{order.order_date}</strong>
          </div>
          <div>
            <span>Time:</span> <strong>{formatTimeIST(order.created_at)}</strong>
          </div>
          <div>
            <span>Name:</span> <strong>{order.customer_name}</strong>
          </div>
          <div>
            <span>Mob:</span> <strong>{order.mobile || order.mobile_masked}</strong>
          </div>
        </div>

        <hr className="kot-hr" />

        <div className="kot-items-head">
          <span>QTY &amp; ITEM</span>
          <span>AMT</span>
        </div>

        <ul className="kot-items">
          {order.items.map((item, idx) => (
            <li key={item.id ?? `${item.menu_item_id}-${idx}`}>
              <span className="kot-item-name">
                <strong>{item.qty}×</strong> {item.name_snapshot}
                {item.variant_snapshot && item.variant_snapshot !== 'Regular'
                  ? ` (${item.variant_snapshot})`
                  : ''}
              </span>
              <span className="kot-item-amt">{formatINR(item.unit_price_paise * item.qty)}</span>
            </li>
          ))}
        </ul>

        {order.note && (
          <div className="kot-note">
            <div className="kot-note-label">NOTE:</div>
            <div>{order.note}</div>
          </div>
        )}

        <hr className="kot-hr" />

        {order.discount_paise > 0 && (
          <div className="kot-meta">
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Subtotal</span>
              <span>{formatINR(order.subtotal_paise || order.total_paise + order.discount_paise)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{order.perk_label || 'Perk'}</span>
              <span>-{formatINR(order.discount_paise)}</span>
            </div>
          </div>
        )}

        <div className="kot-total">
          <span>TOTAL</span>
          <span>{formatINR(order.total_paise)}</span>
        </div>

        <div className="kot-pay">
          {order.payment_status === 'paid'
            ? `★ PAID (${(order.payment_method === 'upi' ? 'UPI' : 'CASH')}) ★`
            : 'PAY AT COUNTER'}
        </div>

        <div className="kot-footer">OneScan360 · {token}</div>
      </div>
    </div>
  );
}
