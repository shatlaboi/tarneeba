import { randomUUID } from 'node:crypto';
import { TableRunner, teamOf, type Difficulty, type PlayerAction, type Seat, type Timing } from '@tarneeba/engine';
import type { ErrorCode, GameSnapshot, RoomSettings, RoomSnapshot } from '@tarneeba/protocol';
import type { FinishedMatch, Player } from './store';

export class RoomError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
  }
}

interface Person {
  kind: 'person';
  player: Player;
  connected: boolean;
}
interface Bot {
  kind: 'bot';
  name: string;
  avatar: number;
  level: Difficulty;
}
type Occupant = Person | Bot;

interface Tally {
  made: number;
  failed: number;
  kaboots: number;
}

export interface RoomHooks {
  room(playerId: string, snapshot: RoomSnapshot): void;
  game(playerId: string, snapshot: GameSnapshot): void;
  finished(match: FinishedMatch): void;
  empty(room: Room): void;
}

/** Shorter pauses for tests. */
export interface RoomPace {
  timing?: Partial<Timing>;
  /** Wait after a lost connection before moves are made for the player. */
  awayAfter: number;
  /** How long a disconnected player keeps a lobby seat. */
  lobbyHold: number;
  /** How long a game with nobody connected is kept. */
  emptyHold: number;
}
export const DEFAULT_PACE: RoomPace = { awayAfter: 12_000, lobbyHold: 90_000, emptyHold: 180_000 };

const BOT_NAMES = ['Zeinab', 'Hassan', 'Nadia', 'Farouk', 'Samira', 'Mahrous', 'Shadia', 'Fathy'];
const SEATS: Seat[] = [0, 1, 2, 3];

/** One table: who sits where, the running match, and the rematch vote. All rules live in the engine. */
export class Room {
  stage: RoomSnapshot['stage'] = 'lobby';
  private seats: (Occupant | null)[] = [null, null, null, null];
  private hostId = '';
  private runner: TableRunner | null = null;
  private matchId = '';
  private startedAt = new Date();
  private countedHands = 0;
  private tallies = new Map<string, Tally>();
  private quitters: { seat: Seat; player: Player }[] = [];
  private votes = new Set<string>();
  private timers = new Map<string, NodeJS.Timeout>();
  private emptyTimer: NodeJS.Timeout | null = null;

  constructor(
    readonly code: string,
    readonly kind: 'private' | 'public',
    private settings: RoomSettings,
    private readonly hooks: RoomHooks,
    private readonly pace: RoomPace = DEFAULT_PACE,
  ) {}

  // ── People ────────────────────────────────────────────────────────────────

  seatOf(playerId: string): Seat | null {
    const i = this.seats.findIndex((s) => s?.kind === 'person' && s.player.id === playerId);
    return i < 0 ? null : (i as Seat);
  }

  private mustSeat(playerId: string): Seat {
    const seat = this.seatOf(playerId);
    if (seat === null) throw new RoomError('NOT_IN_ROOM');
    return seat;
  }

  private people(): { seat: Seat; person: Person }[] {
    return SEATS.flatMap((seat) => {
      const s = this.seats[seat];
      return s?.kind === 'person' ? [{ seat, person: s }] : [];
    });
  }

  /** Seats a player: an empty chair first, otherwise a bot gives up its place. */
  join(player: Player) {
    if (this.seatOf(player.id) !== null) return this.connection(player.id, true);
    // Offer the chair opposite the host first, so two friends start as partners.
    const host = this.seatOf(this.hostId) ?? 0;
    const order = [host, (host + 2) % 4, (host + 1) % 4, (host + 3) % 4] as Seat[];
    const seat = order.find((s) => !this.seats[s]) ?? order.find((s) => this.seats[s]?.kind === 'bot');
    if (seat === undefined) throw new RoomError('ROOM_FULL');
    this.seats[seat] = { kind: 'person', player, connected: true };
    if (!this.hostId) this.hostId = player.id;
    if (this.stage === 'playing') this.runner!.setSeat(seat, { bot: null, away: false });
    this.keepAlive();
    this.broadcast();
  }

  leave(playerId: string) {
    const seat = this.mustSeat(playerId);
    const person = this.seats[seat] as Person;
    this.clearTimer(playerId);
    this.votes.delete(playerId);
    this.seats[seat] = null;
    if (this.stage === 'playing') {
      this.quitters.push({ seat, player: person.player });
      this.seats[seat] = this.makeBot();
    }
    const others = this.people();
    if (!others.length) return this.close();
    if (this.hostId === playerId) this.hostId = (others.find((o) => o.person.connected) ?? others[0]).person.player.id;
    if (this.stage === 'playing') this.runner!.setSeat(seat, { bot: this.settings.botLevel, away: false });
    this.keepAlive();
    this.checkRematch();
    this.broadcast();
  }

