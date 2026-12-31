import { Position } from './position';

/** Counts all games of `depth` moves; the right numbers are well known. */
function count(p: Position, depth: number): number {
  let n = 0;
  for (const m of p.moves()) {
    if (!p.play(m)) continue;
    n += depth === 1 ? 1 : count(p, depth - 1);
    p.back();
  }
  return n;
}

test.each([
  ['the start', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -', [20, 400, 8902]],
  ['castling, pins and promotions', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -', [48, 2039, 97862]],
  ['en passant and pins along a row', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -', [14, 191, 2812, 43238]],
  ['promotions with check', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -', [6, 264, 9467]],
  ['a knight that forks', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ -', [44, 1486, 62379]],
  ['a middle game', 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - -', [46, 2079, 89890]],
])('finds exactly the known number of moves: %s', (_, fen, counts) => {
  const p = new Position(fen);
  counts.forEach((n, i) => expect(count(p, i + 1)).toBe(n));
  expect(p.fen()).toBe(fen); // everything was taken back
});

test('moving on and back keeps the number that stands for a position right', () => {
  const p = new Position('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -');
  const walk = (depth: number) => {
    expect(p.key()).toBe(new Position(p.fen()).key());
    if (depth === 0) return;
    for (const m of p.moves()) {
      if (!p.play(m)) continue;
      walk(depth - 1);
      p.back();
    }
  };
  walk(2);
});
