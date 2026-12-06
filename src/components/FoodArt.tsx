import type { Art } from '../data/menu';

/* Stylised brand illustrations — NOT photos of actual dishes. */

const PATTY: Record<string, string> = { veg: '#7A4A22', paneer: '#E9B865', chicken: '#B9692B', double: '#5A2D1C' };

export const BURGER_LAYERS = ['bunBottom', 'sauce', 'patty', 'cheese', 'tomato', 'lettuce', 'bunTop'] as const;
export type BurgerLayer = (typeof BURGER_LAYERS)[number];

function lettucePath() {
  let d = 'M24 124';
  for (let x = 24; x < 216; x += 16) d += ` Q${x + 8} ${x % 32 === 24 ? 110 : 120} ${x + 16} 118`;
  return d + ' L210 132 Q120 138 30 132 Z';
}
const LETTUCE = lettucePath();

export function BurgerLayerG({ layer, patty = 'veg', spicy }: { layer: BurgerLayer; patty?: string; spicy?: boolean }) {
  switch (layer) {
    case 'bunTop':
      return (
        <g>
          <path d="M30 112 C30 62 70 36 120 36 C170 36 210 62 210 112 Q210 120 202 120 H38 Q30 120 30 112Z" fill="url(#hh-bun)" />
          <path d="M60 70 C76 52 98 46 116 46" stroke="#fff" strokeOpacity=".35" strokeWidth="8" strokeLinecap="round" fill="none" />
          {[[80, 66, -20], [104, 56, 10], [132, 58, -10], [156, 68, 25], [118, 80, 0], [90, 88, 30], [146, 88, -25], [170, 92, 10], [66, 94, -10]].map(([x, y, r], i) => (
            <ellipse key={i} cx={x} cy={y} rx="5" ry="2.6" fill="#FFF1D2" transform={`rotate(${r} ${x} ${y})`} />
          ))}
        </g>
      );
    case 'lettuce':
      return <path d={LETTUCE} fill="#5DAA3A" stroke="#3E8A2A" strokeWidth="2" strokeLinejoin="round" />;
    case 'tomato':
      return (
        <g>
          <rect x="36" y="128" width="168" height="11" rx="5.5" fill="#D8352A" />
          <rect x="48" y="130" width="40" height="4" rx="2" fill="#F26B57" opacity=".7" />
          <rect x="130" y="130" width="50" height="4" rx="2" fill="#F26B57" opacity=".7" />
        </g>
      );
    case 'cheese':
      return <path d="M30 138 H210 L202 147 L192 160 L182 147 H152 L142 164 L132 147 H76 L64 160 L54 147 Z" fill="#F6B92B" stroke="#E29A12" strokeWidth="1.5" strokeLinejoin="round" />;
    case 'patty':
      return (
        <g>
          <rect x="32" y="144" width="176" height="27" rx="13.5" fill={PATTY[patty] ?? PATTY.veg} />
          <rect x="40" y="147" width="160" height="6" rx="3" fill="#fff" opacity=".12" />
          {[50, 72, 96, 118, 140, 164, 186].map((x, i) => <circle key={x} cx={x} cy={160 + (i % 2) * 4} r="2" fill="#000" opacity=".18" />)}
          {spicy && [60, 104, 150, 190].map((x) => <circle key={x} cx={x} cy={152} r="2.2" fill="#E5351F" />)}
        </g>
      );
    case 'sauce':
      return <path d="M40 168 Q60 178 80 170 T120 171 T160 170 T200 168 V174 H40Z" fill="#F4E3B8" />;
    case 'bunBottom':
      return (
        <g>
          <path d="M36 174 H204 Q211 174 211 181 V185 Q211 206 186 206 H54 Q29 206 29 185 V181 Q29 174 36 174Z" fill="url(#hh-bunb)" />
          <rect x="40" y="178" width="160" height="5" rx="2.5" fill="#fff" opacity=".18" />
        </g>
      );
  }
}

export function ArtDefs() {
  return (
    <defs>
      <linearGradient id="hh-bun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F0B25C" /><stop offset="1" stopColor="#C97A2C" /></linearGradient>
      <linearGradient id="hh-bunb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#E39F4E" /><stop offset="1" stopColor="#B8691F" /></linearGradient>
      <linearGradient id="hh-glass" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset=".5" stopColor="#fff" stopOpacity=".1" /><stop offset="1" stopColor="#fff" stopOpacity=".4" /></linearGradient>
    </defs>
  );
}

function Burger({ patty, spicy }: { patty: string; spicy?: boolean }) {
  const stack: [BurgerLayer, number][] = patty === 'double'
    ? [['bunBottom', 0], ['sauce', 0], ['patty', 0], ['cheese', 0], ['patty', -24], ['cheese', -24], ['tomato', -24], ['lettuce', -24], ['bunTop', -24]]
    : BURGER_LAYERS.map((l) => [l, 0]);
  return (
    <g>
      <ellipse cx="120" cy="212" rx="96" ry="7" fill="#000" opacity=".1" />
      <g transform={patty === 'double' ? 'translate(0 10)' : undefined}>
        {stack.map(([l, dy], i) => <g key={i} transform={`translate(0 ${dy})`}><BurgerLayerG layer={l} patty={patty} spicy={spicy} /></g>)}
      </g>
    </g>
  );
}

