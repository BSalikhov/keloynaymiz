import { load, remove, save } from '@/shared/storage';

import { Changing } from './party';
import type { Wire } from './wire';

// Friends far away: a small server (server/) passes the messages on.
// What the texts mean: docs/superpowers/specs/2026-12-30-online-friends-design.md

/** Without an address the app does not offer this. Tests use a server on this computer. */
const SERVER = process.env.EXPO_PUBLIC_ONLINE_SERVER ?? 'wss://zerikma.salikhovvv.workers.dev';
export const canPlayOnline = () => SERVER !== '' && typeof WebSocket !== 'undefined';

/** The public half of the key that signs notifications. */
export async function pushKey(): Promise<string> {
  const answer = await fetch(`${SERVER.replace(/^ws/, 'http')}/push-key`);
  if (!answer.ok) throw new Error('no key');
  return answer.text();
}

const PROTOCOL = 'k1';
const PING_MS = 10_000;
const QUIET_MS = 18_000;
const HURRY_MS = 4000; // after a phone wakes up, its line has this long to prove that it still works
const FIRST_WAIT_MS = 500;
const LONGEST_WAIT_MS = 15_000;
const [NO_ROOM, ELSEWHERE, TAKEN, CLOSED, CROWDED] = [4004, 4008, 4009, 4010, 4013];

/** Where a game is. With the key, this phone is its host. */
export type Place = { code: string; key?: string };
export type HostPlace = Required<Place>;

const isCode = (x: unknown): x is string => typeof x === 'string' && /^\d{9}$/.test(x);
export const isPlace = (x: unknown): x is Place => {
  const p = x as Place | null;
  return typeof p === 'object' && p !== null && isCode(p.code) && (p.key === undefined || /^[0-9a-f]{32}$/.test(p.key));
};

const placeKey = (gameId: string) => `online:${gameId}`;
/** The last game over the internet, so that a closed app can find its way back. */
export const loadPlace = (gameId: string) => load(placeKey(gameId), 1, isPlace);
export const savePlace = (gameId: string, place: Place) => save(placeKey(gameId), 1, place);
export const forgetPlace = (gameId: string) => remove(placeKey(gameId));

/** The code in what someone typed or pasted: a code, or the whole message with the link. */
export function codeIn(text: string): string | null {
  const code = /room=(\d{9})\b/.exec(text)?.[1] ?? text.replace(/[\s-]/g, '');
  return isCode(code) ? code : null;
}
export const shown = (code: string) => code.replace(/(\d{3})(?=\d)/g, '$1 ');
/** To the home page, which GitHub Pages answers properly; Telegram shows no preview for the others. */
export const linkTo = (gameId: string, code: string, here = location.href) =>
  `${here.split(/\/game\/|\/?[?#]/)[0]}/?game=${gameId}&room=${code}`;

const random = (bytes: number) => [...crypto.getRandomValues(new Uint8Array(bytes))];
const newCode = () => {
  const [a, b, c, d] = random(4);
  return String((((a << 24) | (b << 16) | (c << 8) | d) >>> 0) % 1e9).padStart(9, '0');
};
const newKey = () => random(16).map((b) => b.toString(16).padStart(2, '0')).join('');

const isHidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';

/** A line to the server that mends itself. Phones cut it whenever another app is opened. */
abstract class Line extends Changing {
  open = false;
  private socket: WebSocket | null = null;
  private closed = false;
  private callBack = '';
  private heardAt = 0;
  private failures = 0;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private hurry: ReturnType<typeof setTimeout> | undefined;
  private beat: ReturnType<typeof setInterval> | undefined;

  protected abstract address(): { code: string; who: string };
  protected abstract hear(text: string): void;
  /** The line is broken for now. */
  protected abstract lost(): void;
  /** True when it makes no sense to try again. */
  protected abstract refused(code: number): boolean;

  /** Why it takes so long, if it does. */
  trouble(): 'offline' | 'server' | null {
    if (this.open) return null;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
    return this.failures > 1 ? 'server' : null;
  }

