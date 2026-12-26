import {
  applyAction, applySystem, chooseAction, createGame, DEFAULT_CONFIG, legalCards, parseCards, seededRng, suitOf,
  trickWinner, viewFor, type Card, type Difficulty, type GameConfig, type GameState, type PlayerView, type Seat, type Suit,
} from '../src';

export const config = (patch: Partial<GameConfig> = {}): GameConfig => ({ ...DEFAULT_CONFIG, ...patch });

export function fresh(patch: Partial<GameConfig> = {}, seed = 1, dealer: Seat = 3): GameState {
  const s = createGame(config(patch), seededRng(seed));
  return { ...s, dealer, turn: ((dealer + 1) % 4) as Seat };
}

/** A view of a hand in progress, for asking a bot what it would do. */
export function playingView(p: {
  seat: Seat; hand: string; trump: Suit; bidder: Seat; bid?: number; trick?: [Seat, string][]; tricks?: [Seat, string][][];
  scores?: [number, number]; won?: [number, number];
}): PlayerView {
  const base = viewFor(fresh(), p.seat);
  const hand = parseCards(p.hand);
  const conv = (t: [Seat, string][]) => t.map(([seat, c]) => ({ seat, card: parseCards(c)[0] }));
  const trick = conv(p.trick ?? []);
  const tricks = (p.tricks ?? []).map((t) => {
    const cards = conv(t);
    return { leader: cards[0].seat, cards, winner: trickWinner(cards, p.trump).seat };
  });
  const won: [number, number] = p.won ?? [0, 0];
  if (!p.won) for (const t of tricks) won[t.winner % 2]++;
  const counts = [0, 1, 2, 3].map((s) => 13 - tricks.length - (trick.some((x) => x.seat === s) ? 1 : 0));
  if (counts[p.seat] !== hand.length) throw new Error(`hand should have ${counts[p.seat]} cards, has ${hand.length}`);
  const highBid = { seat: p.bidder, tricks: p.bid ?? 7, suit: p.trump };
  return {
    ...base, phase: 'playing', turn: p.seat, hand, trick, tricks, won, trump: p.trump, highBid, auction: [highBid],
    handCounts: counts as PlayerView['handCounts'], scores: p.scores ?? [0, 0],
  };
}

/** Plays a whole match, checking the invariants that must hold after every single move. */
export function simulate(cfg: GameConfig, levels: Difficulty[], seed: number): GameState {
  const rng = seededRng(seed);
  let s = createGame(cfg, rng);
  let guard = 0;
  while (s.phase !== 'gameOver') {
    if (++guard > 60000) throw new Error('match did not end');
    checkCards(s);
    if (s.phase === 'trickDone') s = applySystem(s, { type: 'collect' }, rng);
    else if (s.phase === 'redeal' || s.phase === 'handDone') {
      const dealer = s.dealer;
      s = applySystem(s, { type: 'nextHand' }, rng);
      const kept = cfg.mode === 'egyptian' && cfg.house.dealerKeepsOnRedeal;
      if (!kept && s.dealer !== (dealer + 1) % 4) throw new Error('deal did not move right');
      if (s.turn !== (s.dealer + 1) % 4) throw new Error('first bid is not on the dealer’s right');
    } else {
      const seat = s.turn;
      const action = chooseAction(viewFor(s, seat), levels[seat], rng);
      if (action.type === 'play') {
        const led = s.trick.length ? suitOf(s.trick[0].card) : null;
        const holds = led !== null && s.hands[seat].some((c) => suitOf(c) === led);
        if (holds && suitOf(action.card) !== led) throw new Error('revoke');
        if (!legalCards(s.hands[seat], s.trick).includes(action.card)) throw new Error('illegal card');
      }
      s = applyAction(s, seat, action);
    }
  }
  return s;
}

function checkCards(s: GameState) {
  const all: Card[] = [...s.hands.flat(), ...s.trick.map((p) => p.card), ...s.tricks.flatMap((t) => t.cards.map((p) => p.card))];
  if (all.length !== 52 || new Set(all).size !== 52) throw new Error('cards lost or duplicated');
}
