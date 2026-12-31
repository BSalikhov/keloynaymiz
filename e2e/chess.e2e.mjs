import assert from 'node:assert/strict';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq';
/** A position from the usual notation (FEN). */
function state(fen, more = {}) {
  const [board, turn, castle = '-'] = fen.split(' ');
  const pieces = [];
  let cell = 0;
  for (const c of board.replaceAll('/', '')) {
    if (/\d/.test(c)) cell += Number(c);
    else pieces.push({ id: pieces.length, side: c === c.toUpperCase() ? 'w' : 'b', kind: c.toLowerCase(), cell: cell++ });
  }
  const rights = [...'KQkq'].reduce((sum, r, i) => sum | (castle.includes(r) ? 1 << i : 0), 0);
  return { pieces, turn, castle: rights, ep: null, quiet: 0, seen: [`${board} ${turn} ${castle} -`], ...more };
}
const saved = (fen, mode, more) => ({ 'save:chess': { v: 1, data: { state: state(fen, more), mode } } });
const FRIEND = { kind: 'friend' };
const computer = (level = 'easy', human = 'w') => ({ kind: 'computer', level, human });

const board = (page) => page.getByTestId('board').getAttribute('aria-label');
async function until(read, expected, tries = 160) {
  let last;
  for (let i = 0; i < tries; i++) {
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
const ended = async (page) => [await page.getByTestId('result').innerText(), await page.getByTestId('why').innerText()].join(' / ');
const store = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(`zerikma:${k}`)), key);
const targets = (page) =>
  page.locator('[data-testid^=target-]').evaluateAll((els) => els.map((e) => e.dataset.testid.slice(7)).sort().join());

