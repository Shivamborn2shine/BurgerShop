import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useAnimationControls, useInView, useReducedMotion } from 'framer-motion';
import { ArtDefs, BURGER_LAYERS, BurgerLayerG, Dumpling, Sandwich } from './FoodArt';

/**
 * "Live kitchen" hero: a plate where dishes assemble in front of you, get eaten bite by bite,
 * and the next one drops in. Pure SVG + Framer Motion keyframes; pauses off-screen; static for reduced motion.
 */

type Box = { x1: number; x2: number; y1: number; y2: number };
type Scene = { id: string; label: string; box: Box; biteAt: number[]; end: number; render: () => JSX.Element };

const PLATE_Y = 214;
const land = (delay: number, from = -260) => ({
  initial: { y: from, opacity: 0, scaleY: 1.08 },
  animate: { y: [from, 7, -3, 0], opacity: [0, 1, 1, 1], scaleY: [1.08, 0.86, 1.04, 1] },
  transition: { delay, duration: 0.62, times: [0, 0.62, 0.82, 1], ease: 'easeOut' as const },
  style: { transformBox: 'fill-box' as const, transformOrigin: '50% 100%' },
});

function Steam({ x, delay }: { x: number; delay: number }) {
  return (
    <motion.path d={`M${x} 150 q-8 -12 0 -24 q8 -12 0 -24`} stroke="#fff" strokeWidth="3.5" strokeLinecap="round" fill="none"
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: [0, 0.8, 0], y: [8, -10, -26] }} transition={{ delay, duration: 1.6, repeat: 2, ease: 'easeOut' }} />
  );
}

/* ---------- scenes ---------- */
const BurgerScene = () => (
  <g transform="translate(30 6)">
    {BURGER_LAYERS.map((l, k) => (
      <motion.g key={l} {...land(0.15 + k * 0.24)}><BurgerLayerG layer={l} patty="veg" /></motion.g>
    ))}
  </g>
);

const MOMOS: [number, number, number][] = [[112, 196, 0.78], [150, 202, 0.82], [188, 196, 0.78], [130, 176, 0.72], [170, 176, 0.72]];
const MomoScene = () => (
  <g>
    <motion.g {...land(0.1, -200)}>
      <ellipse cx="222" cy="200" rx="18" ry="8" fill="#7E1A12" /><ellipse cx="222" cy="198" rx="14" ry="5.5" fill="#D7381F" />
    </motion.g>
    {MOMOS.map(([x, y, s], k) => (
      <motion.g key={k} {...land(0.3 + k * 0.17, -240)}><Dumpling x={x} y={y} s={s} style="steamed" /></motion.g>
    ))}
    {[118, 150, 182].map((x, k) => <Steam key={x} x={x} delay={1.4 + k * 0.25} />)}
  </g>
);

