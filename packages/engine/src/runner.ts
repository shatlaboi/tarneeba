import { secureRng, type Rng } from './cards';
import { applyAction, applySystem, createGame, viewFor } from './game';
import { chooseAction, timeoutAction } from './bot';
import type { Difficulty, GameConfig, GameState, PlayerAction, PlayerView, Seat } from './types';

export interface Timing {
  /** Bot thinking time. */
  botMin: number;
  botMax: number;
  /** Pause for the dealing animation before the first turn of a hand. */
  deal: number;
  /** How long a finished trick stays on the table. */
  trick: number;
  redeal: number;
  /** Scoreboard time before the next hand starts by itself. null waits for every player. */
  hand: number | null;
  /** Turn limit for people. null means no limit. */
  turn: number | null;
  /** Turn limit once a player is away. */
  awayTurn: number;
}

export const DEFAULT_TIMING: Timing = {
  botMin: 550,
  botMax: 1150,
  deal: 2100,
  trick: 1250,
  redeal: 1800,
  hand: null,
  turn: null,
  awayTurn: 1500,
};

export interface RunnerSeat {
  bot: Difficulty | null;
  /** Disconnected, or missed two turns running. Moves are made for them until they act again. */
  away?: boolean;
}

export interface RunnerOptions {
  config: GameConfig;
  seats: RunnerSeat[];
  timing?: Partial<Timing>;
  rng?: Rng;
  /** Resume a saved game. */
  state?: GameState;
  onChange: () => void;
  now?: () => number;
}

const MISSES_BEFORE_AWAY = 2;

/**
 * Drives one table: runs bots, turn clocks and pauses, and applies people's moves.
 * The browser uses it for offline games and the server uses it for online rooms, so
 * both follow exactly the same path.
 */
export class TableRunner {
  state: GameState;
  readonly seats: RunnerSeat[];
  /** When the current turn or pause ends, in `now()` time. */
  deadline: number | null = null;
  /** Length of the current turn, for drawing the clock ring. */
  turnLength: number | null = null;
  ready: boolean[] = [false, false, false, false];

  private timer: ReturnType<typeof setTimeout> | null = null;
  private misses = [0, 0, 0, 0];
  private freshDeal: boolean;
  private stopped = false;
  private readonly timing: Timing;
  private readonly rng: Rng;
  private readonly now: () => number;

  constructor(private readonly opts: RunnerOptions) {
    this.timing = { ...DEFAULT_TIMING, ...opts.timing };
    this.rng = opts.rng ?? secureRng;
    this.now = opts.now ?? Date.now;
    this.seats = opts.seats.map((s) => ({ ...s }));
    this.freshDeal = !opts.state;
    this.state = opts.state ?? createGame(opts.config, this.rng);
  }

  start() {
    this.schedule();
    this.opts.onChange();
  }

  stop() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
  }

  view(seat: Seat): PlayerView {
    return viewFor(this.state, seat);
  }

  /** A person's move. Throws RuleError when it is illegal. */
  act(seat: Seat, action: PlayerAction) {
    this.apply(applyAction(this.state, seat, action));
    this.misses[seat] = 0;
    this.seats[seat].away = false;
  }

  /** A person is done with the scoreboard. */
  markReady(seat: Seat) {
    if (this.state.phase !== 'handDone') return;
    this.ready[seat] = true;
    if (this.everyoneReady()) this.system('nextHand');
    else this.opts.onChange();
  }

  setSeat(seat: Seat, patch: Partial<RunnerSeat>) {
    const before = this.seats[seat];
    const after = { ...before, ...patch };
    this.seats[seat] = after;
    if (!after.away) this.misses[seat] = 0;
    if (before.bot === after.bot && !!before.away === !!after.away) return;
    if (this.state.phase === 'handDone' && this.everyoneReady()) return this.system('nextHand');
    if (this.waitingOnTurn() && this.state.turn === seat) this.schedule();
    this.opts.onChange();
  }

  private everyoneReady() {
    return this.seats.every((s, i) => s.bot !== null || s.away || this.ready[i]);
  }

  private waitingOnTurn() {
    const p = this.state.phase;
    return p === 'bidding' || p === 'trump' || p === 'playing';
  }

  private apply(next: GameState) {
    this.state = next;
    this.schedule();
    this.opts.onChange();
  }

  private system(type: 'collect' | 'nextHand') {
    const next = applySystem(this.state, { type }, this.rng);
    if (type === 'nextHand') {
      this.freshDeal = true;
      this.ready = [false, false, false, false];
    }
    this.apply(next);
  }

  private after(ms: number, fn: () => void) {
    this.timer = setTimeout(() => {
      this.timer = null;
      if (!this.stopped) fn();
    }, ms);
  }

  private schedule() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.deadline = null;
    this.turnLength = null;
    if (this.stopped) return;
    const t = this.timing;
    switch (this.state.phase) {
      case 'trickDone':
        return this.after(t.trick, () => this.system('collect'));
      case 'redeal':
        return this.after(t.redeal, () => this.system('nextHand'));
      case 'handDone':
        if (t.hand !== null) {
          this.deadline = this.now() + t.hand;
          this.after(t.hand, () => this.system('nextHand'));
        }
        return;
      case 'gameOver':
        return;
    }
    const lead = this.freshDeal ? t.deal : 0;
    this.freshDeal = false;
    const seat = this.state.turn;
    const who = this.seats[seat];
    if (who.bot) {
      const think = t.botMin + this.rng() * (t.botMax - t.botMin);
      this.after(lead + think, () =>
        this.apply(applyAction(this.state, seat, chooseAction(this.view(seat), who.bot!, this.rng))),
      );
      return;
    }
    const limit = who.away ? t.awayTurn : t.turn;
    if (limit === null) return;
    this.turnLength = limit;
    this.deadline = this.now() + lead + limit;
    this.after(lead + limit, () => {
      if (!who.away && ++this.misses[seat] >= MISSES_BEFORE_AWAY) this.seats[seat].away = true;
      this.apply(applyAction(this.state, seat, timeoutAction(this.view(seat), this.rng)));
    });
  }
}
