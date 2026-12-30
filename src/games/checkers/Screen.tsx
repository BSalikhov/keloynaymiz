import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useFeedback } from '@/shared/feedback';
import { HelpButton } from '@/shared/HelpButton';
import { useText, type TextKey } from '@/shared/i18n';
import { load, recordStats, remove, save } from '@/shared/storage';
import { useTheme } from '@/shared/theme';
import { Body, Button, Page } from '@/shared/ui';

import { saveKey } from '../types';
import { chooseMove } from './ai';
import { BoardView, type Slide } from './BoardView';
import { applyMove, legalMoves, newGame, result, type Move, type Side, type State } from './rules';
import { GAME_ID, isSave, SAVE_VERSION, type Mode, type Save } from './save';
import { Setup } from './Setup';

const KEY = saveKey(GAME_ID);
const STEP_MS = 180;
const COMPUTER_PAUSE_MS = 250; // so its reply does not feel like part of your move

export function Screen() {
  const t = useText();
  const [game, setGame] = useState<Save | null | 'loading'>('loading');

  useEffect(() => {
    void load(KEY, SAVE_VERSION, isSave).then(setGame);
  }, []);

  const start = (mode: Mode) => {
    const next = { state: newGame(), mode };
    void save(KEY, SAVE_VERSION, next);
    setGame(next);
  };
  const leave = () => {
    void remove(KEY);
    setGame(null);
  };

  return (
    <Page title={t('checkers')} scroll={game === null} right={<HelpButton gameId={GAME_ID} />}>
      {game === 'loading' ? null : game ? <Play initial={game} onNewGame={leave} /> : <Setup onStart={start} />}
    </Page>
  );
}

/** Saves the position right away, before it is animated. */
function store(state: State, mode: Mode) {
  const end = result(state);
  if (end === null) return void save(KEY, SAVE_VERSION, { state, mode });
  void remove(KEY);
  if (mode.kind === 'computer') void recordStats(GAME_ID, { played: 1, won: end === mode.human ? 1 : 0 });
}

function statusText(state: State, mode: Mode): TextKey {
  const mustCapture = !!legalMoves(state)[0]?.captured.length;
  const white = state.turn === 'w';
  if (mode.kind === 'friend') {
    if (mustCapture) return white ? 'whiteCapture' : 'blackCapture';
    return white ? 'whiteTurn' : 'blackTurn';
  }
  if (state.turn !== mode.human) return 'thinking';
  return mustCapture ? 'mustCapture' : 'yourTurn';
}

function resultText(end: Side | 'draw', mode: Mode): TextKey {
  if (end === 'draw') return 'draw';
  if (mode.kind === 'friend') return end === 'w' ? 'whiteWon' : 'blackWon';
  return end === mode.human ? 'youWon' : 'youLost';
}

/** A move on its way: `state` is shown until the slide ends, then `next`. */
type Going = { slide: Slide; move: Move; next: State };
/** The person's choice so far: a piece, and the landing squares already tapped. */
type Picked = { from: number; path: number[] };

const startsWith = (path: number[], head: number[]) => head.every((c, i) => path[i] === c);

function Play({ initial, onNewGame }: { initial: Save; onNewGame(): void }) {
  const { mode } = initial;
  const t = useText();
  const { colors, display } = useTheme();
  const feedback = useFeedback();
  const stepMs = useReducedMotion() ? 0 : STEP_MS;

  const [state, setState] = useState(initial.state);
  const [going, setGoing] = useState<Going | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [last, setLast] = useState<number[]>([]);
  const [asking, setAsking] = useState(false);

  const end = result(state);
  const moves = end === null ? legalMoves(state) : [];
  const computersTurn = mode.kind === 'computer' && state.turn !== mode.human;
  const canTap = end === null && !going && !computersTurn;
  const mustCapture = moves.length > 0 && moves[0].captured.length > 0;

  const play = (move: Move, visited = 0) => {
    const next = applyMove(state, move);
    const id = state.pieces.find((p) => p.cell === move.from)!.id;
    store(next, mode);
    setPicked(null);
    setGoing({ move, next, slide: { id, path: move.path.slice(visited), stepMs } });
    feedback(move.captured.length ? 'capture' : 'move');
  };

  useEffect(() => {
    if (!going) return;
    const { slide, move, next } = going;
    const timer = setTimeout(() => {
      setState(next);
      setLast([move.from, move.path.at(-1)!]);
      setGoing(null);
      const winner = result(next);
      if (winner === 'w' || winner === 'b') feedback(mode.kind === 'friend' || winner === mode.human ? 'win' : 'lose');
    }, slide.path.length * slide.stepMs);
    return () => clearTimeout(timer);
    // Only a new move starts the clock; the other values are read when it ends.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [going]);

  useEffect(() => {
    if (!computersTurn || going || end !== null) return;
    const timer = setTimeout(() => play(chooseMove(state, mode.level, Math.random)), COMPUTER_PAUSE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, going, computersTurn, end]);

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
      <View style={styles.status}>
        {end === null ? (
          <Body testID="status">{t(statusText(going?.next ?? state, mode))}</Body>
        ) : (
          <Text testID="result" role="alert" style={[styles.result, { color: colors.text, fontFamily: display }]}>
            {t(resultText(end, mode))}
          </Text>
        )}
      </View>
      <BoardView
        pieces={pieces}
        flipped={mode.kind === 'computer' && mode.human === 'b'}
        slide={going?.slide ?? null}
        selected={picked ? (reached ?? picked.from) : null}
        targets={canTap ? fitting.map((m) => m.path[step]) : []}
        must={canTap && mustCapture && !picked ? [...new Set(moves.map((m) => m.from))] : []}
        last={picked ? [] : last}
        faded={takenSoFar}
        onTap={tap}
      />
      {asking && end === null ? (
        <View style={styles.ask}>
          <Body>{t('newGameAsk')}</Body>
          <View style={styles.row}>
            <Button quiet testID="cancel-new" label={t('keepPlaying')} onPress={() => setAsking(false)} style={styles.half} />
            <Button testID="confirm-new" label={t('startOver')} onPress={onNewGame} style={styles.half} />
          </View>
        </View>
      ) : (
        <Button
          quiet={end === null}
          testID="new-game"
          label={t('newGame')}
          onPress={() => (end === null ? setAsking(true) : onNewGame())}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  status: { minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  result: { fontSize: 22, lineHeight: 32 },
  ask: { gap: 12 },
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1, paddingHorizontal: 8 },
});
