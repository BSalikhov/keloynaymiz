import assert from 'node:assert/strict';

const STUCK = Array.from({ length: 64 }, (_, i) => ((i % 8) + 2 * (i >> 3)) % 6);
// Swapping cells 2 and 10 lines up three in the top row.
const READY = STUCK.map((c, i) => ({ 0: 5, 1: 5, 2: 0, 10: 5 })[i] ?? c);

const saved = (more = {}) => ({
  'save:colors': { v: 1, data: { level: 1, board: READY.map((color, id) => ({ id, color })), nextId: 64, score: 0, moves: 10, ...more } },
});
/** A saved game with some cells changed: laid({ 24: 5 }, { 9: 'fire' }). */
const laid = (colors, powers = {}, more = {}) =>
  saved({ board: STUCK.map((c, id) => ({ id, color: colors[id] ?? c, ...(powers[id] && { power: powers[id] }) })), ...more });
const stars = (...list) => ({ 'stars:colors': { v: 1, data: list } });

async function until(read, expected) {
  let last;
  for (let i = 0; i < 160; i++) {
    last = await read();
    if (typeof expected === 'function' ? expected(last) : last === expected) return last;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail(`still ${JSON.stringify(last)}, wanted ${expected}`);
}
const board = (page) => page.getByTestId('board').getAttribute('aria-label');
const text = (page, id) => page.getByTestId(id).innerText();
const store = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(`zerikma:${k}`)), key);
const tap = async (page, ...cells) => {
  for (const c of cells) await page.getByTestId(`cell-${c}`).click();
};
const settled = (page) => until(() => page.getByTestId('board').getAttribute('aria-busy'), (b) => b !== 'true');