  protected start() {
    this.beat = setInterval(() => {
      if (!this.socket) return;
      if (Date.now() - this.heardAt > QUIET_MS) this.drop(0);
      else this.ping();
    }, PING_MS);
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('online', this.wake);
      window.addEventListener('offline', this.cut);
      document.addEventListener('visibilitychange', this.wake);
    }
    this.connect();
  }

  /** Tells the server where to call this phone when it drops out. */
  callBackAt(address: string) {
    this.callBack = address;
    this.say(`n${address}`);
  }

  close() {
    if (this.callBack) this.say('n'); // leaving on purpose
    this.closed = true;
    this.open = false;
    clearInterval(this.beat);
    clearTimeout(this.retry);
    clearTimeout(this.hurry);
    if (typeof window !== 'undefined' && window.removeEventListener) {
      window.removeEventListener('online', this.wake);
      window.removeEventListener('offline', this.cut);
      document.removeEventListener('visibilitychange', this.wake);
    }
    this.socket?.close(); // what was sent before still goes out
    this.socket = null;
  }

  protected say(text: string) {
    if (this.open) this.socket?.send(text);
  }

  private ping() {
    if (this.socket?.readyState === 1) this.socket.send('ping');
  }

  private wake = () => {
    if (isHidden()) return;
    if (!this.socket) return this.connect();
    const before = this.heardAt;
    this.ping();
    clearTimeout(this.hurry);
    this.hurry = setTimeout(() => {
      if (this.socket && this.heardAt === before) this.drop(0);
    }, HURRY_MS);
  };
  private cut = () => {
    if (this.socket) this.drop(0);
    else this.changed();
  };

  private connect() {
    clearTimeout(this.retry);
    if (this.closed || isHidden()) return; // waking up comes here again
    const { code, who } = this.address();
    const socket = new WebSocket(`${SERVER}/${code}`, [PROTOCOL, who]);
    this.socket = socket;
    this.heardAt = Date.now();
    socket.onopen = () => socket === this.socket && this.ping();
    socket.onclose = (e) => socket === this.socket && this.drop(e.code);
    socket.onmessage = ({ data }) => {
      if (socket !== this.socket || typeof data !== 'string') return;
      this.heardAt = Date.now();
      if (data[0] === 'x') return this.drop(Number(data.slice(1)));
      if (!this.open) {
        this.open = true;
        this.failures = 0;
        if (this.callBack) this.say(`n${this.callBack}`);
        this.changed();
      }
      if (data !== 'pong') this.hear(data);
    };
  }

  private drop(code: number) {
    const { socket } = this;
    this.socket = null;
    this.open = false;
    socket?.close();
    this.failures++;
    if (this.refused(code)) this.close();
    else {
      this.lost();
      const wait = Math.min(LONGEST_WAIT_MS, FIRST_WAIT_MS * 2 ** (this.failures - 1));
      clearTimeout(this.retry);
      this.retry = setTimeout(() => this.connect(), wait * (0.75 + Math.random() / 2));
    }
    this.changed();
  }
}

function parse(text: string): object | null {
  try {
    const message: unknown = JSON.parse(text);
    return typeof message === 'object' ? message : null;
  } catch {
    return null;
  }
}

/** The host's line: one wire for every friend on it. */
export class HostLine extends Line {
  place: HostPlace;
  /** Another window of this phone runs the game now. */
  elsewhere = false;
  private wires = new Map<string, Wire>();

  constructor(
    place: HostPlace | null,
    private readonly onFriend: (wire: Wire) => void,
    private readonly onPlace: (place: HostPlace) => void,
  ) {
    super();
    this.place = place ?? { code: newCode(), key: newKey() };
    this.onPlace(this.place);
    this.start();
  }

  /** Closes the game for everyone. */
  end() {
    this.say('end');
    this.close();
  }

  protected address() {
    return { code: this.place.code, who: `host.${this.place.key}` };
  }

  protected hear(text: string) {
    const [, kind, line, message] = /^([ocm])(\w+)(?::([^]*))?$/.exec(text) ?? [];
    if (kind === 'o') {
      const wire: Wire = {
        comesBack: true,
        send: (m) => this.wires.has(line) && this.say(`m${line}:${JSON.stringify(m)}`),
        close: () => {
          if (this.wires.delete(line)) this.say(`c${line}`);
        },
        onMessage: () => {},
        onOnline: () => {},
      };
      this.wires.set(line, wire);
      this.onFriend(wire);
    } else if (kind === 'c') {
      const wire = this.wires.get(line);
      this.wires.delete(line);
      wire?.onOnline(false);
    } else if (kind === 'm') {
      const m = parse(message ?? '');
      if (m) this.wires.get(line)?.onMessage(m);
    }
  }

  protected lost() {
    const wires = [...this.wires.values()];
    this.wires.clear(); // the server names them again when the line is back
    wires.forEach((wire) => wire.onOnline(false));
  }

  protected refused(code: number) {
    if (code === TAKEN) {
      this.place = { code: newCode(), key: newKey() };
      this.onPlace(this.place);
    }
    if (code !== ELSEWHERE) return false;
    this.lost();
    this.elsewhere = true;
    return true;
  }
}

/** A friend's line to the host. The wire goes offline and online as either of the two phones does. */
export class GuestLine extends Line {
  hostHere = false;
  readonly wire: Wire = {
    comesBack: true,
    send: (m) => this.say(`m${JSON.stringify(m)}`),
    close: () => this.close(),
    onMessage: () => {},
    onOnline: () => {},
  };

  constructor(readonly code: string) {
    super();
    this.start();
  }

  protected address() {
    return { code: this.code, who: 'guest' };
  }

  protected hear(text: string) {
    if (text === 'h1' || text === 'h0') {
      this.hostHere = text === 'h1';
      this.wire.onOnline(this.hostHere);
      this.changed();
    } else if (text[0] === 'm') {
      const m = parse(text.slice(1));
      if (m) this.wire.onMessage(m);
    }
  }

  protected lost() {
    this.hostHere = false;
    this.wire.onOnline(false);
  }

  protected refused(code: number) {
    const t = { [NO_ROOM]: 'over', [ELSEWHERE]: 'elsewhere', [CLOSED]: 'elsewhere', [CROWDED]: 'full' }[code];
    if (t) this.wire.onMessage({ t });
    return !!t;
  }
}
