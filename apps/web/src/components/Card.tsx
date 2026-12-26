import { memo } from 'react';
import { rankLabel, rankOf, suitOf, type Card, type Suit } from '@tarneeba/engine';
import { SUIT_PATHS, useSuitColour } from './Suit';

/** Card artwork is drawn on a 100 × 142 sheet. */
export const CARD_RATIO = 1.42;

const L = 34;
const C = 50;
const R = 66;
/** Pip positions; anything below the middle is printed upside down. */
const PIPS: Record<number, [number, number][]> = {
  2: [[C, 32], [C, 110]],
  3: [[C, 32], [C, 71], [C, 110]],
  4: [[L, 32], [R, 32], [L, 110], [R, 110]],
  5: [[L, 32], [R, 32], [C, 71], [L, 110], [R, 110]],
  6: [[L, 32], [R, 32], [L, 71], [R, 71], [L, 110], [R, 110]],
  7: [[L, 32], [R, 32], [C, 51], [L, 71], [R, 71], [L, 110], [R, 110]],
  8: [[L, 32], [R, 32], [C, 51], [L, 71], [R, 71], [C, 91], [L, 110], [R, 110]],
  9: [[L, 30], [R, 30], [L, 57], [R, 57], [C, 71], [L, 85], [R, 85], [L, 112], [R, 112]],
  10: [[L, 30], [R, 30], [C, 43], [L, 57], [R, 57], [L, 85], [R, 85], [C, 99], [L, 112], [R, 112]],
};

const Pip = ({ suit, x, y, size, fill, flip }: { suit: Suit; x: number; y: number; size: number; fill: string; flip?: boolean }) => (
  <path d={SUIT_PATHS[suit]} fill={fill} transform={`translate(${x} ${y}) ${flip ? 'rotate(180)' : ''} scale(${size / 100}) translate(-50 -50)`} />
);

/** Eight-pointed star, the khatam of Cairo's woodwork, used across the deck and the table. */
export const star = (cx: number, cy: number, r: number, inner = 0.76) =>
  Array.from({ length: 16 }, (_, i) => {
    const a = (Math.PI / 8) * i - Math.PI / 2;
    const d = i % 2 ? r * inner : r;
    return `${i ? 'L' : 'M'}${(cx + Math.cos(a) * d).toFixed(2)} ${(cy + Math.sin(a) * d).toFixed(2)}`;
  }).join('') + 'Z';

export const CardFace = memo(function CardFace({ card }: { card: Card }) {
  const suit = suitOf(card);
  const rank = rankOf(card);
  const ink = useSuitColour(suit);
  const label = rankLabel(card);
  const corner = (
    <g>
      <text x="13.5" y="25" textAnchor="middle" fontFamily="Alexandria, sans-serif" fontWeight="600" fontSize={label === '10' ? 21 : 25} letterSpacing={label === '10' ? -2.4 : 0} fill={ink}>
        {label}
      </text>
      <Pip suit={suit} x={13.5} y={38} size={17} fill={ink} />
    </g>
  );
  return (
    <svg viewBox="0 0 100 142" className="block h-full w-full" aria-hidden>
      <rect x=".5" y=".5" width="99" height="141" rx="8" fill="#fbf7ec" stroke="#cfc4a8" />
      {corner}
      <g transform="rotate(180 50 71)">{corner}</g>
      {rank <= 10 && PIPS[rank].map(([x, y]) => <Pip key={`${x},${y}`} suit={suit} x={x} y={y} size={20} fill={ink} flip={y > 71} />)}
      {rank === 14 && (
        <g>
          <path d={star(50, 71, 34)} fill="none" stroke="#c79a3c" strokeWidth="1.4" />
          <path d={star(50, 71, 29)} fill="none" stroke="#c79a3c" strokeWidth=".6" />
          <Pip suit={suit} x={50} y={71} size={36} fill={ink} />
        </g>
      )}
      {rank > 10 && rank < 14 && <Court rank={rank} suit={suit} ink={ink} />}
    </svg>
  );
});

