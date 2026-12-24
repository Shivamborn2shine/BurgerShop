import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  CreditCard,
  Download,
  Gift,
  IndianRupee,
  LogOut,
  Maximize2,
  MessageCircle,
  MessageSquare,
  Minimize2,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
  Users,
  UtensilsCrossed,
  Wallet,
  XCircle,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  checkStaffMembership,
  expireStaleOrders,
  fetchCounterOrders,
  fetchFeedbackItems,
  fetchLiveMenuItems,
  fetchOrdersByDateRange,
  fetchOrderWhatsAppNotifications,
  fetchStoreSettings,
  sendOrderWhatsAppViaApi,
  toggleFeedbackResolved,
  toggleMenuItemAvailability,
  updateCounterOrder,
  updateMenuItemPrice,
  updateStoreSettings,
} from '../lib/orderApi';
import { demoResetAll, subscribeDemoEvents } from '../lib/demoOrders';
import {
  buildCustomerProfiles,
  buildCustomerWhatsAppUrl,
  buildDailyWhatsAppReport,
  buildMarketingWhatsAppUrl,
  buildReviewInviteWhatsAppUrl,
  CANCEL_REASONS,
  DEFAULT_STORE_SETTINGS,
  DEFAULT_WHATSAPP_EVENTS,
  formatElapsed,
  formatTimeIST,
  formatToken,
  isActiveStatus,
  istDateString,
  PERK_HEADLINES,
  renderSegmentMessage,
  SEGMENT_LABELS,
  SEGMENT_TEMPLATES,
  toCsv,
  type CustomerSegment,
  type FeedbackItem,
  type LiveMenuItem,
  type OrderRecord,
  type OrderStatus,
  type OrderWhatsAppNotification,
  type PaymentMethod,
  type StoreSettings,
} from '../lib/orderTypes';
import { formatINR } from '../lib/money';
import { playOrderBell } from '../lib/sound';
import { KotReceipt } from '../components/KotReceipt';
import { CounterKds } from '../components/CounterKds';
import { CounterPosDrawer } from '../components/CounterPosDrawer';
import { CounterQrStudio } from '../components/CounterQrStudio';
import { CounterCustomerDrawer } from '../components/CounterCustomerDrawer';
import { store } from '../lib/storage';
import { business } from '../data/business';

type Tab = 'orders' | 'customers' | 'reports' | 'stock' | 'feedback' | 'qrs';
type OrderView = 'live' | 'history';
type HistoryRange = 'all' | 'today' | '7d' | '30d' | 'custom';
type HistoryStatus = 'all' | 'completed' | 'cancelled' | 'active';
type HistoryPay = 'all' | 'cash' | 'upi' | 'unpaid';
type Filter = 'active' | 'received' | 'preparing' | 'ready' | 'completed' | 'cancelled';
type ReportRange = 'today' | 'yesterday' | '7d' | '30d' | 'custom';

const STATUS_BADGE: Record<OrderStatus, string> = {
  received: 'bg-amber/30 text-[#6B3F06]',
  preparing: 'bg-blue-100 text-blue-900',
  ready: 'bg-leaf text-cream',
  completed: 'bg-line/70 text-char',
  cancelled: 'bg-char/15 text-brown',
};

