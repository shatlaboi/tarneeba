/**
 * npm run simulate                 full matches between every pairing of bot levels
 * npm run simulate -- calibrate    refit the hand-strength weights
 */
import { appendFileSync, writeFileSync } from 'node:fs';
import {
  applyAction, applySystem, chooseAction, createGame, dealHands, DEFAULT_CONFIG, seededRng, viewFor,
  type Difficulty, type GameConfig, type GameState, type Mode, type Suit,
} from '../src';
import { bestTrump, features } from '../src/bot/evaluate';
import { playOut } from '../src/bot/rollout';

export function playMatch(config: GameConfig, levels: Difficulty[], seed: number): GameState {
  const rng = seededRng(seed);
  let s = createGame(config, rng);
  for (let guard = 0; s.phase !== 'gameOver'; guard++) {
    if (guard > 50000) throw new Error('match never ended');
    if (s.phase === 'trickDone') s = applySystem(s, { type: 'collect' }, rng);
    else if (s.phase === 'handDone' || s.phase === 'redeal') s = applySystem(s, { type: 'nextHand' }, rng);
    else s = applyAction(s, s.turn, chooseAction(viewFor(s, s.turn), levels[s.turn], rng));
  }
  return s;
}

if (process.argv[2] === 'calibrate') {
  const rng = seededRng(7);
  const out = process.argv[3] ?? '/tmp/calibration.csv';
  writeFileSync(out, '');
  let rows = '';
  for (let i = 0; i < 60000; i++) {
    const hands = dealHands(rng);
    const trump = (rng() < 0.75 ? bestTrump(hands[0]).suit : Math.floor(rng() * 4)) as Suit;
    const f = features(hands[0], trump);
    const t = { hands, trump, trick: [], turn: 0, won: [0, 0] as [number, number], gone: new Uint8Array(52) };
    playOut(t, 0);
    rows += [...f, t.won[0]].join(',') + '\n';
  }
  appendFileSync(out, rows);
  console.log(`wrote ${out}: feature columns, then tricks taken. Fit by ordinary least squares.`);
} else {
  const n = Number(process.argv[2] ?? 200);
  for (const mode of ['classic', 'egyptian'] as Mode[]) {
    for (const [a, b] of [['medium', 'easy'], ['hard', 'easy'], ['hard', 'medium'], ['hard', 'hard']] as Difficulty[][]) {
      let wins = 0; let hands = 0; let made = 0; let kaboot = 0; let slowest = 0; const bids: number[] = [];
      const t0 = Date.now();
      for (let i = 0; i < n; i++) {
        const swap = i % 2; // each side sits in both team positions
        const t1 = Date.now();
        const s = playMatch({ ...DEFAULT_CONFIG, mode }, swap ? [b, a, b, a] : [a, b, a, b], 1000 + i);
        slowest = Math.max(slowest, Date.now() - t1);
        if ((s.winner === 0) !== !!swap) wins++;
        hands += s.results.length;
        for (const r of s.results) {
          if (r.points[r.bid.seat % 2] > 0) made++;
          if (r.outcome.startsWith('kaboot') && r.outcome !== 'kabootFailed') kaboot++;
          bids[r.bid.tricks] = (bids[r.bid.tricks] ?? 0) + 1;
        }
      }
      console.log(
        `${mode.padEnd(9)} ${a} v ${b}: ${a} won ${((100 * wins) / n).toFixed(0)}% of ${n}; ` +
        `${(hands / n).toFixed(1)} hands/match, ${((100 * made) / hands).toFixed(0)}% contracts made, ${kaboot} kaboots, ` +
        `bids 7–13: ${[7, 8, 9, 10, 11, 12, 13].map((x) => bids[x] ?? 0).join('/')}, ${((Date.now() - t0) / n).toFixed(0)} ms/match`,
      );
    }
  }
}
