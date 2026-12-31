// What all board games for two have in common: the sides, the levels, and who plays.

export type Side = 'w' | 'b';
export type Level = 'easy' | 'medium' | 'hard';
export type Mode = { kind: 'friend' } | { kind: 'computer'; level: Level; human: Side };
export type Save<State> = { state: State; mode: Mode };

export const other = (side: Side): Side => (side === 'w' ? 'b' : 'w');
export const squareName = (cell: number) => 'abcdefgh'[cell % 8] + (8 - (cell >> 3));

function isMode(x: unknown): x is Mode {
  const m = x as { kind?: unknown; level?: unknown; human?: unknown } | null;
  if (typeof m !== 'object' || m === null) return false;
  if (m.kind === 'friend') return true;
  return m.kind === 'computer' && ['easy', 'medium', 'hard'].includes(m.level as string) && ['w', 'b'].includes(m.human as string);
}

export const isSaveOf =
  <State>(isState: (x: unknown) => x is State) =>
  (x: unknown): x is Save<State> => {
    const s = x as Save<State> | null;
    return typeof s === 'object' && s !== null && isState(s.state) && isMode(s.mode);
  };
