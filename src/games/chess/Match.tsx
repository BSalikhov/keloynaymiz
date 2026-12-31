import { useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { useFeedback } from '@/shared/feedback';
import { useText, type TextKey } from '@/shared/i18n';

import type { Slide } from '../duel/Board';
import { MatchFrame, resultText, type MatchProps } from '../duel/MatchFrame';
import { sideOf } from '../duel/party';
import { useShown } from '../duel/useShown';
import { BoardView } from './BoardView';
import { MOVE_MS, type Update } from './party';
import { castled, inCheck, legalMoves, outcome, result, takenAt, type Move, type State, type Why } from './rules';

/** A move on its way. */
type Going = { ms: number; slides: Slide[]; taken: number | null; move: Move };

const WHY: Record<Why, TextKey> = {
  mate: 'whyMate',
  stalemate: 'whyStalemate',
  repeated: 'whyRepeated',
  fifty: 'whyFifty',
  material: 'whyMaterial',
};

/** The board and everything one player sees and does. */
export function Match(props: MatchProps<Update, Move>) {
  const { source, quit, again, exit, pause, shared = false, waitText } = props;
  const t = useText();
  const feedback = useFeedback();
  const ms = useReducedMotion() ? 0 : MOVE_MS;

  const [picked, setPicked] = useState<number | null>(null);
  /** Where the picked pawn goes, while the player decides what it becomes. */
  const [promoteAt, setPromoteAt] = useState<number | null>(null);
  const [last, setLast] = useState<number[]>([]);

  const { update, going } = useShown<Update, Going>(source, {
    start: ({ move }, now) => {
      const { board } = now.table;
      setPicked(null);
      setPromoteAt(null);
      if (!move) return null;
      const slides = [move, castled(board, move)].flatMap((way) => {
        const id = way && board.pieces.find((p) => p.cell === way.from)?.id;
        return way && id !== undefined && id !== null ? [{ id, path: [way.to], stepMs: ms }] : [];
      });
      if (!slides.length) return null;
      const taken = takenAt(board, move);
      feedback(taken === null ? 'move' : 'capture');
      return { ms, slides, taken, move };
    },
    end: ({ move }, next) => {
      setLast([move.from, move.to]);
      const winner = result(next.table.board);
      if (winner === 'w' || winner === 'b') feedback(shared || winner === mine ? 'win' : 'lose');
    },
  });

  const state = update.table.board;
  const mine = sideOf(update, update.me);
  const end = outcome(state);
  const moves = end ? [] : legalMoves(state);
  const fitting = moves.filter((m) => m.from === picked);
  const check = inCheck(state);

  const statusOf = (now: State) => {
    const who = shared ? t(now.turn === 'w' ? 'whiteTurn' : 'blackTurn') : now.turn === mine ? t('yourTurn') : waitText;
    return (shared || now.turn === mine) && inCheck(now) ? `${t('check')} ${who}` : who;
  };

  const tap = (cell: number) => {
    const fits = fitting.filter((m) => m.to === cell);
    if (fits.length > 1) setPromoteAt(cell);
    else if (fits.length === 1) source.act(fits[0]);
    else setPicked(cell !== picked && moves.some((m) => m.from === cell) ? cell : null);
  };
  const promote = (kind: Move['promote'] | null) => {
    const move = fitting.find((m) => m.to === promoteAt && m.promote === kind);
    setPromoteAt(null);
    if (move) source.act(move);
  };

  return (
    <MatchFrame
      quit={quit}
      again={again}
      exit={exit}
      pause={pause}
      status={statusOf((going?.next ?? update).table.board)}
      ended={end && { text: t(resultText(end.winner, shared ? null : mine)), why: t(WHY[end.why]) }}
      board={(asking) => {
        const canTap = !end && !going && !pause && !asking && (shared || state.turn === mine);
        return (
          <BoardView
            pieces={state.pieces}
            flipped={!shared && mine === 'b'}
            slides={going?.slides ?? []}
            selected={picked}
            targets={canTap ? fitting.map((m) => m.to) : []}
            last={last}
            faded={going && going.taken !== null ? [going.taken] : []}
            checked={check && !going ? state.pieces.find((p) => p.kind === 'k' && p.side === state.turn)!.cell : null}
            promoting={canTap && promoteAt !== null ? state.turn : null}
            onTap={(cell) => canTap && tap(cell)}
            onPromote={promote}
          />
        );
      }}
    />
  );
}
