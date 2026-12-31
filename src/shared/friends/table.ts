import type { Level, Names, PartyRules, Person, Picked, Runner, Source, Votes } from './party';
import type { Kind } from './saved';

/** A place in a game. `here` is false while its player is away. */
export type Seat = Person & { kind: Kind; here: boolean };

/** What a table needs from the group around it. */
type Around<State, Update> = {
  /** A number for the next game, different from all before it. */
  count(): number;
  send(seat: number, update: Update): void;
  /** The state to keep, or null once the game is over. */
  keep(state: State | null): void;
  /** Names, votes or who is missing may have changed. */
  changed(): void;
};

/** One game under way on the host's phone, and those who play it again. It knows seats, and nothing about lines. */
export class Table<State, Action, Update> {
  engine!: Runner<State, Action>;
  game = 0;
  /** False for a game picked up again, whose first hand is not dealt anew. */
  dealt = true;
  /** The host's own seat; -1 when the host sits out. */
  readonly mine: number;
  /** For the host's own board. */
  readonly source: Source<Update, Action> | null;
  private wanting = new Set<Seat>(); // who has asked for another game
  private shows = new Set<(update: Update) => void>();

  constructor(
    readonly rules: PartyRules<State, Action, Update>,
    readonly seats: Seat[],
    readonly level: Level,
    private readonly picked: Picked,
    private readonly around: Around<State, Update>,
  ) {
    const mine = seats.findIndex((s) => s.kind === 'host');
    this.mine = mine;
    this.source =
      mine < 0
        ? null
        : {
            current: () => rules.still(mine, this.engine.state),
            listen: (show) => {
              this.shows.add(show);
              return () => {
                this.shows.delete(show);
              };
            },
            act: (action) => void this.engine.play(mine, action),
          };
  }

  names = (): Names => this.seats.map((s) => (s.kind !== 'computer' ? s.name : s.name ? `${s.name} 🤖` : null));
  missing = () => this.seats.filter((s) => !s.here).map((s) => s.name);
  missingSeats = () => this.seats.flatMap((s, seat) => (s.here ? [] : [seat]));
  isOver = () => this.rules.isOver(this.engine.state);

  /** Starts a game: a new one, or one picked up again. */
  play(state?: State) {
    const { rules, around } = this;
    this.dealt = state === undefined;
    const from = state ?? rules.deal(this.seats.length, this.picked, this.engine?.state ?? null);
    this.stop();
    this.wanting.clear();
    this.game = around.count();
    this.engine = rules.run({
      state: from,
      level: this.level,
      isComputer: (seat) => this.seats[seat].kind === 'computer',
      onMove: (before, action, after, by) => {
        const over = rules.isOver(after);
        around.keep(over ? null : after);
        this.seats.forEach((_, seat) => {
          if (seat !== this.mine) around.send(seat, rules.updateFor(seat, before, action, after, by));
        });
        if (this.mine >= 0) this.shows.forEach((show) => show(rules.updateFor(this.mine, before, action, after, by)));
        if (over) around.changed(); // now everyone can ask for another game
      },
    });
    around.keep(rules.isOver(from) ? null : from);
    this.seats.forEach((_, seat) => seat !== this.mine && this.show(seat));
    this.engine.start();
    around.changed();
  }

  stop() {
    this.engine?.stop();
  }

  /** Sends a seat the position as it stands. */
  show(seat: number) {
    this.around.send(seat, this.rules.still(seat, this.engine.state));
  }

  /** One player's wish for another game. It starts when every person at the table has it. */
  wantAgain(seat: number) {
    if (!this.seats[seat] || !this.isOver()) return;
    this.wanting.add(this.seats[seat]);
    if (this.votes(seat)?.waiting.length) this.around.changed();
    else this.play();
  }

  /** As that seat sees it, or the host who sits out (-1). Null while a game goes on. */
  votes(seat: number): Votes | null {
    if (!this.isOver()) return null;
    const people = this.seats.filter((s) => s.kind !== 'computer');
    const names = (wants: boolean) => people.filter((s) => this.wanting.has(s) === wants).map((s) => s.name);
    return { asked: seat >= 0 && this.wanting.has(this.seats[seat]), ready: names(true), waiting: names(false) };
  }
}