const MOMO_FILL: Record<string, [string, string]> = { steamed: ['#FBF3E4', '#E3D3B8'], fried: ['#EDB55E', '#C9862E'], kurkure: ['#DC9238', '#A7631C'], tandoori: ['#D46A3A', '#9D3C1C'] };
export function Dumpling({ x, y, s = 1, style }: { x: number; y: number; s?: number; style: string }) {
  const [f, st] = MOMO_FILL[style];
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-30 12 C-32 -10 -14 -26 0 -30 C14 -26 32 -10 30 12 Q0 22 -30 12Z" fill={f} stroke={st} strokeWidth="2" />
      {[-18, -9, 0, 9, 18].map((dx) => <path key={dx} d={`M${dx * 1.1} 8 Q${dx * 0.5} -12 0 -28`} stroke={st} strokeWidth="1.6" fill="none" opacity=".8" />)}
      <path d="M-4 -30 Q0 -38 5 -31" stroke={st} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <ellipse cx="-12" cy="-6" rx="5" ry="9" fill="#fff" opacity={style === 'steamed' ? 0.5 : 0.2} transform="rotate(25 -12 -6)" />
      {style === 'kurkure' && [[-14, 0], [-4, -12], [8, -2], [16, 6], [-20, 8], [2, 8], [12, -14]].map(([a, b], i) => <rect key={i} x={a} y={b} width="4" height="3" rx="1" fill="#F7D28C" transform={`rotate(${i * 30} ${a} ${b})`} />)}
      {style === 'tandoori' && [[-12, -4], [6, -10], [14, 4], [-4, 6]].map(([a, b], i) => <path key={i} d={`M${a} ${b} l8 -3`} stroke="#4A1A0C" strokeWidth="2.5" strokeLinecap="round" opacity=".7" />)}
    </g>
  );
}
function Momo({ style }: { style: string }) {
  return (
    <g>
      <ellipse cx="120" cy="170" rx="104" ry="34" fill="#F4EDE2" stroke="#E2D4C2" strokeWidth="2" />
      <ellipse cx="120" cy="166" rx="88" ry="24" fill="#FFFDF8" />
      <g><ellipse cx="190" cy="150" rx="22" ry="10" fill="#7E1A12" /><ellipse cx="190" cy="148" rx="18" ry="7" fill="#D7381F" /><circle cx="184" cy="147" r="1.6" fill="#F7B26B" /><circle cx="194" cy="149" r="1.4" fill="#F7B26B" /></g>
      <Dumpling x={80} y={150} style={style} /><Dumpling x={126} y={156} s={1.08} style={style} /><Dumpling x={102} y={128} s={0.92} style={style} /><Dumpling x={146} y={128} s={0.88} style={style} />
      {style === 'steamed' && <g stroke="#B79F86" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity=".45"><path d="M92 88 q-8 -10 0 -20 q8 -10 0 -20" /><path d="M124 92 q-8 -10 0 -20 q8 -10 0 -20" /><path d="M156 96 q-8 -10 0 -20" /></g>}
    </g>
  );
}

function Fries({ style }: { style: string }) {
  const sticks = [[70, -12], [84, -6], [96, -2], [108, 3], [120, -4], [132, 5], [144, 0], [156, 8], [168, 2], [90, 8], [150, -10], [114, 10]];
  return (
    <g>
      <ellipse cx="120" cy="212" rx="70" ry="7" fill="#000" opacity=".1" />
      {sticks.map(([x, r], i) => (
        <g key={i} transform={`rotate(${r} ${x} 120)`}>
          <rect x={x - 6} y={46 + (i % 4) * 10} width="12" height="110" rx="3" fill={i % 3 ? '#F7C548' : '#F2B530'} stroke="#D9951A" strokeWidth="1.2" />
          {style === 'peri' && <><circle cx={x - 1} cy={62 + (i % 4) * 10} r="1.8" fill="#C92B1C" /><circle cx={x + 2} cy={76 + (i % 4) * 10} r="1.5" fill="#C92B1C" /></>}
        </g>
      ))}
      {style === 'cheesy' && <path d="M64 108 Q80 96 96 106 T128 104 T162 106 T180 104 L178 118 Q170 132 164 118 Q150 128 142 116 Q128 138 118 118 Q104 128 96 116 Q82 132 74 116 Z" fill="#F9C736" stroke="#E5A417" strokeWidth="1.5" />}
      <path d="M58 112 H182 L168 208 H72 Z" fill="#B9232F" />
      <path d="M58 112 H182 L180 126 H60 Z" fill="#8C1721" />
      <path d="M100 150 h40 M108 150 v30 M132 150 v30 M108 165 h24" stroke="#FFF6E8" strokeWidth="5" strokeLinecap="round" />
    </g>
  );
}

