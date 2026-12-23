import { useMemo, useState } from 'react';
import { Minus, Plus, Printer, Search, ShoppingBag, X } from 'lucide-react';
import { formatINR } from '../lib/money';
import {
  TABLE_OPTIONS,
  type LiveMenuItem,
  type OrderRecord,
  type OrderType,
  type PaymentMethod,
} from '../lib/orderTypes';
import { placeCounterOrder } from '../lib/orderApi';

/**
 * Walk-in / Phone Quick Order Mini-POS drawer inside /counter.
 * Keeps every order (QR + counter) on the exact same daily HH-### token sequence.
 */
export function CounterPosDrawer({
  menuItems,
  onClose,
  onCreated,
}: {
  menuItems: LiveMenuItem[];
  onClose: () => void;
  onCreated: (order: OrderRecord, shouldPrint: boolean) => void;
}) {
  const [search, setSearch] = useState('');
  const [basket, setBasket] = useState<Record<string, number>>({});
  const [orderType, setOrderType] = useState<OrderType>('takeaway');
  const [tableNo, setTableNo] = useState('T-01');
  const [customerName, setCustomerName] = useState('');
  const [mobile, setMobile] = useState('');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [printKot, setPrintKot] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menuItems.filter((m) => {
      if (!m.available) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        m.variant_label.toLowerCase().includes(q)
      );
    });
  }, [menuItems, search]);

  const byId = useMemo(() => new Map(menuItems.map((m) => [m.id, m])), [menuItems]);
  const totalPaise = useMemo(
    () =>
      Object.entries(basket).reduce((sum, [id, qty]) => {
        const m = byId.get(id);
        return sum + (m ? m.price_paise * qty : 0);
      }, 0),
    [basket, byId]
  );
  const itemCount = useMemo(
    () => Object.values(basket).reduce((s, q) => s + q, 0),
    [basket]
  );

  const inc = (id: string) => setBasket((b) => ({ ...b, [id]: Math.min(20, (b[id] ?? 0) + 1) }));
  const dec = (id: string) =>
    setBasket((b) => {
      const next = { ...b };
      const q = (next[id] ?? 0) - 1;
      if (q <= 0) delete next[id];
      else next[id] = q;
      return next;
    });

  const handleCreate = async () => {
    if (!itemCount || busy) return;
    setErr('');
    setBusy(true);
    try {
      const order = await placeCounterOrder({
        customerName: customerName.trim() || 'Walk-in',
        mobile: mobile.trim(),
        orderType,
        tableNo: orderType === 'dine_in' ? tableNo : '',
        note: note.trim(),
        paymentMethod,
        items: Object.entries(basket).map(([menuItemId, qty]) => ({ menuItemId, qty })),
      });
      onCreated(order, printKot);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not create order.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-char/60 backdrop-blur-sm"
      onClick={() => !busy && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="flex h-dvh w-full max-w-lg flex-col bg-cream shadow-lift"
      >
        <div className="flex items-center justify-between border-b border-line bg-paper px-4 py-3">
          <div>
            <h2 className="h-display text-xl">Walk-in / Phone Order</h2>
            <p className="text-xs font-semibold text-brown">
              Uses the same live HH-### token &amp; KOT queue
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full bg-cream p-2 text-brown hover:text-char"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Quick order type + payment */}
          <div className="grid grid-cols-2 gap-2">
            {(['takeaway', 'dine_in'] as const).map((tp) => (
              <button
                key={tp}
                type="button"
                onClick={() => setOrderType(tp)}
                className={`rounded-xl border-2 py-2 text-xs font-extrabold uppercase ${
                  orderType === tp
                    ? 'border-red bg-red/5 text-red'
                    : 'border-line bg-paper text-brown'
                }`}
              >
                {tp === 'takeaway' ? '🛍️ Takeaway' : '🍽️ Dine-in'}
              </button>
            ))}
          </div>

          {orderType === 'dine_in' && (
            <div className="flex gap-2">
              {TABLE_OPTIONS.map((tb) => (
                <button
                  key={tb}
                  type="button"
                  onClick={() => setTableNo(tb)}
                  className={`flex-1 rounded-full border py-1.5 text-xs font-extrabold ${
                    tableNo === tb ? 'border-char bg-char text-cream' : 'border-line bg-paper text-char'
                  }`}
                >
                  {tb}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Name (optional)"
              className="h-10 rounded-xl border border-line bg-paper px-3 text-sm outline-none focus:border-red"
            />
            <input
              type="tel"
              inputMode="numeric"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="Mobile (optional)"
              className="h-10 rounded-xl border border-line bg-paper px-3 text-sm tabular-nums outline-none focus:border-red"
            />
          </div>

          {/* Menu search & tap-to-add */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brown" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dishes to add…"
              className="h-10 w-full rounded-xl border border-line bg-paper pl-9 pr-3 text-sm outline-none focus:border-red"
            />
          </div>

          <div className="card divide-y divide-line overflow-hidden">
            {filtered.slice(0, 40).map((item) => {
              const q = basket[item.id] ?? 0;
              return (
                <div key={item.id} className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold">
                      {item.name}
                      {item.variant_label !== 'Regular' && (
                        <span className="ml-1 text-xs font-semibold text-brown">({item.variant_label})</span>
                      )}
                    </div>
                    <div className="text-xs font-semibold text-brown tabular-nums">
                      {formatINR(item.price_paise)}
                    </div>
                  </div>
                  {q > 0 ? (
                    <div className="flex items-center gap-1 rounded-full bg-cream p-0.5">
                      <button
                        type="button"
                        onClick={() => dec(item.id)}
                        className="grid h-7 w-7 place-items-center rounded-full bg-paper"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-5 text-center text-xs font-extrabold tabular-nums">{q}</span>
                      <button
                        type="button"
                        onClick={() => inc(item.id)}
                        className="grid h-7 w-7 place-items-center rounded-full bg-paper"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => inc(item.id)}
                      className="rounded-full bg-char px-3 py-1 text-xs font-extrabold text-cream tap"
                    >
                      + Add
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Kitchen note (optional)"
            className="h-10 w-full rounded-xl border border-line bg-paper px-3 text-sm outline-none focus:border-red"
          />
        </div>

        {/* Sticky footer */}
        <div className="border-t border-line bg-paper p-4 space-y-2.5">
          <div className="grid grid-cols-3 gap-1.5">
            {([
              ['cash', '💵 Cash Paid'],
              ['upi', '📲 UPI Paid'],
              ['pending', '⏳ Pay Later'],
            ] as const).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setPaymentMethod(val)}
                className={`rounded-xl border py-2 text-xs font-extrabold ${
                  paymentMethod === val
                    ? 'border-leaf bg-leaf/10 text-leaf'
                    : 'border-line bg-cream text-brown'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 text-xs font-bold text-brown">
            <input
              type="checkbox"
              checked={printKot}
              onChange={(e) => setPrintKot(e.target.checked)}
              className="h-4 w-4 accent-red"
            />
            <Printer className="h-3.5 w-3.5" /> Auto-open KOT print after creating
          </label>

          {err && <div className="rounded-xl bg-red/10 px-3 py-1.5 text-xs font-bold text-red">{err}</div>}

          <button
            type="button"
            disabled={!itemCount || busy}
            onClick={handleCreate}
            className="btn-red w-full py-3"
          >
            <ShoppingBag className="h-4 w-4" />
            {busy ? 'Creating…' : `Create Token (${itemCount}) · ${formatINR(totalPaise)}`}
          </button>
        </div>
      </div>
    </div>
  );
}
