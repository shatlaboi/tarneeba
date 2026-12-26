import { dealHands, suitOf, sortHand, type Card, type Rng, type Suit } from './cards';
import { MAX_BID, MIN_BID, legalCards, outbids, scoreHand, trickWinner } from './rules';
import {
  RuleError,
  rightOf,
  teamOf,
  type Bid,
  type GameConfig,
  type GameState,
  type Pair,
  type PlayerAction,
  type PlayerView,
  type Seat,
  type SystemAction,
} from './types';

export function createGame(config: GameConfig, rng: Rng): GameState {
  const dealer = Math.floor(rng() * 4) as Seat;
  return dealInto(
    {
      config,
      phase: 'bidding',
      handNo: 1,
      dealNo: 0,
      dealer,
      turn: rightOf(dealer),
      hands: [],
      auction: [],
      passed: [false, false, false, false],
      highBid: null,
      trump: null,
      trick: [],
      tricks: [],
      won: [0, 0],
      scores: [0, 0],
      results: [],
      winner: null,
      version: 0,
    },
    dealer,
    rng,
  );
}

function dealInto(state: GameState, dealer: Seat, rng: Rng): GameState {
  return {
    ...state,
    phase: 'bidding',
    dealNo: state.dealNo + 1,
    dealer,
    turn: rightOf(dealer),
    hands: dealHands(rng).map(sortHand),
    auction: [],
    passed: [false, false, false, false],
    highBid: null,
    trump: null,
    trick: [],
    tricks: [],
    won: [0, 0],
    version: state.version + 1,
  };
}

/** Applies a player's move. Throws RuleError and changes nothing when the move is illegal. */
export function applyAction(state: GameState, seat: Seat, action: PlayerAction): GameState {
  const phaseFor = { bid: 'bidding', pass: 'bidding', trump: 'trump', play: 'playing' } as const;
  const wanted = phaseFor[action?.type];
  if (!wanted) throw new RuleError('BAD_ACTION');
  if (state.phase !== wanted) throw new RuleError('WRONG_PHASE');
  if (state.turn !== seat) throw new RuleError('NOT_YOUR_TURN');
  const next = { ...state, version: state.version + 1 };
  switch (action.type) {
    case 'bid':
      return placeBid(next, seat, action.tricks, action.suit);
    case 'pass':
      return pass(next, seat);
    case 'trump':
      if (!isSuit(action.suit)) throw new RuleError('SUIT_REQUIRED');
      return beginPlay(next, action.suit);
    case 'play':
      return playCard(next, seat, action.card);
  }
}

/** Moves the table on after a pause: collects a finished trick, or deals the next hand. */
export function applySystem(state: GameState, action: SystemAction, rng: Rng): GameState {
  if (action.type === 'collect') {
    if (state.phase !== 'trickDone') throw new RuleError('WRONG_PHASE');
    return collect({ ...state, version: state.version + 1 });
  }
  if (state.phase === 'redeal') {
    const keep = state.config.mode === 'egyptian' && state.config.house.dealerKeepsOnRedeal;
    return dealInto(state, keep ? state.dealer : rightOf(state.dealer), rng);
  }
  if (state.phase !== 'handDone') throw new RuleError('WRONG_PHASE');
  return dealInto({ ...state, handNo: state.handNo + 1 }, rightOf(state.dealer), rng);
}

const isSuit = (s: unknown): s is Suit => s === 0 || s === 1 || s === 2 || s === 3;
export const canReenter = (config: GameConfig) => config.mode === 'egyptian' && config.house.reentry;

function placeBid(state: GameState, seat: Seat, tricks: number, suit?: Suit): GameState {
  if (state.passed[seat] && !canReenter(state.config)) throw new RuleError('ALREADY_PASSED');
  if (!Number.isInteger(tricks) || tricks < MIN_BID || tricks > MAX_BID) throw new RuleError('BID_RANGE');
  const egyptian = state.config.mode === 'egyptian';
  if (egyptian && !isSuit(suit)) throw new RuleError('SUIT_REQUIRED');
  const bid: Bid = { seat, tricks, suit: egyptian ? suit! : null };
  if (!outbids(bid, state.highBid, state.config.mode)) throw new RuleError('BID_TOO_LOW');
  const passed = state.passed.slice() as GameState['passed'];
  passed[seat] = false;
  return advanceAuction({ ...state, auction: [...state.auction, bid], highBid: bid, passed }, seat);
}

