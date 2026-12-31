import { remove, save } from '@/shared/storage';

import {
  Changing,
  usual,
  type Level,
  type Names,
  type PartyRules,
  type Person,
  type Picked,
  type Runner,
  type Source,
  type ToGuest,
  type ToHost,
  type Votes,
} from './party';
import { isPlace, type HostPlace } from './online';
import type { Wire } from './wire';

export const roomKey = (gameId: string) => `friends:${gameId}`;
export const ROOM_VERSION = 1;
const NAME_LENGTH = 12;
const ID_LENGTH = 64;
const FIRST_GAME = 'durak'; // the first version of the app had only this, and did not say so

type Kind = 'host' | 'friend' | 'computer';
/** A friend whose seat the computer has taken over keeps their id, so they can come back. */
type Player = Person & { kind: Kind; wire: Wire | null; online: boolean };
export type SavedRoom<State> = { state: State; level: Level; players: (Person & { kind: Kind })[]; online?: HostPlace };

export const isSavedRoom =
  <State>(game: Pick<PartyRules<State, never, unknown>, 'isState' | 'seats'>) =>
  (x: unknown): x is SavedRoom<State> => {
    const r = x as SavedRoom<State> | null;
    return (
      typeof r === 'object' &&
      r !== null &&
      game.isState(r.state) &&
      ['easy', 'medium', 'hard'].includes(r.level) &&
      (r.online === undefined || (isPlace(r.online) && !!r.online.key)) &&
      Array.isArray(r.players) &&
      r.players.length === game.seats(r.state) &&
      r.players.every(
        (p) => typeof p?.id === 'string' && typeof p.name === 'string' && ['host', 'friend', 'computer'].includes(p.kind),
      )
    );
  };

/** The phone that runs the game for everyone. The host is seat 0. */
export class HostRoom<State, Action, Update> extends Changing {
  engine: Runner<State, Action> | null = null;
  level: Level = 'easy';
  /** What the host picked in the lobby. */
  picked: Picked;
  /** Counts games in this room; 0 is the lobby. */
  game = 0;
  /** False for a game picked up again, whose first hand is not dealt anew. */
  dealt = true;
  /** Where this game is on the internet, if it is there. */
  online?: HostPlace;
  private players: Player[];
  private wanting = new Set<Player>(); // who has asked for another game
  private shows = new Set<(update: Update) => void>();

  constructor(
    readonly rules: PartyRules<State, Action, Update>,
    me: Person,
  ) {
    super();
    this.picked = usual(rules.choices);
    this.players = [{ ...me, name: me.name.trim().slice(0, NAME_LENGTH) || '?', kind: 'host', wire: null, online: true }];
  }

  static resume<S, A, U>(rules: PartyRules<S, A, U>, saved: SavedRoom<S>, me: Person): HostRoom<S, A, U> {
    const room = new HostRoom(rules, me);
    room.players = saved.players.map((p) => ({ ...p, wire: null, online: p.kind !== 'friend' }));
    room.dealt = false;
    room.online = saved.online;
    room.level = saved.level;
    room.play(saved.state);
    return room;
  }

  readonly source: Source<Update, Action> = {
    current: () => this.rules.still(0, this.engine!.state),
    listen: (show) => {
      this.shows.add(show);
      return () => {
        this.shows.delete(show);
      };
    },
    act: (action) => void this.engine?.play(0, action),
  };

  names(): Names {
    return this.players.map((p) => (p.kind !== 'computer' ? p.name : p.name ? `${p.name} 🤖` : null));
  }

  missing(): string[] {
    return this.players.filter((p) => !p.online).map((p) => p.name);
  }

  missingSeats(): number[] {
    return this.players.flatMap((p, seat) => (p.online ? [] : [seat]));
  }

  hasComputer = () => this.players.some((p) => p.kind === 'computer');
  isFull = () => this.people() >= this.rules.most;

  /** Takes a new line; the other phone says who it is. */
  welcome(wire: Wire) {
    let player: Player | null = null;
    wire.onMessage = (message) => {
      const m = message as ToHost<Action> | null;
      if (typeof m !== 'object' || m === null) return;
      if (m.t === 'hello' && !player && typeof m.id === 'string' && m.id.length <= ID_LENGTH && typeof m.name === 'string') {
        if ((m.plays ?? FIRST_GAME) === this.rules.id) player = this.seat(m, wire);
        else wire.send({ t: 'other' } satisfies ToGuest<Update>);
      } else if (m.t === 'act' && player?.wire === wire && m.game === this.game && m.action)
        this.engine?.play(this.players.indexOf(player), m.action);
      else if (m.t === 'again' && player?.wire === wire && m.game === this.game) this.wantAgain(this.players.indexOf(player));
      else if (m.t === 'leave' && player?.wire === wire) this.gone(player);
    };
    wire.onOnline = (online) => {
      if (player?.wire !== wire) return;
      if (!online && !this.engine && !wire.comesBack) this.gone(player);
      else {
        player.online = online || player.kind === 'computer';
        this.refresh();
      }
    };
  }

  /** How many of the players are people. */
  people = () => this.players.filter((p) => p.kind !== 'computer').length;

