import assert from 'node:assert/strict';

async function until(read, expected, ms = 15_000) {
  let last;
  for (const end = Date.now() + ms; Date.now() < end; ) {
    last = await read().catch((e) => e.message);
    if (typeof expected === 'function' ? expected(last) : last === expected) return last;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail(`still ${JSON.stringify(last)}, wanted ${expected}`);
}
const text = (page, id) => () => page.getByTestId(id).innerText();
const gone = (page, id) => until(() => page.getByTestId(id).count(), 0);
const people = (page) => page.locator('[data-testid^=person-]').allInnerTexts().then((names) => names.join());
const checked = (page, id) => page.getByTestId(id).getAttribute('aria-checked');
const me = (id, name) => ({ me: { v: 1, data: { id, name } } });

/** What two people do with their cameras, done with text. */
async function pair(host, friend) {
  await host.getByTestId('add-friend').click();
  await host.getByTestId('qr').waitFor({ timeout: 20000 });
  await host.getByTestId('use-text').click();
  await friend.getByTestId('use-text').click();
  await friend.getByTestId('other-code').fill(await host.getByTestId('this-code').inputValue());
  await friend.getByTestId('use-code').click();
  await friend.getByTestId('qr').waitFor({ timeout: 20000 });
  await friend.getByTestId('use-text').click();
  await host.getByTestId('other-code').fill(await friend.getByTestId('this-code').inputValue());
  await host.getByTestId('use-code').click();
  await friend.getByTestId('wait-start').waitFor({ timeout: 20000 });
}

/** A host and friends who came by a link, over the internet. */
async function online(open, names, options = {}) {
  const host = await open('/', options, me('h', 'Bek'));
  await host.getByTestId('open-friends').click();
  await host.getByTestId('where-internet').click();
  await host.getByTestId('create-game').click();
  const code = (await host.getByTestId('room-code').innerText()).replaceAll(' ', '');
  const friends = [];
  for (const name of names) {
    const page = await open(`/?game=checkers&room=${code}`, options, me(name, name));
    await page.getByTestId('wait-start').waitFor();
    friends.push(page);
  }
  return { host, friends, code };
}

export default {
  'nearby: one scan is enough for chess, Durak and checkers': async ({ open }) => {
    const host = await open('/', {}, me('h', 'Bek'));
    const anna = await open('/', { viewport: { width: 320, height: 568 } }, me('a', 'Anna'));
    await host.getByTestId('open-friends').click();
    await host.getByTestId('create-game').click();
    await anna.getByTestId('open-friends').click();
    await anna.getByTestId('join-game').click();
    await pair(host, anna);
    await until(() => people(host), 'Bek,Anna');
    assert.ok(await host.getByTestId('start').isDisabled()); // nothing is picked yet

    await host.getByTestId('pick-chess').click();
    await host.getByTestId('start').click();
    for (const page of [host, anna]) await page.getByTestId('board').waitFor();
    await host.getByTestId('new-game').click();
    await host.getByTestId('confirm-new').click();
    await anna.getByTestId('wait-start').waitFor();

    await host.getByTestId('pick-durak').click();
    await host.getByTestId('start').click();
    for (const page of [host, anna]) await page.getByTestId('hand').waitFor();
    // Looking elsewhere in the app ends nothing, and the game is still behind its picture and the button.
    await host.getByTestId('go-back').click();
    await host.getByTestId('tile-durak').click();
    await host.getByTestId('seat-1').waitFor();
    await host.getByTestId('go-back').click();
    assert.equal(await text(host, 'open-friends')(), 'Back to my friends');
    await host.getByTestId('open-friends').click();
    await host.getByTestId('new-game').click();
    await host.getByTestId('confirm-new').click();

    // Anna looks around meanwhile; the next game comes to her.
    await anna.getByTestId('wait-start').waitFor();
    await anna.getByTestId('go-back').click();
    await anna.getByTestId('tile-2048').click();
    await anna.getByTestId('open-help').click();
    await host.getByTestId('pick-checkers').click();
    await host.getByTestId('start').click();
    await anna.getByTestId('cell-c3').waitFor();
    assert.equal(await anna.getByTestId('waiting').count(), 0);

    await anna.getByTestId('new-game').filter({ hasText: 'Leave' }).click(); // 2048 lies below
    await anna.getByTestId('confirm-new').click();
    await anna.getByTestId('board').waitFor(); // and she is back there
    await host.getByTestId('waiting').waitFor();
    await host.getByTestId('end-paused').click();
    await until(() => people(host), 'Bek'); // she has left
  },

  'three are connected and two play: the host picks who, the third waits and plays next': async ({ open, url }) => {
    const { host, friends, code } = await online(open, ['Anna', 'Ali']);
    const [anna, ali] = friends;
    await until(() => people(host), 'Bek,Anna,Ali');
    await host.getByTestId('pick-chess').click();
    assert.deepEqual(await Promise.all([0, 1, 2].map((i) => checked(host, `plays-${i}`))), ['true', 'true', 'false']);
    await host.getByTestId('plays-2').click();
    assert.deepEqual(await Promise.all([0, 1, 2].map((i) => checked(host, `plays-${i}`))), ['true', 'false', 'true']);
    await host.getByTestId('start').click();
    await ali.getByTestId('board').waitFor();
    await until(text(anna, 'now-playing'), 'Playing now: Bek, Ali');
    assert.equal(await anna.getByTestId('board').count(), 0);

    // Whoever waits may close the app without holding anyone up, and comes back to waiting.
    const context = anna.context();
    await anna.close();
    await host.getByTestId('cell-e2').click();
    await host.getByTestId('cell-e4').click();
    await until(text(ali, 'status'), 'Your move');
    assert.equal(await host.getByTestId('waiting').count(), 0);
    const back = await context.newPage();
    await back.goto(`${url}/?room=${code}`);
    await back.getByTestId('now-playing').waitFor();

    await host.getByTestId('new-game').click();
    await host.getByTestId('confirm-new').click();
    await until(() => people(ali), 'Bek,Anna,Ali');

    // Now without the host.
    await host.getByTestId('pick-checkers').click();
    await host.getByTestId('plays-0').click();
    await until(() => checked(host, 'plays-0'), 'false');
    await host.getByTestId('plays-2').click();
    await until(() => checked(host, 'plays-2'), 'true');
    await host.getByTestId('start').click();
    for (const page of [back, ali]) await page.getByTestId('board').waitFor();
    assert.equal(await text(host, 'now-playing')(), 'Playing now: Anna, Ali');
    await ali.getByTestId('new-game').click();
    await ali.getByTestId('confirm-new').click();
    await until(text(host, 'waiting'), 'Waiting for Ali');
    await host.getByTestId('take-over-1').click();
    await gone(back, 'waiting');
    await host.getByTestId('end-game').click();
    await host.getByTestId('end-game-yes').click();
    await until(() => people(back), 'Bek,Anna');
  },

  'after a game the host chooses "Another game", and in the end disconnects all': async ({ open }) => {
    const { host, friends: [anna] } = await online(open, ['Anna'], { viewport: { width: 320, height: 568 } });
    await host.getByTestId('pick-chess').click();
    await host.getByTestId('side-b').click();
    await host.getByTestId('start').click();
    for (const [page, other, from, to] of [[anna, host, 'f2', 'f3'], [host, anna, 'e7', 'e5'], [anna, host, 'g2', 'g4'], [host, anna, 'd8', 'h4']]) {
      await until(text(page, 'status'), 'Your move');
      await page.getByTestId(`cell-${from}`).click();
      await page.getByTestId(`cell-${to}`).click();
      await until(() => other.getByTestId('board').getAttribute('aria-label'), (b) => b.includes(to));
    }
    for (const page of [host, anna]) await page.getByTestId('result').waitFor();
    assert.equal(await text(host, 'new-game')(), 'Another game');
    await host.getByTestId('new-game').click();
    await anna.getByTestId('wait-start').waitFor();
    await until(() => people(host), 'Bek,Anna');
    await host.getByTestId('close-group').click();
    await host.getByTestId('close-group-no').click();
    await host.getByTestId('close-group').click();
    await host.getByTestId('close-group-yes').click();
    await host.getByTestId('tile-chess').waitFor();
    await anna.getByTestId('party-over').waitFor();
    await anna.getByTestId('close-friends').click();
    await until(text(anna, 'open-friends'), 'Play with friends');
  },

  'a phone with the previous version is told apart': async ({ open }) => {
    const old = await open('/settings');
    const come = (code) => old.evaluate((room) => new Promise((done) => {
      const line = new WebSocket(`ws://127.0.0.1:8787/${room}`, ['k1', 'guest']);
      line.onmessage = ({ data }) => {
        if (data === 'h1') line.send(`m${JSON.stringify({ t: 'hello', id: 'o', name: 'Vali', plays: 'durak' })}`);
        if (data[0] === 'm') done(data);
      };
    }), code);
    const { host, code } = await online(open, []);
    assert.equal(await come(code), 'm{"t":"other"}');
    await until(text(host, 'outdated'), (s) => s.startsWith('Vali has an old version'));

    // The host has the new version already, and goes on with a game from before; the friend comes back with the old one.
    const start = { pieces: [{ id: 0, side: 'w', king: false, cell: 42 }, { id: 1, side: 'b', king: false, cell: 1 }], turn: 'w', quiet: 0, seen: [] };
    const players = [{ id: 'h', name: 'Bek', kind: 'host' }, { id: 'o', name: 'Vali', kind: 'friend' }];
    const place = { code: String(Math.floor(Math.random() * 1e9)).padStart(9, '0'), key: '0123456789abcdef0123456789abcdef' };
    const later = await open('/', {}, { ...me('h', 'Bek'), 'friends:checkers': { v: 1, data: { state: { board: start, white: 0 }, level: 'easy', players, online: place } }, 'online:checkers': { v: 1, data: place } });
    await later.getByTestId('open-friends').click();
    await later.getByTestId('continue-friends').click();
    await later.getByTestId('room-code').waitFor();
    assert.equal(await come(place.code), 'm{"t":"other"}');
    await until(text(later, 'outdated'), (s) => s.startsWith('Vali has an old version'));
  },
};
