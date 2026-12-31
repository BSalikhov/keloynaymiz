import { Changing, type Names, type PartyRules, type Person, type Source, type ToGuest, type ToHost, type Votes } from './party';
import type { Wire } from './wire';

/** A friend's phone: it shows what the host sends and asks for moves. */
export class Guest<State, Action, Update> extends Changing {
  /** 'lost' when the line is gone and a new scan is needed; 'over' when the host has ended it. */
  stage: 'lobby' | 'game' | 'lost' | 'full' | 'other' | 'elsewhere' | 'over' = 'lobby';
  names: Names = [];
  missing: string[] = [];
  game = 0;
  /** Counts how often the board must be shown afresh: a new game, or a return to one. */
  sitting = 0;
  /** False when returning to a game, whose first hand is not dealt anew. */
  dealt = true;
  /** Who wants another game; null while one is going on. */
  votes: Votes | null = null;
  private returning = false;
  private update: Update | null = null;
  private shows = new Set<(update: Update) => void>();

  constructor(
    private readonly rules: PartyRules<State, Action, Update>,
    private readonly wire: Wire,
    me: Person,
  ) {
    super();
    const hello = () => this.tell({ t: 'hello', id: me.id, name: me.name, plays: rules.id });
    wire.onMessage = (message) => this.hear(message as ToGuest<Update>);
    wire.onOnline = (online) => {
      if (this.isDone()) return;
      if (!online) this.stage = 'lost';
      else {
        if (this.stage === 'lost') this.stage = this.update ? 'game' : 'lobby';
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
    current: () => this.rules.atRest(this.update!),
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
    if (m.t === 'full' || m.t === 'other' || m.t === 'elsewhere' || m.t === 'over') {
      this.stage = m.t;
      this.wire.close();
    } else {
      this.names = m.names;
      if (m.t === 'lobby') {
        this.stage = 'lobby';
        this.update = null;
        this.game = 0;
        this.returning = false;
      } else {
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
          this.stage = 'game';
          this.update = m.update;
          if (!next) this.shows.forEach((show) => show(m.update));
        }
      }
    }
    this.changed();
  }
}
