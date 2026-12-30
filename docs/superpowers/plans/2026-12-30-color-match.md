# Color Match Implementation Plan

**Goal:** Add color match: 30 levels of swapping neighbours to line up three or more.

**Spec:** `docs/superpowers/specs/2026-12-30-keloynaymiz-design.md` (Color match). The Global Constraints of `2026-12-30-shell-and-checkers.md` apply.

**Architecture:** `src/games/colors/`. `rules.ts` holds pure rules; a swap returns the final state plus the steps to show. `levels.ts` holds the 30 levels. The screen saves the final state at once, then plays the steps.

## Decisions the spec leaves open

- Clearing scores 10 a gem, times the chain step (first clear x1, the next x2, and so on).
- A level ends when moves run out, or at once when three stars are reached. Stars: the target, 1.3 and 1.6 times the target.
- Home shows the next level to play. Finishing a level counts as played, and as won with at least one star.
- Targets come from a simulated player that always takes the best-looking swap. It must pass level 1 at least 95% of the time and every level at least 30% of the time.
- A gem moves by tapping it and then a neighbour, or by swiping it.
- Six shapes need drawing, so `react-native-svg` is added. `swipe.ts` moves from 2048 to `src/shared/`.

## Review Focus

1. Tapping or swiping while gems are falling: ignored, nothing lost.
2. Closing the app mid-animation: the finished move is kept.
3. A board with no possible swap: reshuffles without costing a move, and never leaves a stuck board.
4. Replaying a level with fewer stars: the better result stays.
5. A damaged save: the level list opens; stars survive.

## Tasks

- [x] 1. Rules and levels, with tests: no ready matches in a new board, clearing, falling, chains, reverting, reshuffling, stars, level pass rates, damaged saves.
- [x] 2. Level list, board, animation, saving, text in three languages, and browser tests, including a 320x568 screen.
