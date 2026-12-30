import assert from 'node:assert/strict';

const cellOf = (sq) => (8 - Number(sq[1])) * 8 + 'abcdefgh'.indexOf(sq[0]);

/** A saved game, e.g. saved('w', 'c3 Kd4', 'f6', { kind: 'friend' }). */
function saved(turn, white, black, mode) {
  const pieces = [];
  for (const [side, list] of [['w', white], ['b', black]]) {
    for (const s of list.split(' ')) pieces.push({ id: pieces.length, side, king: s[0] === 'K', cell: cellOf(s.replace('K', '')) });
  }
  return { 'save:checkers': { v: 1, data: { state: { pieces, turn, quiet: 0, seen: [] }, mode } } };
}
const FRIEND = { kind: 'friend' };
const EASY_WHITE = { kind: 'computer', level: 'easy', human: 'w' };

const board = (page) => page.getByTestId('board').getAttribute('aria-label');
async function until(read, expected) {
  let last;
  for (let i = 0; i < 80; i++) {
    last = await read();
    if (typeof expected === 'function' ? expected(last) : last === expected) return last;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail(`still ${JSON.stringify(last)}, wanted ${expected}`);
}
const tap = async (page, ...squares) => {
  for (const sq of squares) await page.getByTestId(`cell-${sq}`).click();
};
const status = (page) => page.getByTestId('status').innerText();
const store = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(`keloynaymiz:${k}`)), key);
const count = (label, side) => label.split(' ').find((p) => p.startsWith(side)).split(',').length;