  /** Called when a player's connection drops or returns. Their seat is kept for them. */
  connection(playerId: string, connected: boolean) {
    const seat = this.seatOf(playerId);
    if (seat === null) return;
    (this.seats[seat] as Person).connected = connected;
    this.clearTimer(playerId);
    if (connected) {
      if (this.stage === 'playing') this.runner!.setSeat(seat, { away: false });
    } else if (this.stage === 'playing') {
      this.timers.set(playerId, setTimeout(() => {
        this.runner?.setSeat(seat, { away: true });
        this.broadcastRoom();
      }, this.pace.awayAfter));
    } else {
      this.timers.set(playerId, setTimeout(() => this.seatOf(playerId) !== null && this.leave(playerId), this.pace.lobbyHold));
    }
    this.keepAlive();
    this.broadcast();
  }

  rename(player: Player) {
    const seat = this.seatOf(player.id);
    if (seat === null) return;
    (this.seats[seat] as Person).player = player;
    this.broadcastRoom();
  }

  private clearTimer(playerId: string) {
    clearTimeout(this.timers.get(playerId));
    this.timers.delete(playerId);
  }

  private keepAlive() {
    if (this.emptyTimer) clearTimeout(this.emptyTimer);
    this.emptyTimer = null;
    if (!this.people().some((p) => p.person.connected)) this.emptyTimer = setTimeout(() => this.close(), this.pace.emptyHold);
  }

  close() {
    this.runner?.stop();
    this.runner = null;
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
    if (this.emptyTimer) clearTimeout(this.emptyTimer);
    this.hooks.empty(this);
  }

  // ── Lobby ─────────────────────────────────────────────────────────────────

  private hostOnly(playerId: string) {
    this.mustSeat(playerId);
    if (playerId !== this.hostId) throw new RoomError('HOST_ONLY');
    if (this.stage === 'playing') throw new RoomError('GAME_RUNNING');
  }

  sit(playerId: string, to: Seat) {
    const from = this.mustSeat(playerId);
    if (this.stage === 'playing') throw new RoomError('GAME_RUNNING');
    if (from === to) return;
    if (this.seats[to]?.kind === 'person') throw new RoomError('SEAT_TAKEN');
    this.swap(from, to);
  }

  /** Host's shortcut for picking a teammate when the table is already full. */
  makePartner(playerId: string, seat: Seat) {
    this.hostOnly(playerId);
    const mine = this.mustSeat(playerId);
    if (seat !== mine) this.swap(seat, ((mine + 2) % 4) as Seat);
  }

  private swap(a: Seat, b: Seat) {
    [this.seats[a], this.seats[b]] = [this.seats[b], this.seats[a]];
    this.broadcastRoom();
  }

  kick(playerId: string, seat: Seat): string {
    this.hostOnly(playerId);
    const s = this.seats[seat];
    if (s?.kind !== 'person' || s.player.id === playerId) throw new RoomError('BAD_REQUEST');
    this.leave(s.player.id);
    return s.player.id;
  }

  configure(playerId: string, settings: RoomSettings) {
    this.hostOnly(playerId);
    this.settings = settings;
    for (const s of this.seats) if (s?.kind === 'bot') s.level = settings.botLevel;
    this.broadcastRoom();
  }

  setBot(playerId: string, seat: Seat, level: Difficulty | null) {
    this.hostOnly(playerId);
    if (this.seats[seat]?.kind === 'person') throw new RoomError('SEAT_TAKEN');
    this.seats[seat] = level ? { ...this.makeBot(), level } : null;
    this.broadcastRoom();
  }

  fill(playerId: string) {
    this.hostOnly(playerId);
    this.fillEmpty();
    this.broadcastRoom();
  }

  private fillEmpty() {
    for (const s of SEATS) this.seats[s] ??= this.makeBot();
  }

  private makeBot(): Bot {
    const used = new Set(this.seats.map((s) => (s?.kind === 'bot' ? s.name : '')));
    const i = BOT_NAMES.findIndex((n) => !used.has(n));
    return { kind: 'bot', name: BOT_NAMES[i], avatar: (i + 4) % 12, level: this.settings.botLevel };
  }

  // ── Match ─────────────────────────────────────────────────────────────────

  start(playerId: string) {
    this.hostOnly(playerId);
    if (this.seats.some((s) => !s)) throw new RoomError('SEATS_EMPTY');
    this.begin();
  }

  /** Starts a matchmade table, with bots in any chair still empty. */
  startNow() {
    this.fillEmpty();
    this.begin();
  }

  private begin() {
    this.stage = 'playing';
    this.matchId = randomUUID();
    this.startedAt = new Date();
    this.countedHands = 0;
    this.tallies.clear();
    this.quitters = [];
    this.votes.clear();
    this.runner?.stop();
    this.runner = new TableRunner({
      config: this.settings.config,
      seats: this.seats.map((s) => (s!.kind === 'bot' ? { bot: s!.level } : { bot: null, away: !(s as Person).connected })),
      timing: { turn: this.settings.turnSeconds * 1000, hand: 15_000, awayTurn: 1800, ...this.pace.timing },
      onChange: () => this.onGameChange(),
    });
    this.broadcastRoom();
    this.runner.start();
  }