function Court({ rank, suit, ink }: { rank: number; suit: Suit; ink: string }) {
  const id = `court-${rank}-${suit}`;
  const red = suit >= 2;
  const robe = red ? '#a51f2c' : '#17493a';
  const trim = red ? '#17493a' : '#a51f2c';
  const half = (
    <g clipPath={`url(#${id})`}>
      {rank === 13 ? <King robe={robe} trim={trim} /> : rank === 12 ? <Queen robe={robe} trim={trim} /> : <Jack robe={robe} trim={trim} />}
      <Pip suit={suit} x={33.5} y={24.5} size={13} fill={ink} />
    </g>
  );
  return (
    <g>
      <clipPath id={id}><rect x="24" y="13" width="52" height="58" /></clipPath>
      <rect x="24" y="13" width="52" height="116" fill="#f3e6c4" />
      {half}
      <g transform="rotate(180 50 71)">{half}</g>
      <path d="M24 71h52" stroke="#c79a3c" strokeWidth="1.6" />
      <path d={star(50, 71, 6)} fill="#c79a3c" stroke="#f3e6c4" strokeWidth="1.2" />
      <rect x="24" y="13" width="52" height="116" fill="none" stroke="#c79a3c" strokeWidth="1.4" />
    </g>
  );
}

const SKIN = '#d9a273';
const INK = '#2a1c14';
const GOLD = '#d8a93f';

function Face({ y = 40, brow = true }: { y?: number; brow?: boolean }) {
  return (
    <g>
      <path d={`M46 ${y + 8}h8v9h-8z`} fill="#c48d60" />
      <path d={`M41.5 ${y - 5}c0-7 17-7 17 0v5c0 7-4 12-8.500 12s-8.500-5-8.500-12Z`} fill={SKIN} />
      {brow && <path d={`M43.500 ${y - 2.600}q2.600-1.800 5 0M51.500 ${y - 2.600}q2.500-1.800 5 0`} stroke={INK} strokeWidth="1.100" fill="none" />}
      <path d={`M44 ${y}q2-1.700 4.200 0-2.200 1.500-4.200 0ZM52 ${y}q2-1.700 4.200 0-2.200 1.500-4.200 0Z`} fill={INK} />
      <path d={`M50 ${y}l-1.200 4.200h2.200`} stroke="#a8713f" strokeWidth=".8" fill="none" />
    </g>
  );
}

function King({ robe, trim }: { robe: string; trim: string }) {
  return (
    <g>
      <path d="M24 72V64q3-9 17-11h18q14 2 17 11v8Z" fill={robe} />
      <path d="M41 53 50 72 59 53l5 2-9 17H45L36 55Z" fill={GOLD} />
      <path d="M30 60l5 5-5 5M70 60l-5 5 5 5" stroke={GOLD} strokeWidth="1.300" fill="none" />
      <Face y={41} />
      <path d="M41.500 43c0 14 4 18 8.500 20 4.500-2 8.500-6 8.500-20-2 3-4 3.500-5.500 3.500h-6c-1.500 0-3.500-.5-5.500-3.500Z" fill={INK} />
      <path d="M47.500 49.500h5" stroke="#b5584a" strokeWidth="1.200" />
      <path d="M38.500 38c-3-11 5-17 11.500-17s14.500 6 11.500 17c-6-4-17-4-23 0Z" fill="#fbf7ec" stroke="#cdbb8d" strokeWidth=".6" />
      <path d="M39 35c6-7 14-9 21-6M41 28c5-4 11-5 17-3" stroke="#cdbb8d" strokeWidth=".9" fill="none" />
      <path d="M50 13.500c4 4 4 7 0 11-4-4-4-7 0-11Z" fill={trim} stroke={GOLD} strokeWidth="1" />
      <path d="M50 24a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z" fill={GOLD} />
      <path d="M69 34v38" stroke={GOLD} strokeWidth="2" />
      <path d={star(69, 30, 5)} fill={GOLD} />
    </g>
  );
}

