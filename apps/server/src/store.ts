import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import type { HandResult, Mode, Team } from '@tarneeba/engine';
import { EMPTY_STATS, type MatchRecord, type PlayerStats } from '@tarneeba/protocol';

export interface Player {
  id: string;
  nickname: string;
  avatar: number;
}

export interface FinishedPlayer {
  seat: number;
  /** null for bots. */
  playerId: string | null;
  nickname: string;
  leftEarly: boolean;
  won: boolean;
  bidsMade: number;
  bidsFailed: number;
  kaboots: number;
}
export interface FinishedMatch {
  id: string;
  mode: Mode;
  target: number;
  scores: [number, number];
  winner: Team;
  hands: HandResult[];
  startedAt: Date;
  players: FinishedPlayer[];
}

export interface Store {
  findPlayer(tokenHash: string): Promise<Player | null>;
  createPlayer(tokenHash: string, nickname: string, avatar: number): Promise<Player>;
  updatePlayer(player: Player): Promise<void>;
  recordMatch(match: FinishedMatch): Promise<void>;
  stats(playerId: string): Promise<PlayerStats>;
  close(): Promise<void>;
}

const HISTORY_LENGTH = 30;

/** Match history line as one player saw it. */
function toRecord(
  m: { id: string; endedAt: number; mode: Mode; target: number; scores: [number, number]; hands: number },
  me: { seat: number; won: boolean },
  seated: { seat: number; nickname: string; leftEarly: boolean }[],
): MatchRecord {
  const name = (seat: number) => seated.find((p) => p.seat === seat % 4 && !p.leftEarly)?.nickname ?? '–';
  const team = me.seat % 2;
  return {
    id: m.id, endedAt: m.endedAt, mode: m.mode, target: m.target, hands: m.hands, won: me.won,
    us: m.scores[team], them: m.scores[1 - team],
    partner: name(me.seat + 2), opponents: [name(me.seat + 1), name(me.seat + 3)],
  };
}

/** Keeps everything in memory. Used when no database is configured, and in tests. */
export class MemoryStore implements Store {
  private players = new Map<string, Player>();
  private totals = new Map<string, PlayerStats>();

  async findPlayer(tokenHash: string) {
    return this.players.get(tokenHash) ?? null;
  }
  async createPlayer(tokenHash: string, nickname: string, avatar: number) {
    const player = { id: randomUUID(), nickname, avatar };
    this.players.set(tokenHash, player);
    return player;
  }
  async updatePlayer(player: Player) {
    for (const [hash, p] of this.players) if (p.id === player.id) this.players.set(hash, { ...player });
  }
  async recordMatch(m: FinishedMatch) {
    for (const p of m.players) {
      if (!p.playerId) continue;
      const s = this.totals.get(p.playerId) ?? { ...EMPTY_STATS };
      const streak = p.won ? s.streak + 1 : 0;
      const record = toRecord({ ...m, endedAt: Date.now(), hands: m.hands.length }, p, m.players);
      this.totals.set(p.playerId, {
        games: s.games + 1, wins: s.wins + (p.won ? 1 : 0), losses: s.losses + (p.won ? 0 : 1),
        bidsMade: s.bidsMade + p.bidsMade, bidsFailed: s.bidsFailed + p.bidsFailed, kaboots: s.kaboots + p.kaboots,
        streak, bestStreak: Math.max(s.bestStreak, streak), history: [record, ...s.history].slice(0, HISTORY_LENGTH),
      });
    }
  }
  async stats(playerId: string) {
    return this.totals.get(playerId) ?? EMPTY_STATS;
  }
  async close() {}
}

export class PgStore implements Store {
  private pool: pg.Pool;
  constructor(connectionString: string, ssl = false) {
    this.pool = new pg.Pool({ connectionString, max: 10, ssl: ssl ? { rejectUnauthorized: false } : undefined });
    this.pool.on('error', (e) => console.error('database connection lost:', e.message));
  }

