import { Changing, GROUP, type AnyRules, type Names, type Person, type Source, type ToGuest, type ToHost, type Votes } from './party';
import type { Wire } from './wire';

/* eslint-disable @typescript-eslint/no-explicit-any -- each game knows its own moves */
type Update = any;
type Action = any;
/* eslint-enable @typescript-eslint/no-explicit-any */

/** A friend's phone: it shows what the host sends, whatever the game, and asks for moves. */
export class Guest extends Changing {
  /** 'waits' while others play; 'lost' when the line is gone and a new scan is needed; 'over' when the host has ended it. */
  stage: 'lobby' | 'game' | 'waits' | 'lost' | 'full' | 'other' | 'elsewhere' | 'over' = 'lobby';
  /** By seat in a game; everyone who is connected otherwise. */
  names: Names = [];
  /** The game that is going on, if there is one. */
  plays: string | null = null;
  /** Who plays while this phone waits. */
  players: Names = [];
  missing: string[] = [];
  game = 0;
  /** Counts how often the board must be shown afresh: a new game, or a return to one. */
  sitting = 0;
  /** False when returning to a game, whose first hand is not dealt anew. */
  dealt = true;
  /** Who wants another game; null while one is going on. */
  votes: Votes | null = null;
  private rules: AnyRules | null = null;
  private returning = false;
  private update: Update | null = null;
  private shows = new Set<(update: Update) => void>();

  constructor(
    private readonly find: (game: string) => AnyRules | undefined,
    private readonly wire: Wire,
    me: Person,
  ) {
    super();
    const hello = () => this.tell({ t: 'hello', id: me.id, name: me.name, plays: GROUP });
    wire.onMessage = (message) => this.hear(message as ToGuest<Update>);
    wire.onOnline = (online) => {
      if (this.isDone()) return;
      if (!online) this.stage = 'lost';
      else {
        if (this.stage === 'lost') this.stage = this.update ? 'game' : this.plays ? 'waits' : 'lobby';
        if (wire.comesBack) {
          this.returning = true;
          hello(); // the host may be new, or see this as a new line
        }
      }
      this.changed();
    };
    hello();
  }

  /** Nothing more will come from this host. */
  isDone = () => ['full', 'other', 'elsewhere', 'over'].includes(this.stage);

  readonly source: Source<Update, Action> = {
    current: () => this.rules!.atRest(this.update),
    listen: (show) => {
      this.shows.add(show);
      return () => {
        this.shows.delete(show);
      };
    },
    act: (action) => this.tell({ t: 'act', game: this.game, action }),
  };

  /** Asks for another game. */
  again() {
    // Shown at once; the host's answer follows and replaces it.
    this.votes = { ready: [], waiting: [this.names[0] ?? ''], ...this.votes, asked: true };
    this.changed();
    this.tell({ t: 'again', game: this.game });
  }

  leave() {
    this.tell({ t: 'leave' });
    this.stage = 'over';
    this.wire.close();
    this.changed();
  }

  private tell(message: ToHost<Action>) {
    this.wire.send(message);
  }

  private hear(m: ToGuest<Update>) {
    if (this.isDone()) return;
    if (m.t === 'full' || m.t === 'other' || m.t === 'elsewhere' || m.t === 'over') this.finish(m.t);
    else if (m.t === 'lobby' || m.t === 'waits') {
      this.stage = m.t;
      this.names = m.names;
      this.plays = m.t === 'waits' ? m.plays : null;
      this.players = m.t === 'waits' ? m.players : [];
      this.update = null;
      this.game = 0;
      this.returning = false;
    } else {
      if (m.t === 'game') {
        const rules = this.find(m.plays);
        if (!rules) return this.finish('other');
        this.rules = rules;
      }
      this.names = m.names;
      this.missing = m.missing;
      this.votes = m.votes ?? null;
      if (m.t === 'game') {
        const next = this.returning || m.game !== this.game;
        if (next) {
          this.sitting++;
          this.dealt = !this.returning;
          this.returning = false;
        }
        this.game = m.game;
        this.plays = m.plays;
        this.stage = 'game';
        this.update = m.update;
        if (!next) this.shows.forEach((show) => show(m.update));
      }
    }
    this.changed();
  }

  private finish(stage: 'full' | 'other' | 'elsewhere' | 'over') {
    this.stage = stage;
    this.wire.close();
    this.changed();
  }
}
