import { rankOf, suitOf, SUITS, type Card, type Suit } from '../cards';

/**
 * Hand features for a candidate trump suit. The weights below were fitted by least squares
 * on simulated deals (`npm run simulate -- calibrate`): they predict how many tricks the
 * TEAM takes, partner's unseen hand included.
 */
export function features(hand: readonly Card[], trump: Suit): number[] {
  const len = [0, 0, 0, 0];
  const has = [0, 0, 0, 0]; // bitmask per suit: A=1 K=2 Q=4 J=8
  for (const c of hand) {
    const s = suitOf(c);
    len[s]++;
    const r = rankOf(c);
    if (r >= 11) has[s] |= 1 << (14 - r);
  }
  let aces = 0;
  let kings = 0;
  let queens = 0;
  let short = 0;
  for (const s of SUITS) {
    if (s === trump) continue;
    if (has[s] & 1) aces++;
    if (has[s] & 2 && len[s] >= 2) kings++;
    if (has[s] & 4 && len[s] >= 3) queens++;
    if (len[trump] >= 3 && len[s] < 3) short += 3 - len[s];
  }
  const t = has[trump];
  return [1, len[trump], t & 1, (t >> 1) & 1, (t >> 2) & 1, (t >> 3) & 1, aces, kings, queens, short];
}

export const WEIGHTS = [3.154, 0.379, 0.776, 0.58, 0.442, 0.298, 0.684, 0.574, 0.337, 0.381];
export function expectedTricks(hand: readonly Card[], trump: Suit): number {
  const f = features(hand, trump);
  let sum = 0;
  for (let i = 0; i < f.length; i++) sum += f[i] * WEIGHTS[i];
  return sum;
}

export function bestTrump(hand: readonly Card[], allowed: readonly Suit[] = SUITS): { suit: Suit; tricks: number } {
  let best = { suit: allowed[0], tricks: -Infinity };
  for (const suit of allowed) {
    const tricks = expectedTricks(hand, suit);
    if (tricks > best.tricks) best = { suit, tricks };
  }
  return best;
}
