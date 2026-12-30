import { isOver, isState, move, newGame, slide, toBoard, undo, type Position, type State } from './rules';

const zero = () => 0; // first empty cell, value 2

/** A state from 16 numbers, with ids in cell order. */
function at(board: number[]): State {
  const tiles = board.flatMap((value, cell) => (value ? [{ value, cell }] : [])).map((t, id) => ({ id, ...t }));
  return { tiles, score: 0, nextId: tiles.length, won: false, prev: null };
}

const rows = (s: Position) => { const b = toBoard(s); return [0,4,8,12].map(i => b.slice(i, i+4)); };


test('a new game has two tiles, each 2 or 4', () => {
  const s = newGame(Math.random);
  expect(s.tiles).toHaveLength(2);
  expect(s.tiles.every(t => t.value === 2 || t.value === 4)).toBe(true);
  expect(s.score).toBe(0);
});

test('a tile merges at most once per move', () => {
  const s = move(at([2,2,2,2, 0,0,0,0, 0,0,0,0, 0,0,0,0]), 'left', zero);
  expect(rows(s)[0]).toEqual([4,4,2,0]); // last 2 is the new tile
  expect(s.score).toBe(8);
});

test('the pair nearest the wall merges first', () => {
  const s = move(at([2,2,2,0, 0,0,0,0, 0,0,0,0, 0,0,0,0]), 'right', zero);
  expect(rows(s)[0]).toEqual([2,0,2,4]); // first 2 is the new tile
});

test('up and down move along columns', () => {
  const b = [2,0,0,0, 2,0,0,0, 0,0,0,0, 4,0,0,0];
  expect(toBoard(move(at(b), 'up', zero)).filter((_, i) => i % 4 === 0)).toEqual([4,4,0,0]);
  expect(toBoard(move(at(b), 'down', zero)).filter((_, i) => i % 4 === 0)).toEqual([2,0,4,4]); // the 2 is the new tile
});

test('a move that changes nothing returns the same state', () => {
  const s = at([2,4,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0]);
  expect(move(s, 'left', zero)).toBe(s);
});

test('new tiles are 2 below 0.9 and 4 from 0.9', () => {
  const start = at([0,2,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0]);
  const seq = (...n: number[]) => () => n.shift()!; // first call: cell, second: value
  expect(move(start, 'left', seq(0, 0.89)).tiles.at(-1)!.value).toBe(2);
  expect(move(start, 'left', seq(0, 0.9)).tiles.at(-1)!.value).toBe(4);
});

test('a merged tile keeps the id of the tile nearest the wall', () => {
  const s = move(at([2,0,2,0, 0,0,0,0, 0,0,0,0, 0,0,0,0]), 'left', zero);
  expect(s.tiles.find(t => t.value === 4)!.id).toBe(at([2,0,2,0, 0,0,0,0, 0,0,0,0, 0,0,0,0]).tiles[0].id);
});

test('undo goes back one move only, then works again after the next move', () => {
  const a = at([2,2,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0]);
  const c = move(move(a, 'left', zero), 'down', zero);
  const u = undo(c);
  expect(toBoard(u)).toEqual(toBoard(move(a, 'left', zero)));
  expect(undo(u)).toBe(u);
  expect(move(u, 'down', zero).prev).not.toBeNull();
});

test('reaching 2048 wins and play can continue', () => {
  const s = move(at([1024,1024,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0]), 'left', zero);
  expect(s.won).toBe(true);
  expect(move(s, 'right', zero)).not.toBe(s);
});

test('won stays true after undo', () => {
  const s = move(at([1024,1024,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0]), 'left', zero);
  expect(undo(s).won).toBe(true); // so a win cannot be counted twice
});

test('the game is over only when full with no equal neighbours', () => {
  expect(isOver(at([2,4,2,4, 4,2,4,2, 2,4,2,4, 4,2,4,2]))).toBe(true);
  expect(isOver(at([2,4,2,4, 4,2,4,2, 2,4,2,4, 4,2,4,4]))).toBe(false);
  expect(isOver(at([2,4,2,4, 4,2,4,2, 2,4,2,4, 4,2,4,0]))).toBe(false);
});

test('isState rejects damaged saves', () => {
  expect(isState(newGame(Math.random))).toBe(true);
  for (const bad of [null, {}, { ...newGame(zero), tiles: 'x' }, { ...newGame(zero), score: NaN },
    { ...newGame(zero), tiles: [{ id: 1, value: 2, cell: 99 }] }]) expect(isState(bad)).toBe(false);
});

test('1000 random games finish legally', () => {
  for (let g = 0; g < 1000; g++) {
    let s = newGame(Math.random);
    while (!isOver(s)) {
      s = move(s, (['up','down','left','right'] as const)[Math.floor(Math.random() * 4)], Math.random);
      expect(new Set(s.tiles.map(t => t.cell)).size).toBe(s.tiles.length);
    }
  }
});

test('slide tells which tiles were merged away, and where they went', () => {
  const s = at([2,0,2,4, 0,0,0,0, 0,0,0,0, 0,0,0,0]);
  const { eaten, gained } = slide(s.tiles, 'left');
  expect(eaten).toEqual([{ id: 1, value: 2, cell: 0 }]);
  expect(gained).toBe(4);
});

test('move leaves its input alone', () => {
  const s = at([2,2,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0]);
  const copy = JSON.parse(JSON.stringify(s));
  move(s, 'left', zero);
  expect(s).toEqual(copy);
});
