import { randomUUID } from 'node:crypto';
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

export const HISTORY_LENGTH = 30;

/** Match history line as one player saw it. */
export function toRecord(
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
