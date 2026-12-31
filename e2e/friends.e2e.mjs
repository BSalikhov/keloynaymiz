import assert from 'node:assert/strict';

import { recolored, SPECKS } from './recolored.mjs';

const RANKS = ['6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const card = (name) => 'shdc'.indexOf(name[0]) * 9 + RANKS.indexOf(name.slice(1));
const cards = (names) => names.split(' ').filter(Boolean).map(card);

async function until(read, expected, tries = 300) {
  let last;
  for (let i = 0; i < tries; i++) {
    last = await read();
    if (typeof expected === 'function' ? expected(last) : last === expected) return last;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail(`still ${JSON.stringify(last)}, wanted ${expected}`);
}
const hand = (page) => page.locator('[data-testid^=card-]').evaluateAll((els) => els.map((e) => e.dataset.testid.slice(5)).sort());
const people = (page) => page.locator('[data-testid^=person-]').allInnerTexts();

async function door(page, name) {
  await page.getByTestId('friends').click();
  await page.getByTestId('my-name').fill(name);
}

/** What two people do with their cameras, done with text. The host is on the page with the code. */
async function pair(host, friend) {
  await host.getByTestId('use-text').click();
  const offer = await host.getByTestId('this-code').inputValue();
  await friend.getByTestId('use-text').click();
  await friend.getByTestId('other-code').fill(offer);
  await friend.getByTestId('use-code').click();
  await friend.getByTestId('qr').waitFor({ timeout: 20000 });
  await friend.getByTestId('use-text').click();
  const answer = await friend.getByTestId('this-code').inputValue();
  await host.getByTestId('other-code').fill(answer);
  await host.getByTestId('use-code').click();
}

/** Plays whatever can be played, once. */
const nudge = (page) =>
  page.evaluate(() => {
    const ok = (e) => e && !e.disabled && e.getAttribute('aria-disabled') !== 'true';
    const get = (id) => document.querySelector(`[data-testid=${id}]`);
    if (get('pass-on')) return get('pass-on').click();
    const mine = [...document.querySelectorAll('[data-testid^=card-]')].filter(ok);
    window.turns = (window.turns ?? 0) + 1;
    const choice = ok(get('take')) ? mine[window.turns % (mine.length + 1)] : mine[0];
    (choice ?? [get('take'), get('done')].find(ok))?.click();
  });

export default {
  'the code to scan stays black on white on an Android phone that darkens pages by itself': async ({ open }) => {
    const page = await open('/game/durak', { colorScheme: 'dark' });
    await door(page, 'Bek');
    await page.getByTestId('create-game').click();
    await page.getByTestId('add-friend').click();
    const code = page.getByTestId('qr');
    await code.waitFor({ timeout: 20000 });
    await page.waitForTimeout(500); // the page has slid in
    assert.ok((await recolored(page, code)) < SPECKS);
  },

  'three phones play together; one drops out and comes back': async ({ open, url }) => {
    const host = await open('/game/durak');
    const anna = await open('/game/durak', { locale: 'ru-RU' });
    const ali = await open('/game/durak', { locale: 'uz-UZ' });
    await door(host, 'Bek');
    assert.ok(await host.getByTestId('create-game').isEnabled());
    await host.getByTestId('create-game').click();
    assert.ok(await host.getByTestId('start').isDisabled());
    for (const [page, name] of [[anna, 'Anna'], [ali, 'Ali']]) {
      await door(page, name);
      await page.getByTestId('join-game').click();
      await host.getByTestId('add-friend').click();
      await host.getByTestId('qr').waitFor({ timeout: 20000 });
      await pair(host, page);
      await page.getByTestId('wait-start').waitFor({ timeout: 20000 });
    }
    for (const page of [host, anna, ali]) await until(async () => (await people(page)).join(), 'Bek,Anna,Ali');

    await host.getByTestId('start').click();
    for (const page of [host, anna, ali]) await until(async () => (await hand(page)).length, (n) => n >= 5);
    const all = [...(await hand(host)), ...(await hand(anna)), ...(await hand(ali))];
    assert.equal(new Set(all).size, all.length, 'two people hold the same card');
    // Each sees the others by name, clockwise from themselves.
    assert.match(await host.getByTestId('seat-1').innerText(), /Anna/);
    assert.match(await anna.getByTestId('seat-0').innerText(), /Bek/);
    assert.ok((await anna.getByTestId('seat-2').boundingBox()).x < (await anna.getByTestId('seat-0').boundingBox()).x);

    const kept = () => host.evaluate(() => localStorage.getItem('zerikma:friends'));
    const first = await kept();
    for (let i = 0; i < 60; i++) {
      for (const page of [host, anna, ali]) await nudge(page);
      await host.waitForTimeout(60);
    }
    assert.notEqual(await kept(), first);

    // Anna's phone goes away.
    const { context } = { context: anna.context() };
    await anna.close();
    await host.getByTestId('waiting').waitFor({ timeout: 15000 });
    assert.equal(await host.getByTestId('waiting').innerText(), 'Waiting for Anna');
    await ali.getByTestId('waiting').waitFor({ timeout: 5000 });
    const saved = await host.evaluate(() => JSON.parse(localStorage.getItem('zerikma:friends')).data.state);
    const back = await context.newPage();
    await back.goto(`${url}/friends`);
    await until(() => back.getByTestId('my-name').inputValue(), 'Anna'); // remembered
    await back.getByTestId('join-game').click();
    await host.getByTestId('connect-again').click();
    await host.getByTestId('qr').waitFor({ timeout: 20000 });
    await pair(host, back);
    await until(async () => (await hand(back)).length, saved.hands[1].length);
    assert.deepEqual((await hand(back)).map(card).sort(), [...saved.hands[1]].sort());
    await until(() => ali.getByTestId('waiting').count(), 0);
    await until(() => host.getByTestId('waiting').count(), 0);

    await host.getByTestId('new-game').click();
    await host.getByTestId('confirm-new').click();
    // Everyone is back at the list, still connected.
    for (const page of [ali, back]) await page.getByTestId('wait-start').waitFor();
    for (const page of [host, ali, back]) assert.deepEqual(await people(page), ['Bek', 'Anna', 'Ali']);
    assert.equal(await host.evaluate(() => localStorage.getItem('zerikma:friends')), null);
    assert.equal(await host.evaluate(() => localStorage.getItem('zerikma:stats:durak')), null);
  },

  'a saved game goes on, ends for both, and another starts without scanning': async ({ open }) => {
    const hands = ['h6 cA', 'h9 dK'].map(cards);
    const used = new Set(hands.flat());
    const state = {
      hands, deck: [], trumpCard: card('s6'), table: [], attacker: 0, defender: 1, turn: 0, taking: false, passed: [false, false],
      firstRound: false, limit: 2, discard: Array.from({ length: 36 }, (_, c) => c).filter((c) => !used.has(c)), known: [[], []], last: null,
    };
    const players = [{ id: 'h', name: 'Bek', kind: 'host' }, { id: 'a', name: 'Anna', kind: 'friend' }];
    const host = await open('/game/durak', {}, {
      me: { v: 1, data: { id: 'h', name: 'Bek' } },
      'friends:durak': { v: 1, data: { state, level: 'easy', players } },
    });
    const anna = await open('/game/durak', { viewport: { width: 320, height: 568 } }, { me: { v: 1, data: { id: 'a', name: 'Anna' } } });
    await host.getByTestId('friends').click();
    await host.getByTestId('continue-friends').click();
    await host.getByTestId('waiting').waitFor();
    await host.getByTestId('connect-again').click();
    await anna.getByTestId('friends').click();
    await anna.getByTestId('join-game').click();
    await host.getByTestId('qr').waitFor({ timeout: 20000 });
    await pair(host, anna);
    await until(async () => (await hand(anna)).join(), 'dK,h9');
    await until(() => host.getByTestId('waiting').count(), 0);
    assert.equal(await anna.getByTestId('card-h9').isVisible(), true);

    await host.getByTestId('card-h6').click();
    await anna.getByTestId('table-h6').waitFor();
    await anna.getByTestId('card-h9').click();
    await host.getByTestId('table-h9').waitFor();
    await until(() => anna.getByTestId('status').innerText(), 'Waiting for Bek');
    await until(() => host.getByTestId('status').innerText(), 'Nothing more to add. Tap Beaten');
    await host.getByTestId('done').click();
    // Bek has the ace left and Anna the king; she attacks and he must take.
    await until(async () => { await nudge(anna); return host.getByTestId('table-dK').count(); }, 1);
    await host.getByTestId('take').click();
    assert.equal(await host.getByTestId('result').innerText(), 'You are the durak!');
    await anna.getByTestId('result').waitFor();
    assert.equal(await anna.getByTestId('result').innerText(), 'You won!');
    assert.equal(await anna.getByTestId('loser').innerText(), 'Bek');
    // Anna wants another; Bek sees it, also with the results put away, and says yes.
    await host.getByTestId('close-dialog').click({ position: { x: 5, y: 5 } });
    await until(() => host.getByTestId('result').count(), 0);
    await anna.getByTestId('play-again').click();
    await until(() => anna.getByTestId('again-status').innerText(), 'Waiting for Bek');
    assert.equal(await anna.getByTestId('start-now').count(), 0); // only the host can go ahead alone
    await until(() => host.getByTestId('status').innerText(), 'Ready to play again: Anna');
    await host.getByTestId('play-again').click();
    await until(async () => (await hand(anna)).length, (n) => n >= 5);
    await until(() => anna.getByTestId('result').count(), 0);

    // Anna leaves; the computer plays for her.
    await anna.getByTestId('new-game').click();
    await anna.getByTestId('confirm-new').click();
    await host.getByTestId('take-over-1').click();
    await until(() => host.getByTestId('waiting').count(), 0);
    assert.match(await host.getByTestId('seat-1').innerText(), /Anna 🤖/);
  },

  'playing alone still works beside the friends button, and a name is needed': async ({ open }) => {
    const page = await open('/game/durak');
    await page.getByTestId('friends').click();
    await page.getByTestId('my-name').waitFor();
    assert.ok(await page.getByTestId('create-game').isDisabled());
    await page.getByTestId('my-name').fill('Bek');
    await page.getByTestId('create-game').click();
    await page.getByTestId('players-6').click();
    await page.getByTestId('attackers-all').click();
    await page.getByTestId('level-medium').waitFor(); // for the five computers
    await page.getByTestId('players-3').click();
    await page.getByTestId('players-2').click();
    assert.deepEqual(await people(page), ['Bek']);
    assert.equal(await page.getByTestId('attackers-all').count(), 0); // two or three play the same either way
    await page.getByTestId('passing-off').click();
    await page.getByTestId('start').click();
    await until(async () => (await hand(page)).length, (n) => n >= 5);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('zerikma:friends')).data.state.passing), false);
    // Looking elsewhere does not end it.
    await page.getByTestId('go-back').click();
    await page.getByTestId('tile-durak').click();
    await page.getByTestId('seat-1').waitFor();
  },
};
