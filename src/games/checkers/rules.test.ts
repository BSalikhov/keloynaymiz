import { applyMove, isState, legalMoves, newGame, result, type Move, type Piece, type Side, type State } from './rules';

const cellOf = (sq: string) => (8 - Number(sq[1])) * 8 + 'abcdefgh'.indexOf(sq[0]);
const nameOf = (cell: number) => 'abcdefgh'[cell % 8] + (8 - Math.floor(cell / 8));

function pos(turn: Side, white: string, black: string): State {
  const pieces: Piece[] = [];
  const add = (side: Side, list: string) => {
    for (const s of list.split(' ').filter(Boolean)) {
      pieces.push({ id: pieces.length, side, king: s[0] === 'K', cell: cellOf(s.replace('K', '')) });
    }
  };
  add('w', white);
  add('b', black);
  return { pieces, turn, quiet: 0, seen: [] };
}

const show = (m: Move) =>
  nameOf(m.from) + m.path.map((c) => (m.captured.length ? ':' : '-') + nameOf(c)).join('');
const moves = (s: State) => legalMoves(s).map(show).sort();
const play = (s: State, text: string) => {
  const m = legalMoves(s).find((x) => show(x) === text);
  if (!m) throw new Error(`${text} is not legal; legal: ${moves(s).join(' ')}`);
  return applyMove(s, m);
};
const at = (s: State, sq: string) => s.pieces.find((p) => p.cell === cellOf(sq));

test('the start has 12 pieces a side and 7 moves for white', () => {
  const s = newGame();
  expect(s.pieces.filter((p) => p.side === 'w')).toHaveLength(12);
  expect(s.pieces.filter((p) => p.side === 'b')).toHaveLength(12);
  expect(s.turn).toBe('w');
  expect(moves(s)).toEqual(['a3-b4', 'c3-b4', 'c3-d4', 'e3-d4', 'e3-f4', 'g3-f4', 'g3-h4']);
});

test('a man moves forward only', () => {
  expect(moves(pos('w', 'c3', 'h8'))).toEqual(['c3-b4', 'c3-d4']);
  expect(moves(pos('b', 'h2', 'c5'))).toEqual(['c5-b4', 'c5-d4']);
});

test('a man captures backward, and capturing is mandatory', () => {
  expect(moves(pos('w', 'e5 a1', 'd4'))).toEqual(['e5:c3']);
});

test('a capture must run to its end', () => {
  expect(moves(pos('w', 'c3', 'd4 f6'))).toEqual(['c3:e5:g7']);
});

test('a shorter capture is as legal as a longer one', () => {
  expect(moves(pos('w', 'c3', 'b4 d4 f6'))).toEqual(['c3:a5', 'c3:e5:g7']);
});

test('a king flies', () => {
  expect(moves(pos('w', 'Ka1', 'h2'))).toEqual(['a1-b2', 'a1-c3', 'a1-d4', 'a1-e5', 'a1-f6', 'a1-g7', 'a1-h8']);
});

test('a king captures at a distance and lands on any free square beyond', () => {
  expect(moves(pos('w', 'Ka1', 'd4'))).toEqual(['a1:e5', 'a1:f6', 'a1:g7', 'a1:h8']);
});

test('a king must land where it can go on capturing', () => {
  // From f6 it can take g5 and stop on h4; the other landings lead nowhere.
  expect(moves(pos('w', 'Ka1', 'd4 g5'))).toEqual(['a1:f6:h4']);
});

test('two pieces in line block a king', () => {
  expect(moves(pos('w', 'Ka1', 'd4 e5'))).toEqual(['a1-b2', 'a1-c3']);
});

test('a man promoted mid-capture continues as a king and stays one', () => {
  const start = pos('w', 'd6', 'e7 g7');
  expect(moves(start)).toEqual(['d6:f8:h6']);
  const after = play(start, 'd6:f8:h6');
  expect(at(after, 'h6')).toMatchObject({ side: 'w', king: true });
  expect(after.pieces).toHaveLength(1);
});

test('a man reaching the last row becomes a king', () => {
  expect(at(play(pos('w', 'c7', 'h2'), 'c7-d8'), 'd8')!.king).toBe(true);
  expect(at(play(pos('b', 'h8', 'c3'), 'c3-d2'), 'd2')!.king).toBe(false);
  expect(at(play(pos('b', 'h8', 'c3 g3'), 'g3-h2'), 'h2')!.king).toBe(false);
  expect(at(play(pos('b', 'h8', 'd2'), 'd2-e1'), 'e1')!.king).toBe(true);
});

