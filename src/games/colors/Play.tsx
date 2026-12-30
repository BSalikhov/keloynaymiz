import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useFeedback, type Cue } from '@/shared/feedback';
import { formatNumber, useText } from '@/shared/i18n';
import { recordStats, remove, save } from '@/shared/storage';
import { useTheme } from '@/shared/theme';
import { Body, Button } from '@/shared/ui';

import { saveKey } from '../types';
import { Board, type Frame } from './Board';
import { StarRow } from './LevelList';
import { LEVELS } from './levels';
import { GAME_ID, SAVE_VERSION } from './progress';
import { areNeighbours, outcome, SIZE, starScores, swap, swapped, type Gem, type State, type Step } from './rules';

const KEY = saveKey(GAME_ID);
const SWAP_MS = 150;
const CLEAR_MS = 200;
const FALL_MS = 260;
const SHUFFLE_MS = 600;

type Shot = Frame & { score: number; cue?: Cue; mixed?: boolean };

/** Where each new gem starts: as far above the board as its column has new gems. */
function entries(board: Gem[], before: Gem[]): Record<number, number> {
  const known = new Set(before.map((g) => g.id));
  const enter: Record<number, number> = {};
  for (let col = 0; col < SIZE; col++) {
    const rows = Array.from({ length: SIZE }, (_, r) => r).filter((r) => !known.has(board[r * SIZE + col].id));
    for (const r of rows) enter[board[r * SIZE + col].id] = r - rows.length;
  }
  return enter;
}

/** Everything to show for a move, in order. */
function shotsFor(before: State, a: number, b: number, steps: Step[], after: State, shuffled: boolean): Shot[] {
  let board = swapped(before.board, a, b);
  let score = before.score;
  const still = { clearing: [], enter: {} };
  const shots: Shot[] = [{ ...still, board, score, ms: SWAP_MS, cue: 'move' }];
  for (const step of steps) {
    score += step.gained;
    shots.push({ board, clearing: step.cleared, enter: {}, score, ms: CLEAR_MS, cue: 'capture' });
    shots.push({ board: step.board, clearing: [], enter: entries(step.board, board), score, ms: FALL_MS });
    board = step.board;
  }
  if (shuffled) shots.push({ ...still, board: after.board, score, ms: SHUFFLE_MS, mixed: true });
  return shots;
}

