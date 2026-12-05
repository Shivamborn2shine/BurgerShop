import { motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';

/* Shared building blocks for the calm, one-question-per-screen flows (Review, Craving). */

export const slide = {
  enter: (d: number) => ({ x: d > 0 ? '100%' : '-30%', opacity: d > 0 ? 1 : 0 }),
  center: { x: 0, opacity: 1 },
  exit: (d: number) => ({ x: d > 0 ? '-30%' : '100%', opacity: d > 0 ? 0 : 1 }),
};

export function Progress({ i, n, onBack }: { i: number; n: number; onBack: () => void }) {
  return (
    <div className="flex items-center gap-3 pt-1">
      <button onClick={onBack} aria-label="Back" className={`grid h-9 w-9 shrink-0 place-items-center rounded-full transition-opacity ${i ? 'bg-paper shadow-card' : 'pointer-events-none opacity-0'}`}><ArrowLeft className="h-4 w-4" /></button>
      <div className="flex flex-1 gap-1.5" aria-label={`Step ${i + 1} of ${n}`}>
        {Array.from({ length: n }, (_, k) => (
          <div key={k} className="h-1.5 flex-1 overflow-hidden rounded-full bg-line/70">
            <motion.div className="h-full rounded-full bg-red" initial={false} animate={{ width: k <= i ? '100%' : '0%' }} transition={{ duration: 0.45, ease: 'easeOut' }} />
          </div>
        ))}
      </div>
      <span className="w-9 text-right text-xs font-bold tabular-nums text-brown">{i + 1}/{n}</span>
    </div>
  );
}

export function Q({ title, sub, emoji }: { title: string; sub: string; emoji?: string }) {
  return (
    <header>
      <motion.h1 initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="h-display text-[28px] leading-[1.1]">
        {title}{emoji && <span className="ml-1">{emoji}</span>}
      </motion.h1>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.18 }} className="mt-1.5 text-[14px] text-brown">{sub}</motion.p>
    </header>
  );
}

/** Primary action that gently "breathes" once the guest has answered, so the next move is obvious. */
export function Breathe({ on, onClick, disabled, children }: { on: boolean; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <motion.button onClick={onClick} disabled={disabled} whileTap={{ scale: 0.97 }}
      animate={on ? { scale: [1, 1.025, 1], boxShadow: ['0 10px 24px -10px rgba(185,35,47,.45)', '0 14px 34px -6px rgba(185,35,47,.7)', '0 10px 24px -10px rgba(185,35,47,.45)'] } : { scale: 1, boxShadow: '0 0 0 rgba(0,0,0,0)' }}
      transition={on ? { duration: 1.8, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.2 }}
      className={`relative flex min-h-[54px] w-full items-center justify-center gap-2 overflow-hidden rounded-2xl text-[16px] font-extrabold transition-colors ${on ? 'bg-red text-cream' : 'bg-line/70 text-brown/70'}`}>
      {on && <motion.span aria-hidden className="absolute inset-y-0 -left-1/3 w-1/3 skew-x-[-20deg] bg-white/20" animate={{ x: ['0%', '450%'] }} transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut', repeatDelay: 0.6 }} />}
      <span className="relative flex items-center gap-2">{children}</span>
    </motion.button>
  );
}

