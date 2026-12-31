import { useRef, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { useFeedback } from '@/shared/feedback';
import { useText } from '@/shared/i18n';

import type { Slide } from '../duel/Board';
import { MatchFrame, resultText, type MatchProps } from '../duel/MatchFrame';
import { sideOf } from '../duel/party';
import { useShown } from '../duel/useShown';
import { BoardView } from './BoardView';
import { STEP_MS, type Update } from './party';
import { legalMoves, result, type Move, type State } from './rules';

/** A move on its way. */
type Going = { ms: number; slide: Slide; move: Move };
/** The person's choice so far: a piece, and the landing squares already tapped. */
type Picked = { from: number; path: number[] };

const startsWith = (path: number[], head: number[]) => head.every((c, i) => path[i] === c);

/** The board and everything one player sees and does. */
export function Match(props: MatchProps<Update, Move>) {
  const { source, quit, again, exit, pause, shared = false, waitText } = props;
  const t = useText();
  const feedback = useFeedback();
  const stepMs = useReducedMotion() ? 0 : STEP_MS;

  const [picked, setPicked] = useState<Picked | null>(null);
  const [last, setLast] = useState<number[]>([]);
  const visited = useRef(0); // steps of this player's move that were already tapped through

  const { update, going } = useShown<Update, Going>(source, {
    start: ({ move }, now) => {
      const id = move && now.table.board.pieces.find((p) => p.cell === move.from)?.id;
      setPicked(null);
      if (!move || id === undefined || id === null) return null;
      const path = move.path.slice(visited.current);
      visited.current = 0;
      feedback(move.captured.length ? 'capture' : 'move');
      return { ms: path.length * stepMs, slide: { id, path, stepMs }, move };
    },
    end: ({ move }, next) => {
      setLast([move.from, move.path.at(-1)!]);
      const winner = result(next.table.board);
      if (winner === 'w' || winner === 'b') feedback(shared || winner === mine ? 'win' : 'lose');
    },
  });

  const state = update.table.board;
  const mine = sideOf(update, update.me);
  const end = result(state);
  const moves = end === null ? legalMoves(state) : [];
  const mustCapture = moves.length > 0 && moves[0].captured.length > 0;

  const play = (move: Move, steps = 0) => {
    visited.current = steps;
    source.act(move);
  };

  const statusOf = (now: State) => {
    const mustTake = !!legalMoves(now)[0]?.captured.length;
    const white = now.turn === 'w';
    if (shared) return t(mustTake ? (white ? 'whiteCapture' : 'blackCapture') : white ? 'whiteTurn' : 'blackTurn');
    if (now.turn !== mine) return waitText;
    return t(mustTake ? 'mustCapture' : 'yourTurn');
  };

  const fitting = picked ? moves.filter((m) => m.from === picked.from && startsWith(m.path, picked.path)) : [];
  const step = picked?.path.length ?? 0;

  const tap = (cell: number) => {
    const onward = fitting.filter((m) => m.path[step] === cell);
    if (picked && onward.length) {
      const whole = onward.find((m) => m.path.length === step + 1);
      if (whole) play(whole, step);
      else setPicked({ from: picked.from, path: [...picked.path, cell] });
      return;
    }
    // Tapping where a capture ends plays all of it, if every way there takes the same pieces.
    const ending = fitting.filter((m) => m.path.at(-1) === cell);
    const taken = new Set(ending.map((m) => [...m.captured].sort().join()));
    if (taken.size === 1) return play(ending[0], step);
    if (moves.some((m) => m.from === cell)) setPicked({ from: cell, path: [] });
  };

  // Halfway through a capture, show the piece where it has got to and fade what it has taken.
  const reached = picked?.path.at(-1);
  const pieces =
    reached === undefined ? state.pieces : state.pieces.map((p) => (p.cell === picked!.from ? { ...p, cell: reached } : p));
  const takenSoFar = going ? going.move.captured : (fitting[0]?.captured.slice(0, step) ?? []);

  return (
    <MatchFrame
      quit={quit}
      again={again}
      exit={exit}
      pause={pause}
      status={statusOf((going?.next ?? update).table.board)}
      ended={end && { text: t(resultText(end, shared ? null : mine)) }}
      board={(asking) => {
        const canTap = end === null && !going && !pause && !asking && (shared || state.turn === mine);
        return (
          <BoardView
            pieces={pieces}
            flipped={!shared && mine === 'b'}
            slide={going?.slide ?? null}
            selected={picked ? (reached ?? picked.from) : null}
            targets={canTap ? fitting.map((m) => m.path[step]) : []}
            must={canTap && mustCapture && !picked ? [...new Set(moves.map((m) => m.from))] : []}
            last={picked ? [] : last}
            faded={takenSoFar}
            onTap={(cell) => canTap && tap(cell)}
          />
        );
      }}
    />
  );
}