function downloadCsvFile(filename: string, csvText: string) {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function shiftDateIST(daysDelta: number): string {
  return istDateString(new Date(Date.now() + daysDelta * 24 * 60 * 60_000));
}

function formatCountdown(msLeft: number): string {
  const sec = Math.max(0, Math.floor(msLeft / 1000));
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

export default function Counter() {
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [authed, setAuthed] = useState(false);
  const [staffLabel, setStaffLabel] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const [tab, setTab] = useState<Tab>('orders');
  const [orderView, setOrderView] = useState<OrderView>('live');
  const [historyRange, setHistoryRange] = useState<HistoryRange>('all');
  const [historyFrom, setHistoryFrom] = useState(() => shiftDateIST(-6));
  const [historyTo, setHistoryTo] = useState(() => shiftDateIST(0));
  const [historyStatus, setHistoryStatus] = useState<HistoryStatus>('all');
  const [historyPay, setHistoryPay] = useState<HistoryPay>('all');
  const [historySearch, setHistorySearch] = useState('');
  const [selectedCustomerMobile, setSelectedCustomerMobile] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('active');
  const [orderSearch, setOrderSearch] = useState('');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [allOrders, setAllOrders] = useState<OrderRecord[]>([]);
  const [menuItems, setMenuItems] = useState<LiveMenuItem[]>([]);
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [waNotifsByOrder, setWaNotifsByOrder] = useState<Record<string, OrderWhatsAppNotification[]>>({});
  const [waSendingId, setWaSendingId] = useState<string | null>(null);

  // Ops controls
  const [soundOn, setSoundOn] = useState<boolean>(() => store.get<boolean>('counterSound') ?? true);
  const [repeatChime, setRepeatChime] = useState<boolean>(() => store.get<boolean>('counterRepeatChime') ?? true);
  const [autoPrint, setAutoPrint] = useState<boolean>(() => store.get<boolean>('counterAutoPrint') ?? false);
  const [wakeLocked, setWakeLocked] = useState(false);
  const [kdsOpen, setKdsOpen] = useState(false);
  const [posOpen, setPosOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<{ prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> } | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  // Swap manifest to Counter POS fullscreen manifest while on /counter
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const link = document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null;
    const prevHref = link?.getAttribute('href') || '/manifest.webmanifest';
    if (link) link.setAttribute('href', '/counter-manifest.webmanifest');
    return () => {
      if (link) link.setAttribute('href', prevHref);
    };
  }, []);

  // Track Fullscreen API & PWA Install prompt for tablet browser bar removal
  useEffect(() => {
    if (typeof document === 'undefined') return;
    setCanFullscreen(Boolean(document.documentElement.requestFullscreen));
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);

    const onInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as unknown as { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> });
    };
    window.addEventListener('beforeinstallprompt', onInstall);

    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      window.removeEventListener('beforeinstallprompt', onInstall);
    };
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Blocked by browser policy (e.g. iOS Safari uses Add to Home Screen)
    }
  };

  const triggerInstall = async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
    } catch {
      // user dismissed
    } finally {
      setInstallPrompt(null);
    }
  };

  // Modals
  const [upiModal, setUpiModal] = useState<OrderRecord | null>(null);
  const [upiRef, setUpiRef] = useState('');
  const [cancelTarget, setCancelTarget] = useState<OrderRecord | null>(null);
  const [cancelReason, setCancelReason] = useState(CANCEL_REASONS[0]);
  const [printOrder, setPrintOrder] = useState<OrderRecord | null>(null);

  // Menu & Perk editor
  const [stockSearch, setStockSearch] = useState('');
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [editingPriceVal, setEditingPriceVal] = useState('');
  const [settingsSavedMsg, setSettingsSavedMsg] = useState('');

  // CRM & WhatsApp campaigns
  const [segment, setSegment] = useState<CustomerSegment>('all');
  const [campaignMsg, setCampaignMsg] = useState(SEGMENT_TEMPLATES.all);
  const [crmSearch, setCrmSearch] = useState('');

  // Reports
  const [reportRange, setReportRange] = useState<ReportRange>('today');
  const [customFrom, setCustomFrom] = useState(() => shiftDateIST(0));
  const [customTo, setCustomTo] = useState(() => shiftDateIST(0));

  const [highlighted, setHighlighted] = useState<Set<string>>(() => new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState<'connecting' | 'live' | 'demo'>(
    isSupabaseConfigured ? 'connecting' : 'demo'
  );
  const [errToast, setErrToast] = useState('');

  const seenIdsRef = useRef<Set<string>>(new Set());
  const loadedOnceRef = useRef(false);
  const soundOnRef = useRef(soundOn);
  const autoPrintRef = useRef(autoPrint);

  useEffect(() => {
    soundOnRef.current = soundOn;
    store.set('counterSound', soundOn);
  }, [soundOn]);
  useEffect(() => {
    store.set('counterRepeatChime', repeatChime);
  }, [repeatChime]);
  useEffect(() => {
    autoPrintRef.current = autoPrint;
    store.set('counterAutoPrint', autoPrint);
  }, [autoPrint]);

  // Screen Wake Lock so the counter tablet/phone never sleeps during rush hour
  useEffect(() => {
    if (!authed || typeof navigator === 'undefined') return;
    const wl = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    if (!wl) return;
    let sentinel: { release: () => Promise<void> } | null = null;
    const acquire = async () => {
      try {
        sentinel = await wl.request('screen');
        setWakeLocked(true);
      } catch {
        setWakeLocked(false);
      }
    };
    void acquire();
    const onVis = () => {
      if (document.visibilityState === 'visible') void acquire();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      void sentinel?.release().catch(() => {});
      setWakeLocked(false);
    };
  }, [authed]);

  // 1-second timer tick for live elapsed timers & expiry countdowns
  useEffect(() => {
    if (!authed) return;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [authed]);

  // Verify existing Supabase session on mount
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let active = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      const user = data.session?.user;
      if (!user) {
        setAuthReady(true);
        return;
      }
      const member = await checkStaffMembership(user.id);
      if (!active) return;
      if (member) {
        setAuthed(true);
        setStaffLabel(member.displayName);
      } else {
        setAuthError('This account is not listed in staff_users.');
        await supabase?.auth.signOut();
      }
      setAuthReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const flashHighlight = useCallback((id: string) => {
    setHighlighted((prev) => new Set(prev).add(id));
    setTimeout(() => {
      setHighlighted((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }, 6000);
  }, []);

  const loadOrders = useCallback(async () => {
    try {
      const list = await fetchCounterOrders();
      if (loadedOnceRef.current) {
        let gotNew = false;
        for (const o of list) {
          if (!seenIdsRef.current.has(o.id) && o.status === 'received') {
            gotNew = true;
            flashHighlight(o.id);
          }
        }
        if (gotNew && soundOnRef.current) playOrderBell();
      }
      seenIdsRef.current = new Set(list.map((o) => o.id));
      loadedOnceRef.current = true;
      setOrders(list);
      if (isSupabaseConfigured && list.length > 0) {
        fetchOrderWhatsAppNotifications(list.map((o) => o.id))
          .then(setWaNotifsByOrder)
          .catch(() => {});
      }
    } catch (err) {
      setErrToast(err instanceof Error ? err.message : 'Failed to refresh orders.');
    }
  }, [flashHighlight]);

  const loadAllOrders = useCallback(async () => {
    try {
      const list = await fetchOrdersByDateRange();
      setAllOrders(list);
    } catch {
      // fallback to live orders
    }
  }, []);

  const loadMeta = useCallback(async () => {
    const [m, s, fb] = await Promise.all([
      fetchLiveMenuItems(),
      fetchStoreSettings(),
      fetchFeedbackItems(),
    ]);
    setMenuItems(m);
    setSettings(s);
    setFeedback(fb);
  }, []);

  // Load history when opening Customers, Reports, or Order History view
  useEffect(() => {
    if (!authed) return;
    if (tab === 'customers' || tab === 'reports' || (tab === 'orders' && orderView === 'history')) {
      void loadAllOrders();
    }
    if (tab === 'feedback') fetchFeedbackItems().then(setFeedback).catch(() => {});
  }, [authed, tab, orderView, loadAllOrders]);

  // Persistent repeat chime every 20s while unaccepted orders wait
  useEffect(() => {
    if (!authed || !soundOn || !repeatChime) return;
    const hasNew = orders.some((o) => o.status === 'received');
    if (!hasNew) return;
    const timer = setInterval(() => {
      if (soundOnRef.current) playOrderBell();
    }, 20_000);
    return () => clearInterval(timer);
  }, [authed, soundOn, repeatChime, orders]);

  // Realtime subscriptions once authenticated
  useEffect(() => {
    if (!authed) return;
    void loadOrders();
    void loadMeta();
    void loadAllOrders();

    const expireTimer = setInterval(() => {
      expireStaleOrders().then((n) => {
        if (n > 0) void loadOrders();
      });
    }, 60_000);

    if (isSupabaseConfigured && supabase) {
      const ch = supabase
        .channel('counter-live-feed')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
          void loadOrders();
          if (tab === 'customers' || tab === 'reports') void loadAllOrders();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'menu_items' }, () => {
          fetchLiveMenuItems().then(setMenuItems).catch(() => {});
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'store_settings' }, () => {
          fetchStoreSettings().then(setSettings).catch(() => {});
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'feedback' }, () => {
          fetchFeedbackItems().then(setFeedback).catch(() => {});
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'whatsapp_notifications' }, () => {
          const ids = Array.from(seenIdsRef.current);
          if (ids.length > 0) {
            fetchOrderWhatsAppNotifications(ids)
              .then(setWaNotifsByOrder)
              .catch(() => {});
          }
        })
        .subscribe((status) => {
          setLiveStatus(status === 'SUBSCRIBED' ? 'live' : 'connecting');
        });

      return () => {
        clearInterval(expireTimer);
        supabase?.removeChannel(ch);
      };
    }

    setLiveStatus('demo');
    const unsub = subscribeDemoEvents((evt) => {
      if (evt.type === 'orders_changed') {
        void loadOrders();
        void loadAllOrders();
      }
      if (evt.type === 'stock_changed') fetchLiveMenuItems().then(setMenuItems).catch(() => {});
      if (evt.type === 'settings_changed') fetchStoreSettings().then(setSettings).catch(() => {});
      if (evt.type === 'feedback_changed') fetchFeedbackItems().then(setFeedback).catch(() => {});
    });
    return () => {
      clearInterval(expireTimer);
      unsub();
    };
  }, [authed, loadOrders, loadMeta, loadAllOrders, tab]);

  useEffect(() => {
    if (!errToast) return;
    const t = setTimeout(() => setErrToast(''), 4000);
    return () => clearTimeout(t);
  }, [errToast]);

  const handlePrintKot = useCallback((order: OrderRecord) => {
    setPrintOrder(order);
    setTimeout(() => window.print(), 80);
  }, []);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!isSupabaseConfigured || !supabase) {
      setAuthed(true);
      setStaffLabel('Demo Counter');
      return;
    }
    setSigningIn(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error || !data.user) {
        setAuthError(error?.message || 'Invalid login credentials.');
        return;
      }
      const member = await checkStaffMembership(data.user.id);
      if (!member) {
        await supabase.auth.signOut();
        setAuthError('This login is not authorized in staff_users.');
        return;
      }
      setStaffLabel(member.displayName);
      setAuthed(true);
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    if (isSupabaseConfigured && supabase) await supabase.auth.signOut();
    setAuthed(false);
    loadedOnceRef.current = false;
    seenIdsRef.current.clear();
  };

  const actOrder = async (
    id: string,
    patch: {
      status?: OrderStatus;
      payment_status?: 'unpaid' | 'paid';
      payment_method?: PaymentMethod;
      payment_reference?: string;
      discount_paise?: number;
      perk_label?: string;
      total_paise?: number;
      review_verified?: boolean;
      cancel_reason?: string;
    }
  ) => {
    setBusyId(id);
    try {
      const updated = await updateCounterOrder(id, patch);
      setOrders((prev) => prev.map((o) => (o.id === id ? updated : o)));
      setAllOrders((prev) => prev.map((o) => (o.id === id ? updated : o)));
      if (patch.status === 'preparing' && autoPrintRef.current) {
        handlePrintKot(updated);
      }
      if (patch.status && isSupabaseConfigured) {
        setTimeout(() => {
          const ids = Array.from(seenIdsRef.current);
          if (ids.length > 0) {
            fetchOrderWhatsAppNotifications(ids).then(setWaNotifsByOrder).catch(() => {});
          }
        }, 1200);
      }
    } catch (err) {
      setErrToast(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSendWhatsAppApi = async (order: OrderRecord) => {
    setWaSendingId(order.id);
    try {
      const res = await sendOrderWhatsAppViaApi(order.id, order.status);
      if (res.ok) {
        setSettingsSavedMsg(`${formatToken(order.token_no)}: ${res.message}`);
        setTimeout(() => setSettingsSavedMsg(''), 3500);
      } else {
        setErrToast(`${formatToken(order.token_no)}: ${res.message}`);
      }
      const ids = Array.from(seenIdsRef.current);
      if (ids.length > 0) {
        fetchOrderWhatsAppNotifications(ids).then(setWaNotifsByOrder).catch(() => {});
      }
    } finally {
      setWaSendingId(null);
    }
  };

  const applyVerifiedReviewDiscount = (order: OrderRecord) => {
    const subtotal = order.subtotal_paise || order.total_paise;
    const discount = Math.min(Math.max(0, settings.perk_discount_paise), Math.max(0, subtotal - 100));
    if (discount <= 0) return;
    void actOrder(order.id, {
      discount_paise: discount,
      perk_label: 'Review Verified',
      total_paise: subtotal - discount,
      review_verified: true,
    });
  };

  const removeVerifiedReviewDiscount = (order: OrderRecord) => {
    const subtotal = order.subtotal_paise || order.total_paise + order.discount_paise;
    void actOrder(order.id, {
      discount_paise: 0,
      perk_label: '',
      total_paise: subtotal,
      review_verified: false,
    });
  };

  const handleSaveSettings = async (patch: Partial<StoreSettings>, msg = 'Settings saved!') => {
    try {
      const next = await updateStoreSettings(patch);
      setSettings(next);
      setSettingsSavedMsg(msg);
      setTimeout(() => setSettingsSavedMsg(''), 2500);
    } catch (err) {
      setErrToast(err instanceof Error ? err.message : 'Could not update settings.');
    }
  };

  const handleToggleItem = async (item: LiveMenuItem) => {
    const nextAvail = !item.available;
    setMenuItems((prev) => prev.map((m) => (m.id === item.id ? { ...m, available: nextAvail } : m)));
    try {
      await toggleMenuItemAvailability(item.id, nextAvail);
    } catch (err) {
      setMenuItems((prev) => prev.map((m) => (m.id === item.id ? { ...m, available: item.available } : m)));
      setErrToast(err instanceof Error ? err.message : 'Stock update failed.');
    }
  };

  const handleSavePrice = async (item: LiveMenuItem) => {
    const rupees = Number(editingPriceVal);
    if (!Number.isFinite(rupees) || rupees < 1) {
      setEditingPriceId(null);
      return;
    }
    const pricePaise = Math.round(rupees * 100);
    setMenuItems((prev) => prev.map((m) => (m.id === item.id ? { ...m, price_paise: pricePaise } : m)));
    setEditingPriceId(null);
    try {
      await updateMenuItemPrice(item.id, pricePaise);
    } catch (err) {
      setMenuItems((prev) => prev.map((m) => (m.id === item.id ? { ...m, price_paise: item.price_paise } : m)));
      setErrToast(err instanceof Error ? err.message : 'Price update failed.');
    }
  };

  const counts = useMemo(() => {
    const c = { active: 0, received: 0, preparing: 0, ready: 0, completed: 0, cancelled: 0 };
    for (const o of orders) {
      if (isActiveStatus(o.status)) c.active++;
      c[o.status]++;
    }
    return c;
  }, [orders]);

  const unreadFeedbackCount = useMemo(
    () => feedback.filter((f) => !f.resolved).length,
    [feedback]
  );

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (filter === 'active' && !isActiveStatus(o.status)) return false;
      if (filter !== 'active' && o.status !== filter) return false;
      if (!q) return true;
      return (
        formatToken(o.token_no).toLowerCase().includes(q) ||
        o.customer_name.toLowerCase().includes(q) ||
        (o.mobile ?? '').includes(q) ||
        o.table_no.toLowerCase().includes(q)
      );
    });
  }, [orders, filter, orderSearch]);

  const filteredStock = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    if (!q) return menuItems;
    return menuItems.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        m.variant_label.toLowerCase().includes(q)
    );
  }, [menuItems, stockSearch]);

  // ── Customer CRM Intelligence ──
  const sourceHistory = allOrders.length ? allOrders : orders;
  const allCustomers = useMemo(() => buildCustomerProfiles(sourceHistory), [sourceHistory]);
  const segmentCounts = useMemo(() => {
    const c = {} as Record<CustomerSegment, number>;
    (Object.keys(SEGMENT_LABELS) as CustomerSegment[]).forEach((k) => {
      c[k] = allCustomers.filter((p) => p.segments.includes(k)).length;
    });
    return c;
  }, [allCustomers]);

  const filteredCustomers = useMemo(() => {
    const q = crmSearch.trim().toLowerCase();
    return allCustomers.filter((p) => {
      if (!p.segments.includes(segment)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.mobile.includes(q) ||
        p.favoriteDish.toLowerCase().includes(q)
      );
    });
  }, [allCustomers, segment, crmSearch]);

  const customerStats = useMemo(() => {
    const total = allCustomers.length;
    const repeat = allCustomers.filter((c) => c.visits >= 2).length;
    const optedIn = allCustomers.filter((c) => c.marketingConsent).length;
    const optInPct = total ? Math.round((optedIn / total) * 100) : 0;
    const validCustomers = allCustomers.filter((c) => c.visits > 0);
    const avgLtv = validCustomers.length
      ? Math.round(validCustomers.reduce((s, c) => s + c.totalSpentPaise, 0) / validCustomers.length)
      : 0;
    return { total, repeat, optedIn, optInPct, avgLtv };
  }, [allCustomers]);

  const selectedCustomer = useMemo(
    () => (selectedCustomerMobile ? allCustomers.find((c) => c.mobile === selectedCustomerMobile) ?? null : null),
    [allCustomers, selectedCustomerMobile]
  );

  // ── Full Order History Archive ──
  const historyFiltered = useMemo(() => {
    const today = shiftDateIST(0);
    const q = historySearch.trim().toLowerCase();
    return sourceHistory.filter((o) => {
      if (historyRange === 'today' && o.order_date !== today) return false;
      if (historyRange === '7d' && o.order_date < shiftDateIST(-6)) return false;
      if (historyRange === '30d' && o.order_date < shiftDateIST(-29)) return false;
      if (historyRange === 'custom' && (o.order_date < historyFrom || o.order_date > historyTo)) return false;

      if (historyStatus === 'completed' && o.status !== 'completed') return false;
      if (historyStatus === 'cancelled' && o.status !== 'cancelled') return false;
      if (historyStatus === 'active' && !isActiveStatus(o.status)) return false;

      if (historyPay === 'cash' && !(o.payment_status === 'paid' && o.payment_method === 'cash')) return false;
      if (historyPay === 'upi' && !(o.payment_status === 'paid' && o.payment_method === 'upi')) return false;
      if (historyPay === 'unpaid' && o.payment_status !== 'unpaid') return false;

      if (!q) return true;
      return (
        formatToken(o.token_no).toLowerCase().includes(q) ||
        o.customer_name.toLowerCase().includes(q) ||
        (o.mobile ?? '').includes(q) ||
        o.table_no.toLowerCase().includes(q) ||
        o.items.some((it) => it.name_snapshot.toLowerCase().includes(q))
      );
    });
  }, [sourceHistory, historyRange, historyFrom, historyTo, historyStatus, historyPay, historySearch]);

  const exportHistoryCsv = () => {
    const csv = toCsv(
      ['Date', 'Time', 'Token', 'Source', 'Type', 'Table', 'Name', 'Mobile', 'Status', 'PaymentStatus', 'PaymentMethod', 'UTR', 'SubtotalINR', 'DiscountINR', 'TotalINR', 'Note', 'CancelReason', 'Items'],
      historyFiltered.map((o) => [
        o.order_date,
        formatTimeIST(o.created_at),
        formatToken(o.token_no),
        o.order_source,
        o.order_type,
        o.table_no,
        o.customer_name,
        o.mobile ?? '',
        o.status,
        o.payment_status,
        o.payment_method,
        o.payment_reference,
        Math.round((o.subtotal_paise || o.total_paise) / 100),
        Math.round((o.discount_paise || 0) / 100),
        Math.round(o.total_paise / 100),
        o.note,
        o.cancel_reason,
        o.items.map((it) => `${it.qty}x ${it.name_snapshot}`).join('; '),
      ])
    );
    downloadCsvFile(`hunger-hub-order-history-${shiftDateIST(0)}.csv`, csv);
  };

  // ── Date-Range Reports ──
  const reportBounds = useMemo(() => {
    const today = shiftDateIST(0);
    if (reportRange === 'today') return { from: today, to: today, label: 'Today' };
    if (reportRange === 'yesterday') {
      const y = shiftDateIST(-1);
      return { from: y, to: y, label: 'Yesterday' };
    }
    if (reportRange === '7d') return { from: shiftDateIST(-6), to: today, label: 'Last 7 Days' };
    if (reportRange === '30d') return { from: shiftDateIST(-29), to: today, label: 'Last 30 Days' };
    return { from: customFrom, to: customTo, label: `${customFrom} to ${customTo}` };
  }, [reportRange, customFrom, customTo]);

  const reportOrders = useMemo(
    () =>
      sourceHistory.filter(
        (o) => o.order_date >= reportBounds.from && o.order_date <= reportBounds.to
      ),
    [sourceHistory, reportBounds]
  );

  const reportSummary = useMemo(() => {
    const valid = reportOrders.filter((o) => o.status !== 'cancelled');
    const cashPaise = valid
      .filter((o) => o.payment_status === 'paid' && o.payment_method === 'cash')
      .reduce((s, o) => s + o.total_paise, 0);
    const upiPaise = valid
      .filter((o) => o.payment_status === 'paid' && o.payment_method === 'upi')
      .reduce((s, o) => s + o.total_paise, 0);
    const otherPaidPaise = valid
      .filter((o) => o.payment_status === 'paid' && o.payment_method === 'pending')
      .reduce((s, o) => s + o.total_paise, 0);
    const unpaidPaise = valid
      .filter((o) => o.payment_status === 'unpaid')
      .reduce((s, o) => s + o.total_paise, 0);
    const discountsPaise = valid.reduce((s, o) => s + (o.discount_paise || 0), 0);
    const itemMap = new Map<string, number>();
    for (const o of valid) {
      for (const it of o.items) {
        const key = it.variant_snapshot !== 'Regular' ? `${it.name_snapshot} (${it.variant_snapshot})` : it.name_snapshot;
        itemMap.set(key, (itemMap.get(key) ?? 0) + it.qty);
      }
    }
    const topItems = Array.from(itemMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
    const repeatCount = allCustomers.filter((c) => c.visits >= 2).length;
    const repeatRate = allCustomers.length ? Math.round((repeatCount / allCustomers.length) * 100) : 0;
    return {
      totalOrders: reportOrders.length,
      validOrders: valid.length,
      cancelled: reportOrders.length - valid.length,
      cashPaise,
      upiPaise,
      otherPaidPaise,
      unpaidPaise,
      discountsPaise,
      grossPaise: cashPaise + upiPaise + otherPaidPaise + unpaidPaise,
      topItems,
      repeatRate,
      topCustomers: allCustomers.slice(0, 6),
    };
  }, [reportOrders, allCustomers]);

  const exportBulkWhatsAppCsv = () => {
    const csv = toCsv(
      ['Name', 'Mobile', 'WhatsAppOptIn', 'Visits', 'TotalSpentINR', 'AvgOrderINR', 'FirstVisit', 'LastVisit', 'DaysSinceLastVisit', 'PeakTime', 'DineInCount', 'TakeawayCount', 'PerksUsed', 'FavoriteDish', 'Segments', 'PersonalizedMessage'],
      filteredCustomers.map((c) => [
        c.name,
        `91${c.mobile}`,
        c.marketingConsent ? 'yes' : 'no',
        c.visits,
        Math.round(c.totalSpentPaise / 100),
        Math.round(c.avgOrderPaise / 100),
        istDateString(new Date(c.firstVisitIso)),
        istDateString(new Date(c.lastVisitIso)),
        c.daysSinceLastVisit,
        c.preferredTimeSlot,
        c.dineInCount,
        c.takeawayCount,
        c.perksUsedCount,
        c.favoriteDish,
        c.segments.filter((s) => s !== 'all').join('|'),
        renderSegmentMessage(campaignMsg, c),
      ])
    );
    downloadCsvFile(`hunger-hub-customers-${segment}-${shiftDateIST(0)}.csv`, csv);
  };

  const exportOrdersCsv = () => {
    const csv = toCsv(
      ['Date', 'Token', 'Source', 'Type', 'Table', 'Name', 'Mobile', 'Status', 'PaymentStatus', 'PaymentMethod', 'UTR', 'SubtotalINR', 'DiscountINR', 'TotalINR', 'Items'],
      reportOrders.map((o) => [
        o.order_date,
        formatToken(o.token_no),
        o.order_source,
        o.order_type,
        o.table_no,
        o.customer_name,
        o.mobile ?? '',
        o.status,
        o.payment_status,
        o.payment_method,
        o.payment_reference,
        Math.round((o.subtotal_paise || o.total_paise) / 100),
        Math.round((o.discount_paise || 0) / 100),
        Math.round(o.total_paise / 100),
        o.items.map((it) => `${it.qty}x ${it.name_snapshot}`).join('; '),
      ])
    );
    downloadCsvFile(`hunger-hub-orders-${reportBounds.from}-to-${reportBounds.to}.csv`, csv);
  };

  // ── Loading auth ──
  if (!authReady) {
    return (
      <div className="grid min-h-dvh place-items-center bg-cream p-6">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-red border-t-transparent" />
      </div>
    );
  }

  // ── Staff Login Gate ──
  if (!authed) {
    return (
      <div className="grid min-h-dvh place-items-center bg-cream px-4 py-10">
        <div className="card w-full max-w-sm p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <img src={business.logo.src} alt="" className="h-12 w-12 rounded-full shadow-card" />
            <div>
              <h1 className="h-display text-2xl leading-none">Counter Login</h1>
              <p className="mt-1 text-xs font-bold uppercase tracking-wider text-brown">
                {business.name} · Staff
              </p>
            </div>
          </div>

          {!isSupabaseConfigured ? (
            <div className="mt-6 space-y-4">
              <div className="rounded-2xl border border-amber/60 bg-amber/20 p-3.5 text-sm font-semibold text-[#6B3F06]">
                <strong>Local Demo Mode:</strong> Supabase env vars are not set yet. Test the full KDS, 4-table QRs, POS, perks &amp; CRM live across browser tabs!
              </div>
              <button
                type="button"
                onClick={() => {
                  setAuthed(true);
                  setStaffLabel('Demo Counter');
                }}
                className="btn-red w-full"
              >
                <Sparkles className="h-5 w-5" />
                Enter Demo Counter
              </button>
              <Link to="/tray" className="btn-ghost w-full">
                ← Back to Customer Tray
              </Link>
            </div>
          ) : (
            <form onSubmit={handleLogin} className="mt-6 space-y-3.5">
              <div>
                <label htmlFor="staff-email" className="mb-1 block text-xs font-extrabold uppercase tracking-wider text-brown">
                  Staff Email
                </label>
                <input
                  id="staff-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-11 w-full rounded-2xl border border-line bg-cream/60 px-4 text-[16px] outline-none focus:border-red"
                />
              </div>
              <div>
                <label htmlFor="staff-pass" className="mb-1 block text-xs font-extrabold uppercase tracking-wider text-brown">
                  Password
                </label>
                <input
                  id="staff-pass"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 w-full rounded-2xl border border-line bg-cream/60 px-4 text-[16px] outline-none focus:border-red"
                />
              </div>
              {authError && (
                <div role="alert" className="rounded-xl bg-red/10 px-3 py-2 text-xs font-bold text-red">
                  {authError}
                </div>
              )}
              <button type="submit" disabled={signingIn} className="btn-red w-full">
                {signingIn ? 'Signing in…' : 'Sign in to Counter'}
              </button>
              <Link to="/" className="block text-center text-xs font-bold text-brown underline underline-offset-2">
                ← Back to site
              </Link>
            </form>
          )}
        </div>
      </div>
    );
  }

  const dayReportText = buildDailyWhatsAppReport(reportOrders, reportBounds.label);
  const dayReportWaUrl = settings.whatsapp_number
    ? `https://wa.me/${settings.whatsapp_number.replace(/\D/g, '')}?text=${encodeURIComponent(dayReportText)}`
    : `https://wa.me/?text=${encodeURIComponent(dayReportText)}`;

  return (
    <>
      <div className="pb-safe min-h-dvh bg-cream pb-24">
        {/* Top Counter Bar (compact + safe-area padded for tablets) */}
        <header className="pt-safe sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2">
            <div className="flex items-center gap-2.5">
              <img src={business.logo.src} alt="" className="h-9 w-9 rounded-full shadow-card" />
              <div className="leading-tight">
                <div className="font-display text-lg font-extrabold">Hunger Hub Counter</div>
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-brown">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      liveStatus === 'live'
                        ? 'animate-pulse bg-leaf'
                        : liveStatus === 'demo'
                          ? 'bg-amber'
                          : 'bg-red'
                    }`}
                  />
                  <span>
                    {liveStatus === 'live' ? 'Live' : liveStatus === 'demo' ? 'Demo Mode' : 'Connecting…'}
                  </span>
                  {wakeLocked && <span className="text-leaf">· Awake</span>}
                  {staffLabel && <span className="hidden sm:inline">· {staffLabel}</span>}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPosOpen(true)}
                className="inline-flex h-9 items-center gap-1 rounded-full bg-red px-3.5 text-xs font-extrabold text-cream shadow-lift tap"
              >
                <Plus className="h-3.5 w-3.5" /> New Order
              </button>

              {canFullscreen && (
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className={`inline-flex h-9 items-center gap-1 rounded-full border px-2.5 text-xs font-bold tap ${
                    isFullscreen ? 'border-char bg-char text-cream' : 'border-line bg-cream text-char'
                  }`}
                  title={isFullscreen ? 'Exit Fullscreen' : 'Hide browser bars (Fullscreen)'}
                  aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                >
                  {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                  <span className="hidden lg:inline">{isFullscreen ? 'Exit Full' : 'Fullscreen'}</span>
                </button>
              )}

              {installPrompt && (
                <button
                  type="button"
                  onClick={triggerInstall}
                  className="inline-flex h-9 items-center gap-1 rounded-full border border-leaf bg-leaf/10 px-2.5 text-xs font-extrabold text-leaf tap"
                  title="Install Counter App (no browser bars)"
                >
                  <Smartphone className="h-3.5 w-3.5" /> Install
                </button>
              )}

              <button
                type="button"
                onClick={() => setKdsOpen(true)}
                className="inline-flex h-9 items-center gap-1 rounded-full border border-amber bg-amber/20 px-3 text-xs font-extrabold text-[#6B3F06] tap"
              >
                <ChefHat className="h-3.5 w-3.5" /> KDS
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !soundOn;
                  setSoundOn(next);
                  if (next) playOrderBell();
                }}
                className={`inline-flex h-9 items-center gap-1 rounded-full border px-2.5 text-xs font-bold tap ${
                  soundOn ? 'border-leaf bg-leaf/10 text-leaf' : 'border-line bg-cream text-brown'
                }`}
              >
                {soundOn ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">{soundOn ? 'Bell' : 'Muted'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleSaveSettings({ ordering_enabled: !settings.ordering_enabled }, settings.ordering_enabled ? 'Ordering paused' : 'Ordering resumed')}
                className={`inline-flex h-9 items-center gap-1 rounded-full px-3 text-xs font-extrabold tap ${
                  settings.ordering_enabled ? 'bg-char text-cream' : 'bg-amber text-char'
                }`}
              >
                {settings.ordering_enabled ? (
                  <>
                    <PauseCircle className="h-3.5 w-3.5" /> Pause
                  </>
                ) : (
                  <>
                    <PlayCircle className="h-3.5 w-3.5" /> Resume
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={loadOrders}
                aria-label="Refresh orders"
                className="grid h-9 w-9 place-items-center rounded-full border border-line bg-cream text-char tap"
              >
                <RefreshCw className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleSignOut}
                aria-label="Sign out"
                className="grid h-9 w-9 place-items-center rounded-full border border-line bg-cream text-brown hover:text-red tap"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Primary 6-Tab Bar */}
          <div className="hscroll mx-auto flex max-w-6xl gap-1 px-4 pb-2.5">
            {([
              ['orders', `Orders (${counts.active})`, Clock],
              ['customers', `Customers (${allCustomers.length})`, Users],
              ['reports', 'Reports', IndianRupee],
              ['stock', 'Menu & Perks', UtensilsCrossed],
              ['feedback', unreadFeedbackCount ? `Feedback (${unreadFeedbackCount})` : 'Feedback', MessageSquare],
              ['qrs', 'Table QRs', QrCode],
            ] as const).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold sm:text-sm tap ${
                  tab === id ? 'bg-red text-cream shadow-lift' : 'bg-cream text-brown hover:text-char'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 pt-4">
          {!settings.ordering_enabled && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-amber bg-amber/25 px-4 py-3 text-sm font-bold text-[#6B3F06]">
              <span>Ordering is currently PAUSED for customers.</span>
              <button
                type="button"
                onClick={() => handleSaveSettings({ ordering_enabled: true }, 'Ordering resumed')}
                className="rounded-xl bg-char px-3 py-1.5 text-xs font-extrabold text-cream"
              >
                Open Ordering
              </button>
            </div>
          )}

          {errToast && (
            <div role="alert" className="mb-4 rounded-2xl bg-red/10 px-4 py-2.5 text-sm font-bold text-red">
              {errToast}
            </div>
          )}

          {settingsSavedMsg && (
            <div className="mb-4 rounded-2xl bg-leaf/15 px-4 py-2 text-sm font-bold text-leaf">
              ✓ {settingsSavedMsg}
            </div>
          )}

          {/* ── TAB 1: LIVE ORDERS + FULL ORDER HISTORY ARCHIVE ── */}
          {tab === 'orders' && (
            <>
              {/* Live Queue / Order History Switch */}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-full border border-line bg-paper p-1">
                  <button
                    type="button"
                    onClick={() => setOrderView('live')}
                    className={`rounded-full px-4 py-1.5 text-xs font-extrabold transition-colors ${
                      orderView === 'live' ? 'bg-char text-cream' : 'text-brown hover:text-char'
                    }`}
                  >
                    Live Queue ({counts.active})
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderView('history')}
                    className={`rounded-full px-4 py-1.5 text-xs font-extrabold transition-colors ${
                      orderView === 'history' ? 'bg-char text-cream' : 'text-brown hover:text-char'
                    }`}
                  >
                    Order History ({sourceHistory.length})
                  </button>
                </div>
                {orderView === 'history' && (
                  <button
                    type="button"
                    disabled={!historyFiltered.length}
                    onClick={exportHistoryCsv}
                    className="btn-ghost !min-h-[36px] !px-3 !py-1.5 !text-xs"
                  >
                    <Download className="h-3.5 w-3.5" /> Export Filtered CSV ({historyFiltered.length})
                  </button>
                )}
              </div>

              {orderView === 'history' ? (
                <div className="space-y-3">
                  {/* History Filters */}
                  <div className="card space-y-2.5 p-3.5">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-brown" />
                      <input
                        type="search"
                        value={historySearch}
                        onChange={(e) => setHistorySearch(e.target.value)}
                        placeholder="Search token (HH-001), name, mobile, table, or dish…"
                        className="h-10 w-full rounded-xl border border-line bg-cream/60 pl-10 pr-4 text-sm outline-none focus:border-red"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                      <div className="flex flex-wrap gap-1">
                        {([
                          ['all', 'All Time'],
                          ['today', 'Today'],
                          ['7d', '7 Days'],
                          ['30d', '30 Days'],
                          ['custom', 'Custom'],
                        ] as const).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setHistoryRange(id)}
                            className={`rounded-full border px-2.5 py-1 ${
                              historyRange === id ? 'border-char bg-char text-cream' : 'border-line bg-cream text-char'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      {historyRange === 'custom' && (
                        <div className="flex items-center gap-1">
                          <input
                            type="date"
                            value={historyFrom}
                            onChange={(e) => setHistoryFrom(e.target.value)}
                            className="rounded-lg border border-line bg-cream px-2 py-1"
                          />
                          <span>to</span>
                          <input
                            type="date"
                            value={historyTo}
                            onChange={(e) => setHistoryTo(e.target.value)}
                            className="rounded-lg border border-line bg-cream px-2 py-1"
                          />
                        </div>
                      )}
                      <select
                        value={historyStatus}
                        onChange={(e) => setHistoryStatus(e.target.value as HistoryStatus)}
                        className="rounded-full border border-line bg-cream px-3 py-1 outline-none"
                        aria-label="Filter by status"
                      >
                        <option value="all">All Status</option>
                        <option value="completed">Completed</option>
                        <option value="active">Active</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                      <select
                        value={historyPay}
                        onChange={(e) => setHistoryPay(e.target.value as HistoryPay)}
                        className="rounded-full border border-line bg-cream px-3 py-1 outline-none"
                        aria-label="Filter by payment"
                      >
                        <option value="all">All Payments</option>
                        <option value="cash">Cash Paid</option>
                        <option value="upi">UPI Paid</option>
                        <option value="unpaid">Unpaid</option>
                      </select>
                    </div>
                  </div>

                  {!historyFiltered.length ? (
                    <div className="card p-10 text-center text-sm text-brown">
                      No orders match these filters.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {historyFiltered.map((order) => (
                        <article
                          key={order.id}
                          className={`card p-4 ${order.status === 'cancelled' ? 'opacity-75' : ''}`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="h-num text-2xl tracking-wide text-red">
                                  {formatToken(order.token_no)}
                                </span>
                                <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${STATUS_BADGE[order.status]}`}>
                                  {order.status}
                                </span>
                                <span className="rounded-full bg-cream px-2 py-0.5 text-[10px] font-bold text-char">
                                  {order.order_type === 'dine_in'
                                    ? `Dine-in${order.table_no ? ` · ${order.table_no}` : ''}`
                                    : 'Takeaway'}
                                </span>
                                <span className="rounded-full bg-char/10 px-2 py-0.5 text-[10px] font-bold text-char">
                                  {order.order_source === 'counter' ? 'Walk-in' : 'QR'}
                                </span>
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-sm">
                                {order.mobile ? (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedCustomerMobile(order.mobile!)}
                                    className="font-bold text-char underline decoration-red/40 underline-offset-2 hover:text-red"
                                  >
                                    {order.customer_name} (+91 {order.mobile})
                                  </button>
                                ) : (
                                  <span className="font-bold">{order.customer_name}</span>
                                )}
                                <span className="text-xs text-brown">
                                  · {order.order_date} · {formatTimeIST(order.created_at)}
                                </span>
                              </div>
                              <div className="mt-1 text-xs font-semibold text-brown">
                                {order.items.map((it) => `${it.qty}× ${it.name_snapshot}`).join(', ')}
                              </div>
                              {(order.accepted_at || order.ready_at || order.completed_at || order.cancelled_at) && (
                                <div className="mt-1 flex flex-wrap gap-2 text-[10px] font-semibold text-brown">
                                  <span>Placed {formatTimeIST(order.created_at)}</span>
                                  {order.accepted_at && <span>→ Accepted {formatTimeIST(order.accepted_at)}</span>}
                                  {order.ready_at && <span>→ Ready {formatTimeIST(order.ready_at)}</span>}
                                  {order.completed_at && <span>→ Done {formatTimeIST(order.completed_at)}</span>}
                                  {order.cancelled_at && <span className="text-red">→ Cancelled {formatTimeIST(order.cancelled_at)}</span>}
                                </div>
                              )}
                              {order.cancel_reason && (
                                <div className="mt-1 text-[11px] font-semibold text-red">
                                  Reason: {order.cancel_reason}
                                </div>
                              )}
                            </div>

                            <div className="flex flex-col items-end gap-1">
                              <div className="h-num text-xl">
                                {formatINR(order.total_paise)}
                              </div>
                              {order.discount_paise > 0 && (
                                <div className="text-[10px] font-bold text-leaf">
                                  Perk −{formatINR(order.discount_paise)}
                                </div>
                              )}
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                                  order.payment_status === 'paid'
                                    ? 'bg-leaf text-cream'
                                    : 'bg-red/10 text-red'
                                }`}
                              >
                                {order.payment_status === 'paid'
                                  ? `Paid ${order.payment_method === 'upi' ? 'UPI' : 'Cash'}`
                                  : 'Unpaid'}
                              </span>
                              <button
                                type="button"
                                onClick={() => handlePrintKot(order)}
                                className="mt-1 inline-flex items-center gap-1 rounded-full border border-line bg-paper px-2.5 py-1 text-[10px] font-bold text-char hover:border-red/40"
                              >
                                <Printer className="h-3 w-3" /> KOT
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <>
              {/* Big clickable Queue KPI Strip */}
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {([
                  ['active', 'All Active', counts.active],
                  ['received', '1. New', counts.received],
                  ['preparing', '2. Preparing', counts.preparing],
                  ['ready', '3. Ready', counts.ready],
                  ['completed', '4. Done', counts.completed],
                  ['cancelled', 'Cancelled', counts.cancelled],
                ] as const).map(([id, label, count]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setFilter(id)}
                    className={`rounded-2xl border p-2.5 text-left transition-colors tap ${
                      filter === id
                        ? 'border-char bg-char text-cream shadow-card'
                        : 'border-line bg-paper text-char hover:border-red/40'
                    }`}
                  >
                    <div className="truncate text-[10px] font-bold uppercase tracking-wider opacity-75">
                      {label}
                    </div>
                    <div className="h-num mt-0.5 text-2xl leading-none">{count}</div>
                  </button>
                ))}
              </div>

              {/* Search + Ops switches */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="relative min-w-[220px] flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-brown" />
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search token (HH-001), name, mobile, table…"
                    className="h-10 w-full rounded-2xl border border-line bg-paper pl-10 pr-4 text-sm outline-none focus:border-red"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-brown">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1.5">
                    <input
                      type="checkbox"
                      checked={repeatChime}
                      onChange={(e) => setRepeatChime(e.target.checked)}
                      className="accent-red"
                    />
                    Repeat bell (20s)
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1.5">
                    <input
                      type="checkbox"
                      checked={autoPrint}
                      onChange={(e) => setAutoPrint(e.target.checked)}
                      className="accent-red"
                    />
                    Auto-print KOT
                  </label>
                </div>
              </div>

              {!filteredOrders.length ? (
                <div className="card mt-4 p-10 text-center">
                  <div className="text-5xl">🛎️</div>
                  <p className="mt-3 font-bold text-char">No orders in this queue</p>
                  <p className="mt-1 text-sm text-brown">
                    {isSupabaseConfigured
                      ? 'New table QR orders chime live here. Use + Walk-in for counter orders.'
                      : 'Open /menu in another tab to place a demo order, or click + Walk-in above!'}
                  </p>
                  {!isSupabaseConfigured && (
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      <Link to="/menu" target="_blank" className="btn-red">
                        Open Menu in New Tab ↗
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          demoResetAll();
                          void loadOrders();
                          void loadAllOrders();
                          void loadMeta();
                        }}
                        className="btn-ghost"
                      >
                        <Trash2 className="h-4 w-4" /> Reset Demo Data
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  {filteredOrders.map((order) => {
                    const token = formatToken(order.token_no);
                    const waUrl = order.mobile
                      ? buildCustomerWhatsAppUrl(order.mobile, token, order.customer_name, order.status)
                      : '';
                    const reviewWaUrl = order.mobile
                      ? buildReviewInviteWhatsAppUrl(
                          order,
                          typeof window !== 'undefined' ? window.location.origin : 'https://thehungerhub.vercel.app',
                          settings.perk_enabled ? settings.perk_discount_paise : 0
                        )
                      : '';
                    const isNew = highlighted.has(order.id);
                    const busy = busyId === order.id;
                    const orderWaNotifs = waNotifsByOrder[order.id] ?? [];
                    const currentWaNotif = orderWaNotifs.find((n) => n.event_type === order.status);
                    const badgeWaNotif = currentWaNotif ?? orderWaNotifs[0];
                    const waAlreadySent =
                      currentWaNotif?.status === 'sent' ||
                      currentWaNotif?.status === 'delivered' ||
                      currentWaNotif?.status === 'read';
                    const waInFlightOrAmbiguous =
                      currentWaNotif?.status === 'sending' ||
                      currentWaNotif?.status === 'ambiguous';
                    const waSending = waSendingId === order.id;
                    const elapsed = formatElapsed(order.created_at, nowMs);
                    const urgent = isActiveStatus(order.status) && elapsed.minutes >= 15;
                    const warn = isActiveStatus(order.status) && elapsed.minutes >= 8 && !urgent;
                    const expireLeft = new Date(order.expires_at).getTime() - nowMs;

                    return (
                      <article
                        key={order.id}
                        className={`card flex flex-col p-4 transition-all ${
                          isNew ? 'ring-4 ring-amber shadow-lift' : ''
                        } ${
                          order.status === 'received'
                            ? 'border-l-4 border-amber'
                            : order.status === 'ready'
                              ? 'border-l-4 border-leaf'
                              : urgent
                                ? 'border-l-4 border-red'
                                : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="h-num text-3xl leading-none tracking-wide text-red">{token}</span>
                              <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${STATUS_BADGE[order.status]}`}>
                                {order.status}
                              </span>
                              <span className="rounded-full bg-cream px-2 py-0.5 text-[10px] font-bold text-char">
                                {order.order_type === 'dine_in'
                                  ? `Dine-in${order.table_no ? ` · ${order.table_no}` : ''}`
                                  : 'Takeaway'}
                              </span>
                              {order.order_source === 'counter' && (
                                <span className="rounded-full bg-char/10 px-2 py-0.5 text-[10px] font-bold text-char">
                                  Walk-in
                                </span>
                              )}
                              {badgeWaNotif ? (
                                <span
                                  title={
                                    badgeWaNotif.error_code
                                      ? `WA ${badgeWaNotif.event_type}: ${badgeWaNotif.error_code}`
                                      : badgeWaNotif.skip_reason
                                        ? `WA ${badgeWaNotif.event_type} skipped: ${badgeWaNotif.skip_reason}`
                                        : `WA ${badgeWaNotif.event_type}: ${badgeWaNotif.status}`
                                  }
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                                    badgeWaNotif.status === 'read' || badgeWaNotif.status === 'delivered'
                                      ? 'bg-leaf text-cream'
                                      : badgeWaNotif.status === 'sent'
                                        ? 'bg-leaf/15 text-leaf'
                                        : badgeWaNotif.status === 'failed'
                                          ? 'bg-red/15 text-red'
                                          : badgeWaNotif.status === 'ambiguous' || badgeWaNotif.status === 'sending' || badgeWaNotif.status === 'pending'
                                            ? 'bg-amber/25 text-[#6B3F06]'
                                            : 'bg-char/10 text-brown'
                                  }`}
                                >
                                  {badgeWaNotif.status === 'read'
                                    ? '✓✓ WA Read'
                                    : badgeWaNotif.status === 'delivered'
                                      ? '✓✓ WA Delivered'
                                      : badgeWaNotif.status === 'sent'
                                        ? '✓ WA Sent'
                                        : badgeWaNotif.status === 'failed'
                                          ? 'WA Failed'
                                          : badgeWaNotif.status === 'ambiguous'
                                            ? 'WA Check'
                                            : badgeWaNotif.status === 'skipped'
                                              ? 'WA Skipped'
                                              : 'WA Sending…'}
                                </span>
                              ) : (
                                order.whatsapp_updates_opt_in && (
                                  <span className="rounded-full bg-leaf/10 px-2 py-0.5 text-[10px] font-bold text-leaf">
                                    WA Opted In
                                  </span>
                                )
                              )}
                            </div>
                            <div className="mt-1.5 text-sm font-bold">
                              {order.customer_name}{' '}
                              <span className="font-semibold text-brown tabular-nums">
                                · {order.mobile || order.mobile_masked}
                              </span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                              <span className="text-brown">{formatTimeIST(order.created_at)}</span>
                              <span
                                className={`rounded-full px-2 py-0.5 font-extrabold ${
                                  urgent
                                    ? 'bg-red/15 text-red'
                                    : warn
                                      ? 'bg-amber/25 text-[#6B3F06]'
                                      : 'bg-cream text-brown'
                                }`}
                              >
                                {elapsed.label}
                              </span>
                              {order.status === 'received' && expireLeft > 0 && (
                                <span className="font-mono font-bold text-red">
                                  exp {formatCountdown(expireLeft)}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="text-right">
                            <div className="text-xl font-extrabold tabular-nums">
                              {formatINR(order.total_paise)}
                            </div>
                            {order.discount_paise > 0 && (
                              <div className="text-[10px] font-extrabold text-leaf">
                                Perk −{formatINR(order.discount_paise)}
                              </div>
                            )}
                            {order.payment_status === 'paid' ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  actOrder(order.id, {
                                    payment_status: 'unpaid',
                                    payment_method: 'pending',
                                    payment_reference: '',
                                  })
                                }
                                className="mt-1 rounded-full bg-leaf px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-cream tap"
                              >
                                ✓ Paid {order.payment_method === 'upi' ? 'UPI' : 'Cash'}
                              </button>
                            ) : (
                              <div className="mt-1 flex justify-end gap-1">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    actOrder(order.id, {
                                      payment_status: 'paid',
                                      payment_method: 'cash',
                                    })
                                  }
                                  className="inline-flex items-center gap-0.5 rounded-full bg-char px-2 py-0.5 text-[10px] font-extrabold text-cream tap"
                                >
                                  <Wallet className="h-3 w-3" /> Cash
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    setUpiModal(order);
                                    setUpiRef('');
                                  }}
                                  className="inline-flex items-center gap-0.5 rounded-full border border-char bg-paper px-2 py-0.5 text-[10px] font-extrabold text-char tap"
                                >
                                  <CreditCard className="h-3 w-3" /> UPI
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        <ul className="mt-3 divide-y divide-line/70 rounded-2xl bg-cream/60 px-3 py-1 text-sm">
                          {order.items.map((item, idx) => (
                            <li key={item.id ?? `${item.menu_item_id}-${idx}`} className="flex justify-between gap-2 py-1.5">
                              <span>
                                <strong className="text-red">{item.qty}×</strong> {item.name_snapshot}
                                {item.variant_snapshot && item.variant_snapshot !== 'Regular' && (
                                  <span className="ml-1 text-xs text-brown">({item.variant_snapshot})</span>
                                )}
                              </span>
                              <span className="shrink-0 font-bold tabular-nums">
                                {formatINR(item.unit_price_paise * item.qty)}
                              </span>
                            </li>
                          ))}
                        </ul>

                        {order.note && (
                          <div className="mt-2 rounded-xl border border-amber/50 bg-amber/15 px-3 py-1.5 text-xs font-semibold text-[#6B3F06]">
                            Note: {order.note}
                          </div>
                        )}
                        {order.review_code && !order.review_verified && order.status !== 'cancelled' && (
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-amber bg-amber/20 px-3 py-2 text-xs">
                            <span className="font-extrabold text-[#6B3F06]">
                              ★ Review Code: <code className="rounded bg-paper px-1.5 py-0.5 text-char">{order.review_code}</code> — Verify on guest’s phone
                            </span>
                            {settings.perk_enabled && settings.perk_discount_paise > 0 && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => applyVerifiedReviewDiscount(order)}
                                className="rounded-full bg-leaf px-3 py-1 text-[11px] font-extrabold text-cream tap"
                              >
                                ✓ Verify &amp; −{formatINR(settings.perk_discount_paise)}
                              </button>
                            )}
                          </div>
                        )}
                        {order.review_verified && (
                          <div className="mt-2 flex items-center justify-between rounded-xl bg-leaf/15 px-3 py-1.5 text-xs font-bold text-leaf">
                            <span>✓ Review verified {order.review_code ? `(${order.review_code})` : ''} · −{formatINR(order.discount_paise)} applied</span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => removeVerifiedReviewDiscount(order)}
                              className="text-[11px] underline opacity-80 hover:opacity-100"
                            >
                              Undo
                            </button>
                          </div>
                        )}
                        {order.payment_reference && (
                          <div className="mt-1.5 text-[11px] font-semibold text-brown">
                            UPI Ref: <span className="font-mono">{order.payment_reference}</span>
                          </div>
                        )}
                        {order.status === 'cancelled' && order.cancel_reason && (
                          <div className="mt-2 rounded-xl bg-char/10 px-3 py-1.5 text-xs font-semibold text-brown">
                            Cancelled: {order.cancel_reason}
                          </div>
                        )}

                        <div className="mt-3 flex flex-wrap gap-2">
                          {order.status === 'received' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => actOrder(order.id, { status: 'preparing' })}
                              className="btn-red flex-1 !min-h-[42px] !py-2 !text-sm"
                            >
                              <ChefHat className="h-4 w-4" /> Accept &amp; Start
                            </button>
                          )}
                          {order.status === 'preparing' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => actOrder(order.id, { status: 'ready' })}
                              className="btn flex-1 !min-h-[42px] bg-leaf !py-2 !text-sm text-cream"
                            >
                              <Sparkles className="h-4 w-4" /> Mark Ready
                            </button>
                          )}
                          {order.status === 'ready' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => actOrder(order.id, { status: 'completed' })}
                              className="btn flex-1 !min-h-[42px] bg-char !py-2 !text-sm text-cream"
                            >
                              <CheckCircle2 className="h-4 w-4" /> Complete
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handlePrintKot(order)}
                            className="btn-ghost !min-h-[42px] !px-3 !py-2 !text-xs"
                          >
                            <Printer className="h-4 w-4" /> KOT
                          </button>

                          {isSupabaseConfigured && order.mobile && order.whatsapp_updates_opt_in && (
                            <button
                              type="button"
                              disabled={waSending || waAlreadySent || waInFlightOrAmbiguous}
                              onClick={() => handleSendWhatsAppApi(order)}
                              className={`inline-flex !min-h-[42px] items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-extrabold tap disabled:cursor-not-allowed disabled:opacity-65 ${
                                waAlreadySent
                                  ? 'border-leaf/30 bg-leaf/10 text-leaf'
                                  : waInFlightOrAmbiguous
                                    ? 'border-amber/50 bg-amber/15 text-[#6B3F06]'
                                    : 'border-leaf bg-leaf text-cream hover:opacity-95'
                              }`}
                              title="Send this order status directly via WhatsApp API"
                            >
                              <Send className="h-3.5 w-3.5" />
                              {waSending
                                ? 'Sending…'
                                : waAlreadySent
                                  ? 'WA Sent'
                                  : currentWaNotif?.status === 'ambiguous'
                                    ? 'WA Check'
                                    : currentWaNotif?.status === 'sending'
                                      ? 'WA Pending'
                                      : 'Send WA'}
                            </button>
                          )}

                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-ghost !min-h-[42px] !px-3 !py-2 !text-xs !text-leaf"
                              title="Send order status on WhatsApp"
                            >
                              <MessageCircle className="h-4 w-4" /> WA
                            </a>
                          )}

                          {reviewWaUrl && order.status !== 'cancelled' && !order.review_verified && (
                            <a
                              href={reviewWaUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-ghost !min-h-[42px] !px-3 !py-2 !text-xs !text-[#6B3F06]"
                              title="Send curated WhatsApp review invite with exact dishes & ₹ off"
                            >
                              ⭐ Review WA
                            </a>
                          )}

                          {order.status !== 'cancelled' &&
                            !order.review_verified &&
                            !order.review_code &&
                            settings.perk_enabled &&
                            settings.perk_discount_paise > 0 && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => applyVerifiedReviewDiscount(order)}
                                className="btn-ghost !min-h-[42px] !px-3 !py-2 !text-xs !text-leaf"
                                title="Verify review manually & deduct from bill"
                              >
                                −{formatINR(settings.perk_discount_paise)} Off
                              </button>
                            )}

                          {isActiveStatus(order.status) && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setCancelTarget(order);
                                setCancelReason(CANCEL_REASONS[0]);
                              }}
                              className="btn-ghost !min-h-[42px] !px-3 !py-2 !text-xs !text-red"
                            >
                              <XCircle className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
                </>
              )}
            </>
          )}

          {/* ── TAB 2: CUSTOMERS & PSYCHOLOGICAL WHATSAPP MARKETING CRM ── */}
          {tab === 'customers' && (
            <div className="space-y-4">
              {/* Customer Data KPI Strip */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="card p-3.5">
                  <div className="text-[10px] font-bold uppercase text-brown">Total Guests</div>
                  <div className="h-num mt-0.5 text-3xl leading-tight">{customerStats.total}</div>
                  <div className="text-[11px] text-brown">Unique mobile numbers</div>
                </div>
                <div className="card p-3.5">
                  <div className="text-[10px] font-bold uppercase text-brown">Repeat Guests</div>
                  <div className="h-num mt-0.5 text-3xl leading-tight text-red">{customerStats.repeat}</div>
                  <div className="text-[11px] text-brown">Visited 2+ times</div>
                </div>
                <div className="card p-3.5">
                  <div className="text-[10px] font-bold uppercase text-brown">WhatsApp Opt-in</div>
                  <div className="h-num mt-0.5 text-3xl leading-tight text-leaf">{customerStats.optInPct}%</div>
                  <div className="text-[11px] text-brown">{customerStats.optedIn} reachable guests</div>
                </div>
                <div className="card p-3.5">
                  <div className="text-[10px] font-bold uppercase text-brown">Avg Lifetime Value</div>
                  <div className="h-num mt-0.5 text-3xl leading-tight">{formatINR(customerStats.avgLtv)}</div>
                  <div className="text-[11px] text-brown">Per active guest</div>
                </div>
              </div>

              <div className="hscroll flex gap-2">
                {(Object.keys(SEGMENT_LABELS) as CustomerSegment[]).map((seg) => (
                  <button
                    key={seg}
                    type="button"
                    onClick={() => {
                      setSegment(seg);
                      setCampaignMsg(SEGMENT_TEMPLATES[seg]);
                    }}
                    className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-extrabold tap ${
                      segment === seg
                        ? 'border-char bg-char text-cream'
                        : 'border-line bg-paper text-brown'
                    }`}
                  >
                    {SEGMENT_LABELS[seg]} ({segmentCounts[seg] ?? 0})
                  </button>
                ))}
              </div>

              {/* Message Composer + Bulk CSV Export */}
              <div className="card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="h-display text-lg">WhatsApp Campaign · {SEGMENT_LABELS[segment]}</h2>
                    <p className="text-xs text-brown">
                      Use <code className="rounded bg-cream px-1 font-bold">{'{name}'}</code> and{' '}
                      <code className="rounded bg-cream px-1 font-bold">{'{dish}'}</code> — each guest gets a personalized message.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!filteredCustomers.length}
                    onClick={exportBulkWhatsAppCsv}
                    className="btn-red !min-h-[38px] !px-3.5 !py-1.5 !text-xs"
                  >
                    <Download className="h-3.5 w-3.5" /> Export Bulk CSV ({filteredCustomers.length})
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={campaignMsg}
                  onChange={(e) => setCampaignMsg(e.target.value)}
                  className="w-full resize-none rounded-2xl border border-line bg-cream/50 p-3 text-sm outline-none focus:border-red"
                />
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-brown" />
                <input
                  type="search"
                  value={crmSearch}
                  onChange={(e) => setCrmSearch(e.target.value)}
                  placeholder="Search customers by name, mobile, or favourite dish…"
                  className="h-10 w-full rounded-2xl border border-line bg-paper pl-10 pr-4 text-sm outline-none focus:border-red"
                />
              </div>

              {!filteredCustomers.length ? (
                <div className="card p-8 text-center text-sm text-brown">
                  No guests in this segment yet. Orders with a mobile number automatically build your CRM here!
                </div>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {filteredCustomers.map((c) => {
                    const msg = renderSegmentMessage(campaignMsg, c);
                    const waLink = buildMarketingWhatsAppUrl(c.mobile, msg);
                    return (
                      <div key={c.mobile} className="card flex flex-col justify-between gap-3 p-4">
                        <button
                          type="button"
                          onClick={() => setSelectedCustomerMobile(c.mobile)}
                          className="text-left"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-bold hover:text-red">{c.name}</div>
                              <div className="font-mono text-xs text-brown">+91 {c.mobile}</div>
                            </div>
                            <div className="text-right">
                              <div className="h-num text-lg">
                                {formatINR(c.totalSpentPaise)}
                              </div>
                              <div className="text-[11px] font-semibold text-brown">
                                {c.visits} visit{c.visits === 1 ? '' : 's'} · Avg {formatINR(c.avgOrderPaise)}
                              </div>
                            </div>
                          </div>
                          <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-bold">
                            <span className="rounded-full bg-amber/20 px-2.5 py-0.5 text-[#6B3F06]">
                              Fav: {c.favoriteDish}
                            </span>
                            <span className="rounded-full bg-cream px-2.5 py-0.5 text-brown">
                              {c.preferredTimeSlot}
                            </span>
                            <span className="rounded-full bg-cream px-2.5 py-0.5 text-brown">
                              {c.daysSinceLastVisit === 0 ? 'Today' : `${c.daysSinceLastVisit}d ago`}
                            </span>
                            {c.marketingConsent && (
                              <span className="rounded-full bg-leaf/15 px-2.5 py-0.5 text-leaf">
                                Opted-in
                              </span>
                            )}
                          </div>
                        </button>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedCustomerMobile(c.mobile)}
                            className="btn-ghost flex-1 !min-h-[38px] !py-1.5 !text-xs"
                          >
                            Profile &amp; History ({c.orders.length})
                          </button>
                          <a
                            href={waLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-ghost !min-h-[38px] !px-3 !py-1.5 !text-xs !text-leaf"
                            title="Send personalized WhatsApp"
                          >
                            <MessageCircle className="h-4 w-4" /> WA
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ── TAB 3: REPORTS, CSV & 1-TAP WHATSAPP CLOSING REPORT ── */}
          {tab === 'reports' && (
            <div className="space-y-4">
              <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="flex flex-wrap gap-1.5">
                  {([
                    ['today', 'Today'],
                    ['yesterday', 'Yesterday'],
                    ['7d', '7 Days'],
                    ['30d', '30 Days'],
                    ['custom', 'Custom'],
                  ] as const).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setReportRange(id)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-extrabold ${
                        reportRange === id ? 'border-char bg-char text-cream' : 'border-line bg-cream text-char'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                  {reportRange === 'custom' && (
                    <div className="flex items-center gap-1.5 text-xs">
                      <input
                        type="date"
                        value={customFrom}
                        onChange={(e) => setCustomFrom(e.target.value)}
                        className="rounded-lg border border-line bg-cream px-2 py-1"
                      />
                      <span>to</span>
                      <input
                        type="date"
                        value={customTo}
                        onChange={(e) => setCustomTo(e.target.value)}
                        className="rounded-lg border border-line bg-cream px-2 py-1"
                      />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={exportOrdersCsv}
                    className="btn-ghost !min-h-[38px] !px-3 !py-1.5 !text-xs"
                  >
                    <Download className="h-3.5 w-3.5" /> Export Orders CSV
                  </button>
                  <a
                    href={dayReportWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-red !min-h-[38px] !px-3.5 !py-1.5 !text-xs"
                  >
                    <MessageCircle className="h-3.5 w-3.5" /> Send WhatsApp Report
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <div className="card p-4">
                  <div className="text-[11px] font-bold uppercase text-brown">Orders</div>
                  <div className="h-num mt-1 text-3xl leading-tight">{reportSummary.validOrders}</div>
                  <div className="text-[11px] text-brown">{reportSummary.cancelled} cancelled</div>
                </div>
                <div className="card p-4">
                  <div className="text-[11px] font-bold uppercase text-brown">Gross Sales</div>
                  <div className="h-num mt-1 text-3xl leading-tight">{formatINR(reportSummary.grossPaise)}</div>
                </div>
                <div className="card p-4">
                  <div className="text-[11px] font-bold uppercase text-leaf">Cash Paid</div>
                  <div className="h-num mt-1 text-3xl leading-tight text-leaf">{formatINR(reportSummary.cashPaise)}</div>
                </div>
                <div className="card p-4">
                  <div className="text-[11px] font-bold uppercase text-blue-800">UPI Paid</div>
                  <div className="h-num mt-1 text-3xl leading-tight text-blue-800">{formatINR(reportSummary.upiPaise)}</div>
                </div>
                <div className="card p-4">
                  <div className="text-[11px] font-bold uppercase text-red">Unpaid</div>
                  <div className="h-num mt-1 text-3xl leading-tight text-red">{formatINR(reportSummary.unpaidPaise)}</div>
                </div>
                <div className="card p-4">
                  <div className="text-[11px] font-bold uppercase text-brown">Repeat Rate</div>
                  <div className="h-num mt-1 text-3xl leading-tight">{reportSummary.repeatRate}%</div>
                  <div className="text-[11px] text-brown">Perks: {formatINR(reportSummary.discountsPaise)}</div>
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="card p-5">
                  <h2 className="h-display text-lg">Top Sellers ({reportBounds.label})</h2>
                  {!reportSummary.topItems.length ? (
                    <p className="mt-2 text-sm text-brown">No orders in this date range.</p>
                  ) : (
                    <ul className="mt-3 divide-y divide-line">
                      {reportSummary.topItems.map(([name, qty]) => (
                        <li key={name} className="flex items-center justify-between py-2 text-sm">
                          <span className="font-bold">{name}</span>
                          <span className="rounded-full bg-cream px-2.5 py-0.5 text-xs font-extrabold text-red tabular-nums">
                            {qty} sold
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="card p-5">
                  <h2 className="h-display text-lg">Top Guests (Lifetime)</h2>
                  {!reportSummary.topCustomers.length ? (
                    <p className="mt-2 text-sm text-brown">No repeat guests tracked yet.</p>
                  ) : (
                    <ul className="mt-3 divide-y divide-line">
                      {reportSummary.topCustomers.map((c) => (
                        <li key={c.mobile} className="flex items-center justify-between py-2 text-sm">
                          <div>
                            <div className="font-bold">{c.name}</div>
                            <div className="text-[11px] text-brown">
                              {c.visits} visits · Fav: {c.favoriteDish}
                            </div>
                          </div>
                          <span className="font-extrabold tabular-nums">
                            {formatINR(c.totalSpentPaise)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ── TAB 4: MENU, LIVE PRICES & PRE-CONFIRM PERK CONTROLS ── */}
          {tab === 'stock' && (
            <div className="space-y-4">
              {/* Store & Perk Settings */}
              <div className="card space-y-3 p-5">
                <div className="flex items-center gap-2">
                  <Gift className="h-5 w-5 text-red" />
                  <h2 className="h-display text-xl">Post-Meal Review Discount (Counter-Verified)</h2>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-cream/60 px-3 py-2 text-sm font-bold">
                    <input
                      type="checkbox"
                      checked={settings.perk_enabled}
                      onChange={(e) => setSettings({ ...settings, perk_enabled: e.target.checked })}
                      className="h-4 w-4 accent-red"
                    />
                    Enable Perk Offer
                  </label>
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-brown">Discount (₹)</label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={Math.round(settings.perk_discount_paise / 100)}
                      onChange={(e) =>
                        setSettings({ ...settings, perk_discount_paise: Math.max(0, Number(e.target.value)) * 100 })
                      }
                      className="mt-0.5 h-10 w-full rounded-xl border border-line bg-cream/60 px-3 text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-brown">Min Order (₹)</label>
                    <input
                      type="number"
                      min={0}
                      max={2000}
                      value={Math.round(settings.perk_min_order_paise / 100)}
                      onChange={(e) =>
                        setSettings({ ...settings, perk_min_order_paise: Math.max(0, Number(e.target.value)) * 100 })
                      }
                      className="mt-0.5 h-10 w-full rounded-xl border border-line bg-cream/60 px-3 text-sm font-bold"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-[11px] font-bold uppercase text-brown">
                    Pick a catchy headline preset (or write your own)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {PERK_HEADLINES.map((hl, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSettings({ ...settings, perk_headline: hl })}
                        className={`rounded-full border px-3 py-1 text-[11px] font-bold ${
                          settings.perk_headline === hl
                            ? 'border-red bg-red text-cream'
                            : 'border-line bg-cream text-char'
                        }`}
                      >
                        Preset {idx + 1}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={2}
                    value={settings.perk_headline}
                    onChange={(e) => setSettings({ ...settings, perk_headline: e.target.value })}
                    className="mt-2 w-full resize-none rounded-xl border border-line bg-cream/60 p-2.5 text-sm outline-none focus:border-red"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-brown">Custom Pause Message</label>
                    <input
                      type="text"
                      value={settings.pause_message}
                      onChange={(e) => setSettings({ ...settings, pause_message: e.target.value })}
                      placeholder="e.g. Back at 5:00 PM!"
                      className="mt-0.5 h-10 w-full rounded-xl border border-line bg-cream/60 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-brown">Owner WhatsApp (for reports)</label>
                    <input
                      type="tel"
                      value={settings.whatsapp_number}
                      onChange={(e) => setSettings({ ...settings, whatsapp_number: e.target.value })}
                      placeholder="9198XXXXXXXX"
                      className="mt-0.5 h-10 w-full rounded-xl border border-line bg-cream/60 px-3 text-sm tabular-nums"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    handleSaveSettings({
                      perk_enabled: settings.perk_enabled,
                      perk_discount_paise: settings.perk_discount_paise,
                      perk_min_order_paise: settings.perk_min_order_paise,
                      perk_headline: settings.perk_headline,
                      pause_message: settings.pause_message,
                      whatsapp_number: settings.whatsapp_number,
                    })
                  }
                  className="btn-red !min-h-[40px] !py-2 !text-sm"
                >
                  Save Perk &amp; Store Settings
                </button>
              </div>

              {/* WhatsApp Order-Status Automation Controls */}
              <div className="card space-y-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MessageCircle className="h-5 w-5 text-leaf" />
                    <h2 className="h-display text-xl">WhatsApp Order Updates</h2>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                      settings.whatsapp_auto_enabled ? 'bg-leaf/15 text-leaf' : 'bg-char/10 text-brown'
                    }`}
                  >
                    {settings.whatsapp_auto_enabled ? 'Auto On' : 'Auto Off'}
                  </span>
                </div>

                <p className="text-xs text-brown">
                  Only guests who check the order-status WhatsApp opt-in receive API updates (never marketing opt-in or STOP opted-out guests). You can also tap <strong>Send WA</strong> on any opted-in order card.
                </p>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-cream/60 px-3 py-2 text-sm font-bold">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.whatsapp_auto_enabled)}
                      onChange={(e) =>
                        setSettings({ ...settings, whatsapp_auto_enabled: e.target.checked })
                      }
                      className="h-4 w-4 accent-red"
                    />
                    Enable Auto WhatsApp Updates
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
                        setSettings({
                          ...settings,
                          whatsapp_daily_cap: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                        })
                      }
                      className="mt-0.5 h-10 w-full rounded-xl border border-line bg-cream/60 px-3 text-sm font-bold tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-[11px] font-bold uppercase text-brown">
                    Auto-send on statuses (recommended: Ready + Cancelled)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['received', 'preparing', 'ready', 'completed', 'cancelled'] as const).map((evt) => {
                      const active = Boolean(settings.whatsapp_events?.[evt]);
                      return (
                        <button
                          key={evt}
                          type="button"
                          onClick={() =>
                            setSettings({
                              ...settings,
                              whatsapp_events: {
                                ...DEFAULT_WHATSAPP_EVENTS,
                                ...(settings.whatsapp_events ?? {}),
                                [evt]: !active,
                              },
                            })
                          }
                          className={`rounded-full border px-3 py-1 text-xs font-extrabold capitalize tap ${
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
                    handleSaveSettings(
                      {
                        whatsapp_auto_enabled: Boolean(settings.whatsapp_auto_enabled),
                        whatsapp_events: {
                          ...DEFAULT_WHATSAPP_EVENTS,
                          ...(settings.whatsapp_events ?? {}),
                        },
                        whatsapp_daily_cap: Math.max(0, Math.floor(settings.whatsapp_daily_cap ?? 0)),
                      },
                      'WhatsApp settings saved!'
                    )
                  }
                  className="btn !min-h-[40px] bg-leaf !py-2 !text-sm text-cream"
                >
                  Save WhatsApp Settings
                </button>
              </div>

              {/* Menu Stock + Live Price Editor */}
              <div className="relative">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-brown" />
                <input
                  type="search"
                  value={stockSearch}
                  onChange={(e) => setStockSearch(e.target.value)}
                  placeholder="Search menu items to edit price or mark sold out…"
                  className="h-11 w-full rounded-2xl border border-line bg-paper pl-10 pr-4 text-[15px] outline-none focus:border-red"
                />
              </div>

              <div className="card divide-y divide-line overflow-hidden">
                {filteredStock.map((item) => {
                  const isEditing = editingPriceId === item.id;
                  return (
                    <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-bold">
                          {item.name}{' '}
                          {item.variant_label !== 'Regular' && (
                            <span className="text-xs font-semibold text-brown">({item.variant_label})</span>
                          )}
                        </div>
                        <div className="text-xs font-semibold uppercase tracking-wide text-brown">
                          {item.category}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {isEditing ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={1}
                              value={editingPriceVal}
                              onChange={(e) => setEditingPriceVal(e.target.value)}
                              className="h-8 w-20 rounded-lg border border-red bg-cream px-2 text-xs font-bold tabular-nums"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleSavePrice(item)}
                              className="grid h-8 w-8 place-items-center rounded-lg bg-leaf text-cream"
                              aria-label="Save price"
                            >
                              <Check className="h-4 w-4" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPriceId(item.id);
                              setEditingPriceVal(String(Math.round(item.price_paise / 100)));
                            }}
                            className="inline-flex items-center gap-1 rounded-full bg-cream px-2.5 py-1 text-xs font-extrabold tabular-nums hover:bg-amber/25"
                            title="Edit price"
                          >
                            {formatINR(item.price_paise)}
                            <Pencil className="h-3 w-3 text-brown" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleToggleItem(item)}
                          className={`shrink-0 rounded-full px-3 py-1 text-xs font-extrabold tap ${
                            item.available ? 'bg-leaf/15 text-leaf' : 'bg-red text-cream'
                          }`}
                        >
                          {item.available ? 'Available' : 'Sold Out'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── TAB 5: PRIVATE FEEDBACK INBOX ── */}
          {tab === 'feedback' && (
            <div className="space-y-3">
              {!feedback.length ? (
                <div className="card p-10 text-center text-sm text-brown">
                  No private feedback yet. Guest notes submitted from the Review Studio appear here privately.
                </div>
              ) : (
                feedback.map((f) => (
                  <div key={f.id} className={`card p-4 ${f.resolved ? 'opacity-65' : 'border-l-4 border-red'}`}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                          {f.score !== null && (
                            <span className="rounded-full bg-char px-2.5 py-0.5 text-cream">
                              ★ {f.score}/5
                            </span>
                          )}
                          {f.categories.map((c) => (
                            <span key={c} className="rounded-full bg-cream px-2.5 py-0.5 uppercase text-brown">
                              {c}
                            </span>
                          ))}
                        </div>
                        <p className="mt-2 text-sm font-semibold text-char">
                          {f.message || '(No message written)'}
                        </p>
                        <div className="mt-1 text-[11px] text-brown">{formatTimeIST(f.created_at)}</div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const next = !f.resolved;
                          setFeedback((prev) => prev.map((x) => (x.id === f.id ? { ...x, resolved: next } : x)));
                          await toggleFeedbackResolved(f.id, next);
                        }}
                        className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                          f.resolved ? 'bg-line/70 text-char' : 'bg-leaf text-cream'
                        }`}
                      >
                        {f.resolved ? 'Resolved' : 'Mark Resolved'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* ── TAB 6: 4-TABLE & STANDEE QR STUDIO ── */}
          {tab === 'qrs' && <CounterQrStudio />}
        </main>
      </div>

      {/* UPI Reference Modal */}
      {upiModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 grid place-items-center bg-char/60 p-4 backdrop-blur-sm">
          <div className="card w-full max-w-sm p-5">
            <h2 className="h-display text-xl">Mark {formatToken(upiModal.token_no)} Paid (UPI)</h2>
            <p className="mt-1 text-xs text-brown">
              Amount: <strong>{formatINR(upiModal.total_paise)}</strong> · Optional UTR/reference note:
            </p>
            <input
              type="text"
              value={upiRef}
              onChange={(e) => setUpiRef(e.target.value)}
              placeholder="e.g. last 4 digits of UTR (optional)"
              className="mt-3 h-10 w-full rounded-xl border border-line bg-cream/60 px-3 text-sm outline-none focus:border-red"
            />
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => setUpiModal(null)} className="btn-ghost flex-1 !min-h-[42px] !py-2 !text-sm">
                Back
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = upiModal;
                  setUpiModal(null);
                  await actOrder(target.id, {
                    payment_status: 'paid',
                    payment_method: 'upi',
                    payment_reference: upiRef.trim(),
                  });
                }}
                className="btn flex-1 !min-h-[42px] bg-leaf !py-2 !text-sm text-cream"
              >
                Confirm UPI Paid
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Reason Modal */}
      {cancelTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 grid place-items-center bg-char/60 p-4 backdrop-blur-sm">
          <div className="card w-full max-w-sm p-5">
            <h2 className="h-display text-xl">Cancel {formatToken(cancelTarget.token_no)}?</h2>
            <p className="mt-1 text-xs text-brown">Cancelled tokens are never reused today.</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {CANCEL_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setCancelReason(r)}
                  className={`rounded-full border px-3 py-1 text-xs font-bold ${
                    cancelReason === r ? 'border-char bg-char text-cream' : 'border-line bg-cream text-char'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Reason…"
              className="mt-3 h-10 w-full rounded-xl border border-line bg-cream/60 px-3 text-sm outline-none focus:border-red"
            />
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => setCancelTarget(null)} className="btn-ghost flex-1 !min-h-[42px] !py-2 !text-sm">
                Back
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = cancelTarget;
                  setCancelTarget(null);
                  await actOrder(target.id, {
                    status: 'cancelled',
                    cancel_reason: cancelReason.trim() || 'Cancelled by counter',
                  });
                }}
                className="btn flex-1 !min-h-[42px] bg-red !py-2 !text-sm text-cream"
              >
                Confirm Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Dark KDS Mode */}
      {kdsOpen && (
        <CounterKds
          orders={orders}
          nowMs={nowMs}
          busyId={busyId}
          wakeLocked={wakeLocked}
          onClose={() => setKdsOpen(false)}
          onRefresh={loadOrders}
          onAccept={(id) => actOrder(id, { status: 'preparing' })}
          onReady={(id) => actOrder(id, { status: 'ready' })}
          onComplete={(id) => actOrder(id, { status: 'completed' })}
          onPrint={handlePrintKot}
        />
      )}

      {/* Floating Tablet Thumb Button for New Counter Order */}
      {tab === 'orders' && !posOpen && !kdsOpen && (
        <button
          type="button"
          onClick={() => setPosOpen(true)}
          className="fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 rounded-full bg-red px-5 py-3.5 text-sm font-extrabold text-cream shadow-lift tap"
        >
          <Plus className="h-5 w-5" /> New Order
        </button>
      )}

      {/* Walk-in / Phone Quick Order Mini-POS */}
      {posOpen && (
        <CounterPosDrawer
          menuItems={menuItems}
          customers={allCustomers}
          onClose={() => setPosOpen(false)}
          onCreated={async (order, shouldPrint, instantServe) => {
            setPosOpen(false);
            let finalOrder = order;
            if (instantServe) {
              try {
                finalOrder = await updateCounterOrder(order.id, { status: 'completed' });
              } catch {
                // fallback to created order
              }
            }
            setOrders((prev) => [finalOrder, ...prev]);
            setAllOrders((prev) => [finalOrder, ...prev]);
            if (shouldPrint) handlePrintKot(finalOrder);
          }}
        />
      )}

      {/* Customer Data & Order History Drawer */}
      {selectedCustomer && (
        <CounterCustomerDrawer
          customer={selectedCustomer}
          campaignTemplate={tab === 'customers' ? campaignMsg : undefined}
          onClose={() => setSelectedCustomerMobile(null)}
          onPrintKot={handlePrintKot}
        />
      )}

      {/* Hidden 80mm KOT Print Template */}
      <KotReceipt order={printOrder} />
    </>
  );
}
