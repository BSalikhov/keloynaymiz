import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';

import { startServer } from './local.mjs';

const APP = 'http://127.0.0.1:5000';
const KEY = 'a'.repeat(32);
const [QUIET, IDLE] = [1000, 4000];
const PUSH = 700;
let usual, hasty, phones;
const pushes = [];
before(async () => {
  phones = createServer((req, res) => (pushes.push({ to: req.url, ...req.headers }), res.writeHead(201).end())).listen(8793, '127.0.0.1');
  [usual, hasty] = await Promise.all([startServer(8791, { PUSH_MS: PUSH }), startServer(8792, { QUIET_MS: QUIET, IDLE_MS: IDLE })]);
});
after(() => phones.close());
after(() => [usual, hasty].forEach((s) => s?.stop()));

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const newCode = () => String(Math.floor(Math.random() * 1e9)).padStart(9, '0');

function call(code, who, { server = usual, origin = APP } = {}) {
  const ws = new WebSocket(`${server.url}/${code}`, { protocols: ['k1', who], headers: { origin } });
  const heard = [];
  let wake = () => {};
  const closed = new Promise((done) => {
    ws.onmessage = (e) => {
      if (e.data[0] === 'x') done(Number(e.data.slice(1)));
      else heard.push(e.data);
      wake();
    };
    ws.onclose = (e) => (done(e.code), wake());
  });
  return {
    ws,
    closed,
    say: (text) => ws.send(text),
    async next() {
      const limit = Date.now() + 5000;
      while (!heard.length) {
        if (ws.readyState > 1 || Date.now() > limit) throw new Error('nothing was said');
        await Promise.race([new Promise((r) => (wake = r)), pause(200)]);
      }
      return heard.shift();
    },
    heard,
  };
}
const opened = (c) => new Promise((done, fail) => ((c.ws.onopen = () => done(c)), (c.ws.onerror = fail)));
const host = (code, options, key = KEY) => opened(call(code, `host.${key}`, options));
async function together(options) {
  const code = newCode();
  const h = await host(code, options);
  const g = await opened(call(code, 'guest', options));
  assert.equal(await g.next(), 'h1');
  const line = (await h.next()).slice(1);
  return { code, h, g, line };
}

test('messages go across, to the right phone only', async () => {
  const { code, h, g, line } = await together();
  const other = call(code, 'guest');
  assert.equal(await other.next(), 'h1');
  const second = (await h.next()).slice(1);
  assert.notEqual(second, line);
  g.say('m{"a":":1"}');
  assert.equal(await h.next(), `m${line}:{"a":":1"}`);
  h.say(`m${second}:hello`);
  assert.equal(await other.next(), 'mhello');
  assert.deepEqual(g.heard, []);
  g.say(`c${second}`); // only the host may do that
  g.say('end');
  g.ws.close();
  assert.equal(await h.next(), `c${line}`);
  h.say(`c${second}`);
  assert.equal(await other.closed, 4010);
});

test('friends wait for a host who goes away and comes back', async () => {
  const { code, h, g, line } = await together();
  h.ws.close();
  assert.equal(await g.next(), 'h0');
  const late = call(code, 'guest');
  assert.equal(await late.next(), 'h0');
  const again = await host(code);
  assert.equal(await g.next(), 'h1');
  assert.equal(await late.next(), 'h1');
  assert.ok([await again.next(), await again.next()].includes(`o${line}`));
});

test('a second window of the host takes over', async () => {
  const { code, h, g } = await together();
  const second = await host(code);
  assert.equal(await h.closed, 4008);
  assert.equal(await g.next(), 'h1');
  await second.next();
  await pause(100);
  assert.deepEqual(g.heard, []); // not told that the host has gone
});

test('nobody else can be the host, and unknown codes are refused', async () => {
  const { code } = await together();
  assert.equal(await call(code, `host.${'b'.repeat(32)}`).closed, 4009);
  assert.equal(await call(newCode(), 'guest').closed, 4004);
});

test('the host ends the room for everyone, after the last words', async () => {
  const { code, h, g, line } = await together();
  h.say(`m${line}:bye`);
  h.say('end');
  assert.equal(await g.next(), 'mbye');
  assert.equal(await g.closed, 4004);
  assert.equal(await call(code, 'guest').closed, 4004);
});

test('only the app itself may connect', async () => {
  const refused = (c) => assert.rejects(opened(c));
  await refused(call(newCode(), `host.${KEY}`, { origin: 'https://example.com' }));
  await refused(call('123', `host.${KEY}`));
  await refused(call(newCode(), 'host.short'));
});

