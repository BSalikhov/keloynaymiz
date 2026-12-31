import type { HostPlace } from './online';
import {
  Changing,
  GROUP,
  usual,
  type AnyRules,
  type Level,
  type Names,
  type Person,
  type Picked,
  type ToGuest,
  type ToHost,
} from './party';
import { forgetGame, saveGame, type SavedGame } from './saved';
import { Table, type Seat } from './table';
import type { Wire } from './wire';

/** As many as any game takes. */
export const MOST_PEOPLE = 6;
const NAME_LENGTH = 12;
const ID_LENGTH = 64;

type Member = Person & { wire: Wire | null; online: boolean };
/* eslint-disable-next-line @typescript-eslint/no-explicit-any -- each game knows its own moves */
type AnyTable = Table<any, any, any>;

const tidy = (name: string) => name.trim().slice(0, NAME_LENGTH) || '?';

/** The people who are connected, on the host's phone. They stay so from one game to the next. */
export class Group extends Changing {
  /** The game under way, or one that has just ended. Without it everyone is at the list. */
  table: AnyTable | null = null;
  /** What the host has picked for the next game. */
  picked: AnyRules | null = null;
  level: Level = 'easy';
  /** Where the group is on the internet, if it is there. */
  online?: HostPlace;
  /** The name of someone who could not join because their app is too old. */
  outdated: string | null = null;
  private people: Member[]; // the host is the first
  private chosen: Member[] = []; // who plays when not everyone can, in the order of choosing
  private settings: Record<string, Picked> = {}; // by game
  private computers = 0;
  private games = 0;

  constructor(me: Person) {
    super();
    this.people = [{ id: me.id, name: tidy(me.name), wire: null, online: true }];
  }

  /** Goes on with a game after the app was closed. Its friends are away until they come back. */
  static resume(rules: AnyRules, saved: Omit<SavedGame, 'plays'>, me: Person): Group {
    const group = new Group(me);
    group.online = saved.online;
    group.level = saved.level;
    group.picked = rules;
    const seats = saved.players.map((p) => ({ ...p, here: p.kind !== 'friend' }));
    for (const { kind, id, name } of seats) if (kind !== 'host' && id) group.people.push({ id, name, wire: null, online: false });
    group.table = group.newTable(rules, seats);
    group.table.play(saved.state);
    return group;
  }

  // Who is here.

  names = () => this.people.map((p) => p.name);
  /** The places on the list of those who are not here now. */
  away = () => this.people.flatMap((p, i) => (p.online ? [] : [i]));
  isFull = () => this.people.length >= MOST_PEOPLE;

  /** Takes a new line; the other phone says who it is. */
  welcome(wire: Wire) {
    let member: Member | null = null;
    wire.onMessage = (message) => {
      const m = message as ToHost<unknown> | null;
      if (typeof m !== 'object' || m === null) return;
      if (m.t === 'hello' && !member && typeof m.id === 'string' && m.id.length <= ID_LENGTH && typeof m.name === 'string') {
        if (m.plays === GROUP) member = this.admit(m, wire);
        else {
          this.outdated = tidy(m.name);
          tell(wire, { t: m.plays ? 'other' : 'full' }); // the very first version knew only the second answer
          this.changed();
        }
        return;
      }
      if (member?.wire !== wire) return;
      if (m.t === 'leave') return this.gone(member);
      const { table } = this;
      const seat = this.seatOf(member);
      if (!table || seat < 0) return;
      if (m.t === 'act' && m.game === table.game && m.action) table.engine.play(seat, m.action);
      else if (m.t === 'again' && m.game === table.game) table.wantAgain(seat);
    };
    wire.onOnline = (online) => {
      if (member?.wire !== wire) return;
      if (!online && !wire.comesBack && this.seatOf(member) < 0) return this.gone(member);
      member.online = online;
      this.markSeat(member);
      this.refresh();
    };
  }

  /** Sends someone away, between games. */
  remove(index: number) {
    const member = this.people[index];
    if (this.table || index === 0 || !member) return;
    if (member.wire) tell(member.wire, { t: 'over' });
    this.gone(member);
  }

  /** Closes the group for everyone. */
  end() {
    this.table?.stop();
    this.table = null;
    void forgetGame();
    for (const { wire } of this.people) {
      if (!wire) continue;
      tell(wire, { t: 'over' });
      wire.close();
    }
    this.changed();
  }

  // The next game.

  pick(rules: AnyRules) {
    this.picked = rules;
    this.chosen = [...this.people].sort((a, b) => Number(b.online) - Number(a.online)).slice(0, rules.most);
    this.changed();
  }

  /** Whether more people are here than the picked game takes. */
  mustChoose = () => !!this.picked && this.people.length > this.picked.most;
  /** Who of the list plays the picked game. */
  playing = () => this.people.map((p) => !this.mustChoose() || this.chosen.includes(p));

  toggle(index: number) {
    const member = this.people[index];
    if (!member || !this.picked) return;
    if (this.chosen.includes(member)) this.chosen = this.chosen.filter((p) => p !== member);
    else this.chosen = [...this.chosen.slice(0, this.picked.most - 1), member];
    this.changed();
  }

  /** The settings of the picked game. */
  get choices(): Picked {
    return this.picked ? (this.settings[this.picked.id] ?? usual(this.picked.choices)) : {};
  }
  setChoices(choices: Picked) {
    if (this.picked) this.settings[this.picked.id] = choices;
    this.changed();
  }
  setLevel(level: Level) {
    this.level = level;
    this.changed();
  }

