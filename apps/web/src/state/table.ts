import { create } from 'zustand';
import type { PlayerAction, PlayerView, Seat } from '@tarneeba/engine';
import type { SeatInfo } from '@tarneeba/protocol';

export interface FloatingReaction {
  key: number;
  seat: Seat;
  id: string;
}

/** What the table screen draws. Bot games and online games both fill this in, so there is one table. */
export interface TableModel {
  kind: 'local' | 'online';
  view: PlayerView;
  seats: SeatInfo[];
  /** Clock for the current turn or pause, in this device's time. */
  deadline: number | null;
  turnMs: number | null;
  ready: boolean[];
  rematch: boolean[];
  reactionsAllowed: boolean;
  /** Resolves to an error code, or null when the move was accepted. */
  act: (action: PlayerAction) => Promise<string | null>;
  nextHand: () => void;
  playAgain: () => void;
  react: (id: string) => void;
  leave: () => void;
}

interface TableStore {
  table: TableModel | null;
  floating: FloatingReaction[];
}
export const useTable = create<TableStore>()(() => ({ table: null, floating: [] }));

let key = 1;
export function floatReaction(seat: Seat, id: string) {
  const item = { key: key++, seat, id };
  useTable.setState((s) => ({ floating: [...s.floating.filter((f) => f.seat !== seat), item] }));
  setTimeout(() => useTable.setState((s) => ({ floating: s.floating.filter((f) => f !== item) })), 2600);
}
