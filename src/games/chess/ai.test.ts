import { seeded } from '@/shared/testing';

import type { Level } from '../duel/mode';
import { chooseMove, SLICE_MS, think } from './ai';
import { BOOK, bookMoves } from './book';
import { applyMove, legalMoves, newGame, outcome, result, type State } from './rules';
import { fastClock, fen, move } from './testing';

const levels: Level[] = ['easy', 'medium', 'hard'];
const text = (m: { from: number; to: number; promote?: string }) =>
  [m.from, m.to].map((c) => 'abcdefgh'[c % 8] + (8 - (c >> 3))).join('') + (m.promote ?? '');

test.each(levels)('%s always plays a legal move', (level) => {
  const rng = seeded(1);
  for (let g = 0; g < 4; g++) {
    let s = newGame();
    for (let n = 0; n < 160 && result(s) === null; n++) {
      const list = legalMoves(s);
      const mine = n % 2 === g % 2;
      const m = mine ? chooseMove(s, level, rng, fastClock(60)) : list[Math.floor(rng() * list.length)];
      expect(list).toContainEqual(m);
      s = applyMove(s, m);
    }
  }
});

test.each(levels)('%s takes a checkmate in one', (level) => {
  const s = fen('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - -');
  for (let i = 0; i < (level === 'hard' ? 5 : 40); i++) expect(text(chooseMove(s, level, seeded(i), fastClock()))).toBe('a1a8');
});

test.each(levels)('%s does not leave its queen to be taken', (level) => {
  // The knight on f6 attacks the queen.
  const s = fen('r1bqkb1r/pppp1ppp/5n2/4n3/4P1Q1/8/PPPP1PPP/RNB1KBNR w KQkq -');
  for (let i = 0; i < (level === 'hard' ? 5 : 40); i++) {
    const after = applyMove(s, chooseMove(s, level, seeded(i), fastClock()));
    const queen = after.pieces.find((p) => p.kind === 'q' && p.side === 'w')!;
    expect(legalMoves(after).some((m) => m.to === queen.cell)).toBe(false);
  }
});

test('hard sees a checkmate in two and a fork', () => {
  let s = fen('kbK5/pp6/1P6/8/8/8/8/R7 w - -'); // a1a6 and mate next
  const m = chooseMove(s, 'hard', seeded(1), fastClock(1));
  expect(text(m)).toBe('a1a6');
  s = fen('r3k3/8/8/3N4/8/8/8/4K3 w - -');
  expect(text(chooseMove(s, 'hard', seeded(1), fastClock(1)))).toBe('d5c7');
});

test('hard can finish a won game with a queen, and with a rook', () => {
  for (const board of ['8/8/8/4k3/8/8/8/3QK3', '8/8/8/4k3/8/8/8/R3K3']) {
    let s = fen(`${board} w - -`);
    while (result(s) === null) s = applyMove(s, chooseMove(s, 'hard', seeded(1), fastClock(10)));
    expect(outcome(s)).toEqual({ winner: 'w', why: 'mate' });
  }
});

test('hard does not repeat moves when it is winning', () => {
  // White is a queen up; back on d1 the position would be there for the third time.
  let s: State = fen('6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - -');
  for (const m of 'd1d2 g8f8 d2d1 f8g8 d1d2 g8f8'.split(' ')) s = applyMove(s, move(s, m));
  for (let i = 0; i < 3; i++) {
    const after = applyMove(s, chooseMove(s, 'hard', seeded(i), fastClock()));
    expect(s.seen).not.toContain(after.seen.at(-1));
  }
});

test('hard saves a lost game by repeating moves', () => {
  // White is far ahead, but its queen can go on giving check; white has only one way out each time.
  let s: State = fen('6k1/5ppp/8/8/8/7q/N4P2/RR3RK1 b - -');
  for (const m of 'h3g4 g1h1 g4h3 h1g1 h3g4 g1h1'.split(' ')) s = applyMove(s, move(s, m));
  s = applyMove(s, chooseMove(s, 'hard', seeded(1), fastClock(5)));
  expect(result(applyMove(s, legalMoves(s)[0]))).toBe('draw');
});

test('thinking comes in short stretches, and "hard" takes about a second in all', () => {
  const middle = fen('r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2Q1RK1 w - -');
  const thoughts = think(middle, 'hard', Math.random);
  const begin = Date.now();
  let longest = 0;
  for (let done = false; !done; ) {
    const start = Date.now();
    done = !!thoughts.next().done;
    longest = Math.max(longest, Date.now() - start);
  }
  expect(Date.now() - begin).toBeLessThan(1500);
  expect(longest).toBeLessThan(SLICE_MS + 60); // a pause of the test computer itself is possible
});

test('the known openings are legal, and vary', () => {
  for (const line of BOOK) {
    let s = newGame();
    for (const m of line.split(' ')) {
      expect(bookMoves(s).map(text)).toContain(m);
      s = applyMove(s, move(s, m));
    }
  }
  const rng = seeded(2);
  const first = new Set(Array.from({ length: 30 }, () => text(chooseMove(newGame(), 'hard', rng, fastClock()))));
  expect(first.size).toBeGreaterThan(1);
});
