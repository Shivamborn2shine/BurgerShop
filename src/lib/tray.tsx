import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { findVariant } from '../data/menu';
import { store } from './storage';
import { fetchLiveMenuItems, fetchStoreSettings } from './orderApi';
import { isSupabaseConfigured, supabase } from './supabase';
import { subscribeDemoEvents } from './demoOrders';
import { DEFAULT_STORE_SETTINGS, type StoreSettings } from './orderTypes';

export const MAX_QTY = 20;
type Lines = Record<string, number>; // variantId -> qty
interface Ctx {
  lines: Lines;
  count: number;
  totalPaise: number;
  unavailable: string[];
  add: (variantId: string) => boolean;
  dec: (variantId: string) => void;
  remove: (variantId: string) => void;
  clear: () => void;
  pulse: number;
  isAvailable: (variantId: string, fallback?: boolean) => boolean;
  getPricePaise: (variantId: string, fallback: number) => number;
  orderingEnabled: boolean;
  pauseMessage: string;
  storeSettings: StoreSettings;
}
const TrayCtx = createContext<Ctx>(null!);

export function TrayProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<Lines>(() => {
    const s = store.get<{ v: 1; lines: Lines }>('tray');
    return s?.v === 1 ? s.lines : {};
  });
  const [pulse, setPulse] = useState(0);
  const [stockMap, setStockMap] = useState<Record<string, boolean>>({});
  const [priceMap, setPriceMap] = useState<Record<string, number>>({});
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);

  useEffect(() => store.set('tray', { v: 1, lines }), [lines]);

  useEffect(() => {
    let active = true;

    const loadStock = () => {
      fetchLiveMenuItems()
        .then((items) => {
          if (!active || !items.length) return;
          const nextStock: Record<string, boolean> = {};
          const nextPrice: Record<string, number> = {};
          for (const item of items) {
            nextStock[item.id] = item.available;
            nextPrice[item.id] = item.price_paise;
          }
          setStockMap(nextStock);
          setPriceMap(nextPrice);
        })
        .catch(() => {});
    };

    const loadSettings = () => {
      fetchStoreSettings()
        .then((s) => {
          if (!active) return;
          setStoreSettings(s);
        })
        .catch(() => {});
    };

    loadStock();
    loadSettings();

    if (isSupabaseConfigured && supabase) {
      const ch = supabase
        .channel('public-menu-settings')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'menu_items' }, (payload) => {
          const row = payload.new as { id?: string; available?: boolean; price_paise?: number } | null;
          if (row?.id) {
            if (typeof row.available === 'boolean') {
              setStockMap((prev) => ({ ...prev, [row.id!]: row.available! }));
            }
            if (typeof row.price_paise === 'number' && row.price_paise > 0) {
              setPriceMap((prev) => ({ ...prev, [row.id!]: row.price_paise! }));
            }
          } else {
            loadStock();
          }
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'store_settings' }, () => {
          loadSettings();
        })
        .subscribe();

      return () => {
        active = false;
        supabase?.removeChannel(ch);
      };
    }

    const unsub = subscribeDemoEvents((evt) => {
      if (evt.type === 'stock_changed') loadStock();
      if (evt.type === 'settings_changed') loadSettings();
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const value = useMemo<Ctx>(() => {
    const isAvailable = (variantId: string, fallback = true) =>
      variantId in stockMap ? stockMap[variantId] : fallback;
    const getPricePaise = (variantId: string, fallback: number) =>
      variantId in priceMap ? priceMap[variantId] : fallback;

    let count = 0;
    let totalPaise = 0;
    const unavailable: string[] = [];
    for (const [id, q] of Object.entries(lines)) {
      const f = findVariant(id);
      count += q;
      if (!f || !isAvailable(id, f.variant.available)) {
        unavailable.push(id);
        continue;
      }
      totalPaise += getPricePaise(id, f.variant.pricePaise) * q;
    }

    return {
      lines,
      count,
      totalPaise,
      unavailable,
      pulse,
      isAvailable,
      getPricePaise,
      orderingEnabled: storeSettings.ordering_enabled,
      pauseMessage: storeSettings.pause_message,
      storeSettings,
      add: (id) => {
        const f = findVariant(id);
        if (!f || !isAvailable(id, f.variant.available)) return false;
        setLines((l) => ({ ...l, [id]: Math.min(MAX_QTY, (l[id] ?? 0) + 1) }));
        setPulse((p) => p + 1);
        return true;
      },
      dec: (id) =>
        setLines((l) => {
          const q = (l[id] ?? 0) - 1;
          const n = { ...l };
          if (q <= 0) delete n[id];
          else n[id] = q;
          return n;
        }),
      remove: (id) =>
        setLines((l) => {
          const n = { ...l };
          delete n[id];
          return n;
        }),
      clear: () => setLines({}),
    };
  }, [lines, pulse, stockMap, priceMap, storeSettings]);

  return <TrayCtx.Provider value={value}>{children}</TrayCtx.Provider>;
}

export const useTray = () => useContext(TrayCtx);
