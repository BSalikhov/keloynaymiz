import assert from 'node:assert/strict';
import { createServer } from 'node:http';

async function until(read, expected, tries = 300) {
  let last;
  for (let i = 0; i < tries; i++) {
    last = await read();
    if (typeof expected === 'function' ? expected(last) : last === expected) return last;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail(`still ${JSON.stringify(last)}, wanted ${expected}`);
}
const hand = (page) => page.locator('[data-testid^=card-]').evaluateAll((els) => els.map((e) => e.dataset.testid.slice(5)).sort().join());
const people = (page) => page.locator('[data-testid^=person-]').allInnerTexts().then((names) => names.join());
const board = (page) => page.getByTestId('board').getAttribute('aria-label');
const gone = (page, id) => until(() => page.getByTestId(id).count(), 0);

async function door(page, name) {
  await page.getByTestId('friends').click();
  await page.getByTestId('where-internet').click();
  await page.getByTestId('my-name').fill(name);
}
async function create(page, name) {
  await door(page, name);
  await page.getByTestId('create-game').click();
  return (await page.getByTestId('room-code').innerText()).replaceAll(' ', '');
}
async function typeCode(page, name, code) {
  await door(page, name);
  await page.getByTestId('join-game').click();
  await page.getByTestId('room-code').fill(code);
  await page.getByTestId('use-room-code').click();
}

export default {
  'someone who closes the app in a game is called back, in their language, and returns with a tap': async ({ open, url }) => {
    const calls = [];
    const phones = createServer((req, res) => (calls.push(req.url), res.writeHead(201).end())).listen(0, '127.0.0.1');
    await new Promise((r) => phones.once('listening', r));
    const at = `http://127.0.0.1:${phones.address().port}/anna`;
    try {
      const host = await open('/game/checkers');
      const code = await create(host, 'Bek');
      const anna = await open('/', { locale: 'ru-RU', notifies: true });
      const context = anna.context();
      await anna.evaluate(() => navigator.serviceWorker.ready.then(() => true));
      // The real services cannot be reached from a test; Chromium asks nobody for permission without a window.
      await context.addInitScript((endpoint) => {
        let permission = localStorage.getItem('asked') ? 'granted' : 'default';
        Object.defineProperty(Notification, 'permission', { get: () => permission });
        Notification.requestPermission = async () => (localStorage.setItem('asked', '1'), (permission = 'granted'));
        PushManager.prototype.getSubscription = async () => null;
        PushManager.prototype.subscribe = async ({ applicationServerKey: key }) => {
          if (key.length !== 65) throw new Error('bad key');
          window.subscribed = true;
          return { endpoint };
        };
      }, at);
      await context.grantPermissions(['notifications'], { origin: url });
      await anna.goto(`${url}/?game=checkers&room=${code}`);
      await anna.getByTestId('my-name').fill('Anna');
      await anna.getByTestId('accept-invite').click();
      await anna.getByTestId('call-back').click();
      await gone(anna, 'call-back');
      await anna.waitForFunction(() => window.subscribed);
      await host.getByTestId('person-1').waitFor();
      await host.getByTestId('start').click();
      await anna.getByTestId('board').waitFor();
      await anna.close();
      await until(() => calls.join(), '/anna');

      // What the phone does with it.
      const other = await context.newPage();
      await other.goto(`${url}/settings`);
      const cdp = await context.newCDPSession(other);
      const registration = new Promise((r) => cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => e.registrations[0] && r(e.registrations[0])));
      await cdp.send('ServiceWorker.enable');
      const { registrationId } = await registration;
      await cdp.send('ServiceWorker.deliverPushMessage', { origin: `${url}/`, registrationId, data: '' });
      const notes = () => other.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => [n.title, n.body, n.data.url]));
      const [note] = await until(notes, (n) => n.length === 1);
      assert.deepEqual(note, ['Шашки', 'Друзья ждут вас. Вернитесь в игру!', `${url}/?game=checkers&room=${code}`]);
      // The first try to reach the server for this fails; the notification goes all the same.
      let refused = 0;
      await other.route('**/push-key', (route) => (refused++, route.abort()));
      await other.goto(note[2]);
      await other.getByTestId('board').waitFor();
      await gone(host, 'waiting');
      await until(notes, (n) => n.length === 0);
      await until(() => refused, (n) => n > 0);
      // When the line is back, it is tried again, so that she can be called once more.
      await other.unroute('**/push-key');
      await context.setOffline(true);
      await other.getByTestId('line-state').waitFor();
      await context.setOffline(false);
      await gone(other, 'line-state');
      await other.waitForFunction(() => window.subscribed);
      calls.length = 0;
      await other.close();
      await until(() => calls.join(), '/anna');
    } finally {
      phones.close();
    }
  },

  'Durak over the internet: by link and by code; everyone comes back by themselves': async ({ open, url }) => {
    const host = await open('/game/durak');
    await host.evaluate(() => { navigator.share = async ({ text }) => void (window.shared = text); });
    const code = await create(host, 'Bek');
    assert.match(code, /^\d{9}$/);
    await host.getByTestId('send-link').click();
    const link = (await host.evaluate(() => window.shared)).match(/http\S+/)[0];
    assert.equal(link, `${url}/?game=durak&room=${code}`);

    const anna = await open(link.slice(url.length), { locale: 'ru-RU' });
    await anna.getByTestId('my-name').fill('Anna');
    await anna.getByTestId('accept-invite').click();
    await anna.getByTestId('wait-start').waitFor();
    const ali = await open('/game/durak', { locale: 'uz-UZ' });
    await typeCode(ali, 'Ali', `${code.slice(0, 3)} ${code.slice(3)}`);
    await ali.getByTestId('wait-start').waitFor();
    for (const page of [host, anna, ali]) await until(() => people(page), 'Bek,Anna,Ali');
    await host.getByTestId('start').click();
    for (const page of [host, anna, ali]) await until(() => hand(page), (h) => h.split(',').length >= 5);
    const hands = [await hand(host), await hand(anna), await hand(ali)];

    // The phone closes Anna's page; opening the link again is enough.
    const context = anna.context();
    await anna.close();
    await until(() => host.getByTestId('waiting').innerText().catch(() => ''), 'Waiting for Anna');
    const back = await context.newPage();
    await back.goto(link);
    await until(() => hand(back), hands[1]);
    await gone(host, 'waiting');

    // The host's page is loaded anew, as after a visit to Telegram; the friends wait and go on.
    await host.reload();
    await until(() => hand(host), hands[0]);
    await gone(host, 'waiting');
    for (const page of [back, ali]) await gone(page, 'line-state');
    assert.equal(await hand(ali), hands[2]);

    // No internet for a while.
    await ali.context().setOffline(true);
    assert.match(await ali.getByTestId('line-state').innerText(), /^Internet yo‘q/);
    await until(() => host.getByTestId('waiting').innerText().catch(() => ''), 'Waiting for Ali');
    await ali.context().setOffline(false);
    await gone(ali, 'line-state');
    await gone(host, 'waiting');
    assert.equal(await hand(ali), hands[2]);

    await host.getByTestId('new-game').click();
    await host.getByTestId('confirm-new').click();
    for (const page of [back, ali]) await page.getByTestId('party-over').waitFor();
    assert.equal(await host.evaluate(() => localStorage.getItem('zerikma:online:durak')), null);
    await until(() => ali.evaluate(() => localStorage.getItem('zerikma:online:durak')), null);
    await ali.getByTestId('close-friends').click();
    await until(async () => new URL(ali.url()).search, '');
    await ali.getByTestId('start').waitFor();
  },

  'checkers over the internet: the lobby outlives the host’s app, and seats are kept': async ({ open, url }) => {
    const host = await open('/game/checkers');
    const code = await create(host, 'Bek');
    const anna = await open('/game/checkers');
    await typeCode(anna, 'Anna', code);
    await until(() => people(host), 'Bek,Anna');
    assert.equal(await host.getByTestId('room-code').count(), 0); // two is all

    // The host's app is closed and opened from the home screen, without the code in its address.
    const context = host.context();
    await host.close();
    await anna.getByTestId('line-state').waitFor();
    assert.equal(await anna.getByTestId('line-state').innerText(), 'Waiting for the host to come back…');
    const again = await context.newPage();
    await again.goto(`${url}/game/checkers`);
    await again.getByTestId('friends').click();
    await again.getByTestId('continue-friends').click();
    await until(() => people(again), 'Bek,Anna');
    await anna.getByTestId('wait-start').waitFor();

    // Anna looks elsewhere in the lobby; the game starts without losing her.
    const friend = anna.context();
    await anna.close();
    await again.getByTestId('away-1').waitFor();
    await again.getByTestId('side-w').click();
    await again.getByTestId('start').click();
    await again.getByTestId('waiting').waitFor();
    await again.getByTestId('room-code').waitFor();
    const back = await friend.newPage();
    await back.goto(`${url}/game/checkers`);
    await back.getByTestId('friends').click();
    await back.getByTestId('continue-friends').click();
    await back.getByTestId('board').waitFor();
    await gone(again, 'waiting');
    await again.getByTestId('cell-c3').click();
    await again.getByTestId('cell-d4').click();
    await until(() => back.getByTestId('status').innerText(), 'Your move');
    assert.equal(await board(back), await board(again));

    const third = await open(`/?game=checkers&room=${code}`, {}, { me: { v: 1, data: { id: 'c', name: 'Ali' } } });
    await third.getByTestId('party-over').waitFor();
    assert.match(await third.getByTestId('party-over').innerText(), /full/);

    // The same game in a second window of the host takes over.
    const second = await context.newPage();
    await second.goto(`${url}/?game=checkers&room=${code}`);
    await second.getByTestId('board').waitFor();
    await again.getByTestId('party-over').waitFor();
    assert.match(await again.getByTestId('party-over').innerText(), /another window/);
    await gone(second, 'waiting');
    assert.equal(await board(second), await board(back));

    await back.getByTestId('new-game').click();
    await back.getByTestId('confirm-new').click();
    await second.getByTestId('take-over-1').click();
    await gone(second, 'waiting');
  },

  'a wrong code, the wrong game, and no internet are explained': async ({ open }) => {
    const page = await open('/game/durak');
    await typeCode(page, 'Bek', '000000001');
    await until(() => page.getByTestId('party-over').innerText().catch(() => ''), (s) => s.startsWith('There is no game with this code'));
    await page.getByTestId('close-friends').click();

    const host = await open('/game/checkers');
    const code = await create(host, 'Anna');
    await typeCode(page, 'Bek', code);
    await until(() => page.getByTestId('party-over').innerText().catch(() => ''), (s) => s.startsWith('The host is playing a different game'));
    await page.getByTestId('close-friends').click();

    await page.context().setOffline(true);
    await door(page, 'Bek');
    await page.getByTestId('create-game').click();
    assert.match(await page.getByTestId('line-state').innerText(), /^There is no internet/);
    await page.context().setOffline(false);
    await page.getByTestId('room-code').waitFor();
    // Playing nearby is still there, and the choice is remembered.
    await page.getByTestId('close-friends').click();
    await page.getByTestId('friends').click();
    await page.getByTestId('create-game').waitFor();
    assert.equal(await page.getByTestId('where-internet').getAttribute('aria-checked'), 'true');
    await page.getByTestId('where-nearby').click();
    await page.getByTestId('create-game').click();
    await page.getByTestId('add-friend').waitFor();
  },

  'Durak over the internet: everyone asks for another game, and it starts': async ({ open }) => {
    const c = (name) => 'shdc'.indexOf(name[0]) * 9 + ['6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'].indexOf(name.slice(1));
    const hands = [['h9'], ['h6'], []].map((h) => h.map(c));
    const used = new Set(hands.flat());
    const state = {
      hands, deck: [], trumpCard: c('s6'), table: [], attacker: 0, defender: 1, turn: 0, open: false, passing: true, neighbours: true, taking: false, passed: [false, false, false],
      firstRound: false, limit: 1, discard: Array.from({ length: 36 }, (_, i) => i).filter((x) => !used.has(x)), known: [[], [], []], last: null,
    };
    const players = [['h', 'Bek', 'host'], ['a', 'Anna', 'friend'], ['b', 'Ali', 'friend']].map(([id, name, kind]) => ({ id, name, kind }));
    const code = String(Math.floor(Math.random() * 1e9)).padStart(9, '0');
    const small = { viewport: { width: 320, height: 568 } };
    const host = await open('/game/durak', small, {
      me: { v: 1, data: { id: 'h', name: 'Bek' } },
      'friends:durak': { v: 1, data: { state, level: 'easy', players, online: { code, key: '0123456789abcdef0123456789abcdef' } } },
    });
    await host.getByTestId('friends').click();
    await host.getByTestId('continue-friends').click();
    await host.getByTestId('room-code').waitFor();
    const friends = [];
    for (const [id, name] of [['a', 'Anna'], ['b', 'Ali']]) {
      const page = await open(`/?game=durak&room=${code}`, small, { me: { v: 1, data: { id, name } } });
      await page.getByTestId('hand').waitFor();
      friends.push(page);
    }
    const [anna, ali] = friends;
    await gone(host, 'waiting');
    await host.getByTestId('card-h9').click();
    await anna.getByTestId('take').click();
    for (const page of [host, anna, ali]) await page.getByTestId('result').waitFor();
    await ali.getByTestId('play-again').click();
    await until(() => host.getByTestId('again-status').innerText(), 'Ready to play again: Ali');
    await host.getByTestId('play-again').click();
    await until(() => host.getByTestId('again-status').innerText(), 'Waiting for Anna');
    await anna.getByTestId('play-again').click();
    for (const page of [host, anna, ali]) {
      await gone(page, 'result');
      await until(() => page.locator('[data-testid^=card-]').count(), (n) => n >= 5);
    }
  },
};
