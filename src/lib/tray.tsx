import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { findVariant } from '../data/menu';
import { store } from './storage';

export const MAX_QTY = 20;
type Lines = Record<string, number>; // variantId -> qty
interface Ctx {
  lines: Lines; count: number; totalPaise: number; unavailable: string[];
  add: (variantId: string) => boolean; dec: (variantId: string) => void; remove: (variantId: string) => void; clear: () => void;
  pulse: number;
}
const TrayCtx = createContext<Ctx>(null!);

export function TrayProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<Lines>(() => {
    const s = store.get<{ v: 1; lines: Lines }>('tray');
    return s?.v === 1 ? s.lines : {};
  });
  const [pulse, setPulse] = useState(0);
  useEffect(() => store.set('tray', { v: 1, lines }), [lines]);

  const value = useMemo<Ctx>(() => {
    let count = 0, totalPaise = 0; const unavailable: string[] = [];
    for (const [id, q] of Object.entries(lines)) {
      const f = findVariant(id);
      count += q;
      if (!f || !f.variant.available) { unavailable.push(id); continue; }
      totalPaise += f.variant.pricePaise * q;
    }
    return {
      lines, count, totalPaise, unavailable, pulse,
      add: (id) => {
        const f = findVariant(id);
        if (!f || !f.variant.available) return false;
        setLines((l) => ({ ...l, [id]: Math.min(MAX_QTY, (l[id] ?? 0) + 1) }));
        setPulse((p) => p + 1);
        return true;
      },
      dec: (id) => setLines((l) => { const q = (l[id] ?? 0) - 1; const n = { ...l }; if (q <= 0) delete n[id]; else n[id] = q; return n; }),
      remove: (id) => setLines((l) => { const n = { ...l }; delete n[id]; return n; }),
      clear: () => setLines({}),
    };
  }, [lines, pulse]);
  return <TrayCtx.Provider value={value}>{children}</TrayCtx.Provider>;
}
export const useTray = () => useContext(TrayCtx);
