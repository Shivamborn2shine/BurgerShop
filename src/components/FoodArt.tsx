import { useState } from 'react';
import type { Art, BowlFill } from '../data/menu';

/* Stylised brand illustrations — NOT photos of actual dishes. */

const PATTY: Record<string, string> = { veg: '#7A4A22', paneer: '#E9B865', chicken: '#B9692B', double: '#5A2D1C', cheese: '#7A4A22' };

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
          <path d="M30 112 C30 62 70 36 120 36 C170 36 210 62 210 112 Q210 120 202 120 H38 Q30 120 30 112Z" fill="#E6A552" />
          <path d="M31 100 Q120 122 209 100 L210 112 Q210 120 202 120 H38 Q30 120 30 112Z" fill="#C97A2C" opacity=".55" />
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
          <path d="M36 174 H204 Q211 174 211 181 V185 Q211 206 186 206 H54 Q29 206 29 185 V181 Q29 174 36 174Z" fill="#DB9447" />
          <path d="M30 190 Q120 200 210 190 Q208 206 186 206 H54 Q32 206 30 190Z" fill="#B8691F" opacity=".5" />
          <rect x="40" y="178" width="160" height="5" rx="2.5" fill="#fff" opacity=".18" />
        </g>
      );
  }
}

/** Kept for API compatibility. Art uses only solid fills: shared gradient IDs across many inline SVGs render black on iOS Safari/Brave. */
export function ArtDefs() {
  return null;
}

