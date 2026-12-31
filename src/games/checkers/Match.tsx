import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useFeedback } from '@/shared/feedback';
import type { Again, BoardProps } from '@/shared/friends/party';
import { useText, type TextKey } from '@/shared/i18n';
import { useTheme } from '@/shared/theme';
import { Body, Button } from '@/shared/ui';

import { BoardView, type Slide } from './BoardView';
import { sideOf, STEP_MS, type Update } from './party';
import { legalMoves, result, type Move, type Side, type State } from './rules';

/** `mine` is null when both players look at this phone. */
function resultText(end: Side | 'draw', mine: Side | null): TextKey {
  if (end === 'draw') return 'draw';
  if (mine === null) return end === 'w' ? 'whiteWon' : 'blackWon';
  return end === mine ? 'youWon' : 'youLost';
}

/** A move on its way: `state` is shown until the slide ends, then `next`. */
type Going = { slide: Slide; move: Move; next: Update };
/** The person's choice so far: a piece, and the landing squares already tapped. */
type Picked = { from: number; path: number[] };

const startsWith = (path: number[], head: number[]) => head.every((c, i) => path[i] === c);

/**
 * The board and everything one player sees and does. With `shared`, two people use this phone.
 * Without `again`, there is only one button at the end.
 */
export function Match(
  props: Omit<BoardProps<Update, Move>, 'nameOf' | 'again' | 'dealt'> & {
    again?: Again;
    shared?: boolean;
    /** Shown while the other side is to move. */
    waitText: string;
  },
) {
  const { source, quit, again, exit, pause, shared = false, waitText } = props;
  const t = useText();
  const { colors, display } = useTheme();
  const feedback = useFeedback();
  const stepMs = useReducedMotion() ? 0 : STEP_MS;

  const [update, setUpdate] = useState(() => source.current());
  const [going, setGoing] = useState<Going | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [last, setLast] = useState<number[]>([]);
  const [asking, setAsking] = useState(false);

  const waiting = useRef<Update[]>([]); // moves that came in while a piece is sliding
  const sliding = useRef(false);
  const visited = useRef(0); // steps of this player's move that were already tapped through

  const state = update.table.board;
  const mine = sideOf(update, update.me);
  const end = result(state);
  const moves = end === null ? legalMoves(state) : [];
  const canTap = end === null && !going && !pause && !asking && (shared || state.turn === mine);
  const mustCapture = moves.length > 0 && moves[0].captured.length > 0;

  const show = (next: Update) => {
    if (sliding.current) {
      waiting.current.push(next);
      return;
    }
    const { move } = next;
    const id = move && state.pieces.find((p) => p.cell === move.from)?.id;
    setPicked(null);
    if (!move || id === undefined || id === null) return setUpdate(next);
    sliding.current = true;
    setGoing({ move, next, slide: { id, path: move.path.slice(visited.current), stepMs } });
    visited.current = 0;
    feedback(move.captured.length ? 'capture' : 'move');
  };
  const latest = useRef(show);
  useEffect(() => {
    latest.current = show;
  });
  useEffect(() => source.listen((next) => latest.current(next)), [source]);

  const play = (move: Move, steps = 0) => {
    visited.current = steps;
    source.act(move);
  };

  useEffect(() => {
    if (!going) return;
    const { slide, move, next } = going;
    const timer = setTimeout(() => {
      setUpdate(next);
      setLast([move.from, move.path.at(-1)!]);
      setGoing(null);
      const winner = result(next.table.board);
      if (winner === 'w' || winner === 'b') feedback(shared || winner === mine ? 'win' : 'lose');
    }, slide.path.length * slide.stepMs);
    return () => clearTimeout(timer);
    // Only a new move starts the clock; the other values are read when it ends.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [going]);

  // Once a slide has been drawn to its end, the next move that has come in is shown.
  useEffect(() => {
    if (going) return;
    sliding.current = false;
    const next = waiting.current.shift();
    if (next) latest.current(next);
  }, [going, update]);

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
    if (!canTap) return;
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
    <>
      <View style={styles.game}>
        <View style={styles.above}>
          {end === null ? (
            <Body testID="status">{statusOf((going?.next ?? update).table.board)}</Body>
          ) : (
            <Text testID="result" role="alert" style={[styles.result, { color: colors.text, fontFamily: display }]}>
              {t(resultText(end, shared ? null : mine))}
            </Text>
          )}
        </View>
        <BoardView
          pieces={pieces}
          flipped={!shared && mine === 'b'}
          slide={going?.slide ?? null}
          selected={picked ? (reached ?? picked.from) : null}
          targets={canTap ? fitting.map((m) => m.path[step]) : []}
          must={canTap && mustCapture && !picked ? [...new Set(moves.map((m) => m.from))] : []}
          last={picked ? [] : last}
          faded={takenSoFar}
          onTap={tap}
        />
        <View style={styles.below}>
          {asking && end === null ? (
            <>
              <Body testID="quit-question">{quit.question}</Body>
              <View style={styles.row}>
                <Button quiet testID="cancel-new" label={t('keepPlaying')} onPress={() => setAsking(false)} style={styles.share} />
                <Button testID="confirm-new" label={quit.confirm} onPress={quit.run} style={styles.share} />
              </View>
            </>
          ) : (
            <>
              {end !== null && again?.status && (
                <Body muted testID="again-status" style={styles.wait}>
                  {again.status}
                </Body>
              )}
              <View style={styles.row}>
                <Button
                  quiet={end === null || again !== undefined}
                  testID="new-game"
                  label={end === null ? quit.label : exit.label}
                  onPress={() => (end === null ? setAsking(true) : exit.run())}
                  style={styles.half}
                />
                {end !== null && again && !again.asked && (
                  <Button testID="play-again" label={t('playAgain')} onPress={again.ask} style={styles.half} />
                )}
                {end !== null && again?.asked && again.now && (
                  <Button testID="start-now" label={t('startNow')} onPress={again.now} style={styles.half} />
                )}
              </View>
            </>
          )}
        </View>
      </View>
      {pause && end === null && <View style={styles.pause}>{pause}</View>}
    </>
  );
}

/** How far the board reaches into the page's side margins of 16. */
const WIDER = 12;

const styles = StyleSheet.create({
  game: { flex: 1, marginHorizontal: -WIDER },
  // The board sits between two equal parts. Their least heights hold the most they ever show, so it never moves.
  above: { flex: 1, minHeight: 40, paddingHorizontal: WIDER, paddingBottom: 8, alignItems: 'center', justifyContent: 'flex-end' },
  below: { flex: 1, minHeight: 120, paddingHorizontal: WIDER, paddingTop: 12, gap: 12, justifyContent: 'flex-end' },
  result: { fontSize: 22, lineHeight: 32 },
  row: { flexDirection: 'row', gap: 12 },
  wait: { textAlign: 'center' },
  pause: { position: 'absolute', inset: 0, zIndex: 100 },
  half: { flex: 1, paddingHorizontal: 8 },
  // The longer label gets more room, so that both stay on one line on a small phone.
  share: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', paddingHorizontal: 6 },
});
