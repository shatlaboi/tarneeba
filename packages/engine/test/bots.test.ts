import { describe, expect, it } from 'vitest';
import {
  cardName, chooseAction, DEFAULT_CONFIG, DEFAULT_HOUSE, parseCard, parseCards, seededRng, suitOf, timeoutAction, viewFor,
  type Difficulty, type GameConfig,
} from '../src';
import { deduce, guessHands } from '../src/bot/knowledge';
import { fresh, playingView, simulate } from './helpers';

const played = (view: Parameters<typeof chooseAction>[0], level: Difficulty, seed = 1) => {
  const a = chooseAction(view, level, seededRng(seed));
  if (a.type !== 'play') throw new Error('expected a card');
  return cardName(a.card);
};

describe('card knowledge', () => {
  const view = playingView({
    seat: 0, hand: 'As Ks 4s 3h 2h 9c 8c 7c 5d 4d 3d 2d', trump: 2, bidder: 1,
    tricks: [[[1, '5s'], [2, '6s'], [3, 'Jd'], [0, 'Qs']]],
  });
  it('notes who failed to follow suit', () => {
    const k = deduce(view);
    expect(k.voids[3]).toEqual([false, true, false, false]);
    expect(k.voids[2]).toEqual([false, false, false, false]);
    expect(k.unseen).toHaveLength(36);
  });
  it('only imagines deals that respect voids and hand sizes', () => {
    const k = deduce(view);
    const rng = seededRng(3);
    for (let i = 0; i < 200; i++) {
      const g = guessHands(view, k, rng);
      expect(g.map((h) => h.length)).toEqual([12, 12, 12, 12]);
      expect(g[3].some((c) => suitOf(c) === 1)).toBe(false);
      expect(new Set(g.flat()).size).toBe(48);
    }
  });
});

describe('hard bot', () => {
  it('does not overtake a partner who already has the trick', () => {
    // Partner's ace is winning and we are last to play.
    const v = playingView({
      seat: 0, hand: 'Ks 3s Ah Kh Qh 7h 6c 5c 4c 9d 8d 7d 2d', trump: 2, bidder: 1, trick: [[1, '5s'], [2, 'As'], [3, '6s']],
    });
    expect(played(v, 'hard')).toBe('3♠');
  });
  it('does not waste a trump on a partner’s winner', () => {
    const v = playingView({
      seat: 0, hand: 'Ah Kh 7h 2h 6c 5c 4c 3c 9d 8d 7d 3d 2d', trump: 2, bidder: 1, trick: [[1, '5s'], [2, 'As'], [3, '6s']],
    });
    expect(suitOf(parseCard(played(v, 'hard').replace('♣', 'c').replace('♦', 'd').replace('♥', 'h')))).not.toBe(2);
  });
  it('ruffs with its smallest trump when the opponents are winning', () => {
    const v = playingView({
      seat: 0, hand: 'Ah Kh 7h 3h 6c 5c 4c 3c 9d 8d 7d 3d 2d', trump: 2, bidder: 0, trick: [[1, 'As'], [2, '4s'], [3, '6s']],
    });
    expect(played(v, 'hard')).toBe('3♥');
  });
  it('draws the opponents’ trumps when holding the contract with long solid trumps', () => {
    const v = playingView({ seat: 0, hand: 'Ah Kh Qh Jh 10h 9h As Ks Ac Kc 3d 2d 4d', trump: 2, bidder: 0, bid: 9 });
    expect(['A♥', 'K♥', 'Q♥', 'J♥', '10♥', '9♥']).toContain(played(v, 'hard'));
  });
  it('bids strong hands and passes weak ones', () => {
    const at = (hand: string) => ({ ...viewFor(fresh(), 0), hand: parseCards(hand) });
    expect(chooseAction(at('As Ks Qs Js 9s 8s Ah Kh 4h 3c 2c Ad 5d'), 'hard', seededRng(1)).type).toBe('bid');
    expect(chooseAction(at('9s 7s 5s 3s 8h 6h 4h 9c 7c 5c 8d 6d 4d'), 'hard', seededRng(1)).type).toBe('pass');
  });
});

describe('timeouts', () => {
  it('pass in the auction and play a legal card in play', () => {
    expect(timeoutAction(viewFor(fresh(), 0))).toEqual({ type: 'pass' });
    const v = playingView({ seat: 0, hand: 'Ks 3s Ah Kh Qh 7h 6c 5c 4c 9d 8d 7d 2d', trump: 2, bidder: 1, trick: [[3, '6s']] });
    const a = timeoutAction(v);
    expect(a.type === 'play' && suitOf(a.card)).toBe(1);
  });
});

describe('complete matches', () => {
  // Every move of every match is checked for revokes, lost cards and dealer rotation.
  const configs: [string, GameConfig][] = [
    ['classic to 31', { ...DEFAULT_CONFIG, target: 31 }],
    ['classic to 41', DEFAULT_CONFIG],
    ['classic to 61', { ...DEFAULT_CONFIG, target: 61 }],
    ['Egyptian', { ...DEFAULT_CONFIG, mode: 'egyptian' }],
    ['Egyptian with every house rule flipped', {
      ...DEFAULT_CONFIG, mode: 'egyptian', house: { reentry: !DEFAULT_HOUSE.reentry, kabootBonus: false, dealerKeepsOnRedeal: true },
    }],
  ];
  it.each(configs)('%s: 300 matches finish with a legal result', (_, cfg) => {
    for (let i = 0; i < 300; i++) {
      const s = simulate(cfg, i % 2 ? ['easy', 'medium', 'easy', 'medium'] : ['medium', 'easy', 'medium', 'easy'], i);
      expect(s.scores[s.winner!]).toBeGreaterThanOrEqual(cfg.target);
      expect(s.scores[1 - s.winner!]).toBeLessThan(cfg.target);
      for (const r of s.results) expect(r.tricks[0] + r.tricks[1]).toBe(13);
    }
  });
  it('hard bots finish matches too', () => {
    for (let i = 0; i < 6; i++) simulate(configs[i % 2 ? 1 : 3][1], ['hard', 'hard', 'hard', 'hard'], i);
  });
  it('better bots win more', () => {
    const rate = (a: Difficulty, b: Difficulty, n: number) => {
      let wins = 0;
      for (let i = 0; i < n; i++) if (simulate(DEFAULT_CONFIG, i % 2 ? [b, a, b, a] : [a, b, a, b], i).winner === i % 2) wins++;
      return wins / n;
    };
    expect(rate('medium', 'easy', 300)).toBeGreaterThan(0.7);
    expect(rate('hard', 'easy', 30)).toBeGreaterThan(0.65);
  });
});
