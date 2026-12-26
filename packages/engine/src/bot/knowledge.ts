import { suitOf, type Card, type Rng } from '../cards';
import { bestTrump, expectedTricks } from './evaluate';
import { teamOf, type PlayerView, type Seat } from '../types';

/** What a careful human could work out from the cards shown so far. */
export interface Knowledge {
  /** Cards already played, this trick included. */
  played: Set<Card>;
  /** Cards in the three hidden hands. */
  unseen: Card[];
  /** voids[seat][suit]: that player failed to follow the suit, so has none left. */
  voids: boolean[][];
}

export function deduce(view: PlayerView): Knowledge {
  const played = new Set<Card>();
  const voids = [0, 1, 2, 3].map(() => [false, false, false, false]);
  for (const cards of [...view.tricks.map((t) => t.cards), view.trick]) {
    for (const { seat, card } of cards) {
      played.add(card);
      if (suitOf(card) !== suitOf(cards[0].card)) voids[seat][suitOf(cards[0].card)] = true;
    }
  }
  const mine = new Set(view.hand);
  const unseen: Card[] = [];
  for (let c = 0; c < 52; c++) if (!played.has(c) && !mine.has(c)) unseen.push(c);
  return { played, unseen, voids };
}

/** No card still out can beat this one within its suit. */
export function isMaster(card: Card, k: Knowledge): boolean {
  for (const c of k.unseen) if (suitOf(c) === suitOf(card) && c > card) return false;
  return true;
}

/**
 * One guess at the hidden hands that fits everything known: hand sizes, shown voids, and
 * what each player's bids and passes said about their strength. It never touches the real hands.
 */
export function guessHands(view: PlayerView, k: Knowledge, rng: Rng): Card[][] {
  let fallback: Card[][] | null = null;
  for (let attempt = 0; attempt < 10; attempt++) {
    const guess = tryGuess(view, k, rng, true);
    if (!guess) continue;
    fallback = guess;
    if (fitsAuction(view, guess)) return guess;
  }
  return fallback ?? tryGuess(view, k, rng, false)!;
}

/** Would these players plausibly have bid the way they did with these cards? */
function fitsAuction(view: PlayerView, guess: Card[][]): boolean {
  for (let seat = 0; seat < 4; seat++) {
    if (seat === view.seat) continue;
    let strongest = 0; // highest level this seat bid
    let refused = 99; // lowest level this seat declined before ever bidding
    let level = 6;
    for (const entry of view.auction) {
      if ('pass' in entry) {
        if (entry.seat === seat && !strongest) refused = Math.min(refused, level + 1);
      } else {
        level = entry.tricks;
        if (entry.seat === seat) strongest = entry.tricks;
      }
    }
    if (!strongest && refused === 99) continue;
    const full = guess[seat].slice();
    for (const t of view.tricks) for (const p of t.cards) if (p.seat === seat) full.push(p.card);
    for (const p of view.trick) if (p.seat === seat) full.push(p.card);
    const isBidder = view.highBid?.seat === seat && view.trump !== null;
    const best = bestTrump(full);
    if (strongest && best.tricks < strongest - 0.9) return false;
    if (isBidder && best.suit !== view.trump && expectedTricks(full, view.trump!) < best.tricks - 0.4) return false;
    if (!strongest && best.tricks > refused + 1) return false;
  }
  return true;
}

function tryGuess(view: PlayerView, k: Knowledge, rng: Rng, strict: boolean): Card[][] | null {
  const hands: Card[][] = [[], [], [], []];
  hands[view.seat] = view.hand.slice();
  const room = view.handCounts.slice();
  room[view.seat] = 0;
  const seats = ([0, 1, 2, 3] as Seat[]).filter((s) => s !== view.seat);
  const holders = [0, 1, 2, 3].map((suit) => seats.filter((s) => !strict || !k.voids[s][suit]));
  const order = k.unseen
    .map((card) => ({ card, key: holders[suitOf(card)].length + rng() * 0.99 }))
    .sort((a, b) => a.key - b.key);
  const bid = view.highBid;
  for (const { card } of order) {
    let total = 0;
    const weight = [0, 0, 0, 0];
    for (const s of holders[suitOf(card)]) {
      let w = room[s] * room[s];
      if (bid && suitOf(card) === view.trump) w *= s === bid.seat ? 2.2 : teamOf(s) === teamOf(bid.seat) ? 1.1 : 1;
      weight[s] = w;
      total += w;
    }
    if (total === 0) return null;
    let pick = rng() * total;
    let chosen = -1;
    for (const s of seats) {
      if (weight[s] === 0) continue;
      chosen = s;
      pick -= weight[s];
      if (pick < 0) break;
    }
    hands[chosen].push(card);
    room[chosen]--;
  }
  return hands;
}
