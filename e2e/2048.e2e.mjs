import assert from 'node:assert/strict';

/** A saved game from 16 numbers. */
function saved(board, more = {}) {
  const tiles = board.flatMap((value, cell) => (value ? [{ value, cell }] : [])).map((t, id) => ({ id, ...t }));
  return { 'save:2048': { v: 1, data: { tiles, score: 0, nextId: tiles.length, won: false, prev: null, ...more } } };
}
const PAIR = [2, 2, 0, 0, ...Array(12).fill(0)];
// One merge left (the two 8s); the new 2 or 4 then fills the last gap, with no neighbour like it.
const LAST = [32, 64, 8, 8, 16, 32, 64, 128, 32, 64, 128, 256, 64, 128, 256, 512];

async function until(read, expected) {
  let last;
  for (let i = 0; i < 80; i++) {
    last = await read();
    if (typeof expected === 'function' ? expected(last) : last === expected) return last;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail(`still ${JSON.stringify(last)}, wanted ${expected}`);
}
const board = async (page) => (await page.getByTestId('board').getAttribute('aria-label')).split(',').map(Number);
const text = (page, id) => page.getByTestId(id).innerText();
const store = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(`keloynaymiz:${k}`)), key);
const filled = (b) => b.filter(Boolean).length;
const toStoredBoard = (state) => {
  const b = Array(16).fill(0);
  for (const t of state.tiles) b[t.cell] = t.value;
  return b;
};

