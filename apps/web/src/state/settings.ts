import { create } from 'zustand';
import { DEFAULT_CONFIG, teamOf, type Difficulty, type GameState, type GameConfig } from '@tarneeba/engine';
import { EMPTY_STATS, type PlayerStats, type RoomSettings } from '@tarneeba/protocol';
import { load, save } from '../lib/storage';
import type { Lang } from '../lib/i18n';

export interface Profile {
  nickname: string;
  avatar: number;
}

interface Settings {
  lang: Lang;
  sound: boolean;
  vibration: boolean;
  fast: boolean;
  twoTap: boolean;
  fourColour: boolean;
  muted: boolean;
  profile: Profile | null;
  /** Last used set-up for bot games and for rooms. */
  botGame: { config: GameConfig; level: Difficulty };
  roomSettings: RoomSettings;
  botStats: PlayerStats;
  set: (patch: Partial<Omit<Settings, 'set'>>) => void;
}

const guessLang = (): Lang => ((globalThis.navigator?.language ?? 'en').startsWith('ar') ? 'ar' : 'en');
const defaults = {
  lang: guessLang(), sound: true, vibration: true, fast: false, twoTap: false, fourColour: false, muted: false, profile: null,
  botGame: { config: DEFAULT_CONFIG, level: 'medium' as Difficulty },
  roomSettings: { config: DEFAULT_CONFIG, turnSeconds: 20, botLevel: 'medium', reactions: true } as RoomSettings,
  botStats: EMPTY_STATS,
};

export const useSettings = create<Settings>()((set, get) => ({
  ...defaults,
  ...load<Partial<Settings>>('settings', {}),
  set: (patch) => {
    set(patch);
    const { set: _set, ...rest } = get();
    save('settings', rest);
  },
}));

/** Adds a finished bot match to the statistics kept on this device. The person is always seat 0. */
export function recordBotMatch(state: GameState, names: string[]) {
  const { botStats: s, set } = useSettings.getState();
  const won = state.winner === teamOf(0);
  const mine = state.results.filter((r) => r.bid.seat === 0);
  const made = mine.filter((r) => r.points[0] > 0).length;
  const streak = won ? s.streak + 1 : 0;
  set({
    botStats: {
      games: s.games + 1,
      wins: s.wins + (won ? 1 : 0),
      losses: s.losses + (won ? 0 : 1),
      bidsMade: s.bidsMade + made,
      bidsFailed: s.bidsFailed + mine.length - made,
      kaboots: s.kaboots + state.results.filter((r) => r.tricks[0] === 13).length,
      streak,
      bestStreak: Math.max(s.bestStreak, streak),
      history: [
        {
          id: `${Date.now()}`, endedAt: Date.now(), mode: state.config.mode, target: state.config.target, won,
          us: state.scores[0], them: state.scores[1], partner: names[2], opponents: [names[1], names[3]] as [string, string],
          hands: state.results.length,
        },
        ...s.history,
      ].slice(0, 30),
    },
  });
}
