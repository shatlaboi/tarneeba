import type { Difficulty, GameConfig, PlayerAction, PlayerView, RuleCode, Seat } from '@tarneeba/engine';

/** Everything the browser and server say to each other. */

export const AVATAR_COUNT = 12;
export const NICKNAME_MAX = 16;
export const REACTION_COOLDOWN = 2500;

export interface Reaction {
  id: string;
  ar: string;
  en: string;
  emoji?: boolean;
}
export const REACTIONS: readonly Reaction[] = [
  { id: 'play', ar: 'يا عم العب', en: 'Come on, play!' },
  { id: 'doing', ar: 'إنت بتعمل إيه؟', en: 'What are you doing?' },
  { id: 'beast', ar: 'عاش يا وحش', en: 'Nice one, beast' },
  { id: 'partner', ar: 'شريك مين ده؟', en: 'Whose partner is this?' },
  { id: 'kaboot', ar: 'كبوت يا معلم', en: 'Kaboot, boss' },
  { id: 'sorry', ar: 'معلش يا شريك', en: 'Sorry, partner' },
  { id: 'bravo', ar: 'الله ينور', en: 'Well played' },
  { id: 'against', ar: 'هو إحنا بنلعب ضد بعض؟', en: 'Are we playing against each other?' },
  { id: 'e-laugh', ar: '😂', en: '😂', emoji: true },
  { id: 'e-fire', ar: '🔥', en: '🔥', emoji: true },
  { id: 'e-clap', ar: '👏', en: '👏', emoji: true },
  { id: 'e-think', ar: '🤔', en: '🤔', emoji: true },
  { id: 'e-cry', ar: '😭', en: '😭', emoji: true },
  { id: 'e-tea', ar: '🍵', en: '🍵', emoji: true },
];
export const isReaction = (id: unknown): id is string => REACTIONS.some((r) => r.id === id);

export interface RoomSettings {
  config: GameConfig;
  turnSeconds: 15 | 20 | 30 | 60;
  botLevel: Difficulty;
  reactions: boolean;
}

export interface SeatInfo {
  /** null when the seat is empty. */
  name: string | null;
  avatar: number;
  bot: Difficulty | null;
  connected: boolean;
  /** Moves are being made for this player. */
  away: boolean;
  host: boolean;
}

export interface RoomSnapshot {
  code: string;
  kind: 'private' | 'public';
  stage: 'lobby' | 'playing' | 'over';
  settings: RoomSettings;
  seats: SeatInfo[];
  you: Seat;
  host: Seat;
  /** Who has asked for another match, by seat. */
  rematch: boolean[];
}

export interface GameSnapshot {
  view: PlayerView;
  /** Time left on the current turn or pause, measured on the server when this was sent. */
  msLeft: number | null;
  turnMs: number | null;
  ready: boolean[];
}

export interface MatchRecord {
  id: string;
  endedAt: number;
  mode: GameConfig['mode'];
  target: number;
  won: boolean;
  us: number;
  them: number;
  partner: string;
  opponents: [string, string];
  hands: number;
}

export interface PlayerStats {
  games: number;
  wins: number;
  losses: number;
  bidsMade: number;
  bidsFailed: number;
  kaboots: number;
  streak: number;
  bestStreak: number;
  history: MatchRecord[];
}
export const EMPTY_STATS: PlayerStats = {
  games: 0, wins: 0, losses: 0, bidsMade: 0, bidsFailed: 0, kaboots: 0, streak: 0, bestStreak: 0, history: [],
};

export type ErrorCode =
  | RuleCode
  | 'NOT_SIGNED_IN'
  | 'BAD_REQUEST'
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'NOT_IN_ROOM'
  | 'HOST_ONLY'
  | 'SEAT_TAKEN'
  | 'SEATS_EMPTY'
  | 'GAME_RUNNING'
  | 'TOO_FAST'
  | 'SERVER_ERROR';

export type Ack<T = object> = (reply: ({ ok: true } & T) | { ok: false; error: ErrorCode }) => void;

export interface HelloRequest {
  token?: string;
  nickname: string;
  avatar: number;
}
export interface HelloReply {
  token: string;
  playerId: string;
  /** Set when the player was already at a table and has been put back in their seat. */
  room: string | null;
}

export interface ClientEvents {
  hello: (req: HelloRequest, ack: Ack<HelloReply>) => void;
  'room:create': (settings: RoomSettings, ack: Ack<{ code: string }>) => void;
  'room:join': (code: string, ack: Ack<{ code: string }>) => void;
  'room:leave': (ack: Ack) => void;
  'room:seat': (seat: Seat, ack: Ack) => void;
  /** Host only: puts this seat's player opposite the host. */
  'room:partner': (seat: Seat, ack: Ack) => void;
  'room:kick': (seat: Seat, ack: Ack) => void;
  'room:settings': (settings: RoomSettings, ack: Ack) => void;
  /** Host only: a level adds a bot, null removes it. */
  'room:bot': (seat: Seat, level: Difficulty | null, ack: Ack) => void;
  'room:fill': (ack: Ack) => void;
  'room:start': (ack: Ack) => void;
  'queue:join': (ack: Ack) => void;
  'queue:leave': (ack: Ack) => void;
  /** Stop waiting and start with bots in the empty seats. */
  'queue:bots': (ack: Ack) => void;
  'game:act': (action: PlayerAction, ack: Ack) => void;
  'game:ready': (ack: Ack) => void;
  rematch: (yes: boolean, ack: Ack) => void;
  react: (id: string, ack: Ack) => void;
  stats: (ack: Ack<{ stats: PlayerStats }>) => void;
}

export interface ServerEvents {
  room: (room: RoomSnapshot) => void;
  game: (game: GameSnapshot) => void;
  queue: (state: { waiting: number }) => void;
  reaction: (r: { seat: Seat; id: string }) => void;
  /** You are no longer at the table. */
  left: (reason: 'kicked' | 'closed' | 'replaced') => void;
}