  /** Makes it this many players, with computers in the empty seats. Nobody is sent away. */
  setSize(size: number) {
    if (this.engine) return;
    const wanted = Math.max(this.people(), Math.min(size, this.rules.most));
    while (this.players.length > wanted) this.players.splice(this.players.findLastIndex((p) => p.kind === 'computer'), 1);
    while (this.players.length < wanted) this.players.push({ id: '', name: '', kind: 'computer', wire: null, online: true });
    this.refresh();
  }

  removePlayer(seat: number) {
    const player = this.players[seat];
    if (this.engine || seat === 0 || !player) return;
    player.wire?.send({ t: 'over' } satisfies ToGuest<Update>);
    this.gone(player);
  }

  start(level: Level, picked = this.picked) {
    this.level = level;
    this.picked = picked;
    this.again();
  }

  /** One player's wish for another game. It starts when every person has it. */
  wantAgain(seat: number) {
    if (!this.engine || !this.rules.isOver(this.engine.state)) return;
    this.wanting.add(this.players[seat]);
    if (this.votes(0)?.waiting.length) this.refresh();
    else this.again();
  }

  /** Null while a game goes on. */
  votes(seat: number): Votes | null {
    if (!this.engine || !this.rules.isOver(this.engine.state)) return null;
    const people = this.players.filter((p) => p.kind !== 'computer');
    const names = (wants: boolean) => people.filter((p) => this.wanting.has(p) === wants).map((p) => p.name);
    return { asked: this.wanting.has(this.players[seat]), ready: names(true), waiting: names(false) };
  }

  /** Starts another game at once. */
  again() {
    this.dealt = true;
    this.play(this.rules.deal(this.players.length, this.picked, this.engine?.state ?? null));
  }

  /** Lets the computer play for someone who is missing. */
  takeOver(seat: number) {
    const player = this.players[seat];
    if (!player || player.kind !== 'friend') return;
    player.kind = 'computer';
    player.online = true;
    this.refresh();
  }

  end() {
    this.engine?.stop();
    this.engine = null;
    void remove(roomKey(this.rules.id));
    for (const p of this.players) {
      p.wire?.send({ t: 'over' } satisfies ToGuest<Update>);
      p.wire?.close();
    }
    this.changed();
  }

  private seat(hello: Person, wire: Wire): Player | null {
    const known = this.players.find((p) => p.id && p.id === hello.id && p.kind !== 'host');
    if (known) {
      const old = known.wire;
      Object.assign(known, { wire, online: true, kind: 'friend' });
      old?.close();
      if (this.engine) this.sendGame(known, this.rules.still(this.players.indexOf(known), this.engine.state));
      this.refresh();
      return known;
    }
    const away = this.isFull() ? this.players.findIndex((p) => !p.online) : -1;
    if (this.engine || (this.isFull() && away < 0)) {
      wire.send({ t: 'full' } satisfies ToGuest<Update>);
      return null;
    }
    const player: Player = { id: hello.id, name: this.freeName(hello.name), kind: 'friend', wire, online: true };
    const free = away < 0 ? this.players.findIndex((p) => p.kind === 'computer') : away;
    if (free < 0) this.players.push(player);
    else this.players[free] = player;
    this.refresh();
    return player;
  }

  private freeName(wanted: string): string {
    const name = wanted.trim().slice(0, NAME_LENGTH) || '?';
    const taken = new Set(this.players.map((p) => p.name));
    let free = name;
    for (let n = 2; taken.has(free); n++) free = `${name} ${n}`;
    return free;
  }

  /** Someone has left for good in the lobby, or for now in a game. */
  private gone(player: Player) {
    const { wire } = player;
    player.wire = null;
    if (this.engine) player.online = false;
    else this.players = this.players.filter((p) => p !== player);
    wire?.close();
    this.refresh();
  }

  private play(state: State) {
    this.engine?.stop();
    this.wanting.clear();
    this.game++;
    const { rules } = this;
    this.engine = rules.run({
      state,
      level: this.level,
      isComputer: (seat) => this.players[seat].kind === 'computer',
      onMove: (before, action, after, by) => {
        this.keep(after);
        this.players.forEach((p, seat) => {
          if (seat > 0) this.sendGame(p, rules.updateFor(seat, before, action, after, by));
        });
        this.shows.forEach((show) => show(rules.updateFor(0, before, action, after, by)));
        if (rules.isOver(after)) this.refresh(); // now everyone can ask for another game
      },
    });
    this.keep(state);
    this.players.forEach((p, seat) => seat > 0 && this.sendGame(p, rules.still(seat, state)));
    this.engine.start();
    this.refresh();
  }

  private keep(state: State) {
    const key = roomKey(this.rules.id);
    if (this.rules.isOver(state)) return void remove(key);
    const players = this.players.map(({ id, name, kind }) => ({ id, name, kind }));
    void save(key, ROOM_VERSION, { state, level: this.level, players, online: this.online } satisfies SavedRoom<State>);
  }

  private sendGame(player: Player, update: Update) {
    player.wire?.send({
      t: 'game',
      game: this.game,
      names: this.names(),
      missing: this.missing(),
      update,
      votes: this.votes(this.players.indexOf(player)),
    } satisfies ToGuest<Update>);
  }

  private refresh() {
    const [names, missing] = [this.names(), this.missing()];
    this.engine?.setPaused(missing.length > 0);
    this.players.forEach((p, seat) =>
      p.wire?.send((this.engine ? { t: 'people', names, missing, votes: this.votes(seat) } : { t: 'lobby', names }) satisfies ToGuest<Update>),
    );
    this.changed();
  }
}
