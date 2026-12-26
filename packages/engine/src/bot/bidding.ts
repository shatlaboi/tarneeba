import { SUITS, type Card, type Rng, type Suit } from '../cards';
import { legalBids, type BidOption } from '../rules';
import { partnerOf, teamOf, type PlayerAction, type PlayerView, type Seat } from '../types';
import { bestTrump, expectedTricks } from './evaluate';
import { deduce, guessHands } from './knowledge';
import { playOut, type FastTable } from './rollout';

const toAction = (o: BidOption): PlayerAction =>
  o.suit === null ? { type: 'bid', tricks: o.tricks } : { type: 'bid', tricks: o.tricks, suit: o.suit };

/** Cheapest legal bid that would let this suit be trump. A higher bid only adds risk. */
function cheapest(view: PlayerView, suit: Suit): BidOption | null {
  const legal = legalBids(view.highBid, view.config.mode);
  return legal.find((o) => o.suit === null || o.suit === suit) ?? null;
}

/** Bids a rough reading of the hand, often a trick or so off. */
export function easyBid(view: PlayerView, rng: Rng): PlayerAction {
  const best = bestTrump(view.hand);
  const guess = best.tricks + (rng() - 0.5) * 3.2;
  const option = cheapest(view, best.suit);
  if (!option || option.tricks > guess || option.tricks > 10) return { type: 'pass' };
  return toAction(option);
}

/** Bids what the hand is worth and leaves a partner's contract alone unless clearly stronger. */
export function mediumBid(view: PlayerView): PlayerAction {
  const best = bestTrump(view.hand);
  const option = cheapest(view, best.suit);
  const partnerHolds = view.highBid?.seat === partnerOf(view.seat);
  if (!option || option.tricks > best.tricks + (partnerHolds ? -1.6 : 0.1)) return { type: 'pass' };
  return toAction(option);
}

/** Score swing for `team` when it holds the contract, with the match situation priced in. */
function contractSwing(view: PlayerView, team: number, bid: number, taken: number): number {
  const need = view.config.target - view.scores[team];
  const theirNeed = view.config.target - view.scores[1 - team];
  if (taken >= bid) {
    const pts = bid === 13 ? 26 : taken === 13 ? 16 : taken;
    return pts + (pts >= need ? 14 : 0);
  }
  return -(bid === 13 ? 16 : bid) - (13 - taken) - (13 - taken >= theirNeed ? 14 : 0);
}

const BID_SAMPLES = 70;
/** Passing often hands the opponents a contract, so it must be clearly better to be chosen. */
const PASS_COST = 1;

/**
 * Imagines many deals that fit its own hand and the auction so far, plays each one out, and
 * compares every contract it could bid with letting the current one stand.
 */
export function hardBid(view: PlayerView, rng: Rng): PlayerAction {
  const legal = legalBids(view.highBid, view.config.mode);
  const mine = SUITS.map((suit) => ({ suit, tricks: expectedTricks(view.hand, suit) })).sort((a, b) => b.tricks - a.tricks);
  const options = mine.slice(0, 2).filter(({ suit }) => legal.some((o) => o.suit === null || o.suit === suit));
  const lowest = legal[0]?.tricks ?? 99;
  if (!options.length || options[0].tricks < lowest - 2) return { type: 'pass' };

  const team = teamOf(view.seat);
  const high = view.highBid;
  const k = deduce(view);
  const outcomes = options.map(() => [] as number[]);
  let passValue = 0;
  for (let i = 0; i < BID_SAMPLES; i++) {
    const hands = guessHands(view, k, rng);
    options.forEach(({ suit }, j) => outcomes[j].push(tricksFor(hands, view.seat, suit)));
    if (high) {
      const trump = high.suit ?? bestTrump(hands[high.seat]).suit;
      const holder = teamOf(high.seat);
      const swing = contractSwing(view, holder, high.tricks, tricksFor(hands, high.seat, trump));
      passValue += (holder === team ? swing : -swing) / BID_SAMPLES;
    }
  }

  let best: BidOption | null = null;
  let bestValue = passValue - PASS_COST;
  for (const option of legal) {
    options.forEach(({ suit }, j) => {
      if (option.suit !== null && option.suit !== suit) return;
      const v = outcomes[j].reduce((sum, taken) => sum + contractSwing(view, team, option.tricks, taken), 0) / BID_SAMPLES;
      if (v > bestValue) {
        bestValue = v;
        best = option;
      }
    });
  }
  return best ? toAction(best) : { type: 'pass' };
}


function tricksFor(hands: Card[][], bidder: Seat, trump: Suit): number {
  const table: FastTable = {
    hands: hands.map((h) => h.slice()),
    trump,
    trick: [],
    turn: bidder,
    won: [0, 0],
    gone: new Uint8Array(52),
  };
  playOut(table, teamOf(bidder));
  return table.won[teamOf(bidder)];
}