const NOODLES = Array.from({ length: 16 }, (_, k) => {
  const x = 86 + (k % 5) * 22 + (k % 2) * 6, y = 168 + Math.floor(k / 5) * 9 + (k % 3) * 3;
  return `M${x} ${y} q8 -10 16 0 t16 0 t16 0 t14 -2`;
});
const VEG: [number, number, string][] = [[110, 170, '#5DAA3A'], [150, 164, '#E0702A'], [186, 172, '#5DAA3A'], [132, 186, '#D8352A'], [170, 184, '#E0702A'], [200, 186, '#9B2C6D'], [96, 186, '#E0702A']];
const ChowScene = () => (
  <g>
    <motion.ellipse cx="150" cy="196" rx="78" ry="22" fill="#E9B865" initial={{ scaleX: 0.2, opacity: 0 }} animate={{ scaleX: 1, opacity: 1 }} transition={{ delay: 0.2, duration: 0.5 }} style={{ transformBox: 'fill-box', transformOrigin: '50% 50%' }} />
    {NOODLES.map((d, k) => (
      <motion.g key={k} initial={{ y: -220, opacity: 0, scaleY: 1.6 }} animate={{ y: [-220, 5, 0], opacity: 1, scaleY: [1.6, 0.8, 1] }}
        transition={{ delay: 0.3 + k * 0.06, duration: 0.7, ease: 'easeOut' }} style={{ transformBox: 'fill-box', transformOrigin: '50% 100%' }}>
        <path d={d} stroke={k % 3 ? '#D99A3E' : '#F2C46E'} strokeWidth="4" strokeLinecap="round" fill="none" />
      </motion.g>
    ))}
    {VEG.map(([x, y, c], k) => (
      <motion.rect key={k} x={x} y={y} width="9" height="4" rx="2" fill={c} transform={`rotate(${k * 37} ${x} ${y})`}
        initial={{ y: -160, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 1.4 + k * 0.07, type: 'spring', stiffness: 300, damping: 14 }} />
    ))}
    <motion.g initial={{ x: 120, y: -80, opacity: 0 }} animate={{ x: 0, y: 0, opacity: 1 }} transition={{ delay: 1.9, duration: 0.6, ease: 'easeOut' }}>
      <path d="M196 120 L132 178" stroke="#8B5520" strokeWidth="5" strokeLinecap="round" />
      <path d="M208 126 L140 182" stroke="#A86A2C" strokeWidth="5" strokeLinecap="round" />
    </motion.g>
    {[122, 158].map((x, k) => <Steam key={x} x={x} delay={1.6 + k * 0.3} />)}
  </g>
);

const SandwichScene = () => (
  <g transform="translate(30 8)">
    <motion.g {...land(0.15, -280)}><Sandwich /></motion.g>
  </g>
);

const SCENES: Scene[] = [
  { id: 'burger', label: '🍔 Burger', box: { x1: 58, x2: 242, y1: 40, y2: 214 }, biteAt: [3.2, 3.75, 4.3, 4.85], end: 5.6, render: BurgerScene },
  { id: 'momos', label: '🥟 Momos', box: { x1: 76, x2: 244, y1: 140, y2: 214 }, biteAt: [3.9, 4.4, 4.9, 5.4], end: 6.1, render: MomoScene },
  { id: 'chowmein', label: '🍜 Chowmein', box: { x1: 70, x2: 232, y1: 116, y2: 214 }, biteAt: [3.6, 4.1, 4.6, 5.1], end: 5.8, render: ChowScene },
  { id: 'sandwich', label: '🥪 Sandwich', box: { x1: 58, x2: 242, y1: 76, y2: 214 }, biteAt: [2.4, 2.95, 3.5, 4.05], end: 4.8, render: SandwichScene },
];

/* ---------- bite mask: scalloped edge sweeping right → left ---------- */
function BiteMask({ id, box, bites }: { id: string; box: Box; bites: number }) {
  const n = 4, r = 24;
  const edge = (k: number) => box.x2 + r - ((k + 1) * (box.x2 - box.x1 + 2 * r)) / n;
  const ys: number[] = [];
  for (let y = box.y1 - 10; y <= box.y2 + 10; y += 26) ys.push(y);
  return (
    <mask id={id} maskUnits="userSpaceOnUse" x="-20" y="-80" width="340" height="340">
      <rect x="-20" y="-80" width="340" height="340" fill="#fff" />
      {Array.from({ length: bites }, (_, k) => {
        const e = edge(k), prev = k ? edge(k - 1) : 320;
        return (
          <g key={k}>
            <motion.rect y="-80" height="340" width="400" fill="#000" initial={{ x: prev }} animate={{ x: e }} transition={{ duration: 0.16, ease: 'easeOut' }} />
            {ys.map((y, j) => (
              <motion.circle key={j} cx={e} cy={y + (k % 2) * 12} fill="#000" initial={{ r: 0 }} animate={{ r: r + (j % 2) * 4 }} transition={{ duration: 0.18, ease: 'easeOut' }} />
            ))}
          </g>
        );
      })}
    </mask>
  );
}

