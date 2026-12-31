import assert from 'node:assert/strict';

const RANKS = ['6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const card = (name) => 'shdc'.indexOf(name[0]) * 9 + RANKS.indexOf(name.slice(1));
const cards = (names) => names.split(' ').filter(Boolean).map(card);

/** A saved game: seat 0 is the person and attacks seat 1. Spades are trumps when there is no deck. */
function saved(hands, { deck = '', table = [], ...more } = {}) {
  const all = hands.map(cards);
  const rest = cards(deck);
  const pairs = table.map(([a, b]) => ({ attack: card(a), beat: b ? card(b) : null }));
  const used = new Set([...all.flat(), ...rest, ...pairs.flatMap((p) => [p.attack, p.beat])]);
  const state = {
    hands: all,
    deck: rest,
    trumpCard: rest[0] ?? card('s6'),
    table: pairs,
    attacker: 0,
    defender: 1,
    turn: 0,
    taking: false,
    passed: hands.map(() => false),
    firstRound: false,
    limit: Math.max(1, Math.min(6, all[1].length)),
    discard: Array.from({ length: 36 }, (_, c) => c).filter((c) => !used.has(c)),
    known: hands.map(() => []),
    last: null,
    ...more,
  };
  return { 'save:durak': { v: 1, data: { state, level: 'medium' } } };
}

async function until(read, expected) {
  let last;
  for (let i = 0; i < 240; i++) {
    last = await read();
    if (typeof expected === 'function' ? expected(last) : last === expected) return last;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail(`still ${JSON.stringify(last)}, wanted ${expected}`);
}
const store = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(`zerikma:${k}`)), key);
const hand = (page) => page.locator('[data-testid^=card-]').evaluateAll((els) => els.map((e) => e.dataset.testid.slice(5)));
const table = (page) => page.locator('[data-testid^=table-]').evaluateAll((els) => els.map((e) => e.dataset.testid.slice(6)));
const tap = (page, name) => page.getByTestId(`card-${name}`).click();
const result = (page) => page.getByTestId('result').innerText({ timeout: 15000 });
/** Drags with the mouse, in steps, from the visible strip of one element to the middle of another. */
async function drag(page, from, to) {
  await page.getByTestId(to).waitFor();
  const a = await page.getByTestId(from).boundingBox();
  const b = await page.getByTestId(to).boundingBox();
  await page.mouse.move(a.x + 12, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
}
/** Clicks inside the page, so nothing waits for the app between them. */
const clickAll = (page, ids) => page.evaluate((list) => list.forEach((id) => document.querySelector(`[data-testid=${id}]`)?.click()), ids);

export default {
  'setup deals six cards each and shows the trump': async ({ open }) => {
    const page = await open('/game/durak');
    await page.getByTestId('players-3').click();
    await page.getByTestId('level-hard').click();
    await page.getByTestId('start').click();
    await page.getByTestId('trump').waitFor();
    assert.equal(await page.locator('[data-testid^=seat-]').count(), 2);
    assert.ok((await hand(page)).length >= 5);
    assert.ok(Number(await page.getByTestId('deck-count').innerText()) <= 18);
  },

  'a whole small game: attack, take, and be the durak': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['h6 cA', 'h9 dK']));
    await tap(page, 'h6');
    await until(() => table(page), (t) => t.includes('h9')); // the computer beats it
    await until(() => page.getByTestId('status').innerText(), 'Nothing more to add. Tap Beaten');
    assert.equal(await page.getByTestId('done').innerText(), 'Beaten');
    await page.waitForTimeout(2500);
    assert.deepEqual(await table(page), ['h6', 'h9']); // nothing fits, and still the game waits for me
    await page.getByTestId('done').click();
    await until(() => table(page), (t) => t.join() === 'dK'); // and attacks in turn
    await page.getByTestId('take').click();
    assert.equal(await result(page), 'You are the durak!');
    assert.equal(await store(page, 'save:durak'), null);
    assert.deepEqual((await store(page, 'stats:durak')).data, { played: 1, won: 0, best: 0 });
    assert.equal(await page.getByTestId('winners').innerText(), 'Computer 1');
    assert.equal(await page.getByTestId('loser').innerText(), 'You');
    await page.getByTestId('play-again').click(); // straight into another game, same settings
    await until(async () => (await hand(page)).length >= 5, true);
    assert.equal(await page.locator('[data-testid^=seat-]').count(), 1);
    assert.equal(await page.getByTestId('result').count(), 0);
    assert.equal((await store(page, 'save:durak')).data.level, 'medium');
  },

  'getting rid of all cards wins': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['h6', 'h9 dK']));
    await tap(page, 'h6');
    assert.equal(await result(page), 'You won!');
    assert.deepEqual((await store(page, 'stats:durak')).data, { played: 1, won: 1, best: 0 });
  },

  'when you are out first, the others play on and the win counts': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['h6', 'h9 dK d7', 'd8 c7 cQ']));
    await tap(page, 'h6');
    assert.equal(await result(page), 'You won!');
    assert.match(await page.getByTestId('winners').innerText(), /^You, Computer [12]$/);
    assert.equal((await store(page, 'stats:durak')).data.won, 1);
    await page.getByTestId('change-setup').click();
    await page.getByTestId('start').waitFor();
  },

  'you can throw in matching ranks, or say done': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['h6 d9 cA', 'h9 dK dQ'], { deck: 's6 c6 c7 c8 d6 d7 d8' }));
    await tap(page, 'h6');
    await page.getByTestId('done').waitFor();
    await until(() => page.getByTestId('status').innerText(), 'Throw in more, or tap Done');
    assert.equal(await page.getByTestId('done').innerText(), 'Done'); // something still fits
    assert.ok(await page.getByTestId('card-cA').isDisabled());
    assert.ok(await page.getByTestId('card-d9').isEnabled());
    await tap(page, 'd9');
    await until(() => table(page), (t) => t.includes('d9'));
  },

  'defending gives no hints, and a wrong card does nothing': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['h9 h7 dA s7 sK', 'cA cK cQ'], { table: [['h8']], attacker: 1, defender: 0, limit: 5 }));
    await page.getByTestId('take').waitFor();
    const looks = await page.locator('[data-testid^=card-]').evaluateAll((els) =>
      els.map((el) => [el.getBoundingClientRect().y, el.getAttribute('aria-disabled'), getComputedStyle(el.firstElementChild).backgroundColor].join()));
    assert.equal(new Set(looks).size, 1, looks.join(' | '));
    assert.equal(await page.getByTestId('status').innerText(), 'Your move');
    await tap(page, 'dA');
    await until(() => page.getByTestId('status').innerText(), 'That card does not work here');
    assert.equal((await hand(page)).length, 5);
    await until(() => page.getByTestId('status').innerText(), 'Your move');
    await tap(page, 's7');
    await until(() => table(page), (t) => t.includes('s7') || t.length === 0);
  },

  'a card of the same rank passes the attack on': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['d8 h7 dA', 'cA cK cQ', 'c6 c7 c9 d9'], { deck: 's6 sQ', table: [['h8']], attacker: 2, defender: 0, limit: 3 }));
    await tap(page, 'd8');
    const { state } = (await until(() => store(page, 'save:durak'), (s) => s.data.state.table.length === 2)).data;
    assert.deepEqual([state.attacker, state.defender], [0, 1]);
  },

  'a trump of the same rank asks: beat or pass on': async ({ open }) => {
    const start = saved(['s8 h7 dA', 'cA cK cQ', 'c6 c7 c9 d9'], { deck: 's6 sQ', table: [['h8']], attacker: 2, defender: 0, limit: 3 });
    const page = await open('/game/durak', {}, start);
    await tap(page, 's8');
    await page.getByTestId('pass-on').click();
    await until(() => store(page, 'save:durak'), (s) => s.data.state.defender === 1);
    const other = await open('/game/durak', {}, start);
    await tap(other, 's8');
    await other.getByTestId('beat-it').click();
    await until(() => table(other), (t) => t.includes('s8'));
    assert.equal((await store(other, 'save:durak')).data.state.table[0]?.beat ?? card('s8'), card('s8'));
    const third = await open('/game/durak', {}, start);
    await tap(third, 's8');
    await tap(third, 'dA'); // choosing another card drops the question
    await until(() => third.getByTestId('pass-on').count(), 0);
  },

  'the pass spot shows only when there is a card to pass': async ({ open }) => {
    const more = { deck: 's6 sQ', table: [['h8']], attacker: 2, defender: 0, limit: 3 };
    const without = await open('/game/durak', {}, saved(['d9 h7 dA', 'cA cK cQ', 'c6 c7 c9'], more));
    await without.getByTestId('take').waitFor();
    assert.equal(await without.getByTestId('pass-zone').count(), 0);
    const page = await open('/game/durak', {}, saved(['d8 h7 dA', 'cA cK cQ', 'c6 c7 c9'], more));
    await page.getByTestId('pass-zone').click(); // one card fits, so it goes
    await until(() => store(page, 'save:durak'), (s) => s.data.state.defender === 1);
  },

  'dragging a card to the pass spot passes, even a trump': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['s8 h7 dA', 'cA cK cQ', 'c6 c7 c9'], { deck: 's6 sQ', table: [['h8']], attacker: 2, defender: 0, limit: 3 }));
    await drag(page, 'card-s8', 'pass-zone');
    const { state } = (await until(() => store(page, 'save:durak'), (s) => s.data.state.table.length === 2)).data;
    assert.deepEqual([state.attacker, state.defender], [0, 1]);
  },

  'dragging a card onto an attacking card beats that one': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['s8 h7 dA', 'cA cK cQ', 'c6 c7 c9'], { deck: 's6 sQ', table: [['h9'], ['d9']], attacker: 2, defender: 0, limit: 3 }));
    await drag(page, 'card-s8', 'table-d9');
    const { state } = (await until(() => store(page, 'save:durak'), (s) => s.data.state.table[1].beat !== null)).data;
    assert.equal(state.table[1].beat, card('s8'));
    assert.equal(state.table[0].beat, null);
  },

  'a card dropped where it cannot go comes back': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['s8 h7 dA', 'cA cK cQ', 'c6 c7 c9'], { deck: 's6 sQ', table: [['h9'], ['d9']], attacker: 2, defender: 0, limit: 3 }));
    await page.getByTestId('take').waitFor();
    const before = await page.getByTestId('card-h7').boundingBox();
    await drag(page, 'card-h7', 'table-d9'); // too low
    await drag(page, 'card-dA', 'card-s8'); // still in the hand
    await page.waitForTimeout(700);
    assert.equal((await hand(page)).length, 3);
    const after = await page.getByTestId('card-h7').boundingBox();
    assert.ok(Math.abs(after.x - before.x) < 1 && Math.abs(after.y - before.y) < 1, JSON.stringify([before, after]));
    assert.equal(await page.getByTestId('pass-on').count(), 0);
  },

  'attacking works by dragging to the table': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['h6 cA', 'h9 dK'], { deck: 's6 c7 c8' }));
    await drag(page, 'card-h6', 'table');
    await until(() => table(page), (t) => t.includes('h6'));
  },

  'a short pull upwards is enough to play': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['h6 cA', 'h9 dK'], { deck: 's6 c7 c8' }));
    const box = await page.getByTestId('card-h6').boundingBox();
    await page.mouse.move(box.x + 20, box.y + 50);
    await page.mouse.down();
    await page.mouse.move(box.x + 22, box.y - 5, { steps: 6 });
    await page.mouse.up();
    await until(() => table(page), (t) => t.includes('h6'));
  },

  'a card of the same rank dropped on the table passes': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['d8 h7 dA', 'cA cK cQ', 'c6 c7 c9'], { deck: 's6 sQ', table: [['h8']], attacker: 2, defender: 0, limit: 3 }));
    await drag(page, 'card-d8', 'table-h8');
    await until(() => store(page, 'save:durak'), (s) => s.data.state.defender === 1);
  },

  'beaten cards lie face down at the right of the table': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['h6 cA', 'h9 dK'], { deck: 's6 c7 c8' }));
    const pile = await page.getByTestId('discard').boundingBox();
    const felt = await page.getByTestId('felt').boundingBox();
    const area = await page.getByTestId('table').boundingBox();
    assert.ok(pile.x >= area.x + area.width - 1 && pile.x + pile.width <= felt.x + felt.width);
    // Nothing beaten yet: no pile.
    await page.getByTestId('new-game').click();
    await page.getByTestId('confirm-new').click();
    await page.getByTestId('start').click();
    await page.getByTestId('felt').waitFor();
    assert.equal(await page.getByTestId('discard').count(), 0);
  },

  'the table is big and reaches down to the hand': async ({ open }) => {
    for (const [viewport, least] of [[{ width: 390, height: 844 }, 0.5], [{ width: 320, height: 568 }, 0.38]]) {
      const page = await open('/game/durak', { viewport }, saved(['h6 cA', 'h9 dK'], { deck: 's6 c7 c8' }));
      const felt = await page.getByTestId('felt').boundingBox();
      const mine = await page.getByTestId('card-h6').boundingBox();
      assert.ok(felt.height >= viewport.height * least, `felt ${felt.height}`);
      assert.ok(mine.y - (felt.y + felt.height) <= 36, `gap ${mine.y - felt.y - felt.height}`);
      const size = await page.getByTestId('status').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      assert.ok(size <= 12);
    }
  },

  'opponents take little room, and there is space between my cards and the buttons': async ({ open }) => {
    for (const [hands, most, gap] of [[['h6 cA', 'h9 dK'], 34, 30], [['h6 cA', 'h9 dK', 'd8 c7'], 34, 30], [['h6 cA', 'h9 dK', 'd8 c7', 'c6 c8'], 46, 20]]) {
      const page = await open('/game/durak', { viewport: { width: 320, height: 568 }, locale: 'ru-RU' }, saved(hands, { deck: 's6 c9 c10' }));
      const seat = await page.getByTestId('seat-1').boundingBox();
      assert.ok(seat.height <= most, `seat ${seat.height}`);
      const mine = await page.getByTestId('hand').boundingBox();
      const button = await page.getByTestId('new-game').boundingBox();
      assert.ok(button.y - (mine.y + mine.height) >= gap, `gap ${button.y - mine.y - mine.height}`);
      const names = await page.locator('[data-testid^=seat-]').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).length);
      assert.equal(names, 0, 'a name is cut off');
    }
  },

  'my cards are smaller and paler while others play': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['h6 cA cK', 'h9 dK d7'], { deck: 's6 c7 c8' }));
    const look = () => page.getByTestId('hand').evaluate((el) => [Number(getComputedStyle(el).opacity), el.getBoundingClientRect().width / el.offsetWidth]);
    assert.deepEqual(await look(), [1, 1]);
    await tap(page, 'h6');
    const [opacity, scale] = await until(look, ([o]) => o <= 0.71);
    assert.ok(opacity >= 0.69 && scale < 0.95, `${opacity} ${scale}`);
  },

  'a dragged card leans and lies flat again when it comes back': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['h6 cA', 'h9 dK'], { deck: 's6 c7 c8' }));
    const lean = () => page.getByTestId('card-h6').evaluate((el) => getComputedStyle(el.parentElement).transform);
    const flat = await lean();
    const box = await page.getByTestId('card-h6').boundingBox();
    await page.mouse.move(box.x + 20, box.y + 60);
    await page.mouse.down();
    let far = 20;
    await until(async () => {
      far = far === 20 ? 110 : 20; // to and fro, as a hand would
      for (let i = 1; i <= 5; i++) {
        await page.mouse.move(box.x + (far === 110 ? 20 + i * 18 : 110 - i * 18), box.y + 62);
        await page.waitForTimeout(16);
      }
      return lean();
    }, (t) => t.startsWith('matrix3d'));
    await until(lean, flat); // held still, it settles
    await page.mouse.up();
    assert.equal((await hand(page)).length, 2);
  },

  'cards from others turn over on the way, and end face up with no back left': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['h6 cA d9', 'h9 dK cQ'], { deck: 's6 c7 c8' }));
    await page.evaluate(() => {
      window.backs = 0;
      new MutationObserver(() => (window.backs += document.querySelectorAll('[data-testid=table-h9] [data-testid=turning]').length)).observe(document.body, { childList: true, subtree: true });
    });
    await tap(page, 'h6');
    await until(() => page.evaluate(() => window.backs > 0), true);
    await until(() => page.getByTestId('turning').count(), 0);
    assert.equal(await page.getByTestId('table-h9').innerText(), '9');
  },

  'the deck gets thinner': async ({ open }) => {
    const layers = async (deck) => {
      const page = await open('/game/durak', {}, saved(['h6 cA', 'h9 dK'], { deck }));
      await page.getByTestId('trump').waitFor();
      return page.getByTestId('deck-layer').count();
    };
    const [thick, thin, last] = [await layers('s6 c7 c8 c9 c10 cJ cQ cK d6 d7 d8 d9 d10 dJ'), await layers('s6 c7 c8'), await layers('s6')];
    assert.ok(thick > thin && thin > last, `${thick} ${thin} ${last}`);
  },

  'a card rises when touched': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['h6 cA', 'h9 dK'], { deck: 's6 c7 c8' }));
    const before = await page.getByTestId('card-h6').boundingBox();
    await page.mouse.move(before.x + 20, before.y + 40);
    await page.mouse.down();
    await until(async () => before.y - (await page.getByTestId('card-h6').boundingBox()).y > 8, true);
    await page.mouse.up();
    await until(() => table(page), (t) => t.includes('h6'));
  },

  'played cards end up where they belong': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['h6 cA d9', 'h9 dK cQ'], { deck: 's6 c7 c8' }));
    await tap(page, 'h6');
    await until(() => table(page), (t) => t.includes('h9'));
    await page.waitForTimeout(500);
    const area = await page.getByTestId('table').boundingBox();
    for (const id of ['table-h6', 'table-h9']) {
      const b = await page.getByTestId(id).boundingBox();
      assert.ok(b.x >= area.x - 1 && b.y >= area.y - 1 && b.x + b.width <= area.x + area.width + 1 && b.y + b.height <= area.y + area.height + 1, id);
    }
  },

  'the whole trump card can be seen beside the deck': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['h6 cA', 'h9 dK'], { deck: 's9 c7 c8' }));
    const hidden = await page.getByTestId('trump-card').evaluate((el) => {
      const r = el.getBoundingClientRect();
      const points = [0.1, 0.5, 0.9].flatMap((x) => [0.1, 0.5, 0.9].map((y) => [r.x + r.width * x, r.y + r.height * y]));
      return r.width < 44 || !points.every(([x, y]) => el.contains(document.elementFromPoint(x, y)));
    });
    assert.equal(hidden, false);
  },

  'cards are big enough': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['h6 h7 h8 h9 h10 hJ', 'c6 c7 c8 c9 c10 cJ']));
    assert.ok((await page.getByTestId('card-h6').boundingBox()).width >= 80);
    const small = await open('/game/durak', { viewport: { width: 320, height: 568 } }, saved(['h6 h7 h8 h9 h10 hJ', 'c6 c7 c8 c9 c10 cJ']));
    assert.ok((await small.getByTestId('card-h6').boundingBox()).width >= 64);
  },

  'fast taps play each card once, and only cards that fit': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['h6 d6 c6 cA', 'h9 dK dQ dJ'], { deck: 's6 c7 c8 d7 d8' }));
    await page.getByTestId('card-h6').waitFor();
    await clickAll(page, ['card-h6', 'card-h6', 'card-d6', 'card-cA', 'card-d6']);
    await until(async () => (await store(page, 'save:durak'))?.data.state.table.length, 2);
    const { state } = (await store(page, 'save:durak')).data;
    assert.deepEqual(state.hands[0], cards('c6 cA'));
    assert.deepEqual(state.table.map((p) => p.attack), cards('h6 d6'));
  },

  'an attacker throws in more while the computer still thinks': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['h6 d6 c6 cA', 'h9 dK dQ dJ'], { deck: 's6 c7 c8 d7 d8' }));
    await tap(page, 'h6');
    await until(() => page.getByTestId('status').innerText(), 'You can throw in more now');
    assert.ok(await page.getByTestId('card-d6').isEnabled());
    assert.ok(await page.getByTestId('card-cA').isDisabled());
    assert.ok(await page.getByTestId('done').isEnabled());
    await tap(page, 'd6');
    await until(() => table(page), (t) => t.join() === 'h6,d6');
  },

  'a card thrown in while I choose how to defend does not take my choice away': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['s8 h7 dA d10', 'c8 cK cQ d8', 'c6 c7 c9 d9'], { deck: 's6 sQ', table: [['h8']], attacker: 1, defender: 0, limit: 4 }));
    await tap(page, 's8');
    await page.getByTestId('pass-on').waitFor();
    await until(() => table(page), (t) => t.length > 1);
    assert.equal(await page.getByTestId('pass-on').count(), 1);
    await page.getByTestId('beat-it').click();
    await until(() => table(page), (t) => t.includes('s8'));
  },

  'with passing switched off there is no pass spot': async ({ open }) => {
    const more = { deck: 's6 sQ', table: [['h8']], attacker: 2, defender: 0, limit: 3, passing: false };
    const page = await open('/game/durak', {}, saved(['d8 h7 dA', 'cA cK cQ', 'c6 c7 c9'], more));
    await page.getByTestId('take').waitFor();
    assert.equal(await page.getByTestId('pass-zone').count(), 0);
    await tap(page, 'd8');
    await until(() => page.getByTestId('status').innerText(), 'That card does not work here');
  },

  'six players, no passing: chosen in the setup, kept for the next game, and it all fits': async ({ open }) => {
    for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
      const page = await open('/game/durak', { viewport, locale: 'ru-RU' });
      await page.getByTestId('players-6').click();
      await page.getByTestId('passing-off').click();
      await page.getByTestId('start').click();
      await until(() => page.locator('[data-testid^=seat-]').count(), 5);
      const { state } = (await store(page, 'save:durak')).data;
      assert.equal(state.passing, false);
      assert.equal(state.hands.length, 6);
      await page.getByTestId('trump-card').waitFor();
      assert.ok(await page.getByTestId('trump-holder').innerText());
      const ids = ['seat-1', 'seat-5', 'trump-holder', 'status', 'new-game', ...(await hand(page)).map((c) => `card-${c}`)];
      for (const id of ids) {
        const box = await page.getByTestId(id).boundingBox();
        if (!box) continue; // played meanwhile
        assert.ok(box.x >= -1 && box.y >= 0 && box.x + box.width <= viewport.width + 1 && box.y + box.height <= viewport.height, `${id} ${JSON.stringify(box)}`);
      }
      const cut = await page.locator('[data-testid^=seat-]').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).length);
      assert.equal(cut, 0);
    }
  },

  'the others wait until the one who attacked taps Done': async ({ open }) => {
    // The computer in seat 2 could add d6 or d9; the person has nothing that fits.
    const page = await open('/game/durak', {}, saved(['h6 cA cK', 'h9 dK dQ', 'd6 d9 c7'], { deck: 's6 c8 c10 cJ' }));
    await tap(page, 'h6');
    await until(() => page.getByTestId('status').innerText(), 'Nothing more to add. Tap Beaten');
    assert.equal(await page.getByTestId('done').innerText(), 'Beaten');
    await page.waitForTimeout(3500);
    assert.deepEqual(await table(page), ['h6', 'h9']);
    await page.getByTestId('done').click();
    await until(() => table(page), (t) => t.length > 2);
  },

  'who may attack is chosen for four or more, and kept for the next game': async ({ open }) => {
    const page = await open('/game/durak', { viewport: { width: 320, height: 568 }, locale: 'uz-UZ' });
    await page.getByTestId('players-3').click();
    assert.equal(await page.getByTestId('attackers-all').count(), 0);
    await page.getByTestId('players-4').click();
    assert.equal(await page.getByTestId('attackers-sides').getAttribute('aria-checked'), 'true');
    await page.getByTestId('attackers-all').click();
    await page.getByTestId('start').click();
    await until(() => store(page, 'save:durak'), (s) => s?.data.state.neighbours === false);
    const over = await open('/game/durak', {}, saved(['h6', 'h9 dK', '', ''], { neighbours: false }));
    await tap(over, 'h6');
    await result(over);
    await over.getByTestId('play-again').click();
    await until(() => store(over, 'save:durak'), (s) => s?.data.state.neighbours === false && s.data.state.hands.length === 4);
  },

  'with everyone attacking, a player across the table may throw in': async ({ open }) => {
    const hands = ['d6 cA cK', 'c9 dK dQ', 'h9 h10 hJ', 'c8 s7 hQ'];
    const more = { deck: 's6 sQ', table: [['h6', 'hA']], attacker: 1, defender: 2, turn: 0, open: true, limit: 3 };
    const page = await open('/game/durak', {}, saved(hands, { ...more, neighbours: false }));
    await tap(page, 'd6');
    await until(() => table(page), (t) => t.includes('d6'));
  },

  'a game saved by the version before opens and goes on': async ({ open }) => {
    // The last thing it knew: the third player was to throw in. It had neither "open" nor "passing".
    const page = await open('/game/durak', {}, saved(['cA cK d8', 'dK dQ', 'c6 c7 d7'], { deck: 's6 sQ', table: [['h6', 'h9']], turn: 2, limit: 3 }));
    await page.getByTestId('hand').waitFor();
    await until(() => store(page, 'save:durak'), (s) => s.data.state.turn !== 2 || s.data.state.table.length !== 1);
  },

  'the computer goes on if the app was closed on its turn, and the game is kept': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['h9 hK', 'h6 dK cA'], { deck: 's6 c7 c8', attacker: 1, defender: 0, turn: 1, limit: 2 }));
    await until(() => table(page), (t) => t.length > 0);
    const before = (await store(page, 'save:durak')).data;
    await page.reload();
    await until(() => table(page), (t) => t.length > 0);
    assert.deepEqual((await store(page, 'save:durak')).data, before);
    await page.goto(new URL('/', page.url()).href);
    await page.getByTestId('resume-durak').waitFor();
  },

  'every card of a big hand can be tapped on a small phone': async ({ open }) => {
    const mine = 's7 s8 s9 s10 sJ sQ sK sA h6 h7 h8 h9 h10 hJ hQ hK hA d6 d7 d8 d9 d10 dJ dQ';
    const page = await open('/game/durak', { viewport: { width: 320, height: 568 } }, saved([mine, 'cA cK cQ cJ c10 c9']));
    await page.getByTestId('card-s7').waitFor();
    const missed = await page.locator('[data-testid^=card-]').evaluateAll((els) =>
      els.filter((el) => {
        const r = el.getBoundingClientRect();
        const strips = [5, 11, 17].map((dx) => document.elementFromPoint(r.x + dx, r.y + 10));
        return r.x < 0 || r.right > innerWidth || r.bottom > innerHeight || !strips.every((hit) => el.contains(hit));
      }).map((el) => el.dataset.testid));
    assert.equal((await hand(page)).length, 24);
    assert.deepEqual(missed, []);
  },

  'a full table with three opponents fits a small phone': async ({ open }) => {
    const page = await open(
      '/game/durak',
      { viewport: { width: 320, height: 568 }, locale: 'ru-RU' },
      saved(['h6 d6 c10 d10 h10 hA', 'hJ', 'd8 c7', 'cA'], {
        table: [['c6', 'c8'], ['h8', 'h9'], ['c9', 'cJ'], ['h7', 's7'], ['d7', 'd9'], ['dJ']],
        attacker: 1, defender: 0, turn: 0, limit: 6,
      }),
    );
    await page.getByTestId('take').waitFor();
    const ids = ['seat-1', 'seat-2', 'seat-3', 'table-c6', 'table-c8', 'table-dJ', 'card-h6', 'card-hA', 'take', 'new-game', 'status', 'trump'];
    for (const id of ids) {
      const box = await page.getByTestId(id).boundingBox();
      assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 320 && box.y + box.height <= 568, `${id} ${JSON.stringify(box)}`);
    }
    const lowest = await page.getByTestId('table-dJ').boundingBox();
    const top = await page.getByTestId('status').boundingBox();
    assert.ok(lowest.y + lowest.height <= top.y + 1, 'the table runs into the text below it');
  },

  'a player who takes says so under their name, until the cards are gone': async ({ open }) => {
    // Seat 1 cannot beat the ace; seat 2 and I may still add.
    const page = await open('/game/durak', { locale: 'ru-RU', viewport: { width: 320, height: 568 } }, saved(['hA cA dA', 'c6 d7', 'c8 d9 h10'], { deck: 's6 s7 s8 c9 c10 cJ' }));
    assert.equal(await page.getByTestId('says').count(), 0);
    await tap(page, 'hA');
    await page.getByTestId('says').waitFor();
    assert.equal(await page.getByTestId('says').innerText(), 'Беру!');
    await page.waitForTimeout(500);
    const seat = await page.getByTestId('seat-1').boundingBox();
    const says = await page.getByTestId('says').boundingBox();
    assert.ok(says.y >= seat.y + seat.height - 2 && says.x >= 0, JSON.stringify([seat, says]));
    assert.ok(Math.abs(says.x + says.width / 2 - seat.x - seat.width / 2) < 2, 'not under the player');
    assert.match(await page.getByTestId('seat-1').getAttribute('aria-label'), /берёт карты/);
    assert.equal(await page.getByTestId('done').innerText(), 'Готово'); // nothing is beaten here
    await page.getByTestId('done').click();
    await until(() => page.getByTestId('says').count(), 0);
  },

  'the table shows who may attack, who waits and who defends': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['h6 cA cK', 'hK d7 d8', 'd6 c8 hQ', 'c6 c7 s9'], { deck: 's7 s8 c9', table: [['s6']], attacker: 3, defender: 0, limit: 3 }));
    const part = (seat) => page.getByTestId(`seat-${seat}`).getAttribute('aria-label');
    assert.match(await part(3), /attacks$/);
    assert.match(await part(1), /will attack after$/);
    assert.match(await part(2), /: 3$/); // too far away
    assert.equal(await page.getByTestId('my-part').innerText(), '🛡️');
    assert.equal(await page.locator('[data-testid^=waited-]').count(), 0); // it waits for me
  },

  'number cards show as many suits as they are worth, and an ace one': async ({ open }) => {
    const page = await open('/game/durak', { viewport: { width: 320, height: 568 } }, saved(['s6 h7 d8 c9 h10 cA sJ', 'h9 dJ'], { deck: 's7 c7 c8' }));
    await page.getByTestId('card-s6').waitFor();
    for (const [name, count] of [['s6', 6], ['h7', 7], ['d8', 8], ['c9', 9], ['h10', 10], ['cA', 1], ['sJ', 0]]) {
      const pips = page.getByTestId(`card-${name}`).getByTestId('pips');
      assert.equal(await pips.locator('path').count(), count, name);
      if (!count) continue;
      const [a, b] = [await pips.boundingBox(), await page.getByTestId(`card-${name}`).boundingBox()];
      assert.ok(a.x >= b.x && a.x + a.width <= b.x + b.width + 1 && a.y >= b.y && a.y + a.height <= b.y + b.height + 1, `${name} sticks out`);
    }
  },

  'jacks, queens and kings have a figure on them; other cards do not': async ({ open }) => {
    const page = await open('/game/durak', { viewport: { width: 320, height: 568 } }, saved(['sJ hQ dK cA h6 d10', 'h9 dJ'], { deck: 's6 c7 c8' }));
    await page.getByTestId('card-sJ').waitFor();
    const people = async (name) => page.getByTestId(`card-${name}`).getByTestId('figure').count();
    for (const name of ['sJ', 'hQ', 'dK']) {
      assert.equal(await people(name), 1, name);
      const [figure, face] = [await page.getByTestId(`card-${name}`).getByTestId('figure').boundingBox(), await page.getByTestId(`card-${name}`).boundingBox()];
      assert.ok(figure.x >= face.x - 1 && figure.x + figure.width <= face.x + face.width + 1 && figure.y + figure.height <= face.y + face.height + 1, `${name} sticks out`);
    }
    for (const name of ['h6', 'd10', 'cA']) assert.equal(await people(name), 0, name);
  },

  'a new game asks first': async ({ open }) => {
    const page = await open('/game/durak', {}, saved(['h6 cA', 'h9 dK']));
    await page.getByTestId('new-game').click();
    await page.getByTestId('cancel-new').click();
    assert.equal((await hand(page)).length, 2);
    await page.getByTestId('new-game').click();
    await page.getByTestId('confirm-new').click();
    await page.getByTestId('start').waitFor();
    assert.equal(await store(page, 'save:durak'), null);
  },

  'a save with a doubled card opens setup': async ({ open }) => {
    const bad = saved(['h6 cA', 'h9 dK']);
    bad['save:durak'].data.state.hands[1][0] = card('h6');
    const page = await open('/game/durak', {}, bad);
    await page.getByTestId('start').waitFor();
  },
};
