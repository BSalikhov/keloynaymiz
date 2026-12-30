import { isState, type Side, type State } from './rules';

export type Level = 'easy' | 'medium' | 'hard';
export type Mode = { kind: 'friend' } | { kind: 'computer'; level: Level; human: Side };
export type Save = { state: State; mode: Mode };

export const GAME_ID = 'checkers';
export const SAVE_VERSION = 1;

function isMode(x: unknown): x is Mode {
  const m = x as { kind?: unknown; level?: unknown; human?: unknown } | null;
  if (typeof m !== 'object' || m === null) return false;
  if (m.kind === 'friend') return true;
  return m.kind === 'computer' && ['easy', 'medium', 'hard'].includes(m.level as string) && ['w', 'b'].includes(m.human as string);
}

export function isSave(x: unknown): x is Save {
  const s = x as Save | null;
  return typeof s === 'object' && s !== null && isState(s.state) && isMode(s.mode);
}