  /** How many play, with the computers. */
  size = () => this.playing().filter(Boolean).length + this.extra();
  hasComputer = () => this.extra() > 0;
  /** Makes it this many, with computers in the empty seats. Nobody is sent away. */
  setSize(size: number) {
    this.computers = Math.max(0, Math.min(size, this.picked?.most ?? 0) - this.people.length);
    this.changed();
  }
  private extra = () => (this.picked?.computers ? Math.max(0, Math.min(this.computers, this.picked.most - this.people.length)) : 0);

  canStart = () => !!this.picked && this.size() >= 2;

  start() {
    const { picked } = this;
    if (this.table || !picked || !this.canStart()) return;
    this.outdated = null;
    const plays = this.playing();
    const seats: Seat[] = this.people.flatMap((p, i) =>
      plays[i] ? [{ id: p.id, name: p.name, kind: i === 0 ? ('host' as const) : ('friend' as const), here: p.online }] : [],
    );
    for (let n = this.extra(); n > 0; n--) seats.push({ id: '', name: '', kind: 'computer', here: true });
    this.table = this.newTable(picked, seats);
    this.table.play();
  }

  // The game under way.

  /** Starts another game at once, with the same people. */
  again() {
    this.table?.play();
  }

  /** Lets the computer play for someone who is missing. */
  takeOver(seat: number) {
    const taken = this.table?.seats[seat];
    if (!taken || taken.kind !== 'friend') return;
    Object.assign(taken, { kind: 'computer', here: true });
    this.refresh();
  }

  /** Ends the game and brings everyone back to the list. */
  toList() {
    if (!this.table) return;
    this.table.stop();
    this.table = null;
    void forgetGame();
    // Seats were kept for those who had left or lost their line. The internet brings people back by itself.
    this.keepOnly((p, i) => i === 0 || (!!p.wire && (p.online || !!p.wire.comesBack)));
    this.refresh();
  }

  private newTable(rules: AnyRules, seats: Seat[]): AnyTable {
    return new Table(rules, seats, this.level, this.settings[rules.id] ?? usual(rules.choices), {
      count: () => ++this.games,
      send: (seat, update) => this.sendGame(seat, update),
      keep: (state) => {
        if (state === null) return void forgetGame();
        const players = seats.map(({ id, name, kind }) => ({ id, name, kind }));
        void saveGame({ plays: rules.id, state, level: this.level, players, online: this.online });
      },
      changed: () => this.refresh(),
    });
  }

  private seatOf(member: Member): number {
    if (!this.table) return -1;
    if (member === this.people[0]) return this.table.mine;
    return this.table.seats.findIndex((s) => s.kind !== 'host' && s.id !== '' && s.id === member.id);
  }

  /** Someone's seat follows whether they are here; coming back takes it from the computer. */
  private markSeat(member: Member) {
    const seat = this.table?.seats[this.seatOf(member)];
    if (!seat) return;
    if (member.online) Object.assign(seat, { kind: 'friend', here: true });
    else seat.here = seat.kind === 'computer';
  }

  private admit(hello: Person, wire: Wire): Member | null {
    let member = this.people.find((p, i) => i > 0 && p.id !== '' && p.id === hello.id);
    if (member) {
      const old = member.wire;
      Object.assign(member, { wire, online: true });
      old?.close();
    } else {
      const spare = this.isFull() ? this.people.find((p) => !p.online && this.seatOf(p) < 0) : undefined;
      if (this.isFull() && !spare) {
        tell(wire, { t: 'full' });
        return null;
      }
      if (spare) this.keepOnly((p) => p !== spare);
      member = { id: hello.id, name: this.freeName(hello.name), wire, online: true };
      if (this.people.length === this.picked?.most) this.chosen = [...this.people]; // they were going to play
      this.people.push(member);
      if (this.computers > 0) this.computers--; // the friend takes that seat
    }
    this.outdated = null;
    this.markSeat(member);
    const seat = this.seatOf(member);
    if (seat >= 0) this.table!.show(seat);
    this.refresh();
    return member;
  }

  private freeName(wanted: string): string {
    const name = tidy(wanted);
    const taken = new Set(this.names());
    let free = name;
    for (let n = 2; taken.has(free); n++) free = `${name} ${n}`;
    return free;
  }

  /** Someone has left for good, or for now if their seat waits for them. */
  private gone(member: Member) {
    const { wire } = member;
    Object.assign(member, { wire: null, online: false });
    if (this.seatOf(member) >= 0) this.markSeat(member);
    else this.keepOnly((p) => p !== member);
    wire?.close();
    this.refresh();
  }

  private keepOnly(stays: (member: Member, index: number) => boolean) {
    this.people = this.people.filter(stays);
    this.chosen = this.chosen.filter((p) => this.people.includes(p));
  }

  private sendGame(seat: number, update: unknown) {
    const { table } = this;
    const member = this.people.find((p, i) => i > 0 && this.seatOf(p) === seat);
    if (!table || !member?.wire) return;
    const [names, missing, votes] = [table.names(), table.missing(), table.votes(seat)];
    tell(member.wire, { t: 'game', plays: table.rules.id, game: table.game, names, missing, update, votes });
  }

  private refresh() {
    const { table } = this;
    const names: Names = this.names();
    table?.engine.setPaused(table.missing().length > 0);
    for (const member of this.people) {
      if (!member.wire) continue;
      const seat = this.seatOf(member);
      if (!table) tell(member.wire, { t: 'lobby', names });
      else if (seat < 0) tell(member.wire, { t: 'waits', plays: table.rules.id, names, players: table.names() });
      else tell(member.wire, { t: 'people', names: table.names(), missing: table.missing(), votes: table.votes(seat) });
    }
    this.changed();
  }
}

const tell = (wire: Wire, message: ToGuest<unknown>) => wire.send(message);