export default {
  'levels open one after another': async ({ open }) => {
    const page = await open('/game/colors');
    await page.getByTestId('level-1').waitFor();
    assert.equal(await page.locator('[data-testid^=level-]').count(), 30);
    assert.ok(await page.getByTestId('level-2').isDisabled());
    const later = await open('/game/colors', {}, stars(3, 1));
    await later.getByTestId('level-3').click();
    await later.getByRole('heading', { name: 'Level 3' }).waitFor();
    await later.getByTestId('board').waitFor();
  },

  'tapping two neighbours swaps them, clears the line and scores': async ({ open }) => {
    const page = await open('/game/colors', {}, saved());
    await tap(page, 2, 10);
    await settled(page);
    assert.equal(await text(page, 'moves'), '9');
    const { data } = await store(page, 'save:colors');
    assert.ok(data.score >= 30);
    assert.equal(await text(page, 'score'), String(data.score));
    assert.equal(await board(page), data.board.map((g) => g.color).join(''));
  },

  'a swipe swaps too, and leaves nothing selected': async ({ open }) => {
    const page = await open('/game/colors', { hasTouch: true, isMobile: true }, saved());
    const box = await page.getByTestId('cell-10').boundingBox();
    const cdp = await page.context().newCDPSession(page);
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let d = 5; d <= 40; d += 5) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - d }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await until(() => text(page, 'moves'), '9');
    await settled(page);
    assert.equal(await page.getByTestId('selected').count(), 0);
  },

  'a swap that lines up nothing goes back and costs nothing': async ({ open }) => {
    const page = await open('/game/colors', {}, saved());
    await tap(page, 20, 21);
    await settled(page);
    assert.equal(await board(page), READY.join(''));
    assert.equal(await text(page, 'moves'), '10');
    await tap(page, 20, 40); // far apart: the second is selected instead
    assert.equal(await board(page), READY.join(''));
    assert.equal(await page.getByTestId('selected').count(), 1);
    await tap(page, 40);
    assert.equal(await page.getByTestId('selected').count(), 0);
  },

  'taps while gems are falling are ignored': async ({ open }) => {
    const page = await open('/game/colors', {}, saved());
    await tap(page, 2, 10);
    await page.evaluate(() => {
      for (let i = 0; i < 63; i++) document.querySelector(`[data-testid=cell-${i}]`).click();
    });
    await settled(page);
    assert.equal(await text(page, 'moves'), '9');
    assert.equal(await page.getByTestId('selected').count(), 0);
  },

  'closing the app while gems fall keeps the finished move': async ({ open }) => {
    const page = await open('/game/colors', {}, saved());
    await tap(page, 2, 10);
    const { data } = await until(() => store(page, 'save:colors'), (s) => s.data.moves === 9);
    await page.reload();
    await page.getByTestId('board').waitFor();
    assert.equal(await board(page), data.board.map((g) => g.color).join(''));
    await page.goto(new URL('/', page.url()).href);
    await page.getByTestId('resume-colors').waitFor();
  },

  'every gem is drawn on its own cell once things settle': async ({ open }) => {
    const page = await open('/game/colors', {}, saved());
    await tap(page, 2, 10);
    await settled(page);
    await page.waitForTimeout(400);
    const { data } = await store(page, 'save:colors');
    const drawn = await page.locator('[data-testid^=gem-]').evaluateAll((els) => {
      const b = document.querySelector('[data-testid=board]').getBoundingClientRect();
      return els.map((el) => {
        const r = el.getBoundingClientRect();
        const at = (v, start, size) => Math.floor(((v - start) / size) * 8);
        return [at(r.y + r.height / 2, b.y, b.height) * 8 + at(r.x + r.width / 2, b.x, b.width), Number(el.dataset.testid.slice(4)), r.width > 20];
      });
    });
    assert.equal(drawn.length, 64);
    for (const [cell, id, visible] of drawn) assert.ok(visible && data.board[cell].id === id, `gem ${id} on ${cell}`);
  },

  'winning a level gives stars and opens the next': async ({ open }) => {
    const page = await open('/game/colors', {}, saved({ score: 880, moves: 1 }));
    await tap(page, 2, 10);
    await until(() => page.getByTestId('result').innerText(), 'Level complete!');
    assert.equal(await store(page, 'save:colors'), null);
    assert.equal((await store(page, 'stars:colors')).data[0], 1);
    assert.deepEqual((await store(page, 'stats:colors')).data, { played: 1, won: 1, best: 1 });
    await page.getByTestId('next-level').click();
    await page.getByRole('heading', { name: 'Level 2' }).waitFor();
    assert.equal(await text(page, 'score'), '0');
    await page.getByTestId('go-back').click();
    await page.getByTestId('tile-colors').getByText('Level: 2').waitFor();
  },

  'four in line make a fire gem, and the screen says what it does': async ({ open }) => {
    const page = await open('/game/colors', {}, laid({ 24: 5, 25: 5, 26: 0, 27: 5, 34: 5 }));
    await tap(page, 34, 26);
    await until(() => text(page, 'note'), (n) => n.startsWith('Fire gem!'));
    await settled(page);
    const { data } = await store(page, 'save:colors');
    const cell = data.board.findIndex((g) => g.power === 'fire');
    if (cell >= 0) assert.match(await page.getByTestId(`cell-${cell}`).getAttribute('aria-label'), /fire gem/);
    await page.reload(); // and it is still there after closing the app
    await page.getByTestId('board').waitFor();
    assert.equal(await page.getByLabel(/fire gem/).count(), data.board.filter((g) => g.power === 'fire').length);
  },

  'a crystal takes a whole color without a line, and nothing is left flying about': async ({ open }) => {
    const page = await open('/game/colors', {}, laid({}, { 20: 'prism' }));
    assert.match(await page.getByTestId('cell-20').getAttribute('aria-label'), /^Rainbow crystal/);
    await tap(page, 20, 21);
    await page.getByTestId('points').first().waitFor();
    await settled(page);
    assert.equal(await text(page, 'moves'), '9');
    assert.ok((await store(page, 'save:colors')).data.score >= 100);
    assert.equal(await page.getByTestId('points').count(), 0);
    assert.equal(await page.locator('[data-testid^=gem-]').count(), 64);
  },

  'two crystals clear the board, with less movement if the phone asks for it': async ({ open }) => {
    const page = await open('/game/colors', { reducedMotion: 'reduce' }, laid({}, { 20: 'prism', 21: 'prism' }));
    await tap(page, 20, 21);
    await settled(page);
    assert.equal(await page.getByTestId('points').count(), 0);
    // The gems that pour in may happen to win the level; then nothing is left to save.
    const kept = await store(page, 'save:colors');
    if (kept) assert.ok(kept.data.score >= 640);
    else await page.getByTestId('next-level').waitFor();
  },

  'a win is celebrated over the board, nothing waits for it, and it clears away': async ({ open }) => {
    const page = await open('/game/colors', {}, saved({ score: 880, moves: 1 }));
    await tap(page, 2, 10);
    await page.getByTestId('fireworks').waitFor();
    assert.ok(await page.getByTestId('next-level').isEnabled());
    await until(() => page.getByTestId('fireworks').count(), 0);
    await page.getByTestId('next-level').click();
    await settled(page); // the new gems have poured in
    assert.equal(await page.locator('[data-testid^=gem-]').count(), 64);
    await tap(page, 0);
    assert.equal(await page.getByTestId('selected').count(), 1);
  },

  'no fireworks after a loss, or if the phone asks for less movement': async ({ open }) => {
    const lost = await open('/game/colors', {}, saved({ score: 0, moves: 1 }));
    await tap(lost, 2, 10);
    await lost.getByTestId('result').waitFor();
    assert.equal(await lost.getByTestId('fireworks').count(), 0);
    const calm = await open('/game/colors', { reducedMotion: 'reduce' }, saved({ score: 880, moves: 1 }));
    await tap(calm, 2, 10);
    await calm.getByTestId('result').waitFor();
    assert.equal(await calm.getByTestId('fireworks').count(), 0);
  },

  'losing a level offers another try and keeps earlier stars': async ({ open }) => {
    const page = await open('/game/colors', {}, { ...saved({ score: 0, moves: 1 }), ...stars(2) });
    await tap(page, 2, 10);
    await until(() => page.getByTestId('result').innerText(), 'Not enough points');
    assert.deepEqual((await store(page, 'stars:colors')).data, [2]);
    await page.getByTestId('try-again').click();
    await until(() => text(page, 'score'), '0');
    assert.equal(await page.getByTestId('result').count(), 0);
    await page.getByTestId('levels').click(); // nothing played yet, so no question
    assert.equal(await page.getByTestId('level-2').isDisabled(), false);
  },

  'leaving a level asks first': async ({ open }) => {
    const page = await open('/game/colors', {}, saved());
    await page.getByTestId('levels').click();
    await page.getByTestId('cancel-new').click();
    assert.equal(await board(page), READY.join(''));
    await page.getByTestId('levels').click();
    await page.getByTestId('confirm-new').click();
    await page.getByTestId('level-1').waitFor();
    assert.equal(await store(page, 'save:colors'), null);
  },

  'damaged data opens the level list; good stars survive a bad save': async ({ open }) => {
    const page = await open('/game/colors', {}, { 'save:colors': { v: 1, data: { level: 99 } }, ...stars(1, 1) });
    await page.getByTestId('level-3').waitFor();
    assert.equal(await page.getByTestId('level-3').isDisabled(), false);
    const worse = await open('/game/colors', {}, { 'save:colors': '{oops', 'stars:colors': { v: 1, data: 'x' } });
    await worse.getByTestId('level-1').waitFor();
    assert.ok(await worse.getByTestId('level-2').isDisabled());
  },

  'everything fits on a small phone': async ({ open }) => {
    const page = await open('/game/colors', { viewport: { width: 320, height: 568 }, locale: 'ru-RU' }, saved());
    const fits = async (ids) => {
      for (const id of ids) {
        const box = await page.getByTestId(id).boundingBox();
        assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 320 && box.y + box.height <= 568, `${id} ${JSON.stringify(box)}`);
      }
    };
    await fits(['score', 'moves', 'board', 'levels', 'note']);
    const cell = await page.getByTestId('cell-0').boundingBox();
    assert.ok(cell.width >= 34, `cells are ${cell.width}px`);
    await page.getByTestId('levels').click();
    await fits(['board', 'cancel-new', 'confirm-new']);
  },
};
