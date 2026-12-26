import type { Suit } from '@tarneeba/engine';
import { useSettings } from '../state/settings';

/** Suit outlines on a 100 × 100 square, drawn for this deck. */
export const SUIT_PATHS = [
  // Clubs: three round leaves on a flared stem
  'M50 6a21 21 0 0 1 17.6 32.4A21.5 21.5 0 1 1 57 66.5C58 78 62 87 70 94H30c8-7 12-16 13-27.5A21.5 21.5 0 1 1 32.4 38.4 21 21 0 0 1 50 6Z',
  // Spades
  'M50 4c7 15 40 33 40 56a19.5 19.5 0 0 1-34 13c1 9 5 16 12 22H32c7-6 11-13 12-22a19.5 19.5 0 0 1-34-13C10 37 43 19 50 4Z',
  // Hearts
  'M50 95C40 78 7 60 7 33A23 23 0 0 1 50 23a23 23 0 0 1 43 10c0 27-33 45-43 62Z',
  // Diamonds: sides pulled in, like cut glass
  'M50 3c8 18 20 34 35 47-15 13-27 29-35 47-8-18-20-34-35-47C30 37 42 21 50 3Z',
] as const;

const TWO = ['#1b1d1c', '#1b1d1c', '#b2202d', '#b2202d'];
const FOUR = ['#17683f', '#1b1d1c', '#b2202d', '#1d53a3'];
export const useSuitColour = (suit: Suit) => (useSettings((s) => s.fourColour) ? FOUR : TWO)[suit];

/** On dark surfaces black suits turn ivory so they stay readable. */
export function SuitIcon({ suit, size = 20, onDark = false, className }: { suit: Suit; size?: number; onDark?: boolean; className?: string }) {
  const ink = useSuitColour(suit);
  const lit = { '#1b1d1c': '#f8f3e6', '#b2202d': '#f0525f', '#17683f': '#5ed39a', '#1d53a3': '#7fb0ff' }[ink]!;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} aria-hidden>
      <path d={SUIT_PATHS[suit]} fill={onDark ? lit : ink} />
    </svg>
  );
}