  async migrate() {
    // Works from both src/ and dist/, which sit side by side.
    await this.pool.query(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  }

  async findPlayer(tokenHash: string) {
    const r = await this.pool.query<Player>(
      'update players set last_seen = now() where token_hash = $1 returning id, nickname, avatar', [tokenHash]);
    return r.rows[0] ?? null;
  }
  async createPlayer(tokenHash: string, nickname: string, avatar: number) {
    const r = await this.pool.query<Player>(
      'insert into players (token_hash, nickname, avatar) values ($1, $2, $3) returning id, nickname, avatar',
      [tokenHash, nickname, avatar]);
    return r.rows[0];
  }
  async updatePlayer(p: Player) {
    await this.pool.query('update players set nickname = $2, avatar = $3 where id = $1', [p.id, p.nickname, p.avatar]);
  }

  async recordMatch(m: FinishedMatch) {
    const db = await this.pool.connect();
    try {
      await db.query('begin');
      await db.query(
        `insert into matches (id, mode, target, score_a, score_b, winner, hands, started_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [m.id, m.mode, m.target, m.scores[0], m.scores[1], m.winner, JSON.stringify(m.hands), m.startedAt]);
      // A fixed order keeps two matches that end together from locking each other's rows.
      const players = m.players.slice().sort((a, b) => (a.playerId ?? '').localeCompare(b.playerId ?? ''));
      for (const p of players) {
        await db.query(
          `insert into match_players (match_id, seat, player_id, nickname, is_bot, left_early, won)
           values ($1, $2, $3, $4, $5, $6, $7)`,
          [m.id, p.seat, p.playerId, p.nickname, p.playerId === null, p.leftEarly, p.won]);
        if (!p.playerId) continue;
        const win = p.won ? 1 : 0;
        await db.query(
          `insert into player_stats as s (player_id, games, wins, bids_made, bids_failed, kaboots, streak, best_streak)
           values ($1, 1, $2, $3, $4, $5, $2, $2)
           on conflict (player_id) do update set
             games = s.games + 1, wins = s.wins + $2,
             bids_made = s.bids_made + $3, bids_failed = s.bids_failed + $4, kaboots = s.kaboots + $5,
             streak = case when $2 = 1 then s.streak + 1 else 0 end,
             best_streak = greatest(s.best_streak, case when $2 = 1 then s.streak + 1 else 0 end)`,
          [p.playerId, win, p.bidsMade, p.bidsFailed, p.kaboots]);
      }
      await db.query('commit');
    } catch (e) {
      await db.query('rollback');
      throw e;
    } finally {
      db.release();
    }
  }

  async stats(playerId: string): Promise<PlayerStats> {
    const totals = await this.pool.query('select * from player_stats where player_id = $1', [playerId]);
    const t = totals.rows[0];
    if (!t) return EMPTY_STATS;
    const rows = await this.pool.query(
      `select m.id, m.mode, m.target, m.score_a, m.score_b, m.ended_at, jsonb_array_length(m.hands) as hands,
              me.seat, me.won,
              (select json_agg(json_build_object('seat', o.seat, 'nickname', o.nickname, 'leftEarly', o.left_early))
                 from match_players o where o.match_id = m.id) as seated
         from match_players me join matches m on m.id = me.match_id
        where me.player_id = $1
        order by m.ended_at desc limit $2`,
      [playerId, HISTORY_LENGTH]);
    return {
      games: t.games, wins: t.wins, losses: t.games - t.wins, bidsMade: t.bids_made, bidsFailed: t.bids_failed,
      kaboots: t.kaboots, streak: t.streak, bestStreak: t.best_streak,
      history: rows.rows.map((r) =>
        toRecord(
          { id: r.id, endedAt: r.ended_at.getTime(), mode: r.mode, target: r.target, scores: [r.score_a, r.score_b], hands: r.hands },
          r, r.seated)),
    };
  }
  async close() {
    await this.pool.end();
  }
}
