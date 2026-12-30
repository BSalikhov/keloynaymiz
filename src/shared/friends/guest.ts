import { Changing, type Names, type PartyRules, type Person, type Source, type ToGuest, type ToHost } from './party';
import type { Wire } from './wire';

/** A friend's phone: it shows what the host sends and asks for moves. */
export class Guest<State, Action, Update> extends Changing {
  /** 'lost' when the line is gone and a new scan is needed; 'over' when the host has ended it. */
  stage: 'lobby' | 'game' | 'lost' | 'full' | 'other' | 'over' = 'lobby';
  names: Names = [];
  missing: string[] = [];
  game = 0;
  private update: Update | null = null;
  private shows = new Set<(update: Update) => void>();

  constructor(
    private readonly rules: PartyRules<State, Action, Update>,
    private readonly wire: Wire,
    me: Person,
  ) {
    super();
    wire.onMessage = (message) => this.hear(message as ToGuest<Update>);
    wire.onOnline = (online) => {
      if (this.isDone()) return;
      if (!online) this.stage = 'lost';
      else if (this.stage === 'lost') this.stage = this.update ? 'game' : 'lobby';
      this.changed();
    };
    this.tell({ t: 'hello', id: me.id, name: me.name, plays: rules.id });
  }

  /** Nothing more will come from this host. */
  isDone = () => this.stage === 'full' || this.stage === 'other' || this.stage === 'over';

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
    if (m.t === 'full' || m.t === 'other' || m.t === 'over') {
      this.stage = m.t;
    } else {
      this.names = m.names;
      if (m.t === 'lobby') {
        this.stage = 'lobby';
        this.update = null;
      } else {
        this.missing = m.missing;
        if (m.t === 'game') {
          const next = m.game !== this.game;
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