function Wrap() {
  return (
    <g transform="rotate(-18 120 120)">
      <ellipse cx="120" cy="196" rx="86" ry="7" fill="#000" opacity=".1" />
      <rect x="34" y="92" width="170" height="72" rx="36" fill="#EBC98E" stroke="#C99A55" strokeWidth="2" />
      {[60, 92, 124, 156].map((x) => <path key={x} d={`M${x} 98 q6 30 0 60`} stroke="#C99A55" strokeWidth="1.5" fill="none" opacity=".5" />)}
      <ellipse cx="190" cy="128" rx="20" ry="36" fill="#F3DAA8" stroke="#C99A55" strokeWidth="2" />
      <circle cx="186" cy="118" r="9" fill="#5DAA3A" /><circle cx="196" cy="136" r="8" fill="#E9B865" /><circle cx="184" cy="140" r="6" fill="#D8352A" /><circle cx="196" cy="114" r="5" fill="#9B2C6D" />
      <path d="M34 108 Q34 92 50 92 H112 L100 164 H50 Q34 164 34 148Z" fill="#FFFCF6" stroke="#E6D8CA" strokeWidth="2" />
      <path d="M40 112 H104 M38 130 H101 M40 148 H100" stroke="#B9232F" strokeWidth="5" />
    </g>
  );
}

export function Sandwich() {
  return (
    <g>
      <ellipse cx="120" cy="200" rx="92" ry="8" fill="#000" opacity=".1" />
      <path d="M30 180 L120 70 L210 180 Z" fill="#E0A65A" stroke="#B87A35" strokeWidth="3" strokeLinejoin="round" />
      <path d="M30 180 L210 180 L206 192 H34 Z" fill="#5DAA3A" />
      <path d="M36 188 H204" stroke="#F6B92B" strokeWidth="6" />
      <path d="M34 194 H206 L200 204 H40Z" fill="#E7B06A" stroke="#B87A35" strokeWidth="2" />
      {[0, 1, 2, 3].map((i) => <path key={i} d={`M${70 + i * 26} 160 L${94 + i * 20} 118`} stroke="#8B5520" strokeWidth="5" strokeLinecap="round" opacity=".55" />)}
    </g>
  );
}

const SHAKE: Record<string, [string, string]> = { coffee: ['#A9744A', '#7B4E2C'], oreo: ['#D8D2CC', '#3A2E2A'], strawberry: ['#F4A3B4', '#D9637F'] };
function Shake({ flavour }: { flavour: string }) {
  const [c, d] = SHAKE[flavour];
  return (
    <g>
      <ellipse cx="120" cy="212" rx="56" ry="6" fill="#000" opacity=".1" />
      <path d="M140 30 L150 12" stroke="#B9232F" strokeWidth="9" strokeLinecap="round" />
      <path d="M128 76 L142 22" stroke="#B9232F" strokeWidth="9" strokeLinecap="round" />
      <path d="M128 76 L142 22" stroke="#fff" strokeWidth="9" strokeDasharray="6 8" strokeLinecap="round" />
      <path d="M72 82 Q76 52 104 58 Q112 40 132 48 Q156 42 162 64 Q178 70 168 84Z" fill="#FFFDF8" stroke="#EADFCF" strokeWidth="2" />
      <path d="M70 84 H170 L158 204 Q157 210 150 210 H90 Q83 210 82 204 Z" fill={c} />
      {flavour === 'oreo' && [[96, 110], [130, 126], [110, 150], [142, 168], [100, 184], [124, 100], [146, 140]].map(([x, y], i) => <rect key={i} x={x} y={y} width="8" height="6" rx="1.5" fill={d} transform={`rotate(${i * 25} ${x} ${y})`} />)}
      {flavour === 'coffee' && <path d="M78 104 Q120 116 162 104" stroke={d} strokeWidth="5" fill="none" opacity=".6" />}
      {flavour === 'strawberry' && <circle cx="120" cy="54" r="9" fill="#C21E3A" />}
      <path d="M70 84 H170 L158 204 Q157 210 150 210 H90 Q83 210 82 204 Z" fill="url(#hh-glass)" stroke="#fff" strokeOpacity=".7" strokeWidth="2" />
    </g>
  );
}

export function FoodArt({ art, className, title }: { art: Art; className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 240 220" className={className} role="img" aria-label={title ?? 'Illustration'}>
      <ArtDefs />
      {art.kind === 'burger' && <Burger patty={art.patty} spicy={art.spicy} />}
      {art.kind === 'momo' && <Momo style={art.style} />}
      {art.kind === 'fries' && <Fries style={art.style} />}
      {art.kind === 'wrap' && <Wrap />}
      {art.kind === 'sandwich' && <Sandwich />}
      {art.kind === 'shake' && <Shake flavour={art.flavour} />}
    </svg>
  );
}

export const ART_BG: Record<string, string> = {
  burgers: 'from-[#FDE3CF] to-[#F8C9A8]', momos: 'from-[#F6EEDF] to-[#EAD9BE]', sides: 'from-[#FFF0C9] to-[#F9D98A]', wraps: 'from-[#E8F1DA] to-[#CFE2B4]', shakes: 'from-[#F9E1E6] to-[#F1C3CD]',
};
