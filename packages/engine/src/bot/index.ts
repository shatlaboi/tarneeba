import { secureRng, type Rng } from '../cards';
import type { Difficulty, PlayerAction, PlayerView } from '../types';
import { easyBid, hardBid, mediumBid } from './bidding';
import { bestTrump } from './evaluate';
import { easyPlay, hardPlay, mediumPlay } from './play';

/**
 * Picks a bot's move. A bot is handed the same PlayerView a person's screen gets, so it
 * cannot see hidden hands even by mistake.
 */
export function chooseAction(view: PlayerView, level: Difficulty, rng: Rng = secureRng): PlayerAction {
  switch (view.phase) {
    case 'bidding':
      if (level === 'easy') return easyBid(view, rng);
      return level === 'medium' ? mediumBid(view) : hardBid(view, rng);
    case 'trump':
      return { type: 'trump', suit: bestTrump(view.hand).suit };
    case 'playing':
      if (level === 'easy') return { type: 'play', card: easyPlay(view, rng) };
      return { type: 'play', card: level === 'medium' ? mediumPlay(view) : hardPlay(view, rng) };
    default:
      throw new Error(`No move to make during ${view.phase}`);
  }
}

/** The move made for a person whose time ran out: pass, or a sensible legal choice. */
export function timeoutAction(view: PlayerView, rng: Rng = secureRng): PlayerAction {
  if (view.phase === 'bidding') return { type: 'pass' };
  return chooseAction(view, 'medium', rng);
}
