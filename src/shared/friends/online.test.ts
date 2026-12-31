import { checkersParty } from '@/games/checkers/party';
import { legalMoves } from '@/games/checkers/rules';

import { Group } from './group';
import { Guest } from './guest';
import { codeIn, GuestLine, HostLine, linkTo, shown } from './online';
import { finder } from './testing';

/** Stands in for the server and the network. */
class FakeSocket {
  static all: FakeSocket[] = [];
  static last = () => FakeSocket.all[FakeSocket.all.length - 1];
  readyState = 0;
  sent: string[] = [];
  onopen?: () => void;
  onmessage?: (e: { data: string }) => void;
  onclose?: (e: { code: number }) => void;
  constructor(
    readonly url: string,
    readonly protocols: string[],
  ) {
    FakeSocket.all.push(this);
  }
  send(text: string) {
    this.sent.push(text);
  }
  close() {
    this.readyState = 3;
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  say(text: string) {
    this.onmessage?.({ data: text });
  }
  drop(code = 1006) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
}

beforeEach(() => {
  jest.useFakeTimers();
  FakeSocket.all = [];
  globalThis.WebSocket = FakeSocket as unknown as typeof WebSocket;
});
afterEach(() => jest.useRealTimers());

test('codes are read from what people type or paste', () => {
  expect(codeIn('123 456 789')).toBe('123456789');
  expect(codeIn('123-456-789 ')).toBe('123456789');
  expect(codeIn('Play! https://x.io/app/?game=durak&room=012345678\nOr type 012 345 678')).toBe('012345678');
  for (const bad of ['', '12345678', '1234567890', 'hello']) expect(codeIn(bad)).toBeNull();
  expect(shown('012345678')).toBe('012 345 678');
});

test('the link opens the home page of the app, wherever it is hosted', () => {
  for (const [here, base] of [
    ['https://a.github.io/zerikma/friends?game=chess', 'https://a.github.io/zerikma'],
    ['https://a.github.io/zerikma/game/durak?x=1', 'https://a.github.io/zerikma'],
    ['http://127.0.0.1:80/friends', 'http://127.0.0.1:80'],
    ['http://127.0.0.1:80/?room=1', 'http://127.0.0.1:80'],
  ]) {
    expect(linkTo('123456789', here)).toBe(`${base}/?game=checkers&room=123456789`);
  }
});

test('a new game has its own code and key, and keeps them', () => {
  const kept = jest.fn();
  const line = new HostLine(null, () => {}, kept);
  expect(line.place).toEqual({ code: expect.stringMatching(/^\d{9}$/), key: expect.stringMatching(/^[0-9a-f]{32}$/) });
  expect(kept).toHaveBeenCalledWith(line.place);
  expect(FakeSocket.last().url.endsWith(`/${line.place.code}`)).toBe(true);
  expect(FakeSocket.last().protocols).toEqual(['k1', `host.${line.place.key}`]);
  const again = new HostLine(line.place, () => {}, kept);
  expect(again.place).toEqual(line.place);
  [line, again].forEach((l) => l.close());
});

test('a code that belongs to someone else is changed', () => {
  const line = new HostLine({ code: '111111111', key: 'a'.repeat(32) }, () => {}, () => {});
  FakeSocket.last().open();
  FakeSocket.last().say('x4009');
  jest.advanceTimersByTime(2000);
  expect(line.place.code).not.toBe('111111111');
  expect(FakeSocket.last().url).toContain(line.place.code);
  line.close();
});

test('the line comes back by itself, more and more slowly, and says what is wrong', () => {
  const line = new HostLine(null, () => {}, () => {});
  expect(line.trouble()).toBeNull();
  FakeSocket.last().open();
  expect(line.open).toBe(false); // the server has not answered yet
  FakeSocket.last().say('pong');
  expect(line.open).toBe(true);
  for (let i = 0; i < 4; i++) {
    FakeSocket.last().drop();
    expect(line.open).toBe(false);
    jest.advanceTimersByTime(20_000);
    expect(FakeSocket.all).toHaveLength(i + 2);
  }
  expect(line.trouble()).toBe('server');
  FakeSocket.last().open();
  FakeSocket.last().say('pong');
  expect(line.trouble()).toBeNull();
  line.close();
  FakeSocket.last().drop();
  jest.advanceTimersByTime(60_000);
  expect(FakeSocket.all).toHaveLength(5);
});

test('a silent line is given up; an answered one is not', () => {
  const line = new HostLine(null, () => {}, () => {});
  const socket = FakeSocket.last();
  socket.open();
  for (let i = 0; i < 6; i++) {
    socket.say('pong');
    jest.advanceTimersByTime(10_000);
  }
  expect(line.open).toBe(true);
  expect(socket.sent.filter((s) => s === 'ping').length).toBeGreaterThan(4);
  jest.advanceTimersByTime(40_000);
  expect(line.open).toBe(false);
  expect(FakeSocket.all.length).toBeGreaterThan(1);
  line.close();
});

test('the server hears where to call back, again after each break, and not when leaving on purpose', () => {
  const line = new GuestLine('123456789');
  line.callBackAt('https://push/1');
  for (let i = 0; i < 2; i++) {
    const socket = FakeSocket.last();
    expect(socket.sent).toEqual([]);
    socket.open();
    socket.say('h1');
    expect(socket.sent).toEqual(['ping', 'nhttps://push/1']);
    if (i === 0) {
      socket.drop();
      jest.advanceTimersByTime(2000);
    }
  }
  line.close();
  expect(FakeSocket.last().sent.at(-1)).toBe('n');
});

test('a second window of the host stops the first for good', () => {
  const line = new HostLine(null, () => {}, () => {});
  FakeSocket.last().open();
  FakeSocket.last().say('x4008');
  jest.advanceTimersByTime(60_000);
  expect(line.elsewhere).toBe(true);
  expect(FakeSocket.all).toHaveLength(1);
});

/** Two phones and a small stand-in for the server between them. */
function online() {
  const group = new Group({ id: 'h', name: 'Bek' });
  const hostLine = new HostLine(null, (wire) => group.welcome(wire), () => {});
  const h = FakeSocket.last();
  h.open();
  h.say('pong');
  const guestLine = new GuestLine(hostLine.place.code);
  const g = FakeSocket.last();
  const guest = new Guest(finder(checkersParty), guestLine.wire, { id: 'a', name: 'Anna' });
  const connect = (host: FakeSocket, friend: FakeSocket, line: string) => {
    host.send = (text) => {
      const [, to, message] = /^m(\w+):(.*)$/s.exec(text) ?? [];
      if (to === line) friend.say(`m${message}`);
      else host.sent.push(text);
    };
    friend.send = (text) => (text[0] === 'm' ? host.say(`m${line}:${text.slice(1)}`) : friend.sent.push(text));
    host.say(`o${line}`);
    friend.say('h1');
  };
  g.open();
  connect(h, g, 'aaaa');
  return { group, hostLine, h, guestLine, g, guest, connect };
}

test('a friend joins and plays over the server', () => {
  const { group, guest } = online();
  expect(guest.names).toEqual(['Bek', 'Anna']);
  group.pick(checkersParty);
  group.setChoices({ side: 'b' });
  group.start();
  expect(guest.stage).toBe('game');
  guest.source.act(legalMoves(guest.source.current().table.board)[0]);
  expect(group.table!.engine.state.board.turn).toBe('b');
  group.end();
  expect(guest.stage).toBe('over');
});

test('a friend who drops out between games stays on the list', () => {
  const { group, h } = online();
  h.say('caaaa');
  expect(group.names()).toEqual(['Bek', 'Anna']);
  expect(group.away()).toEqual([1]);
});

test('a friend’s phone comes back to its seat by itself, with the position as it is now', () => {
  const { group, h, g, guest, connect } = online();
  group.pick(checkersParty);
  group.setChoices({ side: 'w' });
  group.start();
  const sitting = guest.sitting;
  g.drop();
  h.say('caaaa');
  expect(guest.stage).toBe('lost');
  expect(group.table!.missing()).toEqual(['Anna']);
  group.table!.source!.act(legalMoves(group.table!.engine.state.board)[0]); // paused or not, Anna must see the truth
  jest.advanceTimersByTime(5000);
  const back = FakeSocket.last();
  expect(back).not.toBe(g);
  back.open();
  connect(h, back, 'cccc');
  expect(guest.stage).toBe('game');
  expect(group.table!.missing()).toEqual([]);
  expect(guest.sitting).toBe(sitting + 1); // shown afresh
  expect(guest.dealt).toBe(false);
  expect(guest.source.current().table.board).toEqual(group.table!.engine.state.board);
  group.end();
});

test('the host’s line breaks: all wait, then go on', () => {
  const { group, hostLine, h, g, guest, connect } = online();
  group.pick(checkersParty);
  group.setChoices({ side: 'w' });
  group.start();
  h.drop();
  expect(group.table!.missing()).toEqual(['Anna']);
  g.say('h0');
  expect(guest.stage).toBe('lost');
  jest.advanceTimersByTime(5000);
  const back = FakeSocket.last();
  back.open();
  connect(back, g, 'aaaa');
  expect(hostLine.open).toBe(true);
  expect(group.table!.missing()).toEqual([]);
  expect(guest.stage).toBe('game');
  group.end();
});

test('a host whose app was closed between games opens the lobby again', () => {
  const { group, h, g, guest, connect } = online();
  group.pick(checkersParty);
  group.setChoices({ side: 'w' });
  group.start();
  const later = new Group({ id: 'h', name: 'Bek' });
  const line = new HostLine(null, (wire) => later.welcome(wire), () => {});
  const again = FakeSocket.last();
  again.open();
  h.close();
  connect(again, g, 'aaaa');
  expect(guest.stage).toBe('lobby');
  expect(guest.game).toBe(0);
  const sitting = guest.sitting;
  later.pick(checkersParty);
  later.setChoices({ side: 'w' });
  later.start();
  expect(guest.sitting).toBe(sitting + 1);
  expect(guest.dealt).toBe(true);
  later.end();
  group.end();
  line.close();
});

test.each([
  ['x4004', 'over'],
  ['x4010', 'elsewhere'],
  ['x4013', 'full'],
])('%s ends it for a friend: %s', (text, stage) => {
  const line = new GuestLine('123456789');
  const guest = new Guest(finder(checkersParty), line.wire, { id: 'a', name: 'Anna' });
  FakeSocket.last().open();
  FakeSocket.last().say(text);
  jest.advanceTimersByTime(60_000);
  expect(guest.stage).toBe(stage);
  expect(FakeSocket.all).toHaveLength(1);
});

test('rubbish from the server or a friend does no harm', () => {
  const { group, h, g, guest } = online();
  for (const text of ['', 'z', 'm', 'mnobody:{}', 'maaaa', 'maaaa:', 'maaaa:{', 'maaaa:null', 'maaaa:5', 'o']) h.say(text);
  for (const text of ['', 'z', 'm', 'm{', 'mnull', 'm5']) g.say(text);
  expect(group.names()).toEqual(['Bek', 'Anna']);
  expect(guest.stage).toBe('lobby');
});
