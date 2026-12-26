import type { Card, Suit } from '../cards';

/**
 * A stripped-down table used to play guessed deals to the end very quickly.
 * Everything here works on plain mutable arrays; the rules match rules.ts.
 */
export interface FastTable {
  hands: Card[][];
  trump: Suit;
  /** Interleaved seat, card, seat, card… */
  trick: number[];
  turn: number;
  won: [number, number];
  gone: Uint8Array;
}

const suit = (c: Card) => (c / 13) | 0;

function winnerIndex(trick: number[], trump: number): number {
  let best = 0;
  for (let i = 2; i < trick.length; i += 2) {
    const c = trick[i + 1];
    const b = trick[best + 1];
    const cs = suit(c);
    const bs = suit(b);
    if (cs === bs ? c > b : cs === trump) best = i;
  }
  return best;
}

function isBoss(card: Card, gone: Uint8Array, own: Card[]): boolean {
  const top = suit(card) * 13 + 12;
  for (let c = card + 1; c <= top; c++) if (!gone[c] && !own.includes(c)) return false;
  return true;
}

/** Quick sensible play using only the player's own hand and what has been played. */
export function quickCard(t: FastTable, bidderTeam: number): Card {
  const seat = t.turn;
  const hand = t.hands[seat];
  const { trick, trump, gone } = t;
  if (hand.length === 1) return hand[0];

  if (trick.length === 0) {
    let myTrumps = 0;
    let topTrump = -1;
    let trumpsOut = 13;
    for (let r = 0; r < 13; r++) if (gone[trump * 13 + r]) trumpsOut--;
    for (const c of hand) {
      if (suit(c) !== trump) continue;
      myTrumps++;
      if (c > topTrump) topTrump = c;
    }
    trumpsOut -= myTrumps;
    if (seat % 2 === bidderTeam && trumpsOut > 0 && myTrumps > 0) {
      if (isBoss(topTrump, gone, hand)) return topTrump;
      if (myTrumps >= 4) return topTrump;
    }
    let low = -1;
    let lowScore = Infinity;
    for (const c of hand) {
      if (suit(c) === trump) continue;
      if (isBoss(c, gone, hand)) return c;
      if (c % 13 < lowScore) {
        lowScore = c % 13;
        low = c;
      }
    }
    return low >= 0 ? low : topTrump;
  }

  const led = suit(trick[1]);
  const w = winnerIndex(trick, trump);
  const winSeat = trick[w];
  const winCard = trick[w + 1];
  const partnerWinning = winSeat % 2 === seat % 2;
  const last = trick.length === 6;
  let lowFollow = -1;
  let cheapWin = -1;
  let topFollow = -1;
  for (const c of hand) {
    if (suit(c) !== led) continue;
    if (lowFollow < 0 || c < lowFollow) lowFollow = c;
    if (c > topFollow) topFollow = c;
    if (suit(winCard) === led && c > winCard && (cheapWin < 0 || c < cheapWin)) cheapWin = c;
  }
  if (lowFollow >= 0) {
    if (cheapWin < 0) return lowFollow;
    if (partnerWinning && (last || winCard % 13 >= 9 || isBoss(winCard, gone, hand))) return lowFollow;
    if (last) return cheapWin;
    if (isBoss(topFollow, gone, hand)) return topFollow;
    return trick.length === 4 ? topFollow : lowFollow;
  }
  if (!(partnerWinning && (last || winCard % 13 >= 10 || suit(winCard) === trump))) {
    let ruff = -1;
    for (const c of hand) {
      if (suit(c) !== trump) continue;
      if (suit(winCard) === trump && c < winCard) continue;
      if (ruff < 0 || c < ruff) ruff = c;
    }
    if (ruff >= 0) return ruff;
  }
  let throwAway = hand[0];
  let cost = Infinity;
  for (const c of hand) {
    const v = (c % 13) + (suit(c) === trump ? 20 : 0);
    if (v < cost) {
      cost = v;
      throwAway = c;
    }
  }
  return throwAway;
}

export function put(t: FastTable, card: Card) {
  const hand = t.hands[t.turn];
  hand[hand.indexOf(card)] = hand[hand.length - 1];
  hand.pop();
  t.gone[card] = 1;
  t.trick.push(t.turn, card);
  if (t.trick.length === 8) {
    const w = t.trick[winnerIndex(t.trick, t.trump)];
    t.won[w % 2]++;
    t.trick.length = 0;
    t.turn = w;
  } else t.turn = (t.turn + 1) % 4;
}

export function playOut(t: FastTable, bidderTeam: number) {
  while (t.won[0] + t.won[1] < 13) put(t, quickCard(t, bidderTeam));
}
