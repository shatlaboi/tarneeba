import { randomUUID } from 'node:crypto';
import { EMPTY_STATS, type PlayerStats } from '@tarneeba/protocol';
import { HISTORY_LENGTH, toRecord, type FinishedMatch, type Player, type Store } from './store';

type Row = Record<string, SqlStorageValue>;

/** Profiles and results in the Durable Object's own database. Same tables as db/schema.sql, in SQLite. */
export class SqliteStore implements Store {
  constructor(private readonly storage: DurableObjectStorage) {
    storage.sql.exec(`
      create table if not exists players (id text primary key, token_hash text not null unique, nickname text not null, avatar integer not null, created_at integer not null);
      create table if not exists player_stats (player_id text primary key, games integer not null, wins integer not null, bids_made integer not null, bids_failed integer not null, kaboots integer not null, streak integer not null, best_streak integer not null);
      create table if not exists matches (id text primary key, mode text not null, target integer not null, score_a integer not null, score_b integer not null, winner integer not null, hands text not null, ended_at integer not null);
      create table if not exists match_players (match_id text not null, seat integer not null, player_id text, nickname text not null, left_early integer not null, won integer not null);
      create index if not exists match_players_player on match_players (player_id);
      create index if not exists match_players_match on match_players (match_id);
    `);
  }
  private rows<T extends Row>(sql: string, ...args: SqlStorageValue[]): T[] {
    return this.storage.sql.exec<T>(sql, ...args).toArray();
  }

  async findPlayer(tokenHash: string) {
    return this.rows<Player & Row>('select id, nickname, avatar from players where token_hash = ?', tokenHash)[0] ?? null;
  }
  async createPlayer(tokenHash: string, nickname: string, avatar: number) {
    const player = { id: randomUUID() as string, nickname, avatar };
    this.rows('insert into players values (?, ?, ?, ?, ?)', player.id, tokenHash, nickname, avatar, Date.now());
    return player;
  }
  async updatePlayer(p: Player) {
    this.rows('update players set nickname = ?, avatar = ? where id = ?', p.nickname, p.avatar, p.id);
  }

  async recordMatch(m: FinishedMatch) {
    this.storage.transactionSync(() => {
      this.rows('insert into matches values (?, ?, ?, ?, ?, ?, ?, ?)', m.id, m.mode, m.target, m.scores[0], m.scores[1], m.winner, JSON.stringify(m.hands), Date.now());
      for (const p of m.players) {
        this.rows('insert into match_players values (?, ?, ?, ?, ?, ?)', m.id, p.seat, p.playerId, p.nickname, p.leftEarly ? 1 : 0, p.won ? 1 : 0);
        if (!p.playerId) continue;
        const s = this.totals(p.playerId);
        const streak = p.won ? s.streak + 1 : 0;
        this.rows(
          'insert or replace into player_stats values (?, ?, ?, ?, ?, ?, ?, ?)',
          p.playerId, s.games + 1, s.wins + (p.won ? 1 : 0), s.bids_made + p.bidsMade, s.bids_failed + p.bidsFailed, s.kaboots + p.kaboots,
          streak, Math.max(s.best_streak, streak));
      }
    });
  }

  private totals(playerId: string) {
    const row = this.rows<Record<'games' | 'wins' | 'bids_made' | 'bids_failed' | 'kaboots' | 'streak' | 'best_streak', number>>(
      'select games, wins, bids_made, bids_failed, kaboots, streak, best_streak from player_stats where player_id = ?', playerId)[0];
    return row ?? { games: 0, wins: 0, bids_made: 0, bids_failed: 0, kaboots: 0, streak: 0, best_streak: 0 };
  }

  async stats(playerId: string): Promise<PlayerStats> {
    const t = this.totals(playerId);
    if (!t.games) return EMPTY_STATS;
    const rows = this.rows<{ id: string; mode: string; target: number; score_a: number; score_b: number; ended_at: number; hands: number; seat: number; won: number }>(
      `select m.id, m.mode, m.target, m.score_a, m.score_b, m.ended_at, json_array_length(m.hands) as hands, me.seat, me.won
         from match_players me join matches m on m.id = me.match_id
        where me.player_id = ? order by m.ended_at desc limit ?`, playerId, HISTORY_LENGTH);
    return {
      games: t.games, wins: t.wins, losses: t.games - t.wins, bidsMade: t.bids_made, bidsFailed: t.bids_failed, kaboots: t.kaboots,
      streak: t.streak, bestStreak: t.best_streak,
      history: rows.map((r) => {
        const seated = this.rows<{ seat: number; nickname: string; left_early: number }>('select seat, nickname, left_early from match_players where match_id = ?', r.id);
        return toRecord(
          { id: r.id, endedAt: r.ended_at, mode: r.mode as FinishedMatch['mode'], target: r.target, scores: [r.score_a, r.score_b], hands: r.hands },
          { seat: r.seat, won: !!r.won }, seated.map((p) => ({ seat: p.seat, nickname: p.nickname, leftEarly: !!p.left_early })));
      }),
    };
  }
  async close() {}
}
