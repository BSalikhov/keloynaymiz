import { seeded } from '@/shared/testing';

import { applyMove, cellAt, inCheck, isState, legalMoves, newGame, outcome, result, type State } from './rules';
import { fen, move } from './testing';

const play = (state: State, moves: string) => moves.split(' ').reduce((s, m) => applyMove(s, move(s, m)), state);
const targets = (state: State, from: string) =>
  legalMoves(state)
    .filter((m) => m.from === cellAt(from))
    .map((m) => 'abcdefgh'[m.to % 8] + (8 - (m.to >> 3)))
    .sort()
    .join(' ');
const on = (state: State, cell: string) => state.pieces.find((p) => p.cell === cellAt(cell));

test('the start', () => {
  const s = newGame();
  expect(s.pieces).toHaveLength(32);
  expect(on(s, 'e1')).toMatchObject({ side: 'w', kind: 'k' });
  expect(on(s, 'd8')).toMatchObject({ side: 'b', kind: 'q' });
  expect(s.turn).toBe('w');
  expect(legalMoves(s)).toHaveLength(20);
});

test('castling moves king and rook, both ways', () => {
  const s = fen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq -');
  const short = play(s, 'e1g1');
  expect([on(short, 'g1')?.kind, on(short, 'f1')?.kind, on(short, 'h1')]).toEqual(['k', 'r', undefined]);
  expect(on(short, 'f1')?.id).toBe(on(s, 'h1')?.id); // the same rook, so that it can be seen sliding
  const long = play(short, 'e8c8');
  expect([on(long, 'c8')?.kind, on(long, 'd8')?.kind, on(long, 'a8')]).toEqual(['k', 'r', undefined]);
});

test('no castling after the king or that rook has moved, or the rook was taken', () => {
  expect(targets(play(fen('4k2r/7p/8/8/8/8/8/R3K2R w KQ -'), 'e1d1 h7h6 d1e1 h6h5'), 'e1')).not.toMatch(/c1|g1/);
  expect(targets(play(fen('4k3/7p/8/8/8/8/8/R3K2R w KQ -'), 'h1h2 h7h6 h2h1 h6h5'), 'e1')).toMatch(/^c1 (?!.*g1)/);
  expect(targets(play(fen('4k3/8/8/8/3b4/8/7P/R3K2R b KQ -'), 'd4a1 h2h3 a1h8'), 'e1')).toMatch(/^(?!.*c1).*g1/);
});

test('no castling out of, through or into check, or over pieces', () => {
  expect(targets(fen('4k3/8/8/8/4r3/8/8/R3K2R w KQ -'), 'e1')).not.toMatch(/c1|g1/);
  expect(targets(fen('4k3/8/8/8/5r2/8/8/R3K2R w KQ -'), 'e1')).toBe('c1 d1 d2 e2');
  expect(targets(fen('4k3/8/8/8/6r1/8/8/R3K2R w KQ -'), 'e1')).toMatch(/^(?!.*g1).*c1/);
  expect(targets(fen('4k3/8/8/8/1r6/8/8/R3K2R w KQ -'), 'e1')).toMatch(/c1.*g1/); // only the rook passes b1
  expect(targets(fen('4k3/8/8/8/8/8/8/RN2K1NR w KQ -'), 'e1')).not.toMatch(/c1|g1/);
});

test('en passant: only at once, and it takes the pawn beside', () => {
  const s = play(fen('4k3/3p4/8/4P3/8/8/8/4K3 b - -'), 'd7d5');
  expect(targets(s, 'e5')).toBe('d6 e6');
  const taken = play(s, 'e5d6');
  expect(on(taken, 'd5')).toBeUndefined();
  expect(taken.pieces).toHaveLength(3);
  expect(targets(play(s, 'e1e2 e8e7'), 'e5')).toBe('e6');
});

test('en passant is not allowed if it opens a line to the own king', () => {
  expect(targets(play(fen('4k3/3p4/8/K3P2r/8/8/8/8 b - -'), 'd7d5'), 'e5')).toBe('e6');
});

test('a pawn becomes what the player picks', () => {
  const s = fen('4k3/P7/8/8/8/8/8/4K3 w - -');
  expect(legalMoves(s).filter((m) => m.promote).map((m) => m.promote)).toEqual(['q', 'r', 'b', 'n']);
  expect(on(play(s, 'a7a8n'), 'a8')).toMatchObject({ kind: 'n', side: 'w', id: on(s, 'a7')!.id });
});

test('check must be answered, and a pinned piece stays', () => {
  const s = fen('4r1k1/8/8/8/8/8/4N3/4K3 w - -');
  expect(inCheck(s)).toBe(false);
  expect(targets(s, 'e2')).toBe('');
  const checked = fen('4r1k1/8/8/8/8/8/3N4/4K3 w - -');
  expect(inCheck(checked)).toBe(true);
  expect(targets(checked, 'd2')).toBe('e4');
});