export function Play(props: {
  initial: State;
  fresh: boolean;
  onStart(level: number): void;
  onLeave(): void;
  onFinish(level: number, stars: number): void;
}) {
  const { initial, onStart, onLeave, onFinish } = props;
  const { level } = initial;
  const t = useText();
  const { colors, display, radius } = useTheme();
  const feedback = useFeedback();
  const calm = useReducedMotion();

  const [state, setState] = useState(initial);
  const [fresh, setFresh] = useState(props.fresh);
  const [shots, setShots] = useState<Shot[]>([]); // still to be shown; the first is on screen
  const [selected, setSelected] = useState<number | null>(null);
  const [asking, setAsking] = useState(false);
  const [mixed, setMixed] = useState(false);
  const busy = useRef(false); // set at once, before React draws, so that no second move slips in

  const end = shots.length ? null : outcome(state);

  const trySwap = (a: number, b: number) => {
    if (busy.current || asking || outcome(state) !== null) return;
    busy.current = true;
    setSelected(null);
    setMixed(false);
    const done = swap(state, a, b, Math.random);
    if (!done) {
      const shot = { clearing: [], enter: {}, score: state.score, ms: SWAP_MS };
      setShots([
        { ...shot, board: swapped(state.board, a, b), cue: 'move' },
        { ...shot, board: state.board },
      ]);
      return;
    }
    const { state: next, steps, shuffled } = done;
    const stars = outcome(next);
    if (stars === null) {
      void save(KEY, SAVE_VERSION, next);
    } else {
      void remove(KEY);
      void recordStats(GAME_ID, { played: 1, won: stars > 0 ? 1 : 0, best: stars > 0 ? level : 0 });
      onFinish(level, stars);
    }
    setFresh(false);
    setState(next);
    setShots(shotsFor(state, a, b, steps, next, shuffled));
  };

  useEffect(() => {
    if (!shots.length) {
      if (busy.current && outcome(state) !== null) feedback(outcome(state) ? 'win' : 'lose');
      busy.current = false;
      return;
    }
    const [shot, ...rest] = shots;
    if (shot.cue) feedback(shot.cue);
    if (shot.mixed) setMixed(true);
    const timer = setTimeout(() => setShots(rest), shot.ms);
    return () => clearTimeout(timer);
    // Each shot starts the next one; the other values are read when it does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shots]);

  const tap = (cell: number) => {
    if (busy.current || asking || end !== null) return;
    if (selected === null) setSelected(cell);
    else if (selected === cell) setSelected(null);
    else if (areNeighbours(selected, cell)) trySwap(selected, cell);
    else setSelected(cell);
  };

  const shot: Shot = shots[0] ?? { board: state.board, clearing: [], enter: {}, score: state.score, ms: SWAP_MS };
  const steps = starScores(level);
  const stars = steps.filter((s) => shot.score >= s).length;
  const goal = steps[Math.min(stars, 2)];

  return (
    <>
      <View style={styles.row}>
        <View style={[styles.card, { backgroundColor: colors.surface, borderRadius: radius }]}>
          <Body muted style={styles.label}>
            {t('moves')}
          </Body>
          <Text testID="moves" style={[styles.value, { color: colors.text, fontFamily: display }]}>
            {state.moves}
          </Text>
        </View>
        <View style={[styles.card, styles.wide, { backgroundColor: colors.surface, borderRadius: radius }]}>
          <View style={styles.between}>
            <Body muted style={styles.label}>
              {t('score')}
            </Body>
            <StarRow count={stars} size={14} />
          </View>
          <Text style={[styles.value, { color: colors.text, fontFamily: display }]}>
            <Text testID="score">{formatNumber(shot.score)}</Text>
            <Text style={[styles.goal, { color: colors.muted }]}>{` / ${formatNumber(goal)}`}</Text>
          </Text>
          <View style={[styles.track, { backgroundColor: colors.background }]}>
            <View style={[styles.bar, { backgroundColor: colors.accent, width: `${Math.min(100, (shot.score / goal) * 100)}%` }]} />
          </View>
        </View>
      </View>
      <Board
        frame={calm ? { ...shot, ms: 0 } : shot}
        busy={shots.length > 0}
        selected={selected}
        onTap={tap}
        onSwipe={trySwap}
      />
      {asking ? (
        <View style={styles.group}>
          <Body>{t('giveUpAsk')}</Body>
          <View style={styles.row}>
            <Button quiet testID="cancel-new" label={t('keepPlaying')} onPress={() => setAsking(false)} style={styles.half} />
            <Button testID="confirm-new" label={t('levels')} onPress={onLeave} style={styles.half} />
          </View>
        </View>
      ) : end !== null ? (
        <View style={styles.group}>
          <Text testID="result" role="alert" style={[styles.result, { color: colors.text, fontFamily: display }]}>
            {t(end ? 'levelDone' : 'levelFailed')}
          </Text>
          <View style={styles.row}>
            <Button quiet testID="levels" label={t('levels')} onPress={onLeave} style={styles.half} />
            {end === 0 && <Button testID="try-again" label={t('tryAgain')} onPress={() => onStart(level)} style={styles.half} />}
            {end > 0 && level < LEVELS.length && (
              <Button testID="next-level" label={t('nextLevel')} onPress={() => onStart(level + 1)} style={styles.half} />
            )}
          </View>
        </View>
      ) : (
        <View style={styles.group}>
          <Button quiet testID="levels" label={t('levels')} onPress={() => (fresh ? onLeave() : setAsking(true))} />
          {mixed && <Body muted>{t('shuffled')}</Body>}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1, paddingHorizontal: 8 },
  group: { gap: 12 },
  card: { flex: 1, paddingVertical: 8, paddingHorizontal: 14 },
  wide: { flex: 2.4 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 13, lineHeight: 18 },
  value: { fontSize: 20, lineHeight: 28 },
  goal: { fontSize: 13 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  bar: { height: 6, borderRadius: 3 },
  result: { fontSize: 20, lineHeight: 28, textAlign: 'center' },
});