function pass(state: GameState, seat: Seat): GameState {
  const passed = state.passed.slice() as GameState['passed'];
  passed[seat] = true;
  return advanceAuction({ ...state, auction: [...state.auction, { seat, pass: true }], passed }, seat);
}

function advanceAuction(state: GameState, seat: Seat): GameState {
  const { highBid, auction, passed, config } = state;
  if (!highBid) {
    if (passed.every(Boolean)) return { ...state, phase: 'redeal' };
    return { ...state, turn: nextBidder(state, seat) };
  }
  let trailingPasses = 0;
  for (let i = auction.length - 1; i >= 0 && 'pass' in auction[i]; i--) trailingPasses++;
  const unbeatable = highBid.tricks === MAX_BID && (config.mode === 'classic' || highBid.suit === 3);
  const closed = canReenter(config)
    ? trailingPasses >= 3
    : passed.every((p, s) => p || s === highBid.seat);
  if (!closed && !unbeatable) return { ...state, turn: nextBidder(state, seat) };
  if (config.mode === 'egyptian') return beginPlay(state, highBid.suit!);
  return { ...state, phase: 'trump', turn: highBid.seat };
}

function nextBidder(state: GameState, seat: Seat): Seat {
  let s = rightOf(seat);
  if (canReenter(state.config)) return s;
  while (state.passed[s]) s = rightOf(s);
  return s;
}

function beginPlay(state: GameState, trump: Suit): GameState {
  const highBid = { ...state.highBid!, suit: trump };
  return { ...state, highBid, trump, phase: 'playing', turn: highBid.seat };
}

function playCard(state: GameState, seat: Seat, card: Card): GameState {
  const hand = state.hands[seat];
  if (!hand.includes(card)) throw new RuleError('CARD_NOT_HELD');
  if (!legalCards(hand, state.trick).includes(card)) throw new RuleError('MUST_FOLLOW_SUIT');
  const hands = state.hands.slice();
  hands[seat] = hand.filter((c) => c !== card);
  const trick = [...state.trick, { seat, card }];
  if (trick.length < 4) return { ...state, hands, trick, turn: rightOf(seat) };
  return { ...state, hands, trick, phase: 'trickDone', turn: trickWinner(trick, state.trump).seat };
}

function collect(state: GameState): GameState {
  const winner = trickWinner(state.trick, state.trump).seat;
  const won = state.won.slice() as Pair;
  won[teamOf(winner)]++;
  const tricks = [...state.tricks, { leader: state.trick[0].seat, cards: state.trick, winner }];
  const next: GameState = { ...state, trick: [], tricks, won, turn: winner, phase: 'playing' };
  return tricks.length === 13 ? finishHand(next) : next;
}

function finishHand(state: GameState): GameState {
  const bid = state.highBid!;
  const bonus = state.config.mode === 'classic' || state.config.house.kabootBonus;
  const { points, outcome } = scoreHand(bid.seat, bid.tricks, state.won, bonus);
  const scores: Pair = [state.scores[0] + points[0], state.scores[1] + points[1]];
  const result = {
    hand: state.handNo,
    dealer: state.dealer,
    bid,
    trump: state.trump!,
    tricks: state.won,
    points,
    scores,
    outcome,
  };
  // Only one team gains points in any hand, so both can never cross the target together.
  const winner = scores[0] >= state.config.target ? 0 : scores[1] >= state.config.target ? 1 : null;
  return {
    ...state,
    scores,
    results: [...state.results, result],
    winner,
    phase: winner === null ? 'handDone' : 'gameOver',
  };
}

/** Strips every hidden hand but the viewer's own. */
export function viewFor(state: GameState, seat: Seat): PlayerView {
  const { hands, ...open } = state;
  return {
    ...open,
    seat,
    hand: hands[seat].slice(),
    handCounts: hands.map((h) => h.length) as PlayerView['handCounts'],
  };
}

/** Lead suit of the trick on the table, if any. */
export const ledSuit = (view: { trick: { card: Card }[] }): Suit | null =>
  view.trick.length ? suitOf(view.trick[0].card) : null;
