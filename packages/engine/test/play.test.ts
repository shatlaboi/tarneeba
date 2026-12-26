import { describe, expect, it } from 'vitest';
import {
  applyAction, applySystem, legalCards, parseCard, parseCards, scoreHand, seededRng, sortHand, trickWinner, viewFor,
  type GameState, type Seat,
} from '../src';
import { fresh } from './helpers';

const [SPADES, HEARTS, DIAMONDS] = [1, 2, 3] as const;
const trick = (text: string) => parseCards(text).map((card, seat) => ({ seat: seat as Seat, card }));

describe('legal moves', () => {
  const hand = parseCards('As 4s Kh 2d');
  it('allows anything when leading', () => expect(legalCards(hand, [])).toEqual(hand));
  it('forces following suit', () => expect(legalCards(hand, trick('9s'))).toEqual(parseCards('As 4s')));
  it('frees a player with none of the suit', () => expect(legalCards(hand, trick('9c'))).toEqual(hand));
  it('is enforced by the engine, as is holding the card', () => {
    const s: GameState = {
      ...fresh(), phase: 'playing', trump: HEARTS, turn: 0, trick: [{ seat: 3, card: parseCard('9s') }],
      hands: [hand, [], [], []], highBid: { seat: 3, tricks: 7, suit: HEARTS },
    };
    expect(() => applyAction(s, 0, { type: 'play', card: parseCard('Kh') })).toThrow('MUST_FOLLOW_SUIT');
    expect(() => applyAction(s, 0, { type: 'play', card: parseCard('Qs') })).toThrow('CARD_NOT_HELD');
    const next = applyAction(s, 0, { type: 'play', card: parseCard('4s') });
    expect(next.turn).toBe(1);
    expect(s.hands[0]).toHaveLength(4); // the previous state is untouched
  });
});

describe('trick resolution', () => {
  it('goes to the highest card of the led suit', () => expect(trickWinner(trick('9s Ks Ad 10s'), HEARTS).seat).toBe(1));
  it('goes to the highest trump when any was played', () => expect(trickWinner(trick('As 2h Ks 5h'), HEARTS).seat).toBe(3));
  it('treats the ace as high and the 2 as low', () => expect(trickWinner(trick('2c Kc Ac 3c'), SPADES).seat).toBe(2));
  it('gives an off-suit ace nothing', () => expect(trickWinner(trick('2c Ad Ah As'), null).seat).toBe(0));
  it('makes the winner lead next', () => {
    let s: GameState = {
      ...fresh(), phase: 'playing', trump: DIAMONDS, turn: 1, highBid: { seat: 1, tricks: 7, suit: DIAMONDS },
      hands: ['2s 3c', '5s 4c', '6s 5c', '2d 6c'].map(parseCards),
    };
    for (const [seat, c] of [[1, '5s'], [2, '6s'], [3, '2d'], [0, '2s']] as const) s = applyAction(s, seat, { type: 'play', card: parseCard(c) });
    expect(s).toMatchObject({ phase: 'trickDone', turn: 3 });
    expect(() => applyAction(s, 3, { type: 'play', card: parseCard('6c') })).toThrow('WRONG_PHASE');
    s = applySystem(s, { type: 'collect' }, seededRng(1));
    expect(s).toMatchObject({ phase: 'playing', turn: 3, won: [0, 1], trick: [] });
    expect(s.tricks[0]).toMatchObject({ leader: 1, winner: 3 });
  });
});

describe('scoring', () => {
  it('pays the tricks actually taken on a made bid', () => expect(scoreHand(0, 7, [9, 4])).toEqual({ points: [9, 0], outcome: 'made' }));
  it('charges the bid on a failed one and pays opponents their tricks', () =>
    expect(scoreHand(1, 9, [5, 8])).toEqual({ points: [5, -9], outcome: 'failed' }));
  it('pays 16 for all 13 without bidding 13', () => expect(scoreHand(2, 8, [13, 0])).toEqual({ points: [16, 0], outcome: 'kaboot' }));
  it('pays 26 for bidding and taking 13', () => expect(scoreHand(3, 13, [0, 13])).toEqual({ points: [0, 26], outcome: 'kabootBid' }));
  it('charges 16 for a failed 13', () => expect(scoreHand(0, 13, [12, 1])).toEqual({ points: [-16, 1], outcome: 'kabootFailed' }));
  it('can switch the 16-point bonus off', () => expect(scoreHand(0, 7, [13, 0], false).points).toEqual([13, 0]));
  it('pays nothing extra when the defenders take everything', () => expect(scoreHand(0, 7, [0, 13]).points).toEqual([-7, 13]));

  const lastTrick = (scores: [number, number], won: [number, number], target: 31 | 41 | 61 = 41): GameState => {
    const s = fresh({ target });
    return {
      ...s, scores, won, phase: 'trickDone', trump: SPADES, highBid: { seat: 0, tricks: 7, suit: SPADES }, hands: [[], [], [], []],
      trick: trick('As 2s 3s 4s'), tricks: Array.from({ length: 12 }, () => ({ leader: 0 as Seat, cards: trick('As 2s 3s 4s'), winner: 0 as Seat })),
    };
  };
  const finish = (s: GameState) => applySystem(s, { type: 'collect' }, seededRng(1));
  it('allows negative scores', () => expect(finish(lastTrick([0, 0], [4, 8])).scores).toEqual([-7, 8]));
  it('ends the match exactly at the target', () => {
    expect(finish(lastTrick([34, 20], [6, 6]))).toMatchObject({ phase: 'gameOver', winner: 0, scores: [41, 20] });
    expect(finish(lastTrick([33, 20], [6, 6]))).toMatchObject({ phase: 'handDone', winner: null });
    expect(finish(lastTrick([34, 20], [6, 6], 61)).phase).toBe('handDone');
  });
  it('lets defenders win the match on a failed bid', () =>
    expect(finish(lastTrick([10, 35], [5, 7]))).toMatchObject({ phase: 'gameOver', winner: 1, scores: [3, 42] }));
});

describe('views', () => {
  it('hold the viewer’s hand and nothing about anyone else’s', () => {
    const s = fresh();
    for (const seat of [0, 1, 2, 3] as Seat[]) {
      const view = viewFor(s, seat);
      expect(view.hand).toEqual(s.hands[seat]);
      expect('hands' in view).toBe(false);
      expect(view.handCounts).toEqual([13, 13, 13, 13]);
    }
  });
  it('sorts by suit then rank, alternating colours', () =>
    expect(sortHand(parseCards('2c Ad Ks As 3h Kh'))).toEqual(parseCards('As Ks Kh 3h 2c Ad')));
});
