import { rankOf, suitOf, SUITS, type Card, type Suit } from './cards';
import {
  teamOf,
  type Bid,
  type GameConfig,
  type HandOutcome,
  type Pair,
  type PlayedCard,
  type Seat,
} from './types';

export const MIN_BID = 7;
export const MAX_BID = 13;

/** Cards that may be played: follow the led suit when possible, otherwise anything. */
export function legalCards(hand: readonly Card[], trick: readonly PlayedCard[]): Card[] {
  if (trick.length === 0 || trick.length === 4) return hand.slice();
  const led = suitOf(trick[0].card);
  const following = hand.filter((c) => suitOf(c) === led);
  return following.length ? following : hand.slice();
}

/** True when `a` beats `b`, given that `b` is currently winning. */
export function beats(a: Card, b: Card, trump: Suit | null): boolean {
  const sa = suitOf(a);
  const sb = suitOf(b);
  if (sa === sb) return rankOf(a) > rankOf(b);
  return sa === trump;
}

export function trickWinner(trick: readonly PlayedCard[], trump: Suit | null): PlayedCard {
  let best = trick[0];
  for (let i = 1; i < trick.length; i++) if (beats(trick[i].card, best.card, trump)) best = trick[i];
  return best;
}

/** Does a bid outrank the standing one? Suits only break ties in Egyptian mode. */
export function outbids(
  bid: { tricks: number; suit?: Suit | null },
  high: Bid | null,
  mode: GameConfig['mode'],
): boolean {
  if (!high) return true;
  if (bid.tricks !== high.tricks) return bid.tricks > high.tricks;
  return mode === 'egyptian' && bid.suit != null && high.suit != null && bid.suit > high.suit;
}

export interface BidOption {
  tricks: number;
  suit: Suit | null;
}
export function legalBids(high: Bid | null, mode: GameConfig['mode']): BidOption[] {
  const out: BidOption[] = [];
  for (let tricks = MIN_BID; tricks <= MAX_BID; tricks++) {
    if (mode === 'classic') {
      if (outbids({ tricks }, high, mode)) out.push({ tricks, suit: null });
    } else {
      for (const suit of SUITS) if (outbids({ tricks, suit }, high, mode)) out.push({ tricks, suit });
    }
  }
  return out;
}

export interface ScoredHand {
  points: Pair;
  outcome: HandOutcome;
}
/** Points for both teams from the contract and the tricks each team took. */
export function scoreHand(bidder: Seat, bid: number, tricks: Pair, kabootBonus = true): ScoredHand {
  const team = teamOf(bidder);
  const other = 1 - team;
  const points: Pair = [0, 0];
  let outcome: HandOutcome;
  const taken = tricks[team];
  if (taken >= bid) {
    if (bid === 13) {
      points[team] = 26;
      outcome = 'kabootBid';
    } else if (taken === 13) {
      points[team] = kabootBonus ? 16 : 13;
      outcome = 'kaboot';
    } else {
      points[team] = taken;
      outcome = 'made';
    }
  } else {
    points[team] = bid === 13 ? -16 : -bid;
    points[other] = tricks[other];
    outcome = bid === 13 ? 'kabootFailed' : 'failed';
  }
  return { points, outcome };
}