test('checkmate and stalemate', () => {
  const mate = play(newGame(), 'f2f3 e7e5 g2g4 d8h4');
  expect(outcome(mate)).toEqual({ winner: 'b', why: 'mate' });
  expect(result(mate)).toBe('b');
  expect(outcome(fen('7k/5Q2/6K1/8/8/8/8/8 b - -'))).toEqual({ winner: 'draw', why: 'stalemate' });
});

test('a draw when a position comes a third time', () => {
  const s = play(newGame(), 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1');
  expect(result(s)).toBeNull();
  expect(outcome(play(s, 'f6g8'))).toEqual({ winner: 'draw', why: 'repeated' });
});

test('a position with other rights to castle or to take en passant is not the same', () => {
  // The rook went away and came back, so only the later positions count.
  const s = play(fen('4k3/7p/8/8/8/8/8/4K2R w K -'), 'h1h2 e8e7 h2h1 e7e8 h1h2 e8e7 h2h1 e7e8');
  expect(result(s)).toBeNull();
  expect(result(play(s, 'h1h2'))).toBe('draw');
  // After e2e4 nothing can take en passant, so it is no different from the same position later.
  expect(result(play(newGame(), 'e2e4 g8f6 g1f3 f6g8 f3g1 g8f6 g1f3 f6g8 f3g1'))).toBe('draw');
});

test('a draw after 50 moves each without a pawn move or a capture; checkmate counts first', () => {
  const s = { ...fen('4k3/8/8/8/8/8/4P3/R3K3 w - -'), quiet: 99 };
  expect(result(s)).toBeNull();
  expect(outcome(play(s, 'a1b1'))).toEqual({ winner: 'draw', why: 'fifty' });
  expect(result(play(s, 'e2e3'))).toBeNull();
  const mate = { ...fen('7k/8/6K1/8/8/8/8/R7 w - -'), quiet: 99 };
  expect(outcome(play(mate, 'a1a8'))).toEqual({ winner: 'w', why: 'mate' });
});

test.each([
  ['4k3/8/8/8/8/8/8/4K3', true],
  ['4k3/8/8/8/8/8/8/4KN2', true],
  ['4kb2/8/8/8/8/8/8/4K3', true],
  ['4kb2/8/8/8/8/8/8/2B1K3', true], // both bishops on dark squares
  ['4kb2/8/8/8/8/8/8/4KB2', false],
  ['4k3/8/8/8/8/8/8/3NKN2', false],
  ['4k3/8/8/8/8/8/4P3/4K3', false],
  ['4k3/8/8/8/8/8/8/4K2R', false],
])('too little to win with: %s is %s', (board, dead) => {
  expect(outcome(fen(`${board} w - -`))?.why).toBe(dead ? 'material' : undefined);
});

test('saved games are checked', () => {
  const rng = seeded(4);
  let s = newGame();
  for (let i = 0; i < 120 && result(s) === null; i++) {
    expect(isState(JSON.parse(JSON.stringify(s)))).toBe(true);
    const list = legalMoves(s);
    s = applyMove(s, list[Math.floor(rng() * list.length)]);
  }
  const good = newGame();
  const without = (kind: string, side = 'w') => good.pieces.filter((p) => p.kind !== kind || p.side !== side);
  for (const bad of [
    null,
    {},
    { ...good, turn: 'x' },
    { ...good, quiet: -1 },
    { ...good, seen: [1] },
    { ...good, seen: ['nonsense'] },
    { ...good, pieces: without('k') },
    { ...good, pieces: without('r') }, // it could not castle any more
    { ...good, pieces: [...good.pieces, good.pieces[0]] },
    { ...good, pieces: good.pieces.map((p) => (p.id === 0 ? { ...p, kind: 'z' } : p)) },
    { ...good, pieces: good.pieces.map((p) => (p.id === 0 ? { ...p, cell: 64 } : p)) },
    { ...good, castle: 16 },
    { ...good, ep: 20 },
    { ...fen('4k3/8/8/8/8/8/8/4K2R w - -'), pieces: [{ id: 0, side: 'w', kind: 'p', cell: 0 }, ...fen('4k3/8/8/8/8/8/8/4K3 w - -').pieces] },
    fen('4k3/8/8/8/8/8/8/4R1K1 w - -'), // the king could be taken
  ]) {
    expect(isState(bad)).toBe(false);
  }
});

test('random games always end, and nothing goes wrong on the way', () => {
  const rng = seeded(9);
  for (let g = 0; g < 12; g++) {
    let s = newGame();
    let moves = 0;
    while (result(s) === null) {
      const list = legalMoves(s);
      s = applyMove(s, list[Math.floor(rng() * list.length)]);
      expect(new Set(s.pieces.map((p) => p.cell)).size).toBe(s.pieces.length);
      expect(++moves).toBeLessThan(6000);
    }
  }
});