test('a piece already captured still blocks the way', () => {
  // On b6 the king looks along b6-g1: d4 is captured but still there, so e3 is safe.
  expect(moves(pos('w', 'Ka1', 'd4 e7 c7 e3'))).toEqual(['a1:e5:b8', 'a1:f6:d8:a5', 'a1:f6:d8:b6']);
});

test('a capture may return to its own starting square', () => {
  const s = pos('w', 'c3', 'd4 d6 b6 b4');
  expect(moves(s)).toEqual(['c3:a5:c7:e5:c3', 'c3:e5:c7:a5:c3']);
  const after = play(s, 'c3:a5:c7:e5:c3');
  expect(after.pieces).toHaveLength(1);
  expect(at(after, 'c3')).toBeDefined();
});

test('a side with no pieces or no move loses', () => {
  expect(result(pos('b', 'c3', ''))).toBe('w');
  expect(result(pos('w', 'a5', 'b6 c7'))).toBe('b');
  expect(result(newGame())).toBeNull();
});

test('the third repeat of a position is a draw', () => {
  let s = pos('w', 'Ka1', 'Kb8');
  const cycle = ['a1-b2', 'b8-a7', 'b2-a1', 'a7-b8'];
  for (let i = 0; i < 8; i++) s = play(s, cycle[i % 4]);
  expect(result(s)).toBeNull();
  expect(result(play(s, 'a1-b2'))).toBe('draw');
});

test('15 quiet moves each is a draw; a man move or capture resets the count', () => {
  const s = { ...pos('w', 'Ka1 c3', 'Kb8 h8'), quiet: 29 };
  expect(result(play(s, 'a1-b2'))).toBe('draw');
  const man = play(s, 'c3-b4');
  expect(man.quiet).toBe(0);
  expect(man.seen).toHaveLength(1);
  expect(result(man)).toBeNull();
  const taken = play({ ...pos('w', 'Ka1', 'd4 h8'), quiet: 29 }, 'a1:e5');
  expect(taken.quiet).toBe(0);
});

test('applyMove leaves its input alone and keeps ids', () => {
  const s = pos('w', 'c3', 'd4 h8');
  const copy = JSON.parse(JSON.stringify(s));
  const after = play(s, 'c3:e5');
  expect(s).toEqual(copy);
  expect(at(after, 'e5')!.id).toBe(at(s, 'c3')!.id);
  expect(after.turn).toBe('b');
});

test('isState rejects damaged saves', () => {
  const s = newGame();
  expect(isState(s)).toBe(true);
  expect(isState(JSON.parse(JSON.stringify(s)))).toBe(true);
  const withPiece = (change: object) => ({ ...s, pieces: [{ ...s.pieces[0], ...change }, ...s.pieces.slice(1)] });
  for (const bad of [
    null,
    {},
    { ...s, turn: 'x' },
    { ...s, quiet: NaN },
    { ...s, seen: [1] },
    { ...s, pieces: 'x' },
    { ...s, pieces: [null] },
    withPiece({ cell: 99 }),
    withPiece({ cell: 0 }), // light square
    withPiece({ cell: s.pieces[1].cell }),
    withPiece({ id: s.pieces[1].id }),
    withPiece({ side: 'x' }),
    withPiece({ king: 1 }),
  ]) {
    expect(isState(bad)).toBe(false);
  }
});

test('move counts from the start match the published ones', () => {
  const count = (s: State, depth: number): number => {
    const list = legalMoves(s);
    return depth === 1 ? list.length : list.reduce((n, m) => n + count(applyMove(s, m), depth - 1), 0);
  };
  expect([1, 2, 3, 4, 5, 6, 7].map((d) => count(newGame(), d))).toEqual([7, 49, 302, 1469, 7482, 37986, 190146]);
});

test('300 random games finish', () => {
  for (let g = 0; g < 300; g++) {
    let s = newGame();
    let turns = 0;
    while (result(s) === null) {
      const list = legalMoves(s);
      s = applyMove(s, list[Math.floor(Math.random() * list.length)]);
      if (++turns > 2000) throw new Error('game does not end');
    }
    expect(isState(s)).toBe(true);
  }
});
