import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  ChefHat,
  Clock,
  MessageSquareHeart,
  RefreshCw,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useI18n } from '../i18n/I18n';
import { findVariant } from '../data/menu';
import { formatINR } from '../lib/money';
import { useTray } from '../lib/tray';
import { fetchOrderStatus, getRecentOrders } from '../lib/orderApi';
import {
  formatTimeIST,
  formatToken,
  isActiveStatus,
  isUuid,
  type OrderRecord,
  type OrderStatus,
} from '../lib/orderTypes';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { subscribeDemoEvents } from '../lib/demoOrders';

const STEPS: { id: OrderStatus; icon: typeof Clock; labelKey: 'ord_status_received' | 'ord_status_preparing' | 'ord_status_ready' | 'ord_status_completed' }[] = [
  { id: 'received', icon: Clock, labelKey: 'ord_status_received' },
  { id: 'preparing', icon: ChefHat, labelKey: 'ord_status_preparing' },
  { id: 'ready', icon: Sparkles, labelKey: 'ord_status_ready' },
  { id: 'completed', icon: CheckCircle2, labelKey: 'ord_status_completed' },
];

function stepIndex(status: OrderStatus): number {
  return STEPS.findIndex((s) => s.id === status);
}

function formatCountdown(msLeft: number): string {
  const sec = Math.max(0, Math.floor(msLeft / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function OrderToken() {
  const { id } = useParams();
  const location = useLocation();
  const nav = useNavigate();
  const { t } = useI18n();
  const { add, isAvailable, storeSettings } = useTray();

  const recent = getRecentOrders();
  const targetId = id || recent[0]?.id || '';
  const reorderItems = (items?: { menu_item_id: string; qty: number }[]) => {
    if (!items?.length) return;
    let added = 0;
    for (const it of items) {
      const f = findVariant(it.menu_item_id);
      if (!f || !isAvailable(it.menu_item_id, f.variant.available)) continue;
      for (let q = 0; q < it.qty; q++) {
        if (add(it.menu_item_id)) added++;
      }
    }
    if (added > 0) nav('/tray');
    else nav('/menu');
  };
  const initialState = (location.state as { order?: OrderRecord } | null)?.order;

  const [order, setOrder] = useState<OrderRecord | null>(() =>
    initialState && initialState.id === targetId ? initialState : null
  );
  const [loading, setLoading] = useState(!order && Boolean(targetId));
  const [notFound, setNotFound] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());

  const load = useCallback(async () => {
    if (!targetId) {
      setLoading(false);
      return;
    }
    if (isSupabaseConfigured && !isUuid(targetId)) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    const found = await fetchOrderStatus(targetId);
    if (found) {
      setOrder(found);
      setNotFound(false);
    } else {
      setNotFound(true);
    }
    setLoading(false);
  }, [targetId]);

  useEffect(() => {
    load();
  }, [load]);

  // Live updates: Supabase Broadcast channel + visibilitychange + 10s poll while active
  useEffect(() => {
    if (!targetId) return;

    const onVis = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVis);

    const poll = setInterval(() => {
      if (!order || isActiveStatus(order.status)) load();
    }, 10_000);

    if (isSupabaseConfigured && supabase) {
      const ch = supabase
        .channel(`order:${targetId}`)
        .on('broadcast', { event: 'status_updated' }, () => {
          load();
        })
        .subscribe();

      return () => {
        document.removeEventListener('visibilitychange', onVis);
        clearInterval(poll);
        supabase?.removeChannel(ch);
      };
    }

    const unsub = subscribeDemoEvents((evt) => {
      if (evt.type === 'orders_changed') load();
    });
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      clearInterval(poll);
      unsub();
    };
  }, [targetId, load, order?.status]);

  // Countdown tick while waiting for acceptance
  useEffect(() => {
    if (order?.status !== 'received') return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [order?.status]);

  if (!targetId) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 text-center">
        <div className="text-6xl">🎟️</div>
        <h1 className="h-display mt-4 text-3xl">{t('ord_empty_title')}</h1>
        <p className="mt-2 text-brown">{t('ord_empty_sub')}</p>
        <Link to="/menu" className="btn-red mt-6">{t('cta_menu')}</Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-lg px-4 py-10">
        <div className="h-72 animate-pulse rounded-[28px] bg-line/60" />
      </div>
    );
  }

  if (notFound || !order) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 text-center">
        <div className="text-6xl">🧾</div>
        <h1 className="h-display mt-4 text-2xl">{t('ord_not_found')}</h1>
        <div className="mt-6 flex justify-center gap-2">
          <Link to="/menu" className="btn-red">{t('cta_menu')}</Link>
          <Link to="/" className="btn-ghost">{t('go_home')}</Link>
        </div>
      </div>
    );
  }

  const tokenCode = formatToken(order.token_no);
  const orderedDishIds = [
    ...new Set(
      order.items
        .map((it) => findVariant(it.menu_item_id)?.dish.id)
        .filter((x): x is string => Boolean(x))
    ),
  ];
  const reviewHref = orderedDishIds.length
    ? `/review?dishes=${encodeURIComponent(orderedDishIds.join(','))}&from=order&token=${encodeURIComponent(tokenCode)}&orderId=${encodeURIComponent(order.id)}`
    : `/review?orderId=${encodeURIComponent(order.id)}&token=${encodeURIComponent(tokenCode)}`;
  const currentIdx = stepIndex(order.status);
  const isCancelled = order.status === 'cancelled';
  const isReady = order.status === 'ready';
  const msLeft = new Date(order.expires_at).getTime() - nowMs;

  const statusBanner =
    order.status === 'received'
      ? t('ord_wait_accept')
      : order.status === 'preparing'
        ? t('ord_preparing_msg')
        : order.status === 'ready'
          ? t('ord_ready_msg')
          : order.status === 'completed'
            ? t('ord_done_msg')
            : order.cancel_reason || t('ord_status_cancelled');

  return (
    <div className="mx-auto max-w-lg px-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="eyebrow">{t('ord_token_title')}</span>
        <div className="flex items-center gap-2">
          {!isSupabaseConfigured && (
            <Link
              to="/counter"
              className="rounded-full bg-amber/25 px-2.5 py-1 text-[11px] font-extrabold text-[#6B3F06]"
            >
              Demo · Open Counter →
            </Link>
          )}
          <button
            type="button"
            onClick={load}
            aria-label="Refresh status"
            className="grid h-8 w-8 place-items-center rounded-full border border-line bg-paper text-brown tap"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Hero Token Pass */}
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        className={`grain relative overflow-hidden rounded-[28px] p-6 text-center shadow-lift ${
          isCancelled
            ? 'bg-char text-cream'
            : isReady
              ? 'bg-leaf text-cream'
              : 'bg-red-deep text-cream'
        }`}
      >
        <div className="inline-flex items-center gap-2 rounded-full bg-cream/15 px-3 py-1 text-xs font-extrabold uppercase tracking-wider">
          <span>
            {order.order_type === 'dine_in'
              ? `Dine-in${order.table_no ? ` · ${order.table_no}` : ''}`
              : 'Takeaway'}
          </span>
          <span>•</span>
          <span>{order.payment_status === 'paid' ? t('ord_paid') : t('ord_unpaid')}</span>
        </div>

        <motion.div
          key={tokenCode}
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          className="h-display mt-4 text-[64px] leading-none tracking-tight sm:text-[76px]"
        >
          {tokenCode}
        </motion.div>

        <div className="mt-2 text-sm font-semibold text-cream/85">
          {order.customer_name} · {order.order_date} · {formatTimeIST(order.created_at)}
        </div>

        <div className="mt-4 rounded-2xl bg-black/20 px-4 py-3 text-sm font-bold leading-snug">
          {isCancelled && <XCircle className="mr-1.5 inline h-4 w-4 align-text-bottom" />}
          {statusBanner}
        </div>

        {order.status === 'received' && msLeft > 0 && (
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber px-3.5 py-1 text-xs font-extrabold text-char tabular-nums">
            <Clock className="h-3.5 w-3.5" />
            {t('ord_auto_expire')} {formatCountdown(msLeft)}
          </div>
        )}
      </motion.section>

      {/* 4-Step Progress Tracker */}
      {!isCancelled && (
        <section className="card mt-4 p-5">
          <ol className="grid grid-cols-4 gap-2">
            {STEPS.map((s, idx) => {
              const Icon = s.icon;
              const done = idx <= currentIdx;
              const active = idx === currentIdx;
              return (
                <li key={s.id} className="flex flex-col items-center text-center">
                  <div
                    className={`relative grid h-11 w-11 place-items-center rounded-full border-2 transition-colors ${
                      done
                        ? s.id === 'ready' && active
                          ? 'border-leaf bg-leaf text-cream'
                          : 'border-red bg-red text-cream'
                        : 'border-line bg-cream text-brown'
                    }`}
                  >
                    {active && order.status !== 'completed' && (
                      <span className="absolute inset-0 animate-ping rounded-full bg-red/25" />
                    )}
                    <Icon className="relative h-5 w-5" />
                  </div>
                  <span
                    className={`mt-2 text-[11px] font-bold leading-tight ${
                      done ? 'text-char' : 'text-brown'
                    }`}
                  >
                    {t(s.labelKey)}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* Post-Meal Review Verification Status */}
      {order.review_verified && order.discount_paise > 0 ? (
        <section className="mt-4 rounded-[24px] border-2 border-leaf bg-leaf/10 p-4 text-center">
          <div className="text-xs font-extrabold uppercase tracking-wider text-leaf">
            ✓ Review Verified at Counter
          </div>
          <p className="mt-1 text-sm font-bold text-char">
            {formatINR(order.discount_paise)} off applied to your bill! Thank you 🙏
          </p>
        </section>
      ) : order.review_code ? (
        <section className="mt-4 rounded-[24px] border-2 border-amber bg-amber/20 p-4 text-center">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#6B3F06]">
            Counter Verification Code
          </div>
          <div className="h-display mt-1 text-3xl tracking-wider text-char">
            {order.review_code}
          </div>
          <p className="mt-1 text-xs font-bold text-[#6B3F06]">
            Show your posted Google review + code <strong>{order.review_code}</strong> at the counter
            {storeSettings.perk_enabled && storeSettings.perk_discount_paise > 0
              ? ` for ${formatINR(storeSettings.perk_discount_paise)} off your bill!`
              : '!'}
          </p>
        </section>
      ) : (order.status === 'ready' || order.status === 'completed') && storeSettings.perk_enabled && storeSettings.perk_discount_paise > 0 ? (
        <section className="mt-4 rounded-[24px] bg-gradient-to-br from-amber/30 to-red/10 p-5 ring-1 ring-amber/50">
          <div className="text-xs font-extrabold uppercase tracking-wider text-red">
            ⭐ Loved your meal? Get {formatINR(storeSettings.perk_discount_paise)} off at the counter
          </div>
          <p className="mt-1.5 text-sm font-bold text-char">
            Share your honest 20-sec review (your ordered dishes are pre-filled), then show your posted review + code at the counter!
          </p>
          <Link to={reviewHref} className="btn-red mt-3 w-full !min-h-[44px] !py-2.5 !text-sm">
            <MessageSquareHeart className="h-4 w-4" />
            Review &amp; get code →
          </Link>
        </section>
      ) : null}

      {/* Itemized Summary */}
      <section className="card mt-4 p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-brown">Order items</h2>
          <span className="text-xs font-bold text-brown">{order.mobile_masked}</span>
        </div>

        <ul className="divide-y divide-line">
          {order.items.map((item, idx) => (
            <li key={item.id ?? `${item.menu_item_id}-${idx}`} className="flex items-center justify-between gap-2 py-2.5 text-sm">
              <div className="min-w-0">
                <span className="font-extrabold text-red">{item.qty}×</span>{' '}
                <span className="font-bold">{item.name_snapshot}</span>
                {item.variant_snapshot && item.variant_snapshot !== 'Regular' && (
                  <span className="ml-1 text-xs text-brown">({item.variant_snapshot})</span>
                )}
              </div>
              <span className="shrink-0 font-extrabold tabular-nums">
                {formatINR(item.unit_price_paise * item.qty)}
              </span>
            </li>
          ))}
        </ul>

        {order.note && (
          <div className="mt-3 rounded-xl bg-cream px-3 py-2 text-xs text-brown">
            <strong className="text-char">Note:</strong> {order.note}
          </div>
        )}

        <div className="mt-3 space-y-1 border-t border-line pt-3">
          {order.discount_paise > 0 && (
            <>
              <div className="flex items-center justify-between text-xs font-semibold text-brown">
                <span>{t('ord_subtotal')}</span>
                <span className="tabular-nums">{formatINR(order.subtotal_paise || order.total_paise + order.discount_paise)}</span>
              </div>
              <div className="flex items-center justify-between text-xs font-bold text-leaf">
                <span>{order.perk_label || t('ord_discount_label')}</span>
                <span className="tabular-nums">−{formatINR(order.discount_paise)}</span>
              </div>
            </>
          )}
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-bold text-brown">{t('est_total')}</span>
            <span className="text-2xl font-extrabold tabular-nums">{formatINR(order.total_paise)}</span>
          </div>
        </div>
      </section>

      {/* Actions */}
      <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
        <Link to={reviewHref} className={order.status === 'completed' ? 'btn-red flex-1' : 'btn-ghost flex-1'}>
          <MessageSquareHeart className="h-5 w-5" />
          {t('cta_review')}
        </Link>
        <Link to="/menu" className={order.status === 'completed' ? 'btn-ghost flex-1' : 'btn-red flex-1'}>
          {t('ord_new_order')}
        </Link>
      </div>

      {/* Customer-side Order History & 1-Tap Reorder */}
      {recent.length > 1 && (
        <section className="mt-6 space-y-2.5">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-brown">
            {t('ord_history_title')} ({recent.filter((r) => r.id !== order.id).length})
          </h2>
          {recent
            .filter((r) => r.id !== order.id)
            .map((r) => (
              <div key={r.id} className="card flex items-center justify-between gap-3 p-3.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-display text-lg font-extrabold text-red">
                      {formatToken(r.token_no)}
                    </span>
                    <span className="rounded-full bg-cream px-2 py-0.5 text-[10px] font-bold uppercase text-brown">
                      {r.status}
                    </span>
                  </div>
                  <div className="text-[11px] font-semibold text-brown">
                    {r.order_date} · {formatTimeIST(r.created_at)} · {formatINR(r.total_paise)}
                  </div>
                  {r.items && r.items.length > 0 && (
                    <div className="mt-0.5 truncate text-xs text-char">
                      {r.items.map((it) => `${it.qty}× ${it.name}`).join(', ')}
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Link
                    to={`/order/${r.id}`}
                    className="rounded-full border border-line bg-cream px-2.5 py-1 text-[11px] font-bold text-char"
                  >
                    {t('ord_view')}
                  </Link>
                  {r.items && r.items.length > 0 && (
                    <button
                      type="button"
                      onClick={() => reorderItems(r.items)}
                      className="inline-flex items-center gap-1 rounded-full bg-char px-2.5 py-1 text-[11px] font-extrabold text-cream tap"
                    >
                      <RotateCcw className="h-3 w-3" /> {t('ord_reorder')}
                    </button>
                  )}
                </div>
              </div>
            ))}
        </section>
      )}
    </div>
  );
}
