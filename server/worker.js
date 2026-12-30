// Passes messages between the phones of one game. What the texts mean: docs/superpowers/specs/2026-12-30-online-friends-design.md
import { DurableObject } from 'cloudflare:workers';

import { isPushService, newKeys, push } from './push.js';

const PROTOCOL = 'k1';
const MOST_LINES = 10;
const GUEST_LIMITS = { size: 4_000, perSecond: 10, burst: 40 };
const HOST_LIMITS = { size: 64_000, perSecond: 60, burst: 240 };
const HOUR = 3_600_000;
const HOST = 'host'; // the host's line has no other name

const isOurs = (origin, env) =>
  origin === env.APP || (env.LOCAL === '1' && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin ?? ''));

const upgraded = (client) =>
  new Response(null, { status: 101, webSocket: client, headers: { 'sec-websocket-protocol': PROTOCOL } });

/** Says why in words too: a page may hear of the closing itself only many seconds later. */
function close(ws, code, reason) {
  try {
    ws.send(`x${code}`);
    ws.close(code, reason);
  } catch {
    // already closed
  }
}

/** Browsers do not tell a page why a line was refused, so it is opened and closed with a reason. */
function refuse(code, reason) {
  const [client, server] = Object.values(new WebSocketPair());
  server.accept();
  close(server, code, reason);
  return upgraded(client);
}

export default {
  async fetch(request, env) {
    const code = new URL(request.url).pathname.slice(1);
    const origin = request.headers.get('origin');
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
      if (code !== 'push-key' || !isOurs(origin, env)) return new Response('Keloynaymiz game server');
      const { publicKey } = await keysOf(env).get();
      return new Response(publicKey, { headers: { 'access-control-allow-origin': origin, vary: 'origin' } });
    }
    if (!isOurs(origin, env)) return new Response('not allowed', { status: 403 });
    const [protocol, who = ''] = (request.headers.get('sec-websocket-protocol') ?? '').split(',').map((s) => s.trim());
    if (!/^\d{9}$/.test(code) || protocol !== PROTOCOL || !/^(guest|host\.[0-9a-f]{32})$/.test(who))
      return new Response('bad request', { status: 400 });
    const from = request.headers.get('cf-connecting-ip') ?? 'unknown';
    if (!(await env.CONNECTS.limit({ key: from })).success) return refuse(4029, 'too many');
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
  },
};

const keysOf = (env) => env.KEYS.get(env.KEYS.idFromName('push'));

/** The key pair that signs notifications. The server makes it for itself, so nobody has to keep a secret. */
export class Keys extends DurableObject {
  async get() {
    return this.ctx.blockConcurrencyWhile(async () => {
      const known = await this.ctx.storage.get('keys');
      if (known) return known;
      const keys = await newKeys();
      await this.ctx.storage.put('keys', keys);
      return keys;
    });
  }
}