export default {
  'arrow keys merge tiles and score, and undo takes it back once': async ({ open }) => {
    const page = await open('/game/2048', {}, saved(PAIR));
    await page.getByTestId('board').waitFor();
    await page.keyboard.press('ArrowLeft');
    await until(async () => (await board(page))[0], 4);
    assert.equal(await text(page, 'score'), '4');
    assert.equal(await text(page, 'best'), '4');
    await page.getByTestId('undo').click();
    await until(async () => (await board(page)).join(), PAIR.join());
    assert.equal(await text(page, 'score'), '0');
    assert.ok(await page.getByTestId('undo').isDisabled());
  },

  'a game opens with its tiles already showing': async ({ open }) => {
    const page = await open('/');
    await page.addInitScript(() => {
      new MutationObserver((_, watcher) => {
        const tile = document.querySelector('[data-testid^=piece-]');
        if (!tile) return;
        window.firstWidth = tile.getBoundingClientRect().width;
        watcher.disconnect();
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto(new URL('/game/2048', page.url()).href);
    await page.waitForFunction(() => window.firstWidth !== undefined);
    assert.ok((await page.evaluate(() => window.firstWidth)) > 60);
  },

  'a swipe moves once, wherever on the board it starts': async ({ open }) => {
    const page = await open('/game/2048', {}, saved(PAIR));
    const box = await page.getByTestId('board').boundingBox();
    await page.mouse.move(box.x + 200, box.y + 200);
    await page.mouse.down();
    await page.mouse.move(box.x + 40, box.y + 210, { steps: 10 });
    await page.mouse.up();
    await until(async () => (await board(page))[0], 4);
    assert.equal(filled(await board(page)), 2);
  },

  'a touch swipe works and does not scroll the page': async ({ open }) => {
    const page = await open('/game/2048', { hasTouch: true, isMobile: true }, saved(PAIR));
    const box = await page.getByTestId('board').boundingBox();
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, dx) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + 200 + dx, y: box.y + 100 }] });
    await touch('touchStart', 0);
    for (let dx = -10; dx >= -120; dx -= 10) await touch('touchMove', dx);
    await touch('touchEnd');
    await until(async () => (await board(page))[0], 4);
  },

  'a game is kept once a move is made, not before': async ({ open }) => {
    const page = await open('/');
    await page.getByTestId('tile-2048').click();
    await until(async () => filled(await board(page)), 2);
    assert.equal(await store(page, 'save:2048'), null);
    for (const key of ['ArrowLeft', 'ArrowUp', 'ArrowRight']) await page.keyboard.press(key);
    await until(() => store(page, 'save:2048'), (s) => s !== null);
    await page.waitForTimeout(200);
    const before = await board(page);
    await page.reload();
    await until(async () => (await board(page)).join(), before.join());
    await page.goto(new URL('/', page.url()).href);
    await page.getByTestId('resume-2048').waitFor();
    assert.equal((await store(page, 'stats:2048')).data.played, 1);
  },

  'fast moves are all counted and nothing is misplaced': async ({ open }) => {
    const page = await open('/game/2048', {}, saved(PAIR));
    await page.getByTestId('board').waitFor();
    await page.evaluate(() => {
      for (let i = 0; i < 20; i++) {
        const key = ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'][i % 4];
        window.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }));
      }
    });
    await page.waitForTimeout(600);
    const shown = await board(page);
    const { data } = await store(page, 'save:2048');
    assert.deepEqual(shown, toStoredBoard(data));
    assert.ok(data.nextId > 12, `only ${data.nextId - 2} moves counted`);
    // Every drawn tile sits on its own filled cell.
    const boxes = await page.locator('[data-testid^=piece-]').evaluateAll((els) => {
      const b = document.querySelector('[data-testid=board]').getBoundingClientRect();
      return els.map((el) => {
        const r = el.getBoundingClientRect();
        const col = Math.floor(((r.x + r.width / 2 - b.x) / b.width) * 4);
        const row = Math.floor(((r.y + r.height / 2 - b.y) / b.height) * 4);
        return [row * 4 + col, Number(el.textContent)];
      });
    });
    const drawn = Array(16).fill(0);
    for (const [cell, value] of boxes) drawn[cell] += value;
    assert.deepEqual(drawn, shown);
  },

  'a new game asks first during play, in a dialog over the board': async ({ open }) => {
    const page = await open('/game/2048', {}, saved(PAIR, { score: 40 }));
    const dialog = page.getByTestId('ask-new');
    const kept = async () => {
      await dialog.waitFor({ state: 'detached' });
      assert.equal((await board(page)).join(), PAIR.join());
      assert.equal(await text(page, 'score'), '40');
    };
    const button = await page.getByTestId('new-game').boundingBox();

    await page.getByTestId('new-game').click();
    await dialog.waitFor();
    const card = await dialog.boundingBox();
    const grid = await page.getByTestId('board').boundingBox();
    assert.ok(card.y < grid.y + grid.height && card.y + card.height > grid.y, 'the dialog lies over the board');
    // A hasty second tap on the same spot must not start over.
    const confirm = await page.getByTestId('confirm-new').boundingBox();
    assert.ok(confirm.y + confirm.height <= button.y, 'the confirming button is away from the one just tapped');
    await page.keyboard.press('ArrowRight'); // ignored while the dialog is up
    await page.getByTestId('cancel-new').click();
    await kept();

    await page.getByTestId('new-game').click();
    await dialog.waitFor();
    await page.mouse.click(10, 10); // outside the dialog
    await kept();

    await page.getByTestId('new-game').click();
    await dialog.waitFor();
    await page.locator('[aria-modal=true][role=dialog]').waitFor(); // listens to Escape once faded in
    await page.keyboard.press('Escape');
    await kept();

    await page.getByTestId('new-game').click();
    await page.getByTestId('confirm-new').click();
    await until(() => text(page, 'score'), '0');
    await dialog.waitFor({ state: 'detached' });
    assert.equal(filled(await board(page)), 2);
    assert.equal(await store(page, 'save:2048'), null);
    await page.keyboard.press('ArrowLeft'); // the new game can be played
    await page.keyboard.press('ArrowUp');
    await until(() => store(page, 'save:2048'), (s) => s !== null);
  },

  'a new game does not ask when there is nothing to lose': async ({ open }) => {
    const page = await open('/game/2048');
    await page.getByTestId('new-game').click(); // no move made yet
    await page.waitForTimeout(300);
    assert.equal(await page.getByTestId('confirm-new').count(), 0);

    const ended = await open('/game/2048', {}, saved(LAST, { score: 5000 }));
    await ended.getByTestId('board').waitFor();
    await ended.keyboard.press('ArrowLeft');
    await ended.getByTestId('over').waitFor();
    await ended.getByTestId('new-game').click();
    await until(() => text(ended, 'score'), '0');
    assert.equal(await ended.getByTestId('confirm-new').count(), 0);
  },

  'reaching 2048 is a win, counted once, and play goes on': async ({ open }) => {
    const page = await open('/game/2048', {}, saved([1024, 1024, ...Array(14).fill(0)]));
    await page.getByTestId('board').waitFor();
    await page.keyboard.press('ArrowLeft');
    await page.getByTestId('won').waitFor();
    await page.keyboard.press('ArrowRight'); // ignored while the message is up
    assert.equal((await board(page))[0], 2048);
    await page.getByTestId('keep-playing').click();
    const before = (await board(page)).join();
    await page.keyboard.press('ArrowRight');
    await until(async () => (await board(page)).join() !== before, true);
    assert.ok((await board(page)).includes(2048));
    await page.reload();
    await page.getByTestId('board').waitFor();
    assert.equal(await page.getByTestId('won').count(), 0);
    assert.equal((await store(page, 'stats:2048')).data.won, 1);
  },

  'the game ends when nothing can move, and undo still works': async ({ open }) => {
    const page = await open('/game/2048', {}, {
      ...saved(LAST, { score: 5000 }),
      'stats:2048': { v: 1, data: { played: 3, won: 0, best: 4000 } },
    });
    await page.getByTestId('board').waitFor();
    assert.equal(await text(page, 'best'), '5\u00a0000');
    await page.keyboard.press('ArrowLeft');
    await page.getByTestId('over').waitFor();
    assert.equal(await store(page, 'save:2048'), null);
    assert.equal((await store(page, 'stats:2048')).data.best, 5016);
    await page.getByTestId('undo').click();
    await until(async () => (await board(page)).join(), LAST.join());
    assert.equal(await page.getByTestId('over').count(), 0);
    assert.notEqual(await store(page, 'save:2048'), null);
    assert.equal(await text(page, 'best'), '5\u00a0016');
  },

  'a damaged save starts a new game and keeps the best score': async ({ open }) => {
    for (const bad of ['{oops', { v: 1, data: { tiles: 'x' } }, { v: 0, data: 1 }]) {
      const page = await open('/game/2048', {}, { 'save:2048': bad, 'stats:2048': { v: 1, data: { played: 3, won: 1, best: 4000 } } });
      await until(() => text(page, 'best'), '4\u00a0000');
      assert.equal(filled(await board(page)), 2);
    }
  },

  'arrow keys do nothing to the game while the rules are open': async ({ open }) => {
    const page = await open('/game/2048', {}, saved(PAIR));
    await page.getByTestId('open-help').click();
    await page.getByTestId('stats-best').waitFor();
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(200);
    assert.deepEqual(toStoredBoard((await store(page, 'save:2048')).data), PAIR);
  },

  'everything fits on a small phone': async ({ open }) => {
    const page = await open('/game/2048', { viewport: { width: 320, height: 568 }, locale: 'uz-UZ' }, saved(PAIR));
    const fits = async (ids) => {
      for (const id of ids) {
        const box = await page.getByTestId(id).boundingBox();
        assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 320 && box.y + box.height <= 568, `${id} ${JSON.stringify(box)}`);
      }
    };
    await fits(['score', 'best', 'board', 'undo', 'new-game']);
    await page.getByTestId('new-game').click();
    await fits(['ask-new', 'cancel-new', 'confirm-new']);
  },
};
