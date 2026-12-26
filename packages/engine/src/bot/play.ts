import { rankOf, suitOf, type Card, type Rng, type Suit } from '../cards';
import { beats, legalCards, trickWinner } from '../rules';
import { teamOf, type PlayerView } from '../types';
import { deduce, guessHands, isMaster } from './knowledge';
import { playOut, put, type FastTable } from './rollout';

const byRank = (a: Card, b: Card) => rankOf(a) - rankOf(b);

/** Cheapest card to lose: low side cards first, trumps last. */
function discard(cards: Card[], trump: Suit): Card {
  return cards.slice().sort((a, b) => cost(a) - cost(b))[0];
  function cost(c: Card) {
    return rankOf(c) + (suitOf(c) === trump ? 20 : 0);
  }
}

/** Legal, simple, and wrong now and then: plays high when it can and forgets who is winning. */
export function easyPlay(view: PlayerView, rng: Rng): Card {
  const legal = legalCards(view.hand, view.trick);
  if (rng() < 0.3) return legal[Math.floor(rng() * legal.length)];
  const trump = view.trump!;
  if (!view.trick.length) return legal.slice().sort((a, b) => byRank(b, a))[0];
  const winning = trickWinner(view.trick, trump);
  if (teamOf(winning.seat) === teamOf(view.seat) && rng() < 0.6) return discard(legal, trump);
  const winners = legal.filter((c) => beats(c, winning.card, trump)).sort(byRank);
  return winners.length ? winners[winners.length - 1] : discard(legal, trump);
}

/** Solid table sense: cash aces, draw trumps as the bidding side, win cheaply, back the partner. */
export function mediumPlay(view: PlayerView): Card {
  const legal = legalCards(view.hand, view.trick);
  if (legal.length === 1) return legal[0];
  const trump = view.trump!;
  const { trick } = view;
  if (!trick.length) return mediumLead(view, legal, trump);

  const led = suitOf(trick[0].card);
  const winning = trickWinner(trick, trump);
  const last = trick.length === 3;
  const winners = legal.filter((c) => beats(c, winning.card, trump)).sort(byRank);
  if (!winners.length) return discard(legal, trump);
  const partnerWinning = teamOf(winning.seat) === teamOf(view.seat);
  if (partnerWinning && (last || rankOf(winning.card) >= 12 || suitOf(winning.card) === trump)) {
    return discard(legal, trump);
  }
  const following = suitOf(legal[0]) === led;
  if (last || !following) return following || suitOf(winners[0]) === trump ? winners[0] : discard(legal, trump);
  const top = winners[winners.length - 1];
  if (rankOf(top) === 14 || trick.length === 2) return top;
  return discard(legal, trump);
}

function mediumLead(view: PlayerView, legal: Card[], trump: Suit): Card {
  const trumps = legal.filter((c) => suitOf(c) === trump).sort(byRank);
  const side = legal.filter((c) => suitOf(c) !== trump).sort(byRank);
  const trumpLeads = view.tricks.filter((t) => suitOf(t.cards[0].card) === trump).length;
  const bidding = teamOf(view.highBid!.seat) === teamOf(view.seat);
  if (bidding && trumps.length >= 2 && trumpLeads < 3) return trumps[trumps.length - 1];
  const ace = side.find((c) => rankOf(c) === 14);
  if (ace !== undefined) return ace;
  return side[0] ?? trumps[trumps.length - 1];
}

export const HARD_SAMPLES = 48;
const TEXTBOOK_LEAN = 1.2;

/**
 * Counts cards, notes who has run out of which suit, then plays each candidate card through
 * many deals consistent with those facts and picks the one worth most against the contract.
 * Leaving a winning partner alone, saving trumps and drawing them at the right moment all
 * come out of that comparison.
 */
export function hardPlay(view: PlayerView, rng: Rng, samples = HARD_SAMPLES): Card {
  const legal = legalCards(view.hand, view.trick);
  if (legal.length === 1) return legal[0];
  const k = deduce(view);
  const candidates = distinct(legal, view.hand, k.played);
  if (candidates.length === 1) return candidates[0];

  const trump = view.trump!;
  const bid = view.highBid!;
  const bidderTeam = teamOf(bid.seat);
  const me = teamOf(view.seat);
  const totals = candidates.map(() => 0);
  const trick = view.trick.flatMap((p) => [p.seat, p.card]);
  const gone = new Uint8Array(52);
  for (const c of k.played) gone[c] = 1;

  for (let i = 0; i < samples; i++) {
    const hands = guessHands(view, k, rng);
    for (let j = 0; j < candidates.length; j++) {
      const table: FastTable = {
        hands: hands.map((h) => h.slice()),
        trump,
        trick: trick.slice(),
        turn: view.seat,
        won: [view.won[0], view.won[1]],
        gone: gone.slice(),
      };
      put(table, candidates[j]);
      playOut(table, bidderTeam);
      const v = handValue(view, bidderTeam, bid.tricks, table.won[bidderTeam]);
      totals[j] += bidderTeam === me ? v : -v;
    }
  }

  // Near-equal choices go to the cheaper card, which keeps trumps and honours in hand.
  const keep = (c: Card) => rankOf(c) * 0.012 + (suitOf(c) === trump ? 0.22 : 0) - (isMaster(c, k) ? 0.02 : 0);
  // The textbook card gets the benefit of the doubt, so luck in the imagined deals cannot
  // talk the bot out of drawing trumps or taking a trick that is there to be taken.
  const textbook = mediumPlay(view);
  const lean = (c: Card) => (sameChoice(c, textbook, view.hand, k.played) ? TEXTBOOK_LEAN : 0);
  let best = 0;
  let bestValue = -Infinity;
  for (let j = 0; j < candidates.length; j++) {
    const v = totals[j] / samples - keep(candidates[j]) + lean(candidates[j]);
    if (v > bestValue) {
      bestValue = v;
      best = j;
    }
  }
  return candidates[best];
}

/** Score swing for the bidding side, weighted up when it would end the match. */
function handValue(view: PlayerView, bidderTeam: number, bid: number, taken: number): number {
  const need = view.config.target - view.scores[bidderTeam];
  const theirNeed = view.config.target - view.scores[1 - bidderTeam];
  if (taken >= bid) {
    const pts = bid === 13 ? 26 : taken === 13 ? 16 : taken;
    return pts + (pts >= need ? 15 : 0);
  }
  return -(bid === 13 ? 16 : bid) - (13 - taken) - (13 - taken >= theirNeed ? 15 : 0);
}

/** Touching cards (say K and Q with nothing between them left) are the same choice: keep the lowest. */
function distinct(legal: Card[], hand: Card[], played: Set<Card>): Card[] {
  const held = new Set(hand);
  return legal.filter((c) => {
    for (let d = c - 1; d >= suitOf(c) * 13; d--) {
      if (held.has(d)) return false;
      if (!played.has(d)) return true;
    }
    return true;
  });
}

/** Same suit with no unseen card between them. */
function sameChoice(a: Card, b: Card, hand: Card[], played: Set<Card>): boolean {
  if (suitOf(a) !== suitOf(b)) return false;
  for (let c = Math.min(a, b); c <= Math.max(a, b); c++) if (!played.has(c) && !hand.includes(c)) return false;
  return true;
}
