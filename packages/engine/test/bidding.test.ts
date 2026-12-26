import { describe, expect, it } from 'vitest';
import {
  applyAction, applySystem, createGame, DEFAULT_CONFIG, DEFAULT_HOUSE, legalBids, seededRng,
  type GameState, type PlayerAction, type Seat, type Suit,
} from '../src';
import { fresh } from './helpers';

const PASS: PlayerAction = { type: 'pass' };
const bid = (tricks: number, suit?: Suit): PlayerAction => ({ type: 'bid', tricks, suit });
const run = (s: GameState, ...moves: [Seat, PlayerAction][]) => moves.reduce((g, [seat, a]) => applyAction(g, seat, a), s);

describe('dealing', () => {
  it('gives every player 13 different cards and lets the dealer’s right bid first', () => {
    const s = createGame(DEFAULT_CONFIG, seededRng(5));
    expect(s.hands.map((h) => h.length)).toEqual([13, 13, 13, 13]);
    expect(new Set(s.hands.flat()).size).toBe(52);
    expect(s.turn).toBe((s.dealer + 1) % 4);
  });
  it('picks the first dealer at random', () => {
    const dealers = new Set(Array.from({ length: 60 }, (_, i) => createGame(DEFAULT_CONFIG, seededRng(i)).dealer));
    expect(dealers.size).toBe(4);
  });
});

describe('classic auction', () => {
  it('moves counterclockwise and requires each bid to beat the last', () => {
    const s = run(fresh(), [0, bid(7)]);
    expect(s.turn).toBe(1);
    expect(() => run(s, [1, bid(7)])).toThrow('BID_TOO_LOW');
    expect(run(s, [1, bid(9)]).highBid).toMatchObject({ seat: 1, tricks: 9 });
  });
  it('rejects bids outside 7–13, fractions, and moves out of turn', () => {
    expect(() => run(fresh(), [0, bid(6)])).toThrow('BID_RANGE');
    expect(() => run(fresh(), [0, bid(14)])).toThrow('BID_RANGE');
    expect(() => run(fresh(), [0, bid(7.5)])).toThrow('BID_RANGE');
    expect(() => run(fresh(), [1, bid(7)])).toThrow('NOT_YOUR_TURN');
    expect(() => run(fresh(), [0, { type: 'play', card: 0 }])).toThrow('WRONG_PHASE');
  });
  it('skips players who passed', () => {
    const s = run(fresh(), [0, PASS], [1, bid(7)], [2, bid(8)], [3, PASS]);
    expect(s.turn).toBe(1);
  });
  it('ends when everyone else has passed; the winner names trump and leads', () => {
    let s = run(fresh(), [0, PASS], [1, bid(7)], [2, PASS], [3, PASS]);
    expect(s).toMatchObject({ phase: 'trump', turn: 1 });
    s = run(s, [1, { type: 'trump', suit: 2 }]);
    expect(s).toMatchObject({ phase: 'playing', turn: 1, trump: 2 });
  });
  it('lets the last player bid after three passes', () => {
    const s = run(fresh(), [0, PASS], [1, PASS], [2, PASS]);
    expect(s).toMatchObject({ phase: 'bidding', turn: 3 });
    expect(run(s, [3, bid(7)]).phase).toBe('trump');
  });
  it('closes at once on 13, which nothing can beat', () => {
    expect(run(fresh(), [0, bid(13)])).toMatchObject({ phase: 'trump', turn: 0 });
  });
  it('redeals with the next dealer when everyone passes, leaving scores alone', () => {
    const s = run(fresh(), [0, PASS], [1, PASS], [2, PASS], [3, PASS]);
    expect(s.phase).toBe('redeal');
    const next = applySystem(s, { type: 'nextHand' }, seededRng(9));
    expect(next).toMatchObject({ phase: 'bidding', dealer: 0, turn: 1, handNo: 1, scores: [0, 0] });
    expect(next.hands).not.toEqual(s.hands);
  });
  it('ignores a suit sent with a classic bid', () => {
    expect(run(fresh(), [0, bid(8, 3)]).highBid!.suit).toBeNull();
  });
});

describe('Egyptian auction', () => {
  const start = (house = {}) => fresh({ mode: 'egyptian', house: { ...DEFAULT_HOUSE, ...house } });
  it('needs a suit and ranks clubs < spades < hearts < diamonds at the same level', () => {
    expect(() => run(start(), [0, bid(7)])).toThrow('SUIT_REQUIRED');
    const s = run(start(), [0, bid(7, 1)]);
    expect(() => run(s, [1, bid(7, 0)])).toThrow('BID_TOO_LOW');
    expect(() => run(s, [1, bid(7, 1)])).toThrow('BID_TOO_LOW');
    expect(run(s, [1, bid(7, 2)]).highBid).toMatchObject({ seat: 1, suit: 2 });
    expect(run(s, [1, bid(8, 0)]).highBid).toMatchObject({ seat: 1, tricks: 8, suit: 0 });
  });
  it('lets a player who passed bid again', () => {
    const s = run(start(), [0, PASS], [1, bid(7, 0)], [2, PASS], [3, PASS]);
    expect(s).toMatchObject({ phase: 'bidding', turn: 0 });
    expect(run(s, [0, bid(7, 3)]).highBid).toMatchObject({ seat: 0, suit: 3 });
  });
  it('ends after three passes in a row following a bid, and play starts with no trump step', () => {
    const s = run(start(), [0, bid(7, 0)], [1, PASS], [2, bid(8, 1)], [3, PASS], [0, PASS], [1, PASS]);
    expect(s).toMatchObject({ phase: 'playing', turn: 2, trump: 1 });
  });
  it('honours the no-re-entry house rule', () => {
    const s = run(start({ reentry: false }), [0, PASS], [1, bid(7, 0)], [2, bid(7, 1)], [3, PASS]);
    expect(s.turn).toBe(1);
  });
  it('honours the dealer-deals-again house rule', () => {
    const s = run(start({ dealerKeepsOnRedeal: true }), [0, PASS], [1, PASS], [2, PASS], [3, PASS]);
    expect(applySystem(s, { type: 'nextHand' }, seededRng(2)).dealer).toBe(3);
  });
  it('closes at once on 13 diamonds but not 13 clubs', () => {
    expect(run(start(), [0, bid(13, 3)]).phase).toBe('playing');
    expect(run(start(), [0, bid(13, 0)]).phase).toBe('bidding');
  });
});

describe('legalBids', () => {
  it('lists every option that beats the standing bid', () => {
    expect(legalBids(null, 'classic').map((o) => o.tricks)).toEqual([7, 8, 9, 10, 11, 12, 13]);
    expect(legalBids({ seat: 0, tricks: 11, suit: null }, 'classic').map((o) => o.tricks)).toEqual([12, 13]);
    expect(legalBids(null, 'egyptian')).toHaveLength(28);
    expect(legalBids({ seat: 0, tricks: 13, suit: 1 }, 'egyptian')).toEqual([{ tricks: 13, suit: 2 }, { tricks: 13, suit: 3 }]);
  });
});
