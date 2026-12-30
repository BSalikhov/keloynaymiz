import { createContext, useContext } from 'react';

export type Rect = { x: number; y: number; width: number; height: number };
type Measured = { measureInWindow(done: (x: number, y: number, width: number, height: number) => void): void };

/** Knows where things are on the screen, so that cards can fly between them. */
export class Spots {
  private views = new Map<string, Measured>();
  private setters = new Map<string, (view: Measured | null) => void>();

  /** A ref for the element with this name. */
  at(name: string) {
    let set = this.setters.get(name);
    if (!set) {
      set = (view) => {
        if (view) this.views.set(name, view);
        else this.views.delete(name);
      };
      this.setters.set(name, set);
    }
    return set;
  }

  /** Null when there is no such element right now. */
  find(name: string): Promise<Rect | null> {
    const view = this.views.get(name);
    if (!view) return Promise.resolve(null);
    return new Promise((done) => view.measureInWindow((x, y, width, height) => done({ x, y, width, height })));
  }
}

export const SpotsContext = createContext(new Spots());
export const useSpots = () => useContext(SpotsContext);

export const middle = (r: Rect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
export const holds = (r: Rect | null, x: number, y: number, margin = 0) =>
  r !== null && x >= r.x - margin && x <= r.x + r.width + margin && y >= r.y - margin && y <= r.y + r.height + margin;
