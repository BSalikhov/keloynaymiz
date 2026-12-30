import type { Level } from './ai';
import { isState, type State } from './rules';

export const GAME_ID = 'durak';
export const SAVE_VERSION = 1;
/** The person's seat. */
export const ME = 0;

export type Save = { state: State; level: Level };

export function isSave(x: unknown): x is Save {
  const s = x as Save | null;
  return typeof s === 'object' && s !== null && isState(s.state) && ['easy', 'medium', 'hard'].includes(s.level);
}