function Burger({ patty, spicy }: { patty: string; spicy?: boolean }) {
  const stack: [BurgerLayer, number][] = patty === 'cheese'
    ? [['bunBottom', 0], ['sauce', 0], ['patty', 0], ['cheese', 0], ['cheese', -7], ['tomato', -8], ['lettuce', -8], ['bunTop', -8]]
    : patty === 'double'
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

const MOMO_FILL: Record<string, [string, string]> = { steamed: ['#FBF3E4', '#E3D3B8'], gravy: ['#FBF3E4', '#E3D3B8'], butter: ['#F8EBC8', '#DCC48E'], fried: ['#EDB55E', '#C9862E'], peri: ['#EDB55E', '#C9862E'], kurkure: ['#DC9238', '#A7631C'], tandoori: ['#D46A3A', '#9D3C1C'] };
export function Dumpling({ x, y, s = 1, style }: { x: number; y: number; s?: number; style: string }) {
  const [f, st] = MOMO_FILL[style];
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-30 12 C-32 -10 -14 -26 0 -30 C14 -26 32 -10 30 12 Q0 22 -30 12Z" fill={f} stroke={st} strokeWidth="2" />
      {[-18, -9, 0, 9, 18].map((dx) => <path key={dx} d={`M${dx * 1.1} 8 Q${dx * 0.5} -12 0 -28`} stroke={st} strokeWidth="1.6" fill="none" opacity=".8" />)}
      <path d="M-4 -30 Q0 -38 5 -31" stroke={st} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <ellipse cx="-12" cy="-6" rx="5" ry="9" fill="#fff" opacity={style === 'steamed' || style === 'gravy' ? 0.5 : style === 'butter' ? 0.7 : 0.2} transform="rotate(25 -12 -6)" />
      {style === 'butter' && <path d="M-22 4 Q-8 -4 6 2 T26 0" stroke="#F6C445" strokeWidth="3.5" strokeLinecap="round" fill="none" opacity=".85" />}
      {style === 'peri' && [[-14, -2], [-4, -14], [8, -4], [16, 4], [-18, 8], [2, 6], [12, -16], [-8, 0]].map(([a, b], i) => <circle key={i} cx={a} cy={b} r="1.7" fill="#C92B1C" />)}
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
      {style === 'gravy' && <path d="M44 166 Q60 140 120 142 Q182 140 196 166 Q170 188 120 188 Q66 188 44 166Z" fill="#F4EAD2" stroke="#E6D6B2" strokeWidth="2" />}
      <g><ellipse cx="190" cy="150" rx="22" ry="10" fill="#7E1A12" /><ellipse cx="190" cy="148" rx="18" ry="7" fill="#D7381F" /><circle cx="184" cy="147" r="1.6" fill="#F7B26B" /><circle cx="194" cy="149" r="1.4" fill="#F7B26B" /></g>
      <Dumpling x={80} y={150} style={style} /><Dumpling x={126} y={156} s={1.08} style={style} /><Dumpling x={102} y={128} s={0.92} style={style} /><Dumpling x={146} y={128} s={0.88} style={style} />
      {(style === 'steamed' || style === 'butter' || style === 'gravy') && <g stroke="#B79F86" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity=".45"><path d="M92 88 q-8 -10 0 -20 q8 -10 0 -20" /><path d="M124 92 q-8 -10 0 -20 q8 -10 0 -20" /><path d="M156 96 q-8 -10 0 -20" /></g>}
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
          <rect x={x - 6} y={46 + (i % 4) * 10} width="12" height="110" rx="3" fill={style === 'honey' ? (i % 3 ? '#E9A23B' : '#D98A2B') : i % 3 ? '#F7C548' : '#F2B530'} stroke={style === 'honey' ? '#B76A1A' : '#D9951A'} strokeWidth="1.2" />
          {style === 'honey' && <><circle cx={x} cy={60 + (i % 4) * 10} r="1.4" fill="#fff" /><rect x={x - 3} y={74 + (i % 4) * 10} width="5" height="2" rx="1" fill="#C92B1C" /></>}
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

const SHAKE: Record<string, [string, string]> = { coffee: ['#A9744A', '#7B4E2C'], hazelnut: ['#9C6640', '#6B3F22'], vanillacoffee: ['#C9A37C', '#8B6A48'], vanilla: ['#F6E9C8', '#D9C59B'], banana: ['#F3E39A', '#D9C25A'], chocolate: ['#6B3A22', '#3E2014'], kitkat: ['#9A6A44', '#5A3218'], oreo: ['#D8D2CC', '#3A2E2A'], strawberry: ['#F4A3B4', '#D9637F'] };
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
      {flavour === 'kitkat' && <g><rect x="144" y="28" width="12" height="46" rx="2" fill="#B8803A" stroke="#7A4A1A" strokeWidth="1.5" transform="rotate(14 150 50)" /><rect x="158" y="34" width="12" height="40" rx="2" fill="#C98A3A" stroke="#7A4A1A" strokeWidth="1.5" transform="rotate(24 164 54)" /></g>}
      {flavour === 'banana' && <path d="M96 46 Q118 62 146 44 Q150 52 140 56 Q116 70 92 52Z" fill="#F6D34A" stroke="#C9A22A" strokeWidth="1.5" />}
      {flavour === 'chocolate' && <path d="M92 60 Q100 76 108 62 Q118 80 128 62 Q138 78 148 62" stroke="#3E2014" strokeWidth="4" fill="none" strokeLinecap="round" />}
      {(flavour === 'oreo' || flavour === 'kitkat') && [[96, 110], [130, 126], [110, 150], [142, 168], [100, 184], [124, 100], [146, 140]].map(([x, y], i) => <rect key={i} x={x} y={y} width="8" height="6" rx="1.5" fill={d} transform={`rotate(${i * 25} ${x} ${y})`} />)}
      {(flavour === 'coffee' || flavour === 'hazelnut' || flavour === 'vanillacoffee') && <path d="M78 104 Q120 116 162 104" stroke={d} strokeWidth="5" fill="none" opacity=".6" />}
      {flavour === 'strawberry' && <circle cx="120" cy="54" r="9" fill="#C21E3A" />}
      {flavour === 'hazelnut' && [[112, 50], [126, 46], [138, 54]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="5" ry="4" fill="#8B5A2B" />)}
      {flavour === 'vanilla' && <path d="M104 52 q16 -8 32 0" stroke="#3A2A1A" strokeWidth="2.5" strokeLinecap="round" fill="none" />}
      <path d="M70 84 H170 L158 204 Q157 210 150 210 H90 Q83 210 82 204 Z" fill="#fff" fillOpacity=".12" stroke="#fff" strokeOpacity=".7" strokeWidth="2" />
      <path d="M80 92 L90 196" stroke="#fff" strokeOpacity=".45" strokeWidth="6" strokeLinecap="round" />
    </g>
  );
}