/**
 * One game. It may be put to sleep between messages, so what must last is on the lines (attachments) or in storage.
 * `push:<line>` in storage is { to, due? }: where to call that person back, and since when they have been missed.
 * An attachment is { host: true } or { line }, with `at`, the time of arrival, and `gone` once the line is given up.
 */
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.quiet = Number(env.QUIET_MS ?? 45_000);
    this.idle = Number(env.IDLE_MS ?? 24 * HOUR);
    this.patience = Number(env.PUSH_MS ?? 60_000);
    this.rates = new Map();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(request) {
    const who = request.headers.get('sec-websocket-protocol').split(',')[1].trim();
    const [key, used] = await Promise.all([this.ctx.storage.get('key'), this.ctx.storage.get('used')]);
    const live = key && Date.now() - used < this.idle;
    if (who === 'guest') {
      if (!live) return refuse(4004, 'no such room');
      if (this.guests().length >= MOST_LINES) return refuse(4013, 'too many people');
      const line = crypto.randomUUID().slice(0, 8);
      const client = this.take({ line });
      const host = this.host();
      this.tell(this.guest(line), host ? 'h1' : 'h0');
      this.tell(host, `o${line}`);
      await this.callBack();
      await this.watch();
      return upgraded(client);
    }
    const mine = who.slice('host.'.length);
    if (live && key !== mine) return refuse(4009, 'taken');
    if (this.host()) await this.ctx.storage.delete(`push:${HOST}`);
    this.giveUp(this.host(), 4008, 'opened elsewhere');
    const client = this.take({ host: true });
    await this.ctx.storage.put({ key: mine, used: Date.now() });
    for (const guest of this.guests()) {
      this.tell(this.host(), `o${guest.deserializeAttachment().line}`);
      this.tell(guest, 'h1');
    }
    await this.callBack();
    await this.watch();
    return upgraded(client);
  }

  async webSocketMessage(ws, text) {
    const me = ws.deserializeAttachment();
    if (me.gone) return;
    const limits = me.host ? HOST_LIMITS : GUEST_LIMITS;
    if (typeof text !== 'string' || text.length > limits.size || !this.inTime(ws, limits)) return this.left(ws, 4029, 'too much');
    if (text[0] === 'n') return this.remember(me.line ?? HOST, text.slice(1));
    if (!me.host) {
      if (text[0] !== 'm') return;
      this.tell(this.host(), `m${me.line}:${text.slice(1)}`);
    } else if (text === 'end') return this.end();
    else {
      const guest = this.guest(text.slice(1, 9));
      if (text[0] === 'm' && text[9] === ':') this.tell(guest, `m${text.slice(10)}`);
      else if (text[0] === 'c' && guest) {
        this.giveUp(guest, 4010, 'closed by the host');
        await this.ctx.storage.delete(`push:${guest.deserializeAttachment().line}`);
      }
    }
    await this.used();
  }

  webSocketClose(ws) {
    return this.left(ws, 1000, '');
  }
  webSocketError(ws) {
    return this.left(ws, 1011, 'error');
  }

  /** Looks for phones that vanished without a word, and for a room that nobody uses any more. */
  async alarm() {
    const used = (await this.ctx.storage.get('used')) ?? 0;
    if (Date.now() - used >= this.idle) return this.end();
    for (const ws of this.lines()) {
      const heard = Math.max(this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0, ws.deserializeAttachment().at);
      if (Date.now() - heard > this.quiet) await this.left(ws, 4000, 'quiet');
    }
    await this.callBack();
    await this.watch();
  }

  lines = () => this.ctx.getWebSockets().filter((ws) => !ws.deserializeAttachment()?.gone);
  guests = () => this.lines().filter((ws) => ws.deserializeAttachment().line);
  guest = (line) => this.guests().find((ws) => ws.deserializeAttachment().line === line);
  host = () => this.lines().find((ws) => ws.deserializeAttachment().host);

  take(who) {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ ...who, at: Date.now() });
    return client;
  }

  tell(ws, text) {
    try {
      ws?.send(text);
    } catch {
      // It is closing; webSocketClose follows.
    }
  }

  /** Closes a line without telling anyone. */
  giveUp(ws, code, reason) {
    if (!ws) return;
    ws.serializeAttachment({ ...ws.deserializeAttachment(), gone: true });
    close(ws, code, reason);
  }

  /** A phone has gone; the others hear of it once. */
  async left(ws, code, reason) {
    const me = ws.deserializeAttachment();
    if (me.gone) return this.giveUp(ws, code, reason);
    this.giveUp(ws, code, reason);
    if (me.host) this.guests().forEach((guest) => this.tell(guest, 'h0'));
    else this.tell(this.host(), `c${me.line}`);
    const key = `push:${me.line ?? HOST}`;
    const person = await this.ctx.storage.get(key);
    if (!person) return;
    await this.ctx.storage.put(key, { ...person, due: Date.now() + this.patience });
    await this.watch();
  }

  /** Where to call this person back; nowhere if they leave on purpose. */
  async remember(line, to) {
    // They may be back on a new line, and then nobody misses the old one.
    for (const [key, person] of await this.ctx.storage.list({ prefix: 'push:' })) {
      if (key === `push:${line}` || person.to === to) await this.ctx.storage.delete(key);
    }
    if (isPushService(to, this.env)) await this.ctx.storage.put(`push:${line}`, { to });
  }

  /** Calls those who have been away for a while, once each, and only if someone is waiting for them. */
  async callBack() {
    if (!this.lines().length) return;
    for (const [key, { to, due }] of await this.ctx.storage.list({ prefix: 'push:' })) {
      if (!due || due > Date.now()) continue;
      await this.ctx.storage.delete(key);
      this.ctx.waitUntil(keysOf(this.env).get().then((keys) => push(to, keys, this.env.APP)).catch(() => {}));
    }
  }

  async end() {
    this.lines().forEach((ws) => this.giveUp(ws, 4004, 'the game is over'));
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  inTime(ws, { perSecond, burst }) {
    const now = Date.now();
    const rate = this.rates.get(ws) ?? { left: burst, at: now };
    const left = Math.min(burst, rate.left + ((now - rate.at) / 1000) * perSecond) - 1;
    this.rates.set(ws, { left, at: now });
    return left >= 0;
  }

  /** Remembers that the room is in use, but does not write for every message. */
  async used() {
    const used = (await this.ctx.storage.get('used')) ?? 0;
    if (Date.now() - used > this.idle / 100) await this.ctx.storage.put('used', Date.now());
  }

  async watch() {
    if (!this.lines().length) {
      if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + this.idle);
      return;
    }
    const missed = [...(await this.ctx.storage.list({ prefix: 'push:' })).values()].flatMap((p) => p.due ?? []);
    await this.ctx.storage.setAlarm(Math.min(Date.now() + this.quiet * 0.7, ...missed));
  }
}
