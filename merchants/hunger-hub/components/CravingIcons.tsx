/* Hand-built vector icons for the Craving flow. Flat, warm, readable at 40–64px. */
type P = { className?: string };
const S = ({ children, className = 'h-14 w-14' }: { children: React.ReactNode; className?: string }) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden>{children}</svg>
);

export const Chili = ({ className }: P) => (
  <S className={className}>
    <path d="M14 50 C8 38 18 20 38 15 C45 13 50 17 47 22 C41 33 33 46 14 50Z" fill="#D8352A" />
    <path d="M20 42 C18 34 25 24 36 20" stroke="#fff" strokeOpacity=".45" strokeWidth="3.5" strokeLinecap="round" fill="none" />
    <path d="M44 18 C46 12 50 9 56 10" stroke="#3E8A2A" strokeWidth="4.5" strokeLinecap="round" fill="none" />
    <path d="M40 16 Q46 12 49 18 Q44 20 40 16Z" fill="#5DAA3A" />
  </S>
);
export const Leaf = ({ className }: P) => (
  <S className={className}>
    <path d="M10 54 C10 28 28 10 54 10 C54 36 36 54 10 54Z" fill="#5DAA3A" />
    <path d="M14 50 C26 38 36 28 48 16" stroke="#E8F5DC" strokeWidth="2.5" strokeLinecap="round" fill="none" />
    <path d="M26 38 l-4 -10 M34 30 l-2 -10 M30 34 l10 2 M38 26 l9 2" stroke="#E8F5DC" strokeWidth="2" strokeLinecap="round" />
  </S>
);
export const Cheese = ({ className }: P) => (
  <S className={className}>
    <path d="M8 44 L56 30 L56 50 L8 56Z" fill="#E8A417" />
    <path d="M8 44 L40 12 L56 30Z" fill="#F9C736" />
    <circle cx="22" cy="48" r="3.5" fill="#C98710" /><circle cx="38" cy="44" r="2.5" fill="#C98710" /><circle cx="48" cy="46" r="3" fill="#C98710" />
    <circle cx="36" cy="26" r="3" fill="#E8A417" /><circle cx="44" cy="30" r="2" fill="#E8A417" />
  </S>
);
export const Drip = ({ className }: P) => (
  <S className={className}>
    <path d="M32 6 C32 6 12 30 12 41 a20 20 0 0 0 40 0 C52 30 32 6 32 6Z" fill="#C8402A" />
    <path d="M22 40 a10 10 0 0 0 8 10" stroke="#fff" strokeOpacity=".5" strokeWidth="4" strokeLinecap="round" fill="none" />
  </S>
);
export const Crunch = ({ className }: P) => (
  <S className={className}>
    <path d="M32 6 L37 22 L54 16 L43 30 L58 40 L40 40 L42 58 L31 44 L18 56 L22 39 L6 36 L21 28 L12 13 L28 21Z" fill="#F2B530" stroke="#D9951A" strokeWidth="2" strokeLinejoin="round" />
    <path d="M27 28 L33 27 L36 33 L30 37Z" fill="#FFE29A" />
  </S>
);
export const Steam = ({ className }: P) => (
  <S className={className}>
    <path d="M10 46 C10 34 20 26 32 24 C44 26 54 34 54 46 Q32 54 10 46Z" fill="#FBF3E4" stroke="#D8C6A8" strokeWidth="2" />
    {[-14, -7, 0, 7, 14].map((d) => <path key={d} d={`M${32 + d} 46 Q${32 + d * 0.5} 34 32 25`} stroke="#D8C6A8" strokeWidth="1.6" fill="none" />)}
    <path d="M22 18 q-4 -5 0 -10 M32 16 q-4 -5 0 -10 M42 18 q-4 -5 0 -10" stroke="#B79F86" strokeWidth="2.5" strokeLinecap="round" fill="none" />
  </S>
);
export const Feather = ({ className }: P) => (
  <S className={className}>
    <path d="M50 8 C30 10 14 26 14 46 L18 50 C38 50 54 34 56 14Z" fill="#9BC7E8" />
    <path d="M52 12 L10 54" stroke="#4C86B4" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M40 24 l-12 2 M34 32 l-12 1 M44 18 l-8 1" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
  </S>
);
export const Flame = ({ className }: P) => (
  <S className={className}>
    <path d="M32 4 C36 16 50 22 50 40 a18 18 0 0 1 -36 0 C14 30 20 26 22 18 C26 24 28 26 30 26 C30 18 30 12 32 4Z" fill="#E5512A" />
    <path d="M32 26 C34 34 42 36 42 44 a10 10 0 0 1 -20 0 C22 38 28 36 32 26Z" fill="#F6B92B" />
  </S>
);
export const VegMark = ({ className }: P) => (
  <S className={className}><rect x="10" y="10" width="44" height="44" rx="6" fill="#fff" stroke="#2F7D4B" strokeWidth="5" /><circle cx="32" cy="32" r="11" fill="#2F7D4B" /></S>
);
export const NonVegMark = ({ className }: P) => (
  <S className={className}><rect x="10" y="10" width="44" height="44" rx="6" fill="#fff" stroke="#8B3A1A" strokeWidth="5" /><path d="M32 20 L44 42 H20Z" fill="#8B3A1A" /></S>
);
export const Plate = ({ className }: P) => (
  <S className={className}>
    <circle cx="32" cy="34" r="20" fill="#fff" stroke="#E6D8CA" strokeWidth="3" /><circle cx="32" cy="34" r="12" fill="#FFF6E8" />
    <path d="M6 14 v14 a4 4 0 0 0 8 0 V14 M10 14 v40" stroke="#66534A" strokeWidth="2.5" strokeLinecap="round" fill="none" />
    <path d="M56 14 c-6 4 -6 16 0 18 v22" stroke="#66534A" strokeWidth="2.5" strokeLinecap="round" fill="none" />
  </S>
);
export const Halves = ({ className }: P) => (
  <S className={className}>
    <path d="M32 10 a22 22 0 0 0 0 44Z" fill="#F2B530" /><path d="M32 10 a22 22 0 0 1 0 44Z" fill="#FBF3E4" stroke="#D8C6A8" strokeWidth="2" />
    <path d="M18 24 l4 4 M14 34 l5 1 M20 42 l3 -3" stroke="#D9951A" strokeWidth="2.5" strokeLinecap="round" />
  </S>
);
export const Coins = ({ n, className }: P & { n: number }) => (
  <S className={className}>
    <g transform="translate(32 38) scale(1.45) translate(-32 -40)">
    {Array.from({ length: n }, (_, k) => (
      <g key={k} transform={`translate(${(k - (n - 1) / 2) * 12} ${-k * 4})`}>
        <ellipse cx="32" cy="44" rx="16" ry="6" fill="#C98710" /><rect x="16" y="34" width="32" height="10" fill="#C98710" />
        <ellipse cx="32" cy="34" rx="16" ry="6" fill="#F6B92B" stroke="#E8A417" strokeWidth="1.5" />
        <text x="32" y="37.5" textAnchor="middle" fontSize="9" fontWeight="800" fill="#8C5A06">₹</text>
      </g>
    ))}
    </g>
  </S>
);
export const Infinity_ = ({ className }: P) => (
  <S className={className}>
    <path d="M8 32 c0 -11 13 -14 24 0 s24 11 24 0 -13 -14 -24 0 -24 11 -24 0Z" fill="none" stroke="#B9232F" strokeWidth="7" strokeLinecap="round" />
  </S>
);
export const CupIcon = ({ className }: P) => (
  <S className={className}>
    <path d="M14 22 H46 L43 50 Q42 56 36 56 H24 Q18 56 17 50Z" fill="#FFFCF6" stroke="#E6D8CA" strokeWidth="2" />
    <path d="M15 30 H45" stroke="#B9232F" strokeWidth="4" />
    <ellipse cx="30" cy="22" rx="16" ry="4" fill="#B07444" />
    <path d="M46 28 q10 0 10 8 t-10 8" stroke="#E6D8CA" strokeWidth="4" fill="none" />
    <path d="M24 14 q-3 -4 0 -8 M32 12 q-3 -4 0 -8" stroke="#B79F86" strokeWidth="2.5" strokeLinecap="round" fill="none" />
  </S>
);
