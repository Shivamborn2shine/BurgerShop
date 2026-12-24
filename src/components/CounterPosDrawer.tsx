import { useMemo, useState } from 'react';
import { Check, Minus, Plus, Printer, Search, ShoppingBag, Trash2, X } from 'lucide-react';
import { formatINR } from '../lib/money';
import { categories, POPULAR } from '../data/menu';
import {
  normalizeMobile,
  TABLE_OPTIONS,
  type CustomerProfile,
  type LiveMenuItem,
  type OrderRecord,
  type OrderType,
  type PaymentMethod,
} from '../lib/orderTypes';
import { placeCounterOrder } from '../lib/orderApi';

const NAME_PRESETS = ['Walk-in', 'Table Guest', 'Phone Order', 'Regular'];
const NOTE_CHIPS = ['Less spicy', 'Extra chutney', 'No onion', 'Pack separate', 'Make fast'];

/**
 * Upgraded Walk-in / Phone Quick Order Mini-POS drawer inside /counter.
 * Supports guests with or without a phone: smart defaults, 1-tap presets, writable fields,
 * category rail, known-mobile auto-fill, quick note chips, and Instant Serve option.
 */
export function CounterPosDrawer({
  menuItems,
  customers = [],
  onClose,
  onCreated,
}: {
  menuItems: LiveMenuItem[];
  customers?: CustomerProfile[];
  onClose: () => void;
  onCreated: (order: OrderRecord, shouldPrint: boolean, instantServe: boolean) => void;
}) {
  const [cat, setCat] = useState<string>('popular');
  const [search, setSearch] = useState('');
  const [basket, setBasket] = useState<Record<string, number>>({});
  const [orderType, setOrderType] = useState<OrderType>('takeaway');
  const [tableNo, setTableNo] = useState('T-01');
  const [customerName, setCustomerName] = useState('Walk-in');
  const [mobile, setMobile] = useState('');
  const [whatsappUpdatesOptIn, setWhatsappUpdatesOptIn] = useState(false);
  const [matchedGuest, setMatchedGuest] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [instantServe, setInstantServe] = useState(false);
  const [printKot, setPrintKot] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menuItems.filter((m) => {
      if (!m.available) return false;
      if (q) {
        return (
          m.name.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q) ||
          m.variant_label.toLowerCase().includes(q)
        );
      }
      if (cat === 'popular') return POPULAR.includes(m.dish_id);
      if (cat === 'all') return true;
      return m.category === cat;
    });
  }, [menuItems, search, cat]);

  const byId = useMemo(() => new Map(menuItems.map((m) => [m.id, m])), [menuItems]);
  const basketLines = useMemo(
    () =>
      Object.entries(basket)
        .map(([id, qty]) => ({ item: byId.get(id), qty }))
        .filter((x): x is { item: LiveMenuItem; qty: number } => Boolean(x.item)),
    [basket, byId]
  );
  const totalPaise = useMemo(
    () => basketLines.reduce((sum, l) => sum + l.item.price_paise * l.qty, 0),
    [basketLines]
  );
  const itemCount = useMemo(
    () => basketLines.reduce((s, l) => s + l.qty, 0),
    [basketLines]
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

  const handleMobileChange = (val: string) => {
    setMobile(val);
    const norm = normalizeMobile(val);
    if (!norm) setWhatsappUpdatesOptIn(false);
    if (norm && customers.length) {
      const hit = customers.find((c) => c.mobile === norm);
      if (hit) {
        setCustomerName(hit.name);
        setMatchedGuest(`${hit.name} · ${hit.visits} visit${hit.visits === 1 ? '' : 's'}`);
        return;
      }
    }
    setMatchedGuest(null);
  };

  const toggleNoteChip = (chip: string) => {
    setNote((prev) => {
      const parts = prev
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const exists = parts.some((p) => p.toLowerCase() === chip.toLowerCase());
      const next = exists ? parts.filter((p) => p.toLowerCase() !== chip.toLowerCase()) : [...parts, chip];
      return next.join(', ').slice(0, 250);
    });
  };

  const handleCreate = async () => {
    if (!itemCount || busy) return;
    setErr('');
    setBusy(true);
    try {
      const hasValidMobile = Boolean(normalizeMobile(mobile));
      const order = await placeCounterOrder({
        customerName: customerName.trim() || 'Walk-in',
        mobile: mobile.trim(),
        orderType,
        tableNo: orderType === 'dine_in' ? tableNo : '',
        note: note.trim(),
        paymentMethod,
        whatsappUpdatesOptIn: hasValidMobile && whatsappUpdatesOptIn,
        items: basketLines.map((l) => ({ menuItemId: l.item.id, qty: l.qty })),
      });
      onCreated(order, printKot, instantServe);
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
        className="pt-safe flex h-dvh w-full max-w-xl flex-col bg-cream shadow-lift"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line bg-paper px-4 py-2.5">
          <div>
            <h2 className="h-display text-xl leading-tight">New Counter Order</h2>
            <p className="text-[11px] font-semibold text-brown">
              No phone needed · Same live HH-### token &amp; KOT queue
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

        {/* Body */}
        <div className="flex-1 space-y-3 overflow-y-auto p-3.5 sm:p-4">
          {/* Order Type + Table */}
          <div className="grid grid-cols-2 gap-2">
            {(['takeaway', 'dine_in'] as const).map((tp) => (
              <button
                key={tp}
                type="button"
                onClick={() => setOrderType(tp)}
                className={`rounded-xl border-2 py-2 text-xs font-extrabold uppercase tap ${
                  orderType === tp ? 'border-red bg-red/5 text-red' : 'border-line bg-paper text-brown'
                }`}
              >
                {tp === 'takeaway' ? '🛍️ Takeaway' : '🍽️ Dine-in'}
              </button>
            ))}
          </div>

          {orderType === 'dine_in' && (
            <div className="flex gap-1.5">
              {TABLE_OPTIONS.map((tb) => (
                <button
                  key={tb}
                  type="button"
                  onClick={() => setTableNo(tb)}
                  className={`flex-1 rounded-full border py-1.5 text-xs font-extrabold tap ${
                    tableNo === tb ? 'border-char bg-char text-cream' : 'border-line bg-paper text-char'
                  }`}
                >
                  {tb}
                </button>
              ))}
            </div>
          )}

          {/* Default + Writable Guest Name & Optional Mobile */}
          <div className="card space-y-2 p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-brown">Quick Name:</span>
              {NAME_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setCustomerName(preset);
                    setMatchedGuest(null);
                  }}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold tap ${
                    customerName === preset
                      ? 'border-char bg-char text-cream'
                      : 'border-line bg-cream text-char'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  onFocus={(e) => {
                    if (NAME_PRESETS.includes(e.target.value)) e.target.select();
                  }}
                  placeholder="Customer name (default: Walk-in)"
                  aria-label="Customer name"
                  className="h-10 w-full rounded-xl border border-line bg-cream/60 px-3 text-sm font-bold outline-none focus:border-red"
                />
              </div>
              <div>
                <input
                  type="tel"
                  inputMode="numeric"
                  value={mobile}
                  onChange={(e) => handleMobileChange(e.target.value)}
                  placeholder="Mobile (optional — skip if no phone)"
                  aria-label="Mobile number optional"
                  className="h-10 w-full rounded-xl border border-line bg-cream/60 px-3 text-sm tabular-nums outline-none focus:border-red"
                />
                {matchedGuest && (
                  <div className="mt-0.5 text-[10px] font-extrabold text-leaf">
                    ✓ Returning guest: {matchedGuest}
                  </div>
                )}
              </div>
            </div>
            {Boolean(normalizeMobile(mobile)) && (
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-line/70 bg-cream/60 px-3 py-1.5 text-[11px] font-semibold text-char">
                <input
                  type="checkbox"
                  checked={whatsappUpdatesOptIn}
                  onChange={(e) => setWhatsappUpdatesOptIn(e.target.checked)}
                  className="h-3.5 w-3.5 accent-red"
                />
                <span>Customer opted in to WhatsApp order status updates</span>
              </label>
            )}
          </div>

          {/* Search + Category Quick Rail */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brown" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dishes or tap a category below…"
              className="h-10 w-full rounded-xl border border-line bg-paper pl-9 pr-3 text-sm outline-none focus:border-red"
            />
          </div>

          {!search.trim() && (
            <div className="hscroll -mx-1 flex gap-1.5 px-1">
              {[
                { id: 'popular', label: '🔥 Popular' },
                { id: 'all', label: 'All' },
                ...categories.map((c) => ({ id: c.id, label: `${c.emoji} ${c.name.en}` })),
              ].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCat(c.id)}
                  className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-extrabold tap ${
                    cat === c.id ? 'border-red bg-red text-cream' : 'border-line bg-paper text-char'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}

          {/* Dish Grid (easy tablet tap targets) */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {filtered.map((item) => {
              const q = basket[item.id] ?? 0;
              return (
                <div
                  key={item.id}
                  className={`card flex items-center justify-between gap-2 px-3 py-2.5 ${
                    q > 0 ? 'ring-2 ring-red/50' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => inc(item.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate text-sm font-bold leading-snug">
                      {item.name}
                      {item.variant_label !== 'Regular' && (
                        <span className="ml-1 text-[11px] font-semibold text-brown">
                          ({item.variant_label})
                        </span>
                      )}
                    </div>
                    <div className="h-num text-sm text-red">{formatINR(item.price_paise)}</div>
                  </button>
                  {q > 0 ? (
                    <div className="flex shrink-0 items-center gap-1 rounded-full bg-cream p-0.5">
                      <button
                        type="button"
                        onClick={() => dec(item.id)}
                        className="grid h-8 w-8 place-items-center rounded-full bg-paper tap"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="h-num w-5 text-center text-sm">{q}</span>
                      <button
                        type="button"
                        onClick={() => inc(item.id)}
                        className="grid h-8 w-8 place-items-center rounded-full bg-paper tap"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => inc(item.id)}
                      className="shrink-0 rounded-full bg-char px-3 py-1.5 text-xs font-extrabold text-cream tap"
                    >
                      + Add
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Quick Note Chips + Writable Note */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap gap-1.5">
              {NOTE_CHIPS.map((chip) => {
                const active = note.toLowerCase().includes(chip.toLowerCase());
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => toggleNoteChip(chip)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-bold tap ${
                      active ? 'border-amber bg-amber/30 text-[#6B3F06]' : 'border-line bg-paper text-brown'
                    }`}
                  >
                    {active ? `✓ ${chip}` : `+ ${chip}`}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Kitchen note (tap chips above or write custom…)"
              className="h-10 w-full rounded-xl border border-line bg-paper px-3 text-sm outline-none focus:border-red"
            />
          </div>
        </div>

        {/* Sticky Footer with Live Basket Strip */}
        <div className="pb-safe border-t border-line bg-paper p-3.5 space-y-2.5">
          {basketLines.length > 0 && (
            <div className="flex items-center gap-1.5">
              <div className="hscroll flex flex-1 gap-1.5">
                {basketLines.map(({ item, qty }) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => dec(item.id)}
                    className="shrink-0 rounded-full bg-cream px-2.5 py-1 text-[11px] font-bold text-char hover:bg-red/10"
                    title="Tap to remove 1"
                  >
                    <span className="text-red">{qty}×</span> {item.name}
                    {item.variant_label !== 'Regular' ? ` (${item.variant_label})` : ''}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setBasket({})}
                className="shrink-0 rounded-full p-1.5 text-brown hover:bg-red/10 hover:text-red"
                aria-label="Clear basket"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          )}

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
                className={`rounded-xl border py-2 text-xs font-extrabold tap ${
                  paymentMethod === val
                    ? 'border-leaf bg-leaf/10 text-leaf'
                    : 'border-line bg-cream text-brown'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-brown">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={instantServe}
                onChange={(e) => setInstantServe(e.target.checked)}
                className="h-4 w-4 accent-leaf"
              />
              <Check className="h-3.5 w-3.5 text-leaf" />
              Instant serve (mark Done)
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={printKot}
                onChange={(e) => setPrintKot(e.target.checked)}
                className="h-4 w-4 accent-red"
              />
              <Printer className="h-3.5 w-3.5" /> Print KOT
            </label>
          </div>

          {err && <div className="rounded-xl bg-red/10 px-3 py-1.5 text-xs font-bold text-red">{err}</div>}

          <button
            type="button"
            disabled={!itemCount || busy}
            onClick={handleCreate}
            className="btn-red w-full py-3"
          >
            <ShoppingBag className="h-4 w-4" />
            {busy
              ? 'Creating…'
              : `${instantServe ? 'Complete Order' : 'Create Token'} (${itemCount}) · ${formatINR(totalPaise)}`}
          </button>
        </div>
      </div>
    </div>
  );
}