  act(playerId: string, action: PlayerAction) {
    const seat = this.mustSeat(playerId);
    if (!this.runner || this.stage !== 'playing') throw new RoomError('WRONG_PHASE');
    const wasAway = this.runner.seats[seat].away;
    this.runner.act(seat, action);
    if (wasAway) this.broadcastRoom();
  }

  ready(playerId: string) {
    this.runner?.markReady(this.mustSeat(playerId));
  }

  voteRematch(playerId: string, yes: boolean) {
    this.mustSeat(playerId);
    if (this.stage !== 'over') throw new RoomError('WRONG_PHASE');
    if (yes) this.votes.add(playerId);
    else this.votes.delete(playerId);
    if (!this.checkRematch()) this.broadcastRoom();
  }

  /** Everyone still connected has to agree. Bots always do. */
  private checkRematch(): boolean {
    if (this.stage !== 'over') return false;
    const here = this.people().filter((p) => p.person.connected);
    if (!here.length || !here.every((p) => this.votes.has(p.person.player.id))) return false;
    this.startNow();
    return true;
  }

  private onGameChange() {
    const { state } = this.runner!;
    while (this.countedHands < state.results.length) {
      const r = state.results[this.countedHands++];
      const made = r.points[teamOf(r.bid.seat)] > 0;
      for (const { seat, person } of this.people()) {
        const t = this.tallies.get(person.player.id) ?? { made: 0, failed: 0, kaboots: 0 };
        if (seat === r.bid.seat) made ? t.made++ : t.failed++;
        if (r.tricks[teamOf(seat)] === 13) t.kaboots++;
        this.tallies.set(person.player.id, t);
      }
    }
    if (state.phase === 'gameOver' && this.stage === 'playing') {
      this.stage = 'over';
      this.hooks.finished(this.summary());
      this.broadcastRoom();
    }
    this.broadcastGame();
  }

  private summary(): FinishedMatch {
    const { state } = this.runner!;
    const counts = (id: string) => {
      const t = this.tallies.get(id) ?? { made: 0, failed: 0, kaboots: 0 };
      return { bidsMade: t.made, bidsFailed: t.failed, kaboots: t.kaboots };
    };
    const seated = SEATS.map((seat) => {
      const s = this.seats[seat]!;
      const won = teamOf(seat) === state.winner;
      return s.kind === 'bot'
        ? { seat, playerId: null, nickname: s.name, leftEarly: false, won, ...counts('') }
        : { seat, playerId: s.player.id, nickname: s.player.nickname, leftEarly: false, won, ...counts(s.player.id) };
    });
    // Walking out counts as a loss, unless the player came back and finished.
    const back = new Set(seated.map((p) => p.playerId));
    const left = new Map(this.quitters.filter((q) => !back.has(q.player.id)).map((q) => [q.player.id, q]));
    return {
      id: this.matchId, mode: state.config.mode, target: state.config.target, scores: state.scores, winner: state.winner!,
      hands: state.results, startedAt: this.startedAt,
      players: [
        ...seated,
        ...[...left.values()].map(({ seat, player }) => ({
          seat, playerId: player.id, nickname: player.nickname, leftEarly: true, won: false, ...counts(player.id),
        })),
      ],
    };
  }

  // ── Broadcasting ──────────────────────────────────────────────────────────

  get allowsReactions() {
    return this.settings.reactions;
  }
  playerIds(): string[] {
    return this.people().map((p) => p.person.player.id);
  }

  private broadcast() {
    this.broadcastRoom();
    this.broadcastGame();
  }

  private broadcastRoom() {
    for (const { seat, person } of this.people()) this.hooks.room(person.player.id, this.snapshot(seat));
  }

  /** Each player is sent their own view, built from the state with every other hand removed. */
  private broadcastGame() {
    if (!this.runner || this.stage === 'lobby') return;
    for (const { seat, person } of this.people()) {
      if (person.connected) this.hooks.game(person.player.id, this.gameFor(seat));
    }
  }

  private gameFor(seat: Seat): GameSnapshot {
    const r = this.runner!;
    return {
      view: r.view(seat),
      msLeft: r.deadline === null ? null : Math.max(0, r.deadline - Date.now()),
      turnMs: r.turnLength,
      ready: r.ready,
    };
  }

  private snapshot(you: Seat): RoomSnapshot {
    return {
      code: this.code, kind: this.kind, stage: this.stage, settings: this.settings, you,
      host: this.seatOf(this.hostId) ?? you,
      rematch: SEATS.map((s) => {
        const o = this.seats[s];
        return o?.kind === 'bot' || (o?.kind === 'person' && this.votes.has(o.player.id));
      }),
      seats: SEATS.map((s) => {
        const o = this.seats[s];
        if (!o) return { name: null, avatar: 0, bot: null, connected: false, away: false, host: false };
        if (o.kind === 'bot') return { name: o.name, avatar: o.avatar, bot: o.level, connected: true, away: false, host: false };
        return {
          name: o.player.nickname, avatar: o.player.avatar, bot: null, connected: o.connected,
          away: this.stage === 'playing' && !!this.runner?.seats[s].away, host: o.player.id === this.hostId,
        };
      }),
    };
  }
}