/* ---------- bowls: noodles, rice, maggi, soup, chole, paneer, pasta, dahi ---------- */
const NOODLE_PATHS = Array.from({ length: 12 }, (_, k) => {
  const x = 52 + (k % 4) * 30 + (k % 3) * 4, y = 92 + Math.floor(k / 4) * 9;
  return `M${x} ${y} q8 -9 16 0 t16 0 t14 -1`;
});
const BOWL_BASE: Record<BowlFill, string> = {
  noodles: '#E9B865', chilligarlic: '#E0A050', friedrice: '#F3E1B0', maggi: '#F2C14E', cheesemaggi: '#F2C14E', soup: '#D9822B', noodlesoup: '#E3A04A',
  chole: '#9A4A1E', paneerrice: '#E0702A', manchurian: '#7A3418', chillipaneer: '#A8361C', pastawhite: '#F5E6C4', pastared: '#D8452A', dahi: '#FBF7EE',
};
function Bowl({ fill }: { fill: BowlFill }) {
  const liquid = fill === 'soup' || fill === 'noodlesoup' || fill === 'dahi';
  const withRice = fill === 'chole' || fill === 'paneerrice';
  const noodles = fill === 'noodles' || fill === 'chilligarlic' || fill === 'maggi' || fill === 'cheesemaggi' || fill === 'noodlesoup';
  return (
    <g>
      <ellipse cx="120" cy="204" rx="78" ry="8" fill="#000" opacity=".1" />
      <path d="M24 104 H216 Q212 176 150 198 H90 Q28 176 24 104Z" fill="#FFFCF6" stroke="#E6D8CA" strokeWidth="2" />
      <path d="M34 140 Q120 160 206 140" stroke="#B9232F" strokeWidth="7" fill="none" opacity=".9" />
      <ellipse cx="120" cy="104" rx="96" ry="18" fill="#F1E6D6" />
      {liquid ? (
        <ellipse cx="120" cy="106" rx="86" ry="14" fill={BOWL_BASE[fill]} />
      ) : (
        <path d={withRice ? 'M34 106 Q70 70 120 76 Q170 70 206 106 Q120 122 34 106Z' : 'M34 106 Q60 58 120 62 Q180 58 206 106 Q120 124 34 106Z'} fill={BOWL_BASE[fill]} />
      )}
      {withRice && <>
        <path d="M120 106 Q130 70 170 72 Q200 80 206 106 Q160 118 120 106Z" fill="#FBF8F0" />
        {[[140, 86], [156, 80], [172, 88], [186, 96], [150, 98], [166, 100]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="4" ry="1.8" fill="#E9E1CE" transform={`rotate(${i * 30} ${x} ${y})`} />)}
      </>}
      {fill === 'manchurian' && [[62, 92], [86, 84], [110, 90], [134, 84], [158, 92], [98, 100], [146, 100], [122, 76]].map(([x, y], i) => <g key={i}><circle cx={x} cy={y} r="10" fill="#9C4A22" /><circle cx={x - 3} cy={y - 3} r="3" fill="#C77A45" opacity=".7" /></g>)}
      {fill === 'manchurian' && [[74, 78], [146, 74], [118, 98]].map(([x, y], i) => <rect key={i} x={x} y={y} width="10" height="3" rx="1.5" fill="#5DAA3A" />)}
      {fill === 'chillipaneer' && [[60, 88], [84, 80], [108, 90], [132, 80], [156, 88], [96, 98], [144, 98]].map(([x, y], i) => <rect key={i} x={x} y={y} width="14" height="11" rx="2.5" fill="#FBE9C9" stroke="#D9853A" strokeWidth="1.5" transform={`rotate(${i * 22} ${x + 7} ${y + 5})`} />)}
      {fill === 'chillipaneer' && [[74, 96, '#5DAA3A'], [120, 78, '#5DAA3A'], [168, 94, '#E0702A'], [100, 80, '#E8D25A'], [150, 76, '#5DAA3A']].map(([x, y, c], i) => <rect key={i} x={x as number} y={y as number} width="12" height="6" rx="2" fill={c as string} transform={`rotate(${i * 35} ${x} ${y})`} />)}
      {fill === 'chole' && [[56, 96], [70, 88], [84, 96], [96, 86], [64, 100], [90, 100], [104, 96]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="5" fill="#D9A25C" stroke="#8A4A1A" strokeWidth="1" />)}
      {fill === 'paneerrice' && [[54, 94], [74, 86], [92, 96], [66, 100], [100, 86]].map(([x, y], i) => <rect key={i} x={x} y={y} width="11" height="9" rx="2" fill="#FFF6E2" stroke="#E7C98E" strokeWidth="1" transform={`rotate(${i * 18} ${x} ${y})`} />)}
      {noodles && NOODLE_PATHS.map((d, i) => <path key={i} d={fill === 'noodlesoup' ? d.replace(/M(\d+) (\d+)/, (_m, a, b) => `M${a} ${+b + 12}`) : d} stroke={fill === 'maggi' || fill === 'cheesemaggi' ? '#E0A92B' : '#C98A36'} strokeWidth="3.5" strokeLinecap="round" fill="none" />)}
      {(fill === 'noodles' || fill === 'chilligarlic' || fill === 'friedrice' || fill === 'soup' || fill === 'noodlesoup' || fill === 'maggi') &&
        [[66, 88, '#5DAA3A'], [96, 80, '#E0702A'], [130, 84, '#5DAA3A'], [158, 90, '#D8352A'], [180, 96, '#E0702A'], [112, 98, '#9B2C6D']].map(([x, y, c], i) => <rect key={i} x={x as number} y={(y as number) + (liquid ? 14 : 0)} width="9" height="4" rx="2" fill={c as string} transform={`rotate(${i * 40} ${x} ${y})`} />)}
      {fill === 'friedrice' && Array.from({ length: 22 }, (_, i) => <ellipse key={i} cx={52 + (i * 37) % 140} cy={76 + (i * 13) % 26} rx="4" ry="1.8" fill="#FFF8E6" transform={`rotate(${i * 25} ${52 + (i * 37) % 140} ${76 + (i * 13) % 26})`} />)}
      {fill === 'chilligarlic' && [[70, 80], [104, 74], [140, 78], [170, 86]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.4" fill="#C92B1C" />)}
      {fill === 'cheesemaggi' && <path d="M48 90 Q70 78 92 88 T136 84 T188 90 L184 98 Q170 106 162 96 Q148 108 136 96 Q118 110 108 96 Q92 106 80 96 Q64 106 52 98Z" fill="#FBE28A" />}
      {(fill === 'pastawhite' || fill === 'pastared') && Array.from({ length: 12 }, (_, i) => {
        const x = 52 + (i * 41) % 132, y = 74 + (i * 17) % 26;
        return <rect key={i} x={x} y={y} width="16" height="7" rx="2" fill={fill === 'pastawhite' ? '#F2C46E' : '#F0B85C'} stroke="#C98A36" strokeWidth="1" transform={`rotate(${(i * 47) % 180} ${x + 8} ${y + 3})`} />;
      })}
      {(fill === 'pastawhite' || fill === 'pastared') && [[80, 72], [128, 70], [160, 84], [100, 94]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.2" fill="#3E8A2A" />)}
      {fill === 'dahi' && <path d="M84 106 q18 -10 36 0 t36 0" stroke="#EDE3CF" strokeWidth="3" fill="none" />}
      {(noodles && fill !== 'noodlesoup') && <g><path d="M200 30 L132 96" stroke="#8B5520" strokeWidth="5" strokeLinecap="round" /><path d="M212 36 L140 100" stroke="#A86A2C" strokeWidth="5" strokeLinecap="round" /></g>}
      {liquid && fill !== 'dahi' && <g stroke="#B79F86" strokeWidth="2.6" fill="none" strokeLinecap="round" opacity=".5"><path d="M96 70 q-7 -10 0 -20 q7 -10 0 -20" /><path d="M140 66 q-7 -10 0 -20 q7 -10 0 -20" /></g>}
    </g>
  );
}

/* ---------- thali ---------- */
function Thali({ paneer }: { paneer?: boolean }) {
  return (
    <g>
      <ellipse cx="120" cy="190" rx="108" ry="12" fill="#000" opacity=".1" />
      <ellipse cx="120" cy="150" rx="110" ry="46" fill="#C9CDD1" />
      <ellipse cx="120" cy="146" rx="100" ry="40" fill="#E3E6E9" />
      <path d="M40 130 Q120 104 200 130" stroke="#fff" strokeWidth="3" fill="none" opacity=".7" />
      {[[62, 128, '#F2B530'], [100, 118, paneer ? '#E0702A' : '#C97A2C'], [140, 118, '#FBF7EE']].map(([x, y, c], i) => (
        <g key={i}><ellipse cx={x as number} cy={(y as number) + 6} rx="20" ry="9" fill="#AEB3B8" /><ellipse cx={x as number} cy={y as number} rx="20" ry="8" fill="#D4D8DC" /><ellipse cx={x as number} cy={y as number} rx="16" ry="6" fill={c as string} /></g>
      ))}
      {paneer && [[94, 116], [104, 119]].map(([x, y], i) => <rect key={i} x={x} y={y} width="6" height="5" rx="1" fill="#FFF6E2" />)}
      <path d="M150 160 Q160 140 182 142 Q200 146 196 164 Q176 172 150 160Z" fill="#FBF8F0" />
      <g><ellipse cx="80" cy="160" rx="28" ry="12" fill="#E2B572" /><ellipse cx="84" cy="154" rx="28" ry="12" fill="#EBC283" />{[[74, 152], [90, 156], [82, 150]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2" fill="#B8803A" />)}</g>
      <g>{[[190, 120, '#5DAA3A'], [180, 128, '#D8352A'], [196, 130, '#F4E3B8']].map(([x, y, c], i) => <ellipse key={i} cx={x as number} cy={y as number} rx="7" ry="4" fill={c as string} />)}</g>
    </g>
  );
}

/* ---------- paratha ---------- */
const PARATHA_SPECK: Record<string, string> = { aalu: '#E9B44C', pyaaz: '#9B2C6D', paneer: '#FFF8E6', lachha: '#B8803A' };
function Paratha({ style }: { style: string }) {
  return (
    <g>
      <ellipse cx="120" cy="196" rx="104" ry="10" fill="#000" opacity=".1" />
      <ellipse cx="110" cy="170" rx="96" ry="26" fill="#F4EDE2" stroke="#E2D4C2" strokeWidth="2" />
      {[0, 1, 2].map((k) => (
        <g key={k} transform={`translate(${k * 4} ${-k * 10})`}>
          <ellipse cx="104" cy="160" rx="72" ry="22" fill="#D79B4E" />
          <ellipse cx="104" cy="156" rx="72" ry="22" fill="#E8B566" />
        </g>
      ))}
      <g transform="translate(8 -20)">
        {style === 'lachha'
          ? [56, 42, 28, 14].map((r) => <ellipse key={r} cx="104" cy="156" rx={r} ry={r * 0.3} stroke="#C98A3A" strokeWidth="2" fill="none" />)
          : [[70, 150], [90, 160], [112, 148], [130, 162], [146, 152], [84, 146], [122, 158]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3" fill={i % 2 ? '#A8632A' : PARATHA_SPECK[style]} />)}
        <rect x="96" y="140" width="18" height="12" rx="3" fill="#FFE58A" stroke="#E9C24A" />
      </g>
      <g><ellipse cx="200" cy="168" rx="26" ry="10" fill="#E6D8CA" /><path d="M174 160 Q176 186 200 188 Q224 186 226 160Z" fill="#FFFCF6" stroke="#E6D8CA" strokeWidth="2" /><ellipse cx="200" cy="160" rx="24" ry="8" fill="#FBF7EE" /></g>
    </g>
  );
}

/* ---------- cups: chai, masala chai, coffee ---------- */
const CUP: Record<string, string> = { chai: '#C08A54', masala: '#B07444', coffee: '#6B3E26', black: '#2E1A10', chocolate: '#4E2A18' };
function Cup({ drink }: { drink: string }) {
  return (
    <g>
      <ellipse cx="120" cy="196" rx="92" ry="10" fill="#000" opacity=".1" />
      <ellipse cx="120" cy="184" rx="88" ry="18" fill="#FFFCF6" stroke="#E6D8CA" strokeWidth="2" />
      <ellipse cx="120" cy="180" rx="56" ry="10" fill="#F1E6D6" />
      <path d="M172 112 q34 0 34 26 t-34 26" stroke="#FFFCF6" strokeWidth="11" fill="none" />
      <path d="M172 112 q34 0 34 26 t-34 26" stroke="#E6D8CA" strokeWidth="2" fill="none" />
      <path d="M58 92 H182 L170 168 Q168 180 150 180 H90 Q72 180 70 168Z" fill="#FFFCF6" stroke="#E6D8CA" strokeWidth="2" />
      <path d="M62 116 H178" stroke="#B9232F" strokeWidth="6" />
      <ellipse cx="120" cy="92" rx="62" ry="12" fill={CUP[drink]} />
      {drink === 'coffee' && <ellipse cx="120" cy="92" rx="34" ry="6" fill="#C89B72" opacity=".8" />}
      {drink === 'chocolate' && [[104, 90], [120, 94], [134, 89]].map(([x, y], i) => <rect key={i} x={x} y={y - 3} width="9" height="6" rx="2" fill="#FFF6E8" />)}
      {drink === 'masala' && [[100, 90], [124, 94], [140, 89]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="3" ry="2" fill="#5E8A3A" />)}
      <g stroke="#B79F86" strokeWidth="3" fill="none" strokeLinecap="round" opacity=".55"><path d="M100 66 q-8 -11 0 -22 q8 -11 0 -22" /><path d="M126 60 q-8 -11 0 -22 q8 -11 0 -22" /><path d="M150 66 q-8 -11 0 -22" /></g>
    </g>
  );
}

/* ---------- specials: spring rolls, kababs, malai chaap ---------- */
function Plate({ children }: { children: React.ReactNode }) {
  return (
    <g>
      <ellipse cx="120" cy="196" rx="104" ry="10" fill="#000" opacity=".1" />
      <ellipse cx="120" cy="170" rx="104" ry="30" fill="#FFFCF6" stroke="#E6D8CA" strokeWidth="2" />
      <ellipse cx="120" cy="166" rx="84" ry="22" fill="#F4EDE2" />
      {children}
    </g>
  );
}
function Roll() {
  return (
    <Plate>
      {[[62, 128, -18], [104, 120, -8], [146, 126, 6]].map(([x, y, r], i) => (
        <g key={i} transform={`rotate(${r} ${x + 30} ${y + 14})`}>
          <rect x={x} y={y} width="62" height="26" rx="13" fill="#D9963E" />
          <rect x={x} y={y} width="62" height="12" rx="6" fill="#EDB765" />
          {[12, 28, 44].map((d) => <path key={d} d={`M${x + d} ${y + 3} l6 20`} stroke="#B8752A" strokeWidth="2" strokeLinecap="round" opacity=".7" />)}
          <ellipse cx={x + 62} cy={y + 13} rx="6" ry="12" fill="#C9832F" />
          <ellipse cx={x + 62} cy={y + 13} rx="3.5" ry="8" fill="#7DAA4A" />
        </g>
      ))}
      <g><ellipse cx="190" cy="172" rx="18" ry="7" fill="#B9232F" /><ellipse cx="190" cy="170" rx="14" ry="5" fill="#D8452A" /></g>
      {[[70, 176, '#5DAA3A'], [84, 180, '#E0702A']].map(([x, y, c], i) => <rect key={i} x={x as number} y={y as number} width="9" height="4" rx="2" fill={c as string} />)}
    </Plate>
  );
}
function Kabab() {
  return (
    <Plate>
      {[[60, 140], [100, 130], [140, 138], [82, 158], [124, 156]].map(([x, y], i) => (
        <g key={i}>
          <ellipse cx={x + 18} cy={y + 8} rx="22" ry="12" fill="#7A3E1C" />
          <ellipse cx={x + 18} cy={y + 5} rx="22" ry="12" fill="#A4582A" />
          {[[-8, 2], [4, -2], [12, 6]].map(([dx, dy], k) => <circle key={k} cx={x + 18 + dx} cy={y + 5 + dy} r="1.8" fill="#5DAA3A" />)}
          <path d={`M${x + 4} ${y + 2} q14 -8 28 0`} stroke="#C98552" strokeWidth="2.5" fill="none" strokeLinecap="round" opacity=".7" />
        </g>
      ))}
      <path d="M176 150 q10 -18 22 -6 q-4 16 -22 6Z" fill="#E8D25A" />
      {[[52, 172], [190, 168], [170, 182]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="9" ry="3" fill="#9B2C6D" opacity=".85" />)}
    </Plate>
  );
}
function Chaap() {
  return (
    <Plate>
      <path d="M40 150 Q120 118 200 150 Q196 176 120 182 Q44 176 40 150Z" fill="#F6E7C8" />
      {[[56, 132], [92, 124], [128, 124], [164, 130]].map(([x, y], i) => (
        <g key={i} transform={`rotate(${-12 + i * 8} ${x + 14} ${y + 16})`}>
          <rect x={x} y={y} width="30" height="34" rx="8" fill="#E2B06A" />
          {[8, 16, 24].map((d) => <path key={d} d={`M${x + 3} ${y + d} h24`} stroke="#B97A34" strokeWidth="2.2" strokeLinecap="round" />)}
          <path d={`M${x + 15} ${y - 6} v8`} stroke="#8B5520" strokeWidth="4" strokeLinecap="round" />
        </g>
      ))}
      <path d="M60 150 q30 10 60 4 t60 -2" stroke="#FFFBF2" strokeWidth="6" fill="none" strokeLinecap="round" />
      {[[82, 156], [120, 150], [156, 158], [104, 164]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.4" fill="#3E8A2A" />)}
      {[[70, 146, '#9B2C6D'], [176, 152, '#9B2C6D']].map(([x, y, c], i) => <ellipse key={i} cx={x as number} cy={y as number} rx="8" ry="3" fill={c as string} />)}
    </Plate>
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
      {art.kind === 'roll' && <Roll />}
      {art.kind === 'kabab' && <Kabab />}
      {art.kind === 'chaap' && <Chaap />}
      {art.kind === 'shake' && <Shake flavour={art.flavour} />}
      {art.kind === 'bowl' && <Bowl fill={art.fill} />}
      {art.kind === 'thali' && <Thali paneer={art.paneer} />}
      {art.kind === 'paratha' && <Paratha style={art.style} />}
      {art.kind === 'cup' && <Cup drink={art.drink} />}
    </svg>
  );
}

export const ART_BG: Record<string, string> = {
  momos: 'from-[#F6EEDF] to-[#EAD9BE]', chinese: 'from-[#FBE6D3] to-[#F2C9A4]', pasta: 'from-[#FFF0C9] to-[#F9D98A]', burgers: 'from-[#FDE3CF] to-[#F8C9A8]',
  wraps: 'from-[#F7EBD6] to-[#EDD3A9]', sandwiches: 'from-[#FFF3D6] to-[#F6DDA0]', specials: 'from-[#F9E1E6] to-[#F1C3CD]', fries: 'from-[#FFF0C9] to-[#F9D98A]',
  bowls: 'from-[#EEF2DE] to-[#D9E4BC]', breakfast: 'from-[#FBEBD2] to-[#F2D3A6]', soup: 'from-[#FCE4CF] to-[#F4C59B]',
};

/**
 * A dish's picture: the illustration-pack WebP when the dish has one, otherwise the drawn SVG.
 * Falls back to the SVG if the image fails to load.
 */
export function DishArt({ dish, className = '', title, eager }: { dish: { art: Art; image?: string; name: { en: string } }; className?: string; title?: string; eager?: boolean }) {
  const [broken, setBroken] = useState(false);
  if (!dish.image || broken) return <FoodArt art={dish.art} className={className} title={title} />;
  return (
    <img src={dish.image} alt={title ?? dish.name.en} width={640} height={480} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false}
      onError={() => setBroken(true)} className={`object-contain ${className}`} />
  );
}