function Queen({ robe, trim }: { robe: string; trim: string }) {
  return (
    <g>
      <path d="M36 72c-3-14-2-26 0-34 3-13 25-13 28 0 2 8 3 20 0 34Z" fill={robe} />
      <path d="M24 72q2-13 15-17l11 7 11-7q13 4 15 17Z" fill={trim} />
      <path d="M41 54q9 10 18 0l1 4q-10 11-20 0Z" fill={GOLD} />
      <path d="M50 61.500l2 3-2 3-2-3Z" fill="#fbf7ec" />
      <Face y={42} brow={false} />
      <path d="M43 39.500q3-2.200 5.500-.4M51.500 39.100q2.500-1.800 5.500.4" stroke={INK} strokeWidth=".9" fill="none" />
      <path d="M43.200 42.200l-2-.8M56.800 42.200l2-.8" stroke={INK} strokeWidth=".9" />
      <path d="M47.300 48.800q2.700-1.400 5.400 0-2.700 2.600-5.400 0Z" fill="#b2202d" />
      <path d="M40.500 40c-1-9 4-13 9.500-13s10.500 4 9.500 13c-2-5-6-7.500-9.500-7.500S42.500 35 40.500 40Z" fill={INK} />
      <path d="M38 30l3-11 5 6 4-10 4 10 5-6 3 11q-12-6-24 0Z" fill={GOLD} stroke="#9c7223" strokeWidth=".7" />
      <circle cx="50" cy="24" r="1.900" fill="#b2202d" />
      <path d="M38.500 44v5M61.500 44v5" stroke={GOLD} strokeWidth="1.600" strokeLinecap="round" />
      <g transform="translate(69 40)">
        <path d="M0 32V4" stroke="#2f7a55" strokeWidth="1.600" />
        <path d="M0 6c-6-2-6-8-4-12 2 2 3 4 4 7 1-3 2-5 4-7 2 4 2 10-4 12Z" fill="#fbf7ec" stroke={GOLD} strokeWidth=".8" />
        <path d="M0 6c-2-4-2-9 0-14 2 5 2 10 0 14Z" fill="#e8a4a8" stroke={GOLD} strokeWidth=".7" />
      </g>
    </g>
  );
}

function Jack({ robe, trim }: { robe: string; trim: string }) {
  return (
    <g>
      <path d="M24 72V65q3-9 16-11h20q13 2 16 11v7Z" fill={trim} />
      <path d="M42 53h16l3 19H39Z" fill="#fbf7ec" />
      <path d="M42 53 38 56l3 16h5ZM58 53l4 3-3 16h-5Z" fill={GOLD} />
      <path d="M50 60v12" stroke="#cdbb8d" strokeWidth=".8" />
      <Face y={42} />
      <path d="M50 46.500c-2 0-4 .7-6.500 2.600 3 .6 5 .1 6.500-1 1.500 1.100 3.500 1.600 6.500 1-2.500-1.900-4.500-2.600-6.500-2.600Z" fill={INK} />
      <path d="M41 38v5M59 38v5" stroke={INK} strokeWidth="1.600" />
      <path d="M41 36.500 43.300 18h13.400L59 36.500q-9-3-18 0Z" fill={robe} />
      <path d="M43.300 18q6.700-2.400 13.400 0-6.700 2.400-13.400 0Z" fill="#00000033" />
      <path d="M50 18q9-1 11.500 5v8" stroke={INK} strokeWidth="1.200" fill="none" />
      <path d="M60 30h3l.6 6h-4.200Z" fill={INK} />
      <g transform="translate(68.500 58)">
        <path d="M-4.500-7h9l-1.600 5 1.600 6h-9l1.600-6Z" fill="#a8481f" stroke="#fbf7ec" strokeWidth=".8" />
        <path d="M-6 5.500H6" stroke={GOLD} strokeWidth="1.600" strokeLinecap="round" />
        <path d="M-1.500-10q-2-2 0-4t0-4M2-10q-2-2 0-4" stroke="#9a8a66" strokeWidth=".8" fill="none" />
      </g>
    </g>
  );
}

const lattice = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 142"><defs><pattern id="p" width="21" height="21" patternUnits="userSpaceOnUse" x="8" y="8"><g fill="none" stroke="#d2a544" stroke-width=".9"><path d="${star(10.5, 10.5, 7.4)}"/><path d="M10.500 3.100V0M10.500 17.900V21M3.100 10.500H0M17.900 10.500H21"/><path d="M5.300 5.300 0 0M15.700 5.300 21 0M5.300 15.700 0 21M15.700 15.700 21 21" stroke-width=".6"/></g><path d="${star(10.5, 10.5, 2.6)}" fill="#d2a544"/></pattern></defs><rect width="100" height="142" rx="8" fill="#e9dcb8"/><rect x="4" y="4" width="92" height="134" rx="5" fill="#0b3b2d"/><rect x="8" y="8" width="84" height="126" rx="2" fill="url(#p)"/><rect x="6.500" y="6.500" width="87" height="129" rx="3" fill="none" stroke="#d2a544" stroke-width="1"/><path d="${star(50, 71, 19)}" fill="#0b3b2d" stroke="#d2a544" stroke-width="1.500"/><path d="${star(50, 71, 14)}" fill="#d2a544"/><path d="${star(50, 71, 8)}" fill="#0b3b2d"/></svg>`,
)}`;

export const CardBack = ({ className = 'h-full w-full' }: { className?: string }) => (
  <img src={lattice} alt="" draggable={false} className={`block ${className}`} />
);
