import type { Update } from '../engine';
import type { Action } from '../rules';

export type Person = { id: string; name: string };

/** Names by seat; null is a computer player, which each phone names in its own language. */
export type Names = (string | null)[];

export type ToGuest =
  | { t: 'lobby'; names: Names }
  | { t: 'game'; game: number; names: Names; missing: string[]; update: Update }
  | { t: 'people'; names: Names; missing: string[] }
  | { t: 'full' }
  | { t: 'over' };

export type ToHost = { t: 'hello'; id: string; name: string } | { t: 'act'; game: number; action: Action } | { t: 'leave' };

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
