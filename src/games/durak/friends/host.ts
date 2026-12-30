import type { Wire } from '@/shared/friends/wire';
import { remove, save } from '@/shared/storage';

import type { Level } from '../ai';
import { Engine, still, updateFor, type Update } from '../engine';
import type { Source } from '../Round';
import { isState, newGame, outcome, type State } from '../rules';
import { Changing, type Names, type Person, type ToGuest, type ToHost } from './messages';

export const ROOM_KEY = 'friends:durak';
const ROOM_VERSION = 1;
const MOST = 5;
const NAME_LENGTH = 12;

type Kind = 'host' | 'friend' | 'computer';
/** A friend whose seat the computer has taken over keeps their id, so they can come back. */
type Player = Person & { kind: Kind; wire: Wire | null; online: boolean };
export type SavedRoom = { state: State; level: Level; players: (Person & { kind: Kind })[] };

export function isSavedRoom(x: unknown): x is SavedRoom {
  const r = x as SavedRoom | null;
  return (
    typeof r === 'object' &&
    r !== null &&
    isState(r.state) &&
    ['easy', 'medium', 'hard'].includes(r.level) &&
    Array.isArray(r.players) &&
    r.players.length === r.state.hands.length &&
    r.players.every(
      (p) => typeof p?.id === 'string' && typeof p.name === 'string' && ['host', 'friend', 'computer'].includes(p.kind),
    )
  );
}

/** The phone that runs the game for everyone. The host is seat 0. */
export class HostRoom extends Changing {
  engine: Engine | null = null;
  level: Level = 'easy';
  /** Counts games in this room; 0 is the lobby. */
  game = 0;
  /** False for a game picked up again, whose first hand is not dealt anew. */
  dealt = true;
  private players: Player[];
  private shows = new Set<(update: Update) => void>();

  constructor(me: Person) {
    super();
    this.players = [{ ...me, name: me.name.trim().slice(0, NAME_LENGTH) || '?', kind: 'host', wire: null, online: true }];
  }

  static resume(saved: SavedRoom, me: Person): HostRoom {
    const room = new HostRoom(me);
    room.players = saved.players.map((p) => ({ ...p, wire: null, online: p.kind !== 'friend' }));
    room.dealt = false;
    room.level = saved.level;
    room.play(saved.state);
    return room;
  }

  readonly source: Source = {
    current: () => still(0, this.engine!.state),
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
  isFull = () => this.players.length >= MOST;

  /** Takes a new line; the other phone says who it is. */
  welcome(wire: Wire) {
    let player: Player | null = null;
    wire.onMessage = (message) => {
      const m = message as ToHost | null;
      if (typeof m !== 'object' || m === null) return;
      if (m.t === 'hello' && !player && typeof m.id === 'string' && typeof m.name === 'string') player = this.seat(m, wire);
      else if (m.t === 'act' && player?.wire === wire && m.game === this.game && m.action) this.engine?.play(this.players.indexOf(player), m.action);
      else if (m.t === 'leave' && player?.wire === wire) this.gone(player);
    };
    wire.onOnline = (online) => {
      if (player?.wire !== wire) return;
      if (!online && !this.engine) this.gone(player);
      else {
        player.online = online || player.kind === 'computer';
        this.refresh();
      }
    };
  }

  addComputer() {
    if (this.engine || this.isFull()) return;
    this.players.push({ id: '', name: '', kind: 'computer', wire: null, online: true });
    this.refresh();
  }

  removePlayer(seat: number) {
    const player = this.players[seat];
    if (this.engine || seat === 0 || !player) return;
    player.wire?.send({ t: 'over' } satisfies ToGuest);
    this.gone(player);
  }

  start(level: Level) {
    this.level = level;
    this.again();
  }

  again() {
    this.dealt = true;
    this.play(newGame(this.players.length, Math.random));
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
    void remove(ROOM_KEY);
    for (const p of this.players) {
      p.wire?.send({ t: 'over' } satisfies ToGuest);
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
      if (this.engine) this.sendGame(known, still(this.players.indexOf(known), this.engine.state));
      this.refresh();
      return known;
    }
    if (this.engine || this.isFull()) {
      wire.send({ t: 'full' } satisfies ToGuest);
      return null;
    }
    const player: Player = { id: hello.id, name: this.freeName(hello.name), kind: 'friend', wire, online: true };
    this.players.push(player);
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
    this.game++;
    this.engine = new Engine({
      state,
      level: this.level,
      isComputer: (seat) => this.players[seat].kind === 'computer',
      onMove: (before, action, after) => {
        this.keep(after);
        this.players.forEach((p, seat) => {
          if (seat > 0) this.sendGame(p, updateFor(seat, before, action, after));
        });
        this.shows.forEach((show) => show(updateFor(0, before, action, after)));
      },
    });
    this.keep(state);
    this.players.forEach((p, seat) => seat > 0 && this.sendGame(p, still(seat, state)));
    this.engine.start();
    this.refresh();
  }

  private keep(state: State) {
    if (outcome(state) !== null) return void remove(ROOM_KEY);
    const players = this.players.map(({ id, name, kind }) => ({ id, name, kind }));
    void save(ROOM_KEY, ROOM_VERSION, { state, level: this.level, players } satisfies SavedRoom);
  }

  private sendGame(player: Player, update: Update) {
    player.wire?.send({ t: 'game', game: this.game, names: this.names(), missing: this.missing(), update } satisfies ToGuest);
  }

  private refresh() {
    const [names, missing] = [this.names(), this.missing()];
    this.engine?.setPaused(missing.length > 0);
    const message: ToGuest = this.engine ? { t: 'people', names, missing } : { t: 'lobby', names };
    for (const p of this.players) p.wire?.send(message);
    this.changed();
  }
}