export default {
  'two friends take turns, and illegal taps do nothing': async ({ open }) => {
    const page = await open('/game/checkers');
    await page.getByTestId('mode-friend').click();
    await page.getByTestId('start').click();
    const start = await board(page);
    assert.equal([count(start, 'w'), count(start, 'b')].join(), '12,12');
    assert.equal(await status(page), 'White to move');
    await tap(page, 'c3', 'c5', 'e5');
    assert.equal(await board(page), start);
    await tap(page, 'd4');
    await until(() => status(page), 'Black to move');
    await until(() => board(page), (b) => /w:.*d4/.test(b));
    assert.doesNotMatch(await board(page), /c3/);
  },

  'only pieces that must capture are marked': async ({ open }) => {
    const page = await open('/game/checkers', {}, saved('w', 'c3 g1', 'd4 h8', FRIEND));
    await page.getByTestId('must-c3').waitFor();
    assert.equal(await page.locator('[data-testid^=must-]').count(), 1);
    assert.equal(await status(page), 'White must capture');
    await tap(page, 'g1', 'h2');
    assert.equal(await board(page), 'w:c3,g1 b:d4,h8');
  },

  'a long capture can be tapped square by square': async ({ open }) => {
    const page = await open('/game/checkers', {}, saved('w', 'c3', 'd4 f6 a7', FRIEND));
    await tap(page, 'c3', 'e5', 'g7');
    await until(() => board(page), 'w:g7 b:a7');
  },

  'a long capture can be played by tapping where it ends': async ({ open }) => {
    const page = await open('/game/checkers', {}, saved('w', 'c3', 'd4 f6 a7', FRIEND));
    await tap(page, 'c3', 'g7');
    await until(() => board(page), 'w:g7 b:a7');
  },

  'the computer replies, and fast taps meanwhile change nothing': async ({ open }) => {
    const page = await open('/game/checkers');
    await page.getByTestId('level-medium').click();
    await page.getByTestId('start').click();
    await tap(page, 'c3', 'd4');
    // All at once, while the first piece is still sliding.
    await page.evaluate(() => {
      for (const sq of ['e3', 'f4', 'g3', 'h4', 'e3', 'f4']) document.querySelector(`[data-testid=cell-${sq}]`).click();
    });
    assert.equal(await status(page), 'Computer is thinking…');
    await until(() => status(page), (s) => s === 'Your move' || s === 'You must capture');
    const label = await until(() => board(page), (b) => /b:.*[a-h]5/.test(b));
    assert.match(label, /w:.*e3/);
    assert.match(label, /w:.*g3/);
    const { state } = (await store(page, 'save:checkers')).data;
    assert.equal(state.turn, 'w');
    assert.equal(state.seen.length, 1);
  },

  'playing black, the computer starts and black is at the bottom': async ({ open }) => {
    const page = await open('/game/checkers');
    await page.getByTestId('side-b').click();
    await page.getByTestId('start').click();
    await until(() => status(page), 'Your move');
    await until(() => board(page), (b) => /w:[^ ]*4/.test(b)); // a white man has moved up
    const top = await page.getByTestId('cell-a1').boundingBox();
    const bottom = await page.getByTestId('cell-h8').boundingBox();
    assert.ok(top.y < bottom.y);
  },

  'the computer moves if the game was closed on its turn': async ({ open }) => {
    const page = await open('/game/checkers', {}, saved('b', 'a1 c1', 'h8 f8', EASY_WHITE));
    await until(() => status(page), 'Your move');
    await until(() => board(page), (b) => b !== 'w:a1,c1 b:h8,f8');
  },

  'an unfinished game is kept': async ({ open }) => {
    const page = await open('/');
    await page.getByTestId('tile-checkers').click();
    await page.getByTestId('mode-friend').click();
    await page.getByTestId('start').click();
    await tap(page, 'c3', 'd4');
    await page.reload(); // at once, while the piece may still be sliding
    await until(() => status(page), 'Black to move');
    assert.match(await board(page), /w:.*d4/);
    await page.goto(new URL('/', page.url()).href);
    await page.getByTestId('resume-checkers').waitFor();
  },

  'a double tap opens the game only once': async ({ open }) => {
    const page = await open('/', {}, saved('w', 'c3', 'h8', FRIEND));
    await page.getByTestId('resume-checkers').waitFor();
    await page.getByTestId('tile-checkers').dblclick();
    await page.getByTestId('board').first().waitFor();
    await page.waitForTimeout(500);
    assert.equal(await page.getByTestId('board').count(), 1);
    await page.getByTestId('open-help').dblclick();
    await page.getByTestId('stats-won').first().waitFor();
    await page.waitForTimeout(500);
    assert.equal(await page.getByTestId('stats-won').count(), 1);
  },

  'winning against the computer is counted once': async ({ open }) => {
    const page = await open('/game/checkers', {}, saved('w', 'c3', 'd4', EASY_WHITE));
    await tap(page, 'c3', 'e5');
    await until(() => page.getByTestId('result').innerText(), 'You won!');
    assert.equal(await store(page, 'save:checkers'), null);
    assert.deepEqual((await store(page, 'stats:checkers')).data, { played: 1, won: 1, best: 0 });
    await page.reload();
    await page.getByTestId('start').waitFor();
    assert.equal((await store(page, 'stats:checkers')).data.won, 1);
  },

  'a game between friends is not counted': async ({ open }) => {
    const page = await open('/game/checkers', {}, saved('w', 'c3', 'd4', FRIEND));
    await tap(page, 'c3', 'e5');
    await until(() => page.getByTestId('result').innerText(), 'White won');
    assert.equal(await store(page, 'stats:checkers'), null);
    await page.getByTestId('new-game').click(); // no question once it is over
    await page.getByTestId('start').waitFor();
  },

  'a new game asks first': async ({ open }) => {
    const page = await open('/game/checkers', {}, saved('w', 'c3', 'h8', FRIEND));
    await page.getByTestId('new-game').click();
    await page.getByTestId('cancel-new').click();
    assert.equal(await board(page), 'w:c3 b:h8');
    await page.getByTestId('new-game').click();
    await page.getByTestId('confirm-new').click();
    await page.getByTestId('start').waitFor();
    assert.equal(await store(page, 'save:checkers'), null);
  },

  'the question about a new game goes away when the computer ends the game': async ({ open }) => {
    const page = await open('/game/checkers', {}, saved('b', 'd4', 'e5', EASY_WHITE));
    await page.getByTestId('new-game').click();
    await page.getByTestId('confirm-new').waitFor();
    await until(() => page.getByTestId('result').innerText(), 'You lost');
    assert.equal(await page.getByTestId('confirm-new').count(), 0);
  },

  'a damaged save opens setup and keeps the statistics': async ({ open }) => {
    for (const bad of ['{oops', { v: 1, data: { state: {}, mode: FRIEND } }, { v: 0, data: 1 }]) {
      const page = await open('/game/checkers', {}, {
        'save:checkers': bad,
        'stats:checkers': { v: 1, data: { played: 3, won: 2, best: 0 } },
      });
      await page.getByTestId('start').waitFor();
      await page.getByTestId('open-help').click();
      assert.equal(await page.getByTestId('stats-won').innerText(), '2');
    }
  },

  'everything fits on a small phone': async ({ open }) => {
    const page = await open('/game/checkers', { viewport: { width: 320, height: 568 }, locale: 'ru-RU' }, saved('w', 'c3', 'd4 h8', FRIEND));
    await page.getByTestId('new-game').click();
    for (const id of ['board', 'cell-a1', 'cell-h8', 'cancel-new', 'confirm-new']) {
      const box = await page.getByTestId(id).boundingBox();
      assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 320 && box.y + box.height <= 568, `${id} ${JSON.stringify(box)}`);
    }
    const square = await page.getByTestId('cell-a1').boundingBox();
    assert.ok(square.width >= 34, `squares are ${square.width}px`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight));
  },

  'the board is nearly as wide as the phone, in the middle or a little lower, and stays put': async ({ open }) => {
    for (const [width, height] of [[390, 844], [320, 568]]) {
      for (const locale of ['en-US', 'ru-RU', 'uz-UZ']) {
        const page = await open('/game/checkers', { viewport: { width, height }, locale }, saved('w', 'c3', 'd4', FRIEND));
        const box = (id) => page.getByTestId(id).boundingBox();
        const at = `${width} ${locale}`;
        const before = await box('board');
        assert.ok(before.width >= width - 14 && before.x >= 0 && before.x + before.width <= width, `${at} ${JSON.stringify(before)}`);
        const middle = (before.y + before.height / 2) / height;
        const highest = height < 600 ? 0.48 : 0.5; // on a small phone the question needs all the room below
        assert.ok(middle >= highest && middle <= 0.58, `${at}: middle at ${middle}`);
        const top = await box('status');
        assert.ok(before.y - top.y - top.height >= 0 && before.y - top.y - top.height <= 16, `${at}: status is close`);

        const below = async (...ids) => {
          assert.deepEqual(await box('board'), before, at);
          for (const id of ids) {
            const b = await box(id);
            assert.ok(b.y >= before.y + before.height + 12 && b.y + b.height <= height, `${at} ${id} ${JSON.stringify(b)}`);
          }
        };
        await below('new-game');
        await page.getByTestId('new-game').click();
        await below('quit-question', 'cancel-new', 'confirm-new');
        await page.getByTestId('cancel-new').click();
        await tap(page, 'c3', 'e5');
        await page.getByTestId('result').waitFor();
        await below('new-game');
      }
    }
  },

  'the board is not cut off on large, wide and short screens': async ({ open }) => {
    for (const [width, height] of [[1280, 800], [768, 1024], [844, 390]]) {
      const page = await open('/game/checkers', { viewport: { width, height } }, saved('w', 'c3', 'd4', FRIEND));
      const box = (id) => page.getByTestId(id).boundingBox();
      const [top, board, button] = [await box('status'), await box('board'), await box('new-game')];
      assert.ok(Math.abs(board.x + board.width / 2 - width / 2) <= 1, `${width}`);
      assert.ok(board.width <= 480 && Math.abs(board.width - board.height) <= 1, `${width}`);
      assert.ok(top.y + top.height <= board.y && board.y + board.height <= button.y && button.y + button.height <= height, `${width}`);
    }
  },
};
