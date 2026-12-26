import type { Card, Suit } from './cards';

/** Seats run counterclockwise: the player on seat n's right is seat n + 1. */
export type Seat = 0 | 1 | 2 | 3;
/** Team 0 holds seats 0 and 2, team 1 holds seats 1 and 3. */
export type Team = 0 | 1;
export type Pair = [number, number];

export type Mode = 'classic' | 'egyptian';
export type Difficulty = 'easy' | 'medium' | 'hard';

/** Applies to Egyptian mode only. Classic mode always uses the fixed classic rules. */
export interface HouseRules {
  /** A player who passed may bid again later in the same auction. */
  reentry: boolean;
  /** Winning all 13 without bidding 13 is worth 16 instead of 13. */
  kabootBonus: boolean;
  /** After four passes the same dealer deals again, instead of the deal moving right. */
  dealerKeepsOnRedeal: boolean;
}

export interface GameConfig {
  mode: Mode;
  target: 31 | 41 | 61;
  house: HouseRules;
}

export const DEFAULT_HOUSE: HouseRules = { reentry: true, kabootBonus: true, dealerKeepsOnRedeal: false };
export const DEFAULT_CONFIG: GameConfig = { mode: 'classic', target: 41, house: DEFAULT_HOUSE };

export interface Bid {
  seat: Seat;
  /** 7–13 in both modes. Egyptian bids are shown to players as tricks − 6. */
  tricks: number;
  /** Declared with the bid in Egyptian mode, chosen after the auction in classic mode. */
  suit: Suit | null;
}
export type AuctionEntry = Bid | { seat: Seat; pass: true };

export interface PlayedCard {
  seat: Seat;
  card: Card;
}
export interface Trick {
  leader: Seat;
  cards: PlayedCard[];
  winner: Seat;
}

export type HandOutcome = 'made' | 'failed' | 'kaboot' | 'kabootBid' | 'kabootFailed';
export interface HandResult {
  hand: number;
  dealer: Seat;
  bid: Bid;
  trump: Suit;
  tricks: Pair;
  points: Pair;
  scores: Pair;
  outcome: HandOutcome;
}

/**
 * bidding → (trump) → playing ⇄ trickDone → handDone → bidding … → gameOver
 * redeal is a pause after four passes.
 */
export type Phase = 'bidding' | 'redeal' | 'trump' | 'playing' | 'trickDone' | 'handDone' | 'gameOver';

/** Everything, hidden hands included. Lives on the authority only and never leaves it. */
export interface GameState {
  config: GameConfig;
  phase: Phase;
  handNo: number;
  /** Counts every deal, redeals included. */
  dealNo: number;
  dealer: Seat;
  turn: Seat;
  hands: Card[][];
  auction: AuctionEntry[];
  passed: [boolean, boolean, boolean, boolean];
  highBid: Bid | null;
  trump: Suit | null;
  trick: PlayedCard[];
  tricks: Trick[];
  won: Pair;
  scores: Pair;
  results: HandResult[];
  winner: Team | null;
  version: number;
}

/** What one seat is allowed to see. This is all that clients and bots ever receive. */
export interface PlayerView extends Omit<GameState, 'hands'> {
  seat: Seat;
  hand: Card[];
  handCounts: [number, number, number, number];
}

export type PlayerAction =
  | { type: 'bid'; tricks: number; suit?: Suit }
  | { type: 'pass' }
  | { type: 'trump'; suit: Suit }
  | { type: 'play'; card: Card };

export type SystemAction = { type: 'collect' } | { type: 'nextHand' };

export type RuleCode =
  | 'NOT_YOUR_TURN'
  | 'WRONG_PHASE'
  | 'BID_RANGE'
  | 'BID_TOO_LOW'
  | 'SUIT_REQUIRED'
  | 'ALREADY_PASSED'
  | 'CARD_NOT_HELD'
  | 'MUST_FOLLOW_SUIT'
  | 'BAD_ACTION';

export class RuleError extends Error {
  constructor(readonly code: RuleCode) {
    super(code);
    this.name = 'RuleError';
  }
}

export const teamOf = (seat: Seat): Team => (seat % 2) as Team;
export const partnerOf = (seat: Seat): Seat => ((seat + 2) % 4) as Seat;
export const rightOf = (seat: Seat): Seat => ((seat + 1) % 4) as Seat;
