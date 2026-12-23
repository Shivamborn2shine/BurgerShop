import { ChefHat, CheckCircle2, Clock, Printer, RefreshCw, Sparkles, X } from 'lucide-react';
import { formatElapsed, formatToken, type OrderRecord } from '../lib/orderTypes';

/**
 * Full-screen dark high-contrast Kitchen Display Screen (inspired by Loopa KDS mode).
 * Optimized for counter/kitchen tablets and phones with giant tokens and color-coded timers.
 */
export function CounterKds({
  orders,
  nowMs,
  busyId,
  wakeLocked,
  onClose,
  onRefresh,
  onAccept,
  onReady,
  onComplete,
  onPrint,
}: {
  orders: OrderRecord[];
  nowMs: number;
  busyId: string | null;
  wakeLocked: boolean;
  onClose: () => void;
  onRefresh: () => void;
  onAccept: (id: string) => void;
  onReady: (id: string) => void;
  onComplete: (id: string) => void;
  onPrint: (order: OrderRecord) => void;
}) {
  const queue = orders
    .filter((o) => o.status === 'received' || o.status === 'preparing' || o.status === 'ready')
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

  const newCount = queue.filter((o) => o.status === 'received').length;
  const prepCount = queue.filter((o) => o.status === 'preparing').length;
  const readyCount = queue.filter((o) => o.status === 'ready').length;

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#120D0B] p-4 text-cream sm:p-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-amber/20 text-amber">
            <ChefHat className="h-6 w-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="h-display text-xl tracking-wide sm:text-2xl">Kitchen Display (KDS)</h2>
              <span className="rounded-full bg-leaf/25 px-2.5 py-0.5 text-[11px] font-extrabold text-[#7CE5A0]">
                LIVE
              </span>
              {wakeLocked && (
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold text-cream/80">
                  Screen Awake
                </span>
              )}
            </div>
            <p className="text-xs font-semibold text-cream/65">
              New: {newCount} · Preparing: {prepCount} · Ready: {readyCount}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            className="grid h-10 w-10 place-items-center rounded-xl border border-white/15 bg-white/5 text-cream tap hover:bg-white/10"
            aria-label="Refresh KDS"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-red px-4 text-sm font-extrabold text-cream tap hover:bg-red-deep"
          >
            <X className="h-4 w-4" /> Exit KDS
          </button>
        </div>
      </header>

      {!queue.length ? (
        <div className="grid flex-1 place-items-center text-center">
          <div>
            <div className="text-6xl">🍳</div>
            <p className="h-display mt-4 text-2xl text-cream/90">Kitchen queue is clear!</p>
            <p className="mt-1 text-sm text-cream/60">New tokens will pop up here immediately.</p>
          </div>
        </div>
      ) : (
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto pb-6 md:grid-cols-2 lg:grid-cols-3">
          {queue.map((order) => {
            const elapsed = formatElapsed(order.created_at, nowMs);
            const urgent = elapsed.minutes >= 15;
            const warn = elapsed.minutes >= 8 && !urgent;
            const isReady = order.status === 'ready';
            const isPrep = order.status === 'preparing';
            const busy = busyId === order.id;

            return (
              <article
                key={order.id}
                className={`flex flex-col justify-between rounded-2xl border-2 p-4 ${
                  isReady
                    ? 'border-leaf bg-leaf/15'
                    : isPrep
                      ? urgent
                        ? 'border-red bg-red/20'
                        : 'border-amber bg-amber/10'
                      : 'border-white/25 bg-white/5'
                }`}
              >
                <div>
                  <div className="mb-3 flex items-start justify-between gap-2 border-b border-white/10 pb-3">
                    <div>
                      <div className="h-display text-4xl leading-none tracking-tight text-white">
                        {formatToken(order.token_no)}
                      </div>
                      <div className="mt-1 text-xs font-extrabold uppercase tracking-wider text-amber">
                        {order.order_type === 'dine_in'
                          ? `Dine-in${order.table_no ? ` · ${order.table_no}` : ''}`
                          : 'Takeaway'}
                        {order.order_source === 'counter' ? ' · Walk-in' : ''}
                      </div>
                    </div>
                    <div className="text-right">
                      <span
                        className={`inline-block rounded-lg px-2.5 py-0.5 text-[11px] font-extrabold uppercase ${
                          isReady
                            ? 'bg-leaf text-white'
                            : isPrep
                              ? 'bg-amber text-char'
                              : 'bg-white/20 text-white'
                        }`}
                      >
                        {order.status === 'received' ? 'New' : order.status}
                      </span>
                      <div
                        className={`mt-1 flex items-center justify-end gap-1 font-mono text-xs font-bold ${
                          urgent ? 'text-[#FF8A8A]' : warn ? 'text-amber' : 'text-cream/70'
                        }`}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        {elapsed.label}
                      </div>
                    </div>
                  </div>

                  <ul className="space-y-2">
                    {order.items.map((item, idx) => (
                      <li key={item.id ?? `${item.menu_item_id}-${idx}`} className="text-base font-extrabold leading-snug text-white">
                        <span className="mr-2 inline-block min-w-[2ch] rounded bg-white/15 px-1.5 py-0.5 text-center text-amber">
                          {item.qty}×
                        </span>
                        {item.name_snapshot}
                        {item.variant_snapshot && item.variant_snapshot !== 'Regular' && (
                          <span className="ml-1.5 text-xs font-bold text-cream/65">
                            ({item.variant_snapshot})
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>

                  {order.note && (
                    <div className="mt-3 rounded-xl border border-amber/40 bg-amber/15 px-3 py-2 text-xs font-bold text-amber">
                      NOTE: {order.note}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex gap-2 border-t border-white/10 pt-3">
                  {order.status === 'received' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onAccept(order.id)}
                      className="btn flex-1 bg-red text-sm text-cream"
                    >
                      <ChefHat className="h-4 w-4" /> Accept &amp; Start
                    </button>
                  )}
                  {isPrep && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onReady(order.id)}
                      className="btn flex-1 bg-leaf text-sm text-white"
                    >
                      <Sparkles className="h-4 w-4" /> Mark Ready
                    </button>
                  )}
                  {isReady && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onComplete(order.id)}
                      className="btn flex-1 bg-white text-sm text-char"
                    >
                      <CheckCircle2 className="h-4 w-4" /> Hand Over
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onPrint(order)}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-white/20 bg-white/10 text-cream tap"
                    title="Print KOT"
                  >
                    <Printer className="h-4 w-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
