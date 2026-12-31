import type { ComponentType, ReactNode } from 'react';

import type { TextKey } from '@/shared/i18n';

export type Level = 'easy' | 'medium' | 'hard';
export type Person = { id: string; name: string };

/** Names by seat; null is a computer player, which each phone names in its own language. */
export type Names = (string | null)[];

/** Where a board gets its moves from: a game on this phone, or one on a friend's. */
export type Source<Update, Action> = {
  current(): Update;
  listen(show: (update: Update) => void): () => void;
  act(action: Action): void;
};

/** The wish for another game. Among friends everyone is asked, and it starts when all have said yes. */
export type Again = {
  ask(): void;
  /** Said yes already, and waiting for the others. */
  asked?: boolean;
  /** Who is ready, or who is still waited for. */
  status?: string | null;
  /** Starts without waiting; only the host can. */
  now?: () => void;
};

/** Who wants another game, by name, as one player sees it. */
export type Votes = { asked: boolean; ready: string[]; waiting: string[] };

/** What every game's board needs, whoever plays. */
export type BoardProps<Update, Action> = {
  source: Source<Update, Action>;
  /** Everyone but this player, by seat. */
  nameOf(seat: number): string;
  /** A new game, not one picked up again. */
  dealt: boolean;
  /** The button at the bottom; it asks first during a game. */
  quit: { label: string; question: string; confirm: string; run(): void };
  /** At the end: another game. */
  again: Again;
  exit: { label: string; run(): void };
  /** Covers the game while it cannot go on. */
  pause?: ReactNode;
};

/** Runs one game: checks every move, plays for the computers and keeps the pace. */
export type Runner<State, Action> = {
  readonly state: State;
  start(): void;
  stop(): void;
  setPaused(paused: boolean): void;
  /** False when that seat may not make this move now. */
  play(seat: number, action: Action): boolean;
};

export type RunnerSetup<State, Action> = {
  state: State;
  level: Level;
  isComputer(seat: number): boolean;
  onMove(before: State, action: Action, after: State, by: number): void;
};

/** A setting of a match; the first option is the usual one. */
export type Setting = {
  id: string;
  label: TextKey;
  options: { value: string; label: TextKey }[];
  /** With fewer players it makes no difference, so it is not shown. */
  from?: number;
  /** Used instead when it is about the first player and that is not the host; says {name}. */
  labelFor?: TextKey;
};
/** The value picked for each setting, by its id. */
export type Picked = Record<string, string>;
export const usual = (settings: Setting[] = []): Picked => Object.fromEntries(settings.map((s) => [s.id, s.options[0].value]));

/** How a game is played by several people, each on their own phone. */
export type PartyRules<State, Action, Update> = {
  id: string;
  most: number;
  /** Whether computers may fill seats from the start; they can always stand in for someone missing. */
  computers: boolean;
  /** What the host picks before the start. */
  choices?: Setting[];
  deal(players: number, picked: Picked, before: State | null): State;
  isState(x: unknown): x is State;
  seats(state: State): number;
  isOver(state: State): boolean;
  run(setup: RunnerSetup<State, Action>): Runner<State, Action>;
  /** What a seat may see: a position as it stands, or after a move. */
  still(seat: number, state: State): Update;
  updateFor(seat: number, before: State, action: Action, after: State, by: number): Update;
  /** The same update without the move that led to it. */
  atRest(update: Update): Update;
};

export type PartyGame<State, Action, Update> = PartyRules<State, Action, Update> & { Board: ComponentType<BoardProps<Update, Action>> };

// Who runs or shows the games never looks inside one, so its types do not matter there.
/* eslint-disable @typescript-eslint/no-explicit-any */
export type AnyRules = PartyRules<any, any, any>;
export type AnyGame = PartyGame<any, any, any>;
/* eslint-enable @typescript-eslint/no-explicit-any */

export type ToGuest<Update> =
  /** Between games: everyone who is connected. */
  | { t: 'lobby'; names: Names }
  | { t: 'game'; plays: string; game: number; names: Names; missing: string[]; update: Update; votes?: Votes | null }
  | { t: 'people'; names: Names; missing: string[]; votes?: Votes | null }
  /** To those who do not play this time. They learn who does, and nothing about the game. */
  | { t: 'waits'; plays: string; names: Names; players: Names }
  | { t: 'full' }
  | { t: 'other' } // one of the two phones has a version of the app that knew only connections for one game
  | { t: 'elsewhere' } // another window of this phone has taken over
  | { t: 'over' };

/** What a friend's phone names in its hello. Earlier versions named one game there, or nothing. */
export const GROUP = 'group';

export type ToHost<Action> =
  | { t: 'hello'; id: string; name: string; plays?: string }
  | { t: 'act'; game: number; action: Action }
  | { t: 'again'; game: number }
  | { t: 'leave' };

/** Lets screens follow something that changes by itself. */
export class Changing {
  private watchers = new Set<() => void>();
  private count = 0;

  watch = (watcher: () => void) => {
    this.watchers.add(watcher);
    return () => {
      this.watchers.delete(watcher);
    };
  };
  version = () => this.count;

  protected changed() {
    this.count++;
    this.watchers.forEach((w) => w());
  }
}
