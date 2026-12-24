import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Gift,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useTray, MAX_QTY } from '../lib/tray';
import { findVariant, tx } from '../data/menu';
import { useI18n } from '../i18n/I18n';
import { formatINR } from '../lib/money';
import { ART_BG, DishArt } from '../components/FoodArt';
import { DemoBadge, DietMark } from '../components/bits';
import { getTable } from '../lib/table';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  getLatestActiveOrder,
  getSavedProfile,
  OrderApiError,
  placeOrder,
  saveProfile,
} from '../lib/orderApi';
import {
  formatToken,
  getCompanionSuggestions,
  normalizeMobile,
  TABLE_OPTIONS,
  type OrderType,
} from '../lib/orderTypes';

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

export default function Tray() {
  const {
    lines,
    totalPaise,
    count,
    unavailable,
    add,
    dec,
    remove,
    clear,
    isAvailable,
    getPricePaise,
    orderingEnabled,
    pauseMessage,
    storeSettings,
  } = useTray();
  const { t, lang } = useI18n();
  const nav = useNavigate();

  const [confirmClear, setConfirmClear] = useState(false);
  const qrTable = getTable() ?? '';
  const savedProfile = useMemo(() => getSavedProfile(), []);
  const activeOrder = useMemo(() => getLatestActiveOrder(), []);

  const [customerName, setCustomerName] = useState(savedProfile.name);
  const [mobile, setMobile] = useState(savedProfile.mobile);
  const [overrideTakeaway, setOverrideTakeaway] = useState(false);
  const [manualOrderType, setManualOrderType] = useState<OrderType>('dine_in');
  const [manualTableNo, setManualTableNo] = useState('');
  const [note, setNote] = useState('');
  const [marketingConsent, setMarketingConsent] = useState(true);
  const [whatsappUpdatesOptIn, setWhatsappUpdatesOptIn] = useState(false);
  const [boostOpen, setBoostOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // When scanned from a table QR (/q/tbl-...), lock silently to that table unless user clicks "Need takeaway instead?"
  const effectiveOrderType: OrderType = qrTable ? (overrideTakeaway ? 'takeaway' : 'dine_in') : manualOrderType;
  const effectiveTableNo = effectiveOrderType === 'dine_in' ? (qrTable || manualTableNo.trim().toUpperCase()) : '';

  const cartSignature = useMemo(
    () =>
      Object.entries(lines)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, q]) => `${k}:${q}`)
        .join('|'),
    [lines]
  );
  const idempRef = useRef<{ sig: string; key: string }>({ sig: cartSignature, key: makeUuid() });
  useEffect(() => {
    if (idempRef.current.sig !== cartSignature) {
      idempRef.current = { sig: cartSignature, key: makeUuid() };
    }
  }, [cartSignature]);

  const entries = Object.entries(lines);
  const hasUnavailable = unavailable.length > 0;

  const suggestions = useMemo(
    () => getCompanionSuggestions(Object.keys(lines), isAvailable, getPricePaise, 3),
    [lines, isAvailable, getPricePaise]
  );

  const perkEligible =
    storeSettings.perk_enabled &&
    storeSettings.perk_discount_paise > 0 &&
    totalPaise >= storeSettings.perk_min_order_paise;
  const perkShortfall = Math.max(0, storeSettings.perk_min_order_paise - totalPaise);

  const openConfirmStep = (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg('');

    if (!orderingEnabled) {
      setErrorMsg(pauseMessage || t('ord_paused'));
      return;
    }
    if (hasUnavailable) {
      setErrorMsg(t('ord_remove_unavail'));
      return;
    }
    if (!customerName.trim()) {
      setErrorMsg('Please enter your name.');
      return;
    }
    if (!normalizeMobile(mobile)) {
      setErrorMsg('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    setBoostOpen(true);
  };

  const finalPlaceOrder = async () => {
    if (submitting) return;
    setErrorMsg('');
    setSubmitting(true);
    const cleanName = customerName.trim();
    const cleanMobile = normalizeMobile(mobile);

    try {
      const order = await placeOrder({
        idempotencyKey: idempRef.current.key,
        customerName: cleanName,
        mobile: cleanMobile,
        orderType: effectiveOrderType,
        tableNo: effectiveTableNo,
        note: note.trim(),
        claimPerk: false,
        marketingConsent,
        whatsappUpdatesOptIn,
        items: entries.map(([menuItemId, qty]) => ({ menuItemId, qty })),
      });
      saveProfile(cleanName, cleanMobile);
      clear();
      setBoostOpen(false);
      idempRef.current = { sig: '', key: makeUuid() };
      nav(`/order/${order.id}`, { replace: true, state: { order } });
    } catch (err) {
      setBoostOpen(false);
      if (err instanceof OrderApiError) setErrorMsg(err.message);
      else setErrorMsg('Could not place order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="h-display text-[30px] sm:text-4xl">{t('tray_title')}</h1>
        {!isSupabaseConfigured && (
          <Link
            to="/counter"
            className="inline-flex items-center gap-1 rounded-full bg-amber/25 px-3 py-1 text-[11px] font-extrabold text-[#6B3F06] hover:bg-amber/40"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {t('ord_demo_mode')}
          </Link>
        )}
      </div>

      <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-leaf/10 px-3 py-1.5 text-sm font-bold text-leaf">
        <UtensilsCrossed className="h-4 w-4" />
        {t('tray_note')}
      </p>

      {activeOrder && (
        <Link
          to={`/order/${activeOrder.id}`}
          className="mt-4 flex items-center justify-between rounded-2xl border border-red/25 bg-red/5 px-4 py-3 text-sm font-bold text-char tap hover:bg-red/10"
        >
          <span className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red" />
            <span>
              {t('ord_active_pill')}{' '}
              <span className="font-extrabold text-red">{formatToken(activeOrder.token_no)}</span>
              <span className="ml-2 text-xs font-semibold uppercase text-brown">
                {t(`ord_status_${activeOrder.status}` as never)}
              </span>
            </span>
          </span>
          <span className="inline-flex items-center gap-1 text-red">
            {t('ord_view_token')} <ArrowRight className="h-4 w-4" />
          </span>
        </Link>
      )}

      {!orderingEnabled && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber/60 bg-amber/20 p-3.5 text-sm font-bold text-[#6B3F06]"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <span>{pauseMessage || t('ord_paused')}</span>
        </div>
      )}

      {!entries.length ? (
        <div className="card mt-6 p-8 text-center">
          <div className="text-6xl">🧺</div>
          <p className="mx-auto mt-3 max-w-xs text-brown">{t('tray_empty')}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link to="/menu" className="btn-red">{t('cta_menu')}</Link>
            <Link to="/craving" className="btn-ghost">🎯 {t('cta_craving')}</Link>
          </div>
          {!isSupabaseConfigured && (
            <p className="mt-5 text-xs text-brown">
              Testing the staff screen?{' '}
              <Link to="/counter" className="font-bold text-red underline underline-offset-2">
                Open Counter Dashboard →
              </Link>
            </p>
          )}
        </div>
      ) : (
        <>
          <ul className="mt-5 space-y-3">
            <AnimatePresence initial={false}>
              {entries.map(([id, q]) => {
                const f = findVariant(id);
                if (!f) return null;
                const { dish, variant } = f;
                const ok = isAvailable(id, variant.available);
                const unitPrice = getPricePaise(id, variant.pricePaise);
                return (
                  <motion.li
                    key={id}
                    layout
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 60, height: 0, marginTop: 0 }}
                    className={`card flex items-center gap-3 p-3 ${!ok ? 'ring-2 ring-red/40' : ''}`}
                  >
                    <Link
                      to={`/menu/${dish.slug}`}
                      className={`grid h-20 w-20 shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${ART_BG[dish.category]}`}
                    >
                      <DishArt dish={dish} className="h-16 w-16" />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <DietMark diet={dish.diet} />
                        <span className="truncate font-bold">{tx(dish.name, lang)}</span>
                      </div>
                      {dish.variants.length > 1 && (
                        <div className="text-xs text-brown">{tx(variant.label, lang)}</div>
                      )}
                      <div className="mt-1 text-sm font-extrabold tabular-nums">
                        {ok ? formatINR(unitPrice * q) : <span className="text-red">{t('sold_out')}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 rounded-full border border-line bg-cream p-1">
                      <button
                        type="button"
                        onClick={() => dec(id)}
                        aria-label="Decrease"
                        className="grid h-8 w-8 place-items-center rounded-full bg-paper tap"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="w-6 text-center font-extrabold tabular-nums" aria-live="polite">
                        {q}
                      </span>
                      <button
                        type="button"
                        onClick={() => add(id)}
                        disabled={!ok || q >= MAX_QTY}
                        aria-label="Increase"
                        className="grid h-8 w-8 place-items-center rounded-full bg-paper tap disabled:opacity-40"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => remove(id)}
                      aria-label="Remove"
                      className="p-1 text-brown hover:text-red"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>

          {/* Summary Bar */}
          <div className="card mt-5 p-5">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-bold text-brown">
                {t('est_total')} · {count}
              </span>
              <motion.span
                key={totalPaise}
                initial={{ scale: 1.12 }}
                animate={{ scale: 1 }}
                className="h-num text-3xl"
              >
                {formatINR(totalPaise)}
              </motion.span>
            </div>
            <DemoBadge className="mt-2" />
            {storeSettings.perk_enabled && storeSettings.perk_discount_paise > 0 && (
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber/20 px-3 py-1 text-xs font-bold text-[#6B3F06]">
                <Gift className="h-3.5 w-3.5" />
                {perkEligible
                  ? `Get ${formatINR(storeSettings.perk_discount_paise)} off at counter after your meal review!`
                  : `Add ${formatINR(perkShortfall)} more to qualify for ${formatINR(storeSettings.perk_discount_paise)} post-meal review off`}
              </div>
            )}
            <p className="mt-2 text-xs text-brown">{t('show_staff')}</p>
            <div className="mt-3 flex gap-2">
              <Link to="/menu" className="btn-ghost flex-1">+ {t('nav_menu')}</Link>
              {confirmClear ? (
                <div className="flex flex-1 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      clear();
                      setConfirmClear(false);
                    }}
                    className="btn flex-1 bg-char text-cream"
                  >
                    {t('yes')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="btn-ghost flex-1"
                  >
                    {t('cancel')}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="btn-ghost"
                >
                  {t('clear')}
                </button>
              )}
            </div>
            {confirmClear && (
              <p className="mt-2 text-sm font-bold" role="alert">
                {t('clear_confirm')}
              </p>
            )}
          </div>

          {/* Step 1 Checkout Form */}
          <form onSubmit={openConfirmStep} className="card mt-4 space-y-4 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="h-display text-xl">{t('ord_checkout')}</h2>
              <span className="rounded-full bg-cream px-2.5 py-1 text-[11px] font-bold text-brown">
                {t('ord_unpaid')}
              </span>
            </div>

            {/* Locked table pill when scanned from a table QR — otherwise show Dine-in / Takeaway */}
            {qrTable ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red/20 bg-red/5 px-4 py-3">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <span className="text-lg">{overrideTakeaway ? '🛍️' : '🍽️'}</span>
                  <span>
                    {overrideTakeaway
                      ? t('ord_takeaway')
                      : `${t('ord_table')} ${qrTable}`}
                  </span>
                  {!overrideTakeaway && (
                    <span className="rounded-full bg-paper px-2 py-0.5 text-[10px] font-extrabold text-brown">
                      {t('ord_scanned_table')}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setOverrideTakeaway((v) => !v)}
                  className="text-xs font-bold text-red underline underline-offset-2"
                >
                  {overrideTakeaway ? t('ord_back_table') : t('ord_need_takeaway')}
                </button>
              </div>
            ) : (
              <>
                <div>
                  <div className="mb-1.5 text-xs font-extrabold uppercase tracking-wider text-brown">
                    {t('ord_type')}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {([
                      ['dine_in', '🍽️', t('ord_dine_in')],
                      ['takeaway', '🛍️', t('ord_takeaway')],
                    ] as const).map(([val, emoji, label]) => (
                      <button
                        key={val}
                        type="button"
                        aria-pressed={manualOrderType === val}
                        onClick={() => setManualOrderType(val)}
                        className={`flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border-2 px-3 text-sm font-bold transition-colors tap ${
                          manualOrderType === val
                            ? 'border-red bg-red/5 text-red'
                            : 'border-line bg-cream/60 text-char hover:border-red/40'
                        }`}
                      >
                        <span>{emoji}</span>
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {manualOrderType === 'dine_in' && (
                  <div>
                    <label htmlFor="ord-table" className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-brown">
                      {t('ord_table')}
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {TABLE_OPTIONS.map((tb) => (
                        <button
                          key={tb}
                          type="button"
                          onClick={() => setManualTableNo(manualTableNo === tb ? '' : tb)}
                          className={`rounded-full border px-4 py-1.5 text-xs font-bold tap ${
                            manualTableNo.toUpperCase() === tb
                              ? 'border-char bg-char text-cream'
                              : 'border-line bg-cream text-char'
                          }`}
                        >
                          {tb}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Name & Mobile */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="ord-name" className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-brown">
                  {t('ord_name')} *
                </label>
                <input
                  id="ord-name"
                  type="text"
                  required
                  maxLength={80}
                  autoComplete="name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={t('ord_name_ph')}
                  className="h-11 w-full rounded-2xl border border-line bg-cream/60 px-4 text-[16px] outline-none focus:border-red"
                />
              </div>
              <div>
                <label htmlFor="ord-mobile" className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-brown">
                  {t('ord_mobile')} *
                </label>
                <div className="flex h-11 overflow-hidden rounded-2xl border border-line bg-cream/60 focus-within:border-red">
                  <span className="grid shrink-0 place-items-center border-r border-line bg-paper px-3 text-sm font-extrabold text-brown">
                    +91
                  </span>
                  <input
                    id="ord-mobile"
                    type="tel"
                    inputMode="numeric"
                    required
                    maxLength={14}
                    autoComplete="tel-national"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder={t('ord_mobile_ph')}
                    className="w-full bg-transparent px-3 text-[16px] tabular-nums outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Kitchen note */}
            <div>
              <label htmlFor="ord-note" className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-brown">
                {t('ord_note')}
              </label>
              <textarea
                id="ord-note"
                rows={2}
                maxLength={250}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('ord_note_ph')}
                className="w-full resize-none rounded-2xl border border-line bg-cream/60 px-4 py-2.5 text-[15px] outline-none focus:border-red"
              />
            </div>

            {/* Separate unchecked transactional order-status WhatsApp opt-in */}
            <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-line/70 bg-paper px-3.5 py-2.5 text-xs font-semibold text-char">
              <input
                type="checkbox"
                checked={whatsappUpdatesOptIn}
                onChange={(e) => setWhatsappUpdatesOptIn(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-red"
              />
              <span>{t('ord_wa_status_optin')}</span>
            </label>

            {/* WhatsApp offers opt-in */}
            <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl bg-cream/70 px-3.5 py-2.5 text-xs font-semibold text-brown">
              <input
                type="checkbox"
                checked={marketingConsent}
                onChange={(e) => setMarketingConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-red"
              />
              <span>{t('ord_wa_optin')}</span>
            </label>

            {hasUnavailable && (
              <div role="alert" className="rounded-xl bg-red/10 px-3 py-2 text-sm font-bold text-red">
                {t('ord_remove_unavail')}
              </div>
            )}

            {errorMsg && (
              <div role="alert" className="rounded-xl bg-red/10 px-3.5 py-2.5 text-sm font-bold text-red">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !orderingEnabled || hasUnavailable || totalPaise <= 0}
              className="btn-red w-full py-3.5 text-base"
            >
              <ShoppingBag className="h-5 w-5" />
              {t('ord_continue_confirm')} · {formatINR(totalPaise)}
              <ArrowRight className="h-5 w-5" />
            </button>

            <p className="text-center text-xs text-brown">{t('ord_pay_note')}</p>
          </form>
        </>
      )}

      {/* ── Step 2: Pre-Confirm Boost Sheet (Pairing Suggestions + Catchy Perk Offer) ── */}
      <AnimatePresence>
        {boostOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-char/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={() => !submitting && setBoostOpen(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={{ y: 80, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 80, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 280, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="pb-safe max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-paper p-5 shadow-lift sm:rounded-[28px]"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="eyebrow">One last step</div>
                  <h2 className="h-display text-2xl leading-tight">Confirm your order</h2>
                  <p className="mt-0.5 text-xs font-semibold text-brown">
                    {effectiveOrderType === 'dine_in'
                      ? `Dine-in${effectiveTableNo ? ` · ${effectiveTableNo}` : ''}`
                      : 'Takeaway'}{' '}
                    · {customerName.trim()} · {count} item{count === 1 ? '' : 's'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => !submitting && setBoostOpen(false)}
                  aria-label="Close"
                  className="rounded-full bg-cream p-2 text-brown hover:text-char"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Post-meal review perk teaser (info only — verified after eating at counter) */}
              {storeSettings.perk_enabled && storeSettings.perk_discount_paise > 0 && (
                <div className="mt-4 rounded-2xl border border-amber/60 bg-amber/15 p-3.5 text-[#6B3F06]">
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider">
                    <Gift className="h-4 w-4" />
                    <span>Post-Meal Review Perk · {formatINR(storeSettings.perk_discount_paise)} Off</span>
                  </div>
                  <p className="mt-1 text-xs font-bold leading-snug">
                    {perkEligible
                      ? `Enjoy your meal first! After eating, we’ll send a quick WhatsApp review link — show your posted review + code at the counter to get ${formatINR(storeSettings.perk_discount_paise)} off.`
                      : `Add ${formatINR(perkShortfall)} more to unlock ${formatINR(storeSettings.perk_discount_paise)} off at the counter after your post-meal review!`}
                  </p>
                </div>
              )}

              {/* Smart Pairing Suggestions */}
              {suggestions.length > 0 && (
                <div className="mt-4">
                  <div className="mb-2 text-xs font-extrabold uppercase tracking-wider text-brown">
                    {t('ord_pairs_title')}
                  </div>
                  <div className="space-y-2">
                    {suggestions.map((s) => (
                      <div
                        key={s.variantId}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-line bg-cream/60 px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold">
                            {s.name}
                            {s.variantLabel !== 'Regular' ? ` (${s.variantLabel})` : ''}
                          </div>
                          <div className="text-[11px] font-semibold text-brown">
                            {s.reason} · {formatINR(s.pricePaise)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => add(s.variantId)}
                          className="shrink-0 rounded-full bg-char px-3 py-1.5 text-xs font-extrabold text-cream tap"
                        >
                          + Add {formatINR(s.pricePaise)}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Bill Summary */}
              <div className="mt-4 rounded-2xl bg-cream/80 p-3.5 text-sm">
                <div className="flex justify-between font-bold text-char">
                  <span>{t('est_total')}</span>
                  <span className="tabular-nums">{formatINR(totalPaise)}</span>
                </div>
                <div className="mt-0.5 text-[11px] font-semibold text-brown">
                  {t('ord_pay_note')}
                </div>
              </div>

              {/* Final Confirm Button */}
              <div className="mt-4">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={finalPlaceOrder}
                  className="btn-red w-full py-3.5 text-base"
                >
                  <ShoppingBag className="h-5 w-5" />
                  {submitting
                    ? t('ord_placing')
                    : `Confirm & Place Order · ${formatINR(totalPaise)}`}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