test('floods and huge messages end the line', async () => {
  const { code, h, g, line } = await together();
  g.say('m' + 'x'.repeat(5000));
  assert.equal(await g.closed, 4029);
  assert.equal(await h.next(), `c${line}`);
  const fast = call(code, 'guest');
  await fast.next();
  for (let i = 0; i < 80; i++) fast.say('m1');
  assert.equal(await fast.closed, 4029);
});

test('a room holds ten friends and no more', async () => {
  const code = newCode();
  await host(code);
  for (let i = 0; i < 10; i++) await call(code, 'guest').next();
  assert.equal(await call(code, 'guest').closed, 4013);
});

test('a phone that falls silent counts as gone; one that pings does not', async () => {
  const { h, g, line } = await together({ server: hasty });
  const beat = setInterval(() => h.say('ping'), 200);
  const heard = [];
  while (!heard.includes(`c${line}`)) heard.push(await h.next());
  assert.equal(await g.closed, 4000);
  assert.ok(heard.includes('pong'));
  await pause(QUIET * 2);
  assert.equal(h.ws.readyState, 1);
  clearInterval(beat);
});

test('an unused room ends by itself, and the host can open it again', async () => {
  const code = newCode();
  const h = await host(code, { server: hasty });
  const beat = setInterval(() => h.ws.readyState === 1 && h.say('ping'), 200);
  assert.equal(await h.closed, 4004);
  clearInterval(beat);
  assert.equal(await call(code, 'guest', { server: hasty }).closed, 4004);
  await host(code, { server: hasty }, 'c'.repeat(32));
});

const phone = (name) => `http://127.0.0.1:8793/${name}`;
const called = (name) => pushes.filter((p) => p.to === `/${name}`).length;

test('someone who drops out is called back once, properly signed', async () => {
  const { h, g } = await together();
  g.say(`n${phone('anna')}`);
  h.say(`n${phone('bek')}`);
  g.ws.close();
  await pause(PUSH / 2);
  assert.equal(called('anna'), 0); // a quick look elsewhere is fine
  await pause(PUSH * 3);
  assert.equal(called('anna'), 1);
  assert.equal(called('bek'), 0);

  const { authorization, ttl } = pushes.find((p) => p.to === '/anna');
  const [, head, claims, signature, k] = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(authorization);
  const known = await (await fetch(usual.url.replace('ws', 'http') + '/push-key', { headers: { origin: APP } })).text();
  assert.equal(k, known);
  const { aud, exp } = JSON.parse(Buffer.from(claims, 'base64url'));
  assert.equal(aud, 'http://127.0.0.1:8793');
  assert.ok(exp * 1000 > Date.now() && ttl > 0);
  const key = await crypto.subtle.importKey('raw', Buffer.from(k, 'base64url'), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const signed = Buffer.from(`${head}.${claims}`);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, Buffer.from(signature, 'base64url'), signed));
});

test('nobody is called who came back, left on purpose, was sent away, or whose game is over', async () => {
  const { code, h, g } = await together();
  g.say(`n${phone('back')}`);
  g.ws.close();
  const again = await opened(call(code, 'guest'));
  again.say(`n${phone('back')}`);
  const [left, removed] = [await opened(call(code, 'guest')), await opened(call(code, 'guest'))];
  left.say(`n${phone('left')}`);
  left.say('n');
  left.ws.close();
  removed.say(`n${phone('removed')}`);
  await removed.next();
  await pause(100);
  h.say(`c${h.heard.filter((t) => t[0] === 'o').at(-1).slice(1)}`);
  const ended = await together();
  ended.g.say(`n${phone('ended')}`);
  ended.g.ws.close();
  await pause(100);
  ended.h.say('end');
  await pause(PUSH * 3);
  for (const name of ['back', 'left', 'removed', 'ended']) assert.equal(called(name), 0, name);
});

test('a host is called when someone waits, not when everybody has left', async () => {
  const { code, h, g } = await together();
  h.say(`n${phone('host')}`);
  await pause(50);
  g.ws.close();
  h.ws.close();
  await pause(PUSH * 2);
  assert.equal(called('host'), 0);
  await call(code, 'guest').next();
  await pause(300);
  assert.equal(called('host'), 1);
});

test('only real notification services are used', async () => {
  const { isPushService } = await import('./push.js');
  for (const ok of ['https://fcm.googleapis.com/fcm/send/x', 'https://web.push.apple.com/x', 'https://updates.push.services.mozilla.com/x'])
    assert.ok(isPushService(ok, {}), ok);
  for (const bad of ['', 'x', phone('x'), 'http://web.push.apple.com/', 'https://example.com/', 'https://fcm.googleapis.com.example.com/', 'https://web.push.apple.com:81/'])
    assert.ok(!isPushService(bad, {}), bad);
});