export default {
  'two friends take turns, a tapped piece shows its moves, and illegal taps do nothing': async ({ open }) => {
    const page = await open('/game/chess');
    await page.getByTestId('mode-friend').click();
    await page.getByTestId('start').click();
    const start = await board(page);
    assert.equal(await status(page), 'White to move');
    assert.equal(await page.getByTestId('cell-g1').getAttribute('aria-label'), 'g1, White, knight');
    await tap(page, 'g1');
    assert.equal(await targets(page), 'f3,h3');
    await tap(page, 'g3'); // lets go of it
    assert.equal(await targets(page), '');
    await tap(page, 'e7', 'e5'); // not black's turn
    assert.equal(await board(page), start);
    await tap(page, 'g1', 'e2'); // picks another piece instead
    assert.equal(await targets(page), 'e3,e4');
    await tap(page, 'e4');
    await until(() => status(page), 'Black to move');
    await until(() => board(page), (b) => /w:.*e4/.test(b));
  },

  'castling, en passant, and a pawn that becomes a knight': async ({ open }) => {
    const page = await open('/game/chess', {}, saved('r3k3/3p3P/8/4P3/8/8/8/4K2R w K', FRIEND));
    await tap(page, 'e1', 'g1');
    await until(() => board(page), 'w:Kg1,Rf1,e5,h7 b:Ke8,Ra8,d7');
    await tap(page, 'd7', 'd5');
    await until(() => status(page), 'White to move');
    await until(() => board(page), (b) => b.includes('d5'));
    await tap(page, 'e5');
    assert.equal(await targets(page), 'd6,e6');
    await tap(page, 'd6');
    await until(() => board(page), 'w:Kg1,Rf1,d6,h7 b:Ke8,Ra8');
    await tap(page, 'a8', 'a7');
    await until(() => board(page), (b) => b.includes('Ra7'));
    await tap(page, 'h7', 'h8');
    await page.getByTestId('promote-cancel').click({ position: { x: 5, y: 5 } }); // thinks again
    assert.equal(await page.getByTestId('promote-n').count(), 0);
    await tap(page, 'h8');
    await page.getByTestId('promote-n').click();
    await until(() => board(page), 'w:Kg1,Nh8,Rf1,d6 b:Ke8,Ra7');
  },

  'check is shown, and only answers to it are possible': async ({ open }) => {
    const page = await open('/game/chess', {}, saved('4k3/8/8/8/8/8/3N4/r5K1 w -', FRIEND));
    assert.equal(await status(page), 'Check! White to move');
    await page.getByTestId('check-g1').waitFor();
    await tap(page, 'd2');
    assert.equal(await targets(page), 'b1,f1');
    await tap(page, 'f1');
    await until(() => status(page), 'Black to move');
    await until(() => page.locator('[data-testid^=check-]').count(), 0);
  },

  'checkmate against the computer is counted once': async ({ open }) => {
    const page = await open('/game/chess', {}, saved('6k1/5ppp/8/8/8/8/8/R5K1 w -', computer()));
    await tap(page, 'a1', 'a8');
    await page.getByTestId('result').waitFor();
    assert.equal(await ended(page), 'You won! / Checkmate');
    assert.equal(await store(page, 'save:chess'), null);
    assert.deepEqual((await store(page, 'stats:chess')).data, { played: 1, won: 1, best: 0 });
    await page.reload();
    await page.getByTestId('start').waitFor();
    assert.equal((await store(page, 'stats:chess')).data.won, 1);
  },

  'draws say why': async ({ open }) => {
    for (const [fen, from, to, why, more] of [
      ['7k/8/6K1/8/8/8/5Q2/8 w -', 'f2', 'f7', 'Stalemate'],
      ['4k3/8/8/8/8/8/4p3/4K3 w -', 'e1', 'e2', 'Too few pieces left'],
      ['4k3/8/8/8/8/8/8/R3K3 w -', 'a1', 'a2', '50 quiet moves', { quiet: 99 }],
    ]) {
      const page = await open('/game/chess', {}, saved(fen, FRIEND, more));
      await tap(page, from, to);
      await page.getByTestId('result').waitFor();
      assert.equal(await ended(page), `Draw / ${why}`);
    }
  },

  'the computer replies, and fast taps meanwhile change nothing': async ({ open }) => {
    const page = await open('/game/chess');
    await page.getByTestId('level-hard').click();
    await page.getByTestId('start').click();
    await tap(page, 'a2', 'a3'); // not in the book, so it has to think
    await page.evaluate(() => {
      for (const sq of ['e2', 'e4', 'd2', 'd4']) document.querySelector(`[data-testid=cell-${sq}]`).click();
    });
    assert.equal(await status(page), 'Computer is thinking…');
    await until(() => status(page), 'Your move');
    assert.match(await board(page), /w:.*a3.*d2,e2/);
    const { state } = (await store(page, 'save:chess')).data;
    assert.equal(state.turn, 'w');
  },

  'the screen stays alive while the computer thinks hard, also on a slow phone': async ({ open }) => {
    const page = await open('/game/chess', {}, saved('r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2Q1RK1 w -', computer('hard')));
    await page.getByTestId('board').waitFor();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    await tap(page, 'h2', 'h3');
    await page.waitForTimeout(600); // the move has been shown by now
    // The longest time without a turn for the screen, while it thinks.
    const longest = await page.evaluate(async () => {
      let [longest, last] = [0, performance.now()];
      while (document.querySelector('[data-testid=status]').textContent.includes('thinking')) {
        await new Promise((r) => setTimeout(r, 0));
        const now = performance.now();
        longest = Math.max(longest, now - last);
        last = now;
      }
      return longest;
    });
    console.log(`      longest stretch of thinking with a processor six times slower: ${Math.round(longest)} ms`);
    assert.ok(longest < 250, `${longest} ms`);
    await until(() => status(page), 'Your move');
  },

  'playing black, the computer starts and black is at the bottom': async ({ open }) => {
    const page = await open('/game/chess');
    await page.getByTestId('side-b').click();
    await page.getByTestId('start').click();
    await until(() => status(page), 'Your move');
    await until(() => board(page), (b) => !b.startsWith('w:Bc1,Bf1,Ke1,Nb1,Ng1,Qd1,Ra1,Rh1,a2,b2,c2,d2,e2,f2,g2,h2 '));
    const top = await page.getByTestId('cell-a1').boundingBox();
    const bottom = await page.getByTestId('cell-h8').boundingBox();
    assert.ok(top.y < bottom.y);
  },

  'an unfinished game is kept, and the computer moves if it was closed on its turn': async ({ open }) => {
    const page = await open('/');
    await page.getByTestId('tile-chess').click();
    await page.getByTestId('start').click();
    await tap(page, 'e2', 'e4');
    await page.reload(); // at once, while the piece may still be sliding
    await until(() => status(page), 'Your move');
    assert.match(await board(page), /w:.*e4/);
    await until(() => board(page), (b) => !b.endsWith('b:Bc8,Bf8,Ke8,Nb8,Ng8,Qd8,Ra8,Rh8,a7,b7,c7,d7,e7,f7,g7,h7'));
    await page.goto(new URL('/', page.url()).href);
    await page.getByTestId('resume-chess').waitFor();
  },

  'a damaged save opens setup': async ({ open }) => {
    for (const bad of ['{oops', { v: 1, data: { state: {}, mode: FRIEND } }, { v: 1, data: { state: { ...state(START), pieces: [] }, mode: FRIEND } }]) {
      const page = await open('/game/chess', {}, { 'save:chess': bad });
      await page.getByTestId('start').waitFor();
    }
  },

  'everything fits, in every language, and the board stays put': async ({ open }) => {
    for (const [width, height] of [[390, 844], [320, 568]]) {
      for (const locale of ['en-US', 'ru-RU', 'uz-UZ']) {
        const setup = await open('/game/chess', { viewport: { width, height }, locale });
        await setup.getByTestId('start').waitFor();
        const cut = await setup.locator('[role=radio] > *').evaluateAll((els) =>
          els.filter((el) => el.getBoundingClientRect().width > el.parentElement.getBoundingClientRect().width).map((el) => el.textContent));
        assert.deepEqual(cut, [], locale);

        for (const [fen, from, to, more] of [
          ['6k1/P4ppp/8/8/8/8/8/6K1 w -', 'a7', 'a8'],
          ['4k3/8/8/8/8/8/8/R3K3 w -', 'a1', 'a2', { quiet: 99 }],
          // The third time.
          ['4k3/8/8/8/8/8/7p/R3K3 w -', 'a1', 'a2', { seen: ['4k3/8/8/8/8/8/R6p/4K3 b - -', '4k3/8/8/8/8/8/R6p/4K3 b - -', '4k3/8/8/8/8/8/7p/R3K3 w - -'] }],
        ]) {
          const page = await open('/game/chess', { viewport: { width, height }, locale }, saved(fen, computer(), more));
          const box = (id) => page.getByTestId(id).boundingBox();
          const at = `${width} ${locale} ${to}`;
          const before = await box('board');
          assert.ok(before.width >= width - 14 && before.x >= 0 && before.x + before.width <= width, at);
          await page.getByTestId('new-game').click();
          const no = await box('confirm-new');
          assert.ok(no.y + no.height <= height, at);
          await page.getByTestId('cancel-new').click();
          await tap(page, from, to);
          if (from === 'a7') {
            for (const kind of 'qrbn') assert.ok((await box(`promote-${kind}`)).width >= 44, at);
            await page.getByTestId('promote-q').click();
          }
          await page.getByTestId('result').waitFor();
          assert.deepEqual(await box('board'), before, at);
          const [result, why, button] = [await box('result'), await box('why'), await box('new-game')];
          assert.ok(result.x >= 0 && why.x + why.width <= width && why.x >= result.x + result.width, `${at} ${JSON.stringify([result, why])}`);
          assert.ok(result.height <= 34 && why.height <= 26 && result.y >= 56 && result.y + result.height <= before.y, `${at} one line`);
          assert.ok(button.y + button.height <= height, at);
        }
      }
    }
  },

  'two phones play chess, each from their own side': async ({ open }) => {
    const pair = async (host, friend) => {
      await host.getByTestId('qr').waitFor({ timeout: 20000 });
      await host.getByTestId('use-text').click();
      await friend.getByTestId('use-text').click();
      await friend.getByTestId('other-code').fill(await host.getByTestId('this-code').inputValue());
      await friend.getByTestId('use-code').click();
      await friend.getByTestId('qr').waitFor({ timeout: 20000 });
      await friend.getByTestId('use-text').click();
      await host.getByTestId('other-code').fill(await friend.getByTestId('this-code').inputValue());
      await host.getByTestId('use-code').click();
    };
    const host = await open('/game/chess');
    const anna = await open('/game/chess', { viewport: { width: 320, height: 568 } });
    for (const [page, name] of [[host, 'Bek'], [anna, 'Anna']]) {
      await page.getByTestId('friends').click();
      await page.getByTestId('my-name').fill(name);
    }
    await host.getByTestId('create-game').click();
    await host.getByTestId('side-b').click();
    await host.getByTestId('add-friend').click();
    await anna.getByTestId('join-game').click();
    await pair(host, anna);
    await anna.getByTestId('wait-start').waitFor({ timeout: 20000 });
    await host.getByTestId('start').click();
    await anna.getByTestId('board').waitFor();
    assert.equal(await status(anna), 'Your move');
    assert.equal(await until(() => status(host), (s) => !!s), 'Anna to move');
    const low = async (page, sq) => (await page.getByTestId(`cell-${sq}`).boundingBox()).y;
    assert.ok((await low(host, 'h8')) > (await low(host, 'a1')));
    // The quickest checkmate there is.
    for (const [page, other, from, to] of [[anna, host, 'f2', 'f3'], [host, anna, 'e7', 'e5'], [anna, host, 'g2', 'g4'], [host, anna, 'd8', 'h4']]) {
      await until(() => status(page), 'Your move');
      await until(() => board(page), await board(other));
      await tap(page, from, to);
      await until(() => board(other), (b) => b.includes(to));
    }
    await host.getByTestId('result').waitFor();
    await anna.getByTestId('result').waitFor();
    assert.equal(await ended(host), 'You won! / Checkmate');
    assert.equal(await ended(anna), 'You lost / Checkmate');
    await host.getByTestId('play-again').click();
    await anna.getByTestId('play-again').click();
    await until(() => status(host), 'Your move'); // he is white now
    assert.equal(await store(host, 'stats:chess'), null);
  },
};
