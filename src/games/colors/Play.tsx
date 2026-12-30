import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { useFeedback, type Cue } from '@/shared/feedback';
import { formatNumber, useText } from '@/shared/i18n';
import { recordStats, remove, save } from '@/shared/storage';
import { useTheme } from '@/shared/theme';
import { Body, Button } from '@/shared/ui';

import { saveKey } from '../types';
import { Board, FALL_MS, type Frame } from './Board';
import type { Burst } from './Effects';
import { StarRow } from './LevelList';
import { LEVELS } from './levels';
import { GAME_ID, SAVE_VERSION } from './progress';
import { areNeighbours, outcome, SIZE, starScores, swap, swapped, type Gem, type Power, type State, type Step } from './rules';

const KEY = saveKey(GAME_ID);
const SWAP_MS = 150;
const CLEAR_MS = 280;
const BLAST_MS = 460; // when a power gem goes off
const RIPPLE_MS = 45; // a blast reaches the next cell this much later
const SHUFFLE_MS = 600;

type Shot = Frame & { score: number; cue?: Cue; mixed?: boolean };
const STILL = { clearing: [], made: [], enter: {}, burst: null };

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

let bursts = 0; // tells one burst from the next

/** Where splinters fly, and when: a blast spreads from its middle. */
function burstOf(step: Step, board: Gem[], link: number): Burst {
  const united = new Set(step.made.flatMap((m) => m.from));
  const far = (a: number, b: number) =>
    Math.max(Math.abs((a % SIZE) - (b % SIZE)), Math.abs(Math.floor(a / SIZE) - Math.floor(b / SIZE)));
  const gems = step.cleared.map((id) => {
    const cell = board.findIndex((g) => g.id === id);
    const hits = step.blasts.filter((b) => b.cell === cell || b.reach.includes(cell)).map((b) => far(b.cell, cell));
    return { cell, id, color: board[cell].color, delay: hits.length ? Math.min(...hits) * RIPPLE_MS : 0 };
  });
  // Gems that unite do not shatter, unless nothing else is left to show where the points come from.
  const loose = gems.filter((g) => !united.has(g.id));
  return { key: ++bursts, gems: loose.length ? loose : gems, blasts: step.blasts, gained: step.gained, link };
}

/** Everything to show for a move, in order. */
function shotsFor(before: State, a: number, b: number, steps: Step[], after: State, shuffled: boolean): Shot[] {
  let board = swapped(before.board, a, b);
  let score = before.score;
  const shots: Shot[] = [{ ...STILL, board, score, ms: SWAP_MS, cue: 'move' }];
  steps.forEach((step, i) => {
    const { cleared, made, blasts } = step;
    score += step.gained;
    const burst = burstOf(step, board, i + 1);
    const cue = blasts.length ? 'blast' : made.length ? 'forge' : 'capture';
    shots.push({ ...STILL, board, clearing: cleared, made, burst, score, ms: blasts.length ? BLAST_MS : CLEAR_MS, cue });
    const before = [...board, ...made.map((m) => m.gem)];
    shots.push({ ...STILL, board: step.board, enter: entries(step.board, before), burst, score, ms: FALL_MS });
    board = step.board;
  });
  if (shuffled) shots.push({ ...STILL, board: after.board, score, ms: SHUFFLE_MS, mixed: true });
  return shots;
}

/** Stars won drop in one after another. */
const popIn = (n: number) => ({
  animationName: { '0%': { transform: [{ scale: 0 }, { rotate: '-90deg' }] }, '70%': { transform: [{ scale: 1.4 }, { rotate: '12deg' }] }, '100%': { transform: [{ scale: 1 }, { rotate: '0deg' }] } },
  animationDuration: 460,
  animationDelay: n * 180,
  animationFillMode: 'both' as const,
});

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
  const [news, setNews] = useState<Power | null>(null); // the power gem made last, to say what it does
  const busy = useRef(false); // set at once, before React draws, so that no second move slips in

  const end = shots.length ? null : outcome(state);

  const trySwap = (a: number, b: number) => {
    if (busy.current || asking || outcome(state) !== null) return;
    busy.current = true;
    setSelected(null);
    setMixed(false);
    setNews(null);
    const done = swap(state, a, b, Math.random);
    if (!done) {
      const shot = { ...STILL, score: state.score, ms: SWAP_MS };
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
    if (shot.made.length) setNews(shot.made[0].gem.power ?? null);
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

  const shot: Shot = shots[0] ?? { ...STILL, board: state.board, score: state.score, ms: SWAP_MS };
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
        calm={calm}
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
          <View style={styles.stars} aria-hidden>
            {[1, 2, 3].map((n) => (
              <Animated.Text key={n} style={[styles.star, { color: n <= end ? '#F2B01E' : colors.muted, opacity: n <= end ? 1 : 0.35 }, n <= end && !calm && popIn(n)]}>
                ★
              </Animated.Text>
            ))}
          </View>
          <View style={styles.row}>
            <Button quiet testID="levels" label={t('levels')} onPress={onLeave} style={styles.half} />
            {end === 0 && <Button testID="try-again" label={t('tryAgain')} onPress={() => onStart(level)} style={styles.half} />}
            {end > 0 && level < LEVELS.length && (
              <Button testID="next-level" label={t('nextLevel')} onPress={() => onStart(level + 1)} style={styles.half} />
            )}
          </View>
        </View>
      ) : (
        <View style={styles.tight}>
          <Button quiet testID="levels" label={t('levels')} onPress={() => (fresh ? onLeave() : setAsking(true))} />
          <Body muted testID="note" style={styles.note}>
            {mixed ? t('shuffled') : news ? t(`${news}Does`) : ' '}
          </Body>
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
  tight: { gap: 8 },
  note: { fontSize: 13, lineHeight: 16, minHeight: 32, textAlign: 'center' },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  star: { fontSize: 30, lineHeight: 36 },
  goal: { fontSize: 13 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  bar: { height: 6, borderRadius: 3 },
  result: { fontSize: 20, lineHeight: 28, textAlign: 'center' },
});
