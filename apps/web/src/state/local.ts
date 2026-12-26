import {
  partnerOf, RuleError, TableRunner, teamOf, type Difficulty, type GameConfig, type GameState, type Seat, type Timing,
} from '@tarneeba/engine';
import type { SeatInfo } from '@tarneeba/protocol';
import { load, save } from '../lib/storage';
import { go } from './nav';
import { recordBotMatch, useSettings } from './settings';
import { floatReaction, useTable } from './table';

/** A bot match running entirely on this device. The person sits in seat 0. */
const BOTS = [
  { name: 'Farouk', avatar: 7 }, { name: 'Nadia', avatar: 6 }, { name: 'Hassan', avatar: 5 }, { name: 'Zeinab', avatar: 4 },
  { name: 'Samira', avatar: 8 }, { name: 'Mahrous', avatar: 9 }, { name: 'Shadia', avatar: 10 }, { name: 'Fathy', avatar: 11 },
];

interface SavedMatch {
  state: GameState;
  level: Difficulty;
  bots: typeof BOTS;
}
let runner: TableRunner | null = null;

export const savedMatch = (): SavedMatch | null => {
  const m = load<SavedMatch | null>('match', null);
  return m?.state?.dealNo ? m : null;
};

export function startLocal(config: GameConfig, level: Difficulty) {
  const pool = BOTS.slice();
  const bots = [0, 1, 2].map(() => pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  run({ level, bots }, config);
}
export function resumeLocal() {
  const m = savedMatch();
  if (m) run(m, m.state.config, m.state);
}

function run({ level, bots }: Omit<SavedMatch, 'state'>, config: GameConfig, state?: GameState) {
  runner?.stop();
  const { profile, fast } = useSettings.getState();
  const seats: SeatInfo[] = [
    { name: profile?.nickname ?? '', avatar: profile?.avatar ?? 0, bot: null, connected: true, away: false, host: true },
    ...bots.map((b) => ({ ...b, bot: level, connected: true, away: false, host: false })),
  ];
  const timing: Partial<Timing> = fast ? { botMin: 250, botMax: 500, trick: 750, redeal: 1200 } : {};
  let chattedHand = 0;
  let recorded = false;
  const mine: Seat = 0;

  const publish = () => {
    if (!runner) return;
    const { state: s } = runner;
    useTable.setState((prev) => ({
      table: {
        kind: 'local',
        view: runner!.view(mine),
        seats,
        deadline: null,
        turnMs: null,
        ready: runner!.ready,
        rematch: [false, true, true, true],
        reactionsAllowed: true,
        act: async (action) => {
          try {
            runner?.act(mine, action);
            return null;
          } catch (e) {
            if (e instanceof RuleError) return e.code;
            throw e;
          }
        },
        nextHand: () => runner?.markReady(mine),
        playAgain: () => startLocal(config, level),
        react: (id) => floatReaction(mine, id),
        leave: () => {
          stopLocal();
          go('home');
        },
      },
      floating: prev.table?.kind === 'local' ? prev.floating : [],
    }));
    if (s.phase === 'gameOver') {
      if (!recorded) recordBotMatch(s, seats.map((x) => x.name!));
      recorded = true;
      save('match', null);
    } else save('match', { state: s, level, bots } satisfies SavedMatch);
    if (s.phase === 'handDone' && s.handNo !== chattedHand) {
      chattedHand = s.handNo;
      botChatter(s);
    }
  };

  runner = new TableRunner({
    config, state, timing, onChange: publish,
    seats: [{ bot: null }, { bot: level }, { bot: level }, { bot: level }],
  });
  runner.start();
  go('table');
}

/** Bots say something about the hand now and then, as people at the table would. */
function botChatter(s: GameState) {
  const r = s.results[s.results.length - 1];
  if (Math.random() > 0.45) return;
  const say = (seat: Seat, id: string) => {
    if (seat !== 0) setTimeout(() => runner && floatReaction(seat, id), 500);
  };
  const failed = r.points[teamOf(r.bid.seat)] < 0;
  if (r.outcome === 'kaboot' || r.outcome === 'kabootBid') say(partnerOf(r.bid.seat) || r.bid.seat, 'kaboot');
  else if (failed) say(r.bid.seat || 2, r.bid.seat ? 'sorry' : 'partner');
  else say(partnerOf(r.bid.seat) || r.bid.seat, Math.random() < 0.5 ? 'bravo' : 'beast');
}

export function stopLocal() {
  runner?.stop();
  runner = null;
  useTable.setState({ table: null, floating: [] });
}