function Crumbs({ box, bite }: { box: Box; bite: number }) {
  const n = 4, r = 24;
  const x = box.x2 + r - ((bite + 1) * (box.x2 - box.x1 + 2 * r)) / n;
  const cx = Math.max(box.x1, Math.min(box.x2, x));
  return (
    <g>
      {Array.from({ length: 8 }, (_, k) => {
        const y = box.y1 + ((k * 37) % Math.max(20, box.y2 - box.y1 - 20));
        return (
          <motion.circle key={k} cx={cx} cy={y} r={2 + (k % 3)} fill={k % 2 ? '#E09A45' : '#C97A2C'}
            initial={{ x: 0, y: 0, opacity: 1 }} animate={{ x: 14 + (k % 4) * 9, y: [0, -10 - (k % 3) * 6, 60 + (k % 4) * 10], opacity: [1, 1, 0] }}
            transition={{ duration: 0.75, ease: 'easeIn' }} />
        );
      })}
    </g>
  );
}

export function HeroKitchen({ className = '' }: { className?: string }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.3 });
  const [{ scene, bites }, setState] = useState({ scene: 0, bites: 0 });
  const plate = useAnimationControls();
  const food = useAnimationControls();
  const S = SCENES[scene];

  useEffect(() => {
    if (reduce || !inView) return;
    const timers = S.biteAt.map((t, k) => setTimeout(() => {
      setState((st) => ({ ...st, bites: k + 1 }));
      void food.start({ rotate: [0, -2.5, 1.5, 0], x: [0, -3, 2, 0], transition: { duration: 0.3 } });
    }, t * 1000));
    timers.push(setTimeout(() => setState((st) => ({ scene: (st.scene + 1) % SCENES.length, bites: 0 })), S.end * 1000));
    void plate.start({ y: [0, 0, 4, -1, 0], transition: { duration: 0.9, times: [0, 0.45, 0.6, 0.8, 1], delay: 0.2 } });
    return () => timers.forEach(clearTimeout);
  }, [scene, inView, reduce]); // eslint-disable-line react-hooks/exhaustive-deps

  const maskId = `hh-bite-${S.id}`;
  return (
    <div ref={ref} className={`relative ${className}`}>
      <svg viewBox="0 4 300 240" className="h-full w-full overflow-visible" role="img" aria-label="Dishes being served and enjoyed on a plate">
        <ArtDefs />
        <motion.g animate={plate}>
          <ellipse cx="150" cy={PLATE_Y + 14} rx="112" ry="12" fill="#000" opacity=".22" />
          <ellipse cx="150" cy={PLATE_Y} rx="124" ry="24" fill="#F4EDE2" stroke="#E2D4C2" strokeWidth="2" />
          <ellipse cx="150" cy={PLATE_Y - 2} rx="98" ry="15" fill="#FFFDF8" />
          <path d={`M60 ${PLATE_Y - 10} Q150 ${PLATE_Y - 26} 240 ${PLATE_Y - 10}`} stroke="#fff" strokeWidth="3" fill="none" opacity=".8" />
        </motion.g>
        {reduce ? (
          <g transform="translate(30 6)">{BURGER_LAYERS.map((l) => <BurgerLayerG key={l} layer={l} />)}</g>
        ) : (
          <>
            <defs><BiteMask id={maskId} box={S.box} bites={bites} /></defs>
            <motion.g key={S.id} animate={food} style={{ transformBox: 'fill-box', transformOrigin: '50% 100%' }}>
              <g mask={`url(#${maskId})`}>{inView && <S.render />}</g>
            </motion.g>
            {bites > 0 && bites <= S.biteAt.length && <Crumbs key={`${S.id}-${bites}`} box={S.box} bite={bites - 1} />}
          </>
        )}
      </svg>
      {!reduce && (
        <AnimatePresence mode="wait">
          <motion.span key={S.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
            className="absolute right-1 top-0 whitespace-nowrap rounded-full bg-black/20 px-3 py-1 text-[11px] font-bold text-cream backdrop-blur md:right-6 md:top-4">
            Now serving · {S.label}
          </motion.span>
        </AnimatePresence>
      )}
    </div>
  );
}
