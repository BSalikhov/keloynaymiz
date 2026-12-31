import assert from 'node:assert/strict';

const cellOf = (sq) => (8 - Number(sq[1])) * 8 + 'abcdefgh'.indexOf(sq[0]);
const pieces = (white, black) =>
  [['w', white], ['b', black]].flatMap(([side, list]) => list.split(' ').map((s) => ({ side, king: s[0] === 'K', cell: cellOf(s.replace('K', '')) }))).map((p, id) => ({ id, ...p }));

async function until(read, expected, tries = 300) {
  let last;
  for (let i = 0; i < tries; i++) {
    last = await read();
    if (typeof expected === 'function' ? expected(last) : last === expected) return last;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail(`still ${JSON.stringify(last)}, wanted ${expected}`);
}
const board = (page) => page.getByTestId('board').getAttribute('aria-label');
const status = (page) => page.getByTestId('status').innerText();
const tap = async (page, ...squares) => {
  for (const sq of squares) await page.getByTestId(`cell-${sq}`).click();
};

async function pair(host, friend) {
  await host.getByTestId('qr').waitFor({ timeout: 20000 });
  await host.getByTestId('use-text').click();
  await friend.getByTestId('use-text').click();
  await friend.getByTestId('other-code').fill(await host.getByTestId('this-code').inputValue());
  await friend.getByTestId('use-code').click();
  await friend.getByTestId('qr').waitFor({ timeout: 20000 });
  await friend.getByTestId('use-text').click();
  await host.getByTestId('other-code').fill(await friend.getByTestId('this-code').inputValue());
  await host.getByTestId('use-code').click();
}

export default {
  'two phones play checkers, each from their own side': async ({ open }) => {
    const host = await open('/game/checkers');
    const anna = await open('/game/checkers');
    for (const [page, name] of [[host, 'Bek'], [anna, 'Anna']]) {
      await page.getByTestId('friends').click();
      await page.getByTestId('my-name').fill(name);
    }
    await host.getByTestId('create-game').click();
    assert.equal(await host.getByTestId('add-computer').count(), 0);
    await host.getByTestId('side-b').click();
    await host.getByTestId('add-friend').click();
    await anna.getByTestId('join-game').click();
    await pair(host, anna);
    await anna.getByTestId('wait-start').waitFor({ timeout: 20000 });
    await host.getByTestId('person-1').waitFor();
    assert.equal(await host.getByTestId('add-friend').count(), 0); // two is all
    await host.getByTestId('start').click();
    await anna.getByTestId('board').waitFor();
    await host.getByTestId('board').waitFor();

    // Bek is black, so his board is turned and Anna begins.
    const low = async (page, sq) => (await page.getByTestId(`cell-${sq}`).boundingBox()).y;
    assert.ok((await low(host, 'h8')) > (await low(host, 'a1')));
    assert.ok((await low(anna, 'a1')) > (await low(anna, 'h8')));
    assert.equal(await status(anna), 'Your move');
    assert.equal(await status(host), 'Anna to move');
    const start = await board(host);
    await tap(host, 'b6', 'c5'); // not his turn
    assert.equal(await board(host), start);
    await tap(anna, 'c3', 'd4');
    await until(() => status(host), 'Your move');
    await until(() => board(host), (b) => b.includes('d4'));
    await tap(host, 'b6', 'c5');
    await until(() => status(anna), 'You must capture');
    await until(() => board(anna), (b) => /b:.*c5/.test(b));
    await tap(anna, 'd4', 'b6');
    await until(() => board(host), (b) => !/b:.*c5/.test(b));
    assert.equal(await until(() => board(anna), (b) => !/b:.*c5/.test(b)), await board(host));

    // Anna's app closes; she comes back to the same position.
    const before = await until(() => board(host), (b) => b.includes('b6'));
    const context = anna.context();
    await anna.close();
    await host.getByTestId('waiting').waitFor({ timeout: 15000 });
    const back = await context.newPage();
    await back.goto(host.url());
    await back.getByTestId('friends').click();
    await back.getByTestId('join-game').click();
    await host.getByTestId('connect-again').click();
    await pair(host, back);
    await until(() => host.getByTestId('waiting').count(), 0);
    await back.getByTestId('board').waitFor();
    assert.equal(await board(back), before);
  },

  'a game ends for both, sides change, and nothing goes into the statistics': async ({ open }) => {
    const state = { board: { pieces: pieces('c3 a1', 'd4'), turn: 'w', quiet: 0, seen: [] }, white: 0 };
    const players = [{ id: 'h', name: 'Bek', kind: 'host' }, { id: 'a', name: 'Anna', kind: 'friend' }];
    const host = await open('/game/checkers', {}, {
      me: { v: 1, data: { id: 'h', name: 'Bek' } },
      'friends:checkers': { v: 1, data: { state, level: 'easy', players } },
    });
    const anna = await open('/game/checkers', { viewport: { width: 320, height: 568 } }, { me: { v: 1, data: { id: 'a', name: 'Anna' } } });
    await host.getByTestId('friends').click();
    await host.getByTestId('continue-friends').click();
    await host.getByTestId('connect-again').click();
    await anna.getByTestId('friends').click();
    await anna.getByTestId('join-game').click();
    await pair(host, anna);
    await anna.getByTestId('board').waitFor();
    await until(() => host.getByTestId('waiting').count(), 0);
    await tap(host, 'c3', 'e5');
    await until(() => host.getByTestId('result').innerText(), 'You won!');
    await until(() => anna.getByTestId('result').innerText(), 'You lost');
    for (const id of ['board', 'result', 'new-game', 'play-again']) {
      const box = await anna.getByTestId(id).boundingBox();
      assert.ok(box.y >= 0 && box.y + box.height <= 568, id);
    }
    await host.getByTestId('play-again').click();
    await until(() => host.getByTestId('again-status').innerText(), 'Waiting for Anna');
    await until(() => anna.getByTestId('again-status').innerText(), 'Ready to play again: Bek');
    await anna.getByTestId('play-again').click();
    await until(() => status(anna), 'Your move'); // Anna is white now
    await until(() => status(host), 'Anna to move');
    assert.equal(await host.evaluate(() => localStorage.getItem('zerikma:stats:checkers')), null);
    await anna.getByTestId('new-game').click();
    await anna.getByTestId('confirm-new').click();
    await host.getByTestId('take-over-1').click();
    await until(() => status(host), (s) => s === 'Your move' || s === 'You must capture');
  },

  'on small phones the end of a game fits, and the board stays put': async ({ open }) => {
    const state = { board: { pieces: pieces('c3 a1', 'd4'), turn: 'w', quiet: 0, seen: [] }, white: 0 };
    const players = [{ id: 'h', name: 'Bek', kind: 'host' }, { id: 'a', name: 'Anna', kind: 'friend' }];
    const play = async (locale) => {
      const small = { viewport: { width: 320, height: 568 }, locale };
      const host = await open('/game/checkers', small, {
        me: { v: 1, data: { id: 'h', name: 'Bek' } },
        'friends:checkers': { v: 1, data: { state, level: 'easy', players } },
      });
      const anna = await open('/game/checkers', small, { me: { v: 1, data: { id: 'a', name: 'Anna' } } });
      await host.getByTestId('friends').click();
      await host.getByTestId('continue-friends').click();

      // While Anna is away, the cover lies over the whole game.
      const cover = await host.getByTestId('waiting').evaluate((el) => {
        const inside = (id) => {
          const b = document.querySelector(`[data-testid=${id}]`).getBoundingClientRect();
          return [[b.left + 2, b.top + b.height / 2], [b.right - 2, b.top + b.height / 2], [b.left + b.width / 2, b.bottom - 2]].every(
            ([x, y]) => !document.elementFromPoint(x, y).closest('[data-testid^=cell-],[data-testid=board],[data-testid=new-game]'),
          );
        };
        return !!el && inside('board') && inside('new-game');
      });
      assert.ok(cover, `${locale}: covered`);

      await host.getByTestId('connect-again').click();
      await anna.getByTestId('friends').click();
      await anna.getByTestId('join-game').click();
      await pair(host, anna);
      await anna.getByTestId('board').waitFor();
      await until(() => host.getByTestId('waiting').count(), 0);
      const box = (page, id) => page.getByTestId(id).boundingBox();
      const before = [await box(host, 'board'), await box(anna, 'board')];
      await tap(host, 'c3', 'e5');
      for (const [i, page, ids, wish] of [
        [0, host, ['new-game', 'play-again']],
        [1, anna, ['new-game', 'play-again']],
        [0, host, ['again-status', 'new-game', 'start-now'], host],
        [1, anna, ['again-status', 'new-game', 'play-again']],
      ]) {
        await page.getByTestId('result').waitFor();
        await wish?.getByTestId('play-again').click();
        for (const id of ids) await page.getByTestId(id).waitFor();
        assert.deepEqual(await box(page, 'board'), before[i], locale);
        for (const id of ids) {
          const b = await box(page, id);
          assert.ok(b.y >= before[i].y + before[i].height + 12 && b.y + b.height <= 568, `${locale} ${id} ${JSON.stringify(b)}`);
        }
      }
    };
    await Promise.all(['en-US', 'ru-RU', 'uz-UZ'].map(play));
  },

  'with only a computer left to play against, the next game starts at once': async ({ open }) => {
    const state = { board: { pieces: pieces('c3 a1', 'd4'), turn: 'w', quiet: 0, seen: [] }, white: 0 };
    const players = [{ id: 'h', name: 'Bek', kind: 'host' }, { id: 'a', name: 'Anna', kind: 'friend' }];
    const host = await open('/game/checkers', {}, { me: { v: 1, data: { id: 'h', name: 'Bek' } }, 'friends:checkers': { v: 1, data: { state, level: 'easy', players } } });
    await host.getByTestId('friends').click();
    await host.getByTestId('continue-friends').click();
    await host.getByTestId('take-over-1').click();
    await tap(host, 'c3', 'e5');
    await host.getByTestId('play-again').click(); // nobody else to ask
    await until(() => host.getByTestId('result').count(), 0);
  },
};
