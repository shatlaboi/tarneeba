import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { PgStore } from '../src/pgStore';
import { MemoryStore, type FinishedMatch, type Store } from '../src/store';

const match = (ids: string[], winner: 0 | 1, extra: Partial<FinishedMatch> = {}): FinishedMatch => ({
  id: randomUUID(), mode: 'classic', target: 41, scores: winner === 0 ? [44, 12] : [-3, 41], winner, hands: [], startedAt: new Date(),
  players: ids.map((playerId, seat) => ({
    seat, playerId, nickname: `P${seat}`, leftEarly: false, won: seat % 2 === winner, bidsMade: seat === 0 ? 2 : 0, bidsFailed: seat === 1 ? 1 : 0,
    kaboots: seat === 0 ? 1 : 0,
  })),
  ...extra,
});

function behaves(make: () => Promise<Store>) {
  it('finds a player by token, and keeps profile changes', async () => {
    const s = await make();
    const token = randomUUID();
    const p = await s.createPlayer(token, 'منى', 3);
    await s.updatePlayer({ ...p, nickname: 'Mona' });
    expect(await s.findPlayer(token)).toMatchObject({ id: p.id, nickname: 'Mona', avatar: 3 });
    expect(await s.findPlayer('nope')).toBeNull();
    await s.close();
  });
  it('adds up wins, bids, kaboots, streaks and history', async () => {
    const s = await make();
    const ids: string[] = [];
    for (let i = 0; i < 4; i++) ids.push((await s.createPlayer(randomUUID(), `P${i}`, 0)).id);
    await s.recordMatch(match(ids, 0));
    await s.recordMatch(match(ids, 0));
    await s.recordMatch(match(ids, 1));
    const a = await s.stats(ids[0]);
    expect(a).toMatchObject({ games: 3, wins: 2, losses: 1, bidsMade: 6, bidsFailed: 0, kaboots: 3, streak: 0, bestStreak: 2 });
    expect(a.history).toHaveLength(3);
    expect(a.history[0]).toMatchObject({ won: false, us: -3, them: 41, partner: 'P2', opponents: ['P1', 'P3'] });
    expect(await s.stats(ids[1])).toMatchObject({ games: 3, wins: 1, bidsFailed: 3, streak: 1, bestStreak: 1 });
    await s.close();
  });
}

describe('memory store', () => behaves(async () => new MemoryStore()));

// Runs against a real database: TEST_DATABASE_URL=postgres://… npm test
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('Postgres store', () => {
  behaves(async () => {
    const s = new PgStore(url!);
    await s.migrate();
    return s;
  });
  it('survives four matches finishing at once', async () => {
    const s = new PgStore(url!);
    await s.migrate();
    const ids: string[] = [];
    for (let i = 0; i < 4; i++) ids.push((await s.createPlayer(randomUUID(), `P${i}`, 0)).id);
    await Promise.all([ids, ids.slice().reverse(), ids, ids.slice().reverse()].map((x) => s.recordMatch(match(x, 0))));
    expect((await s.stats(ids[0])).games).toBe(4);
    await s.close();
  });
});
