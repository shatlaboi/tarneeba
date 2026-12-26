import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, seededRng, TableRunner, type RunnerSeat, type Timing } from '../src';

const bots = (n: number): RunnerSeat[] => [0, 1, 2, 3].map((i) => ({ bot: i < 4 - n ? null : 'medium' }));
const table = (seats: RunnerSeat[], timing: Partial<Timing> = {}, seed = 3) =>
  new TableRunner({ config: DEFAULT_CONFIG, seats, timing, rng: seededRng(seed), onChange: () => {} });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('table runner', () => {
  it('runs a full match of bots by itself', () => {
    const t = table(bots(4), { hand: 5000 });
    t.start();
    vi.advanceTimersByTime(3 * 3600_000);
    expect(t.state.phase).toBe('gameOver');
  });
  it('waits for a person with no clock, and plays for them when the clock runs out', () => {
    const slow = table(bots(3));
    slow.start();
    vi.advanceTimersByTime(3600_000);
    expect(slow.state.turn).toBe(0);
    const clocked = table(bots(3), { turn: 20_000, hand: 5000 });
    clocked.start();
    vi.advanceTimersByTime(5 * 3600_000);
    expect(clocked.state.phase).toBe('gameOver');
    expect(clocked.seats[0].away).toBe(true);
  });
  it('welcomes a player back when they act', () => {
    const t = table(bots(0), { turn: 20_000 });
    t.start();
    const seat = t.state.turn;
    t.setSeat(seat, { away: true });
    t.act(seat, { type: 'bid', tricks: 7 });
    expect(t.seats[seat].away).toBe(false);
  });
  it('starts the next hand when all connected people are ready', () => {
    const t = table(bots(2), { hand: null });
    t.state = { ...t.state, phase: 'handDone' };
    t.markReady(0);
    expect(t.state.phase).toBe('handDone');
    t.markReady(1);
    expect(t.state).toMatchObject({ phase: 'bidding', handNo: 2 });
  });
  it('stops making moves once stopped', () => {
    const t = table(bots(4));
    t.start();
    t.stop();
    const v = t.state.version;
    vi.advanceTimersByTime(60_000);
    expect(t.state.version).toBe(v);
  });
});
