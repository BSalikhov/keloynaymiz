import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { useFeedback, usePrepared } from '@/shared/feedback';
import { formatNumber, useText } from '@/shared/i18n';
import { recordStats, remove, save } from '@/shared/storage';
import { useTheme } from '@/shared/theme';
import { Body, Button } from '@/shared/ui';

import { saveKey } from '../types';
import { Board } from './Board';
import { StarRow } from './LevelList';
import { LEVELS } from './levels';
import { GAME_ID, SAVE_VERSION } from './progress';
import { allSwaps, areNeighbours, outcome, starScores, swap, type Power, type State } from './rules';
import { dealt, refused, shotsFor, STILL, SWAP_MS, TOUCH, wiggleOf, type Shot } from './shots';
import { RISE_MS, showFor } from './show';

const KEY = saveKey(GAME_ID);
const HINT_MS = 8000; // after this long without a move, two gems that can be swapped stir
const FEW = 3; // moves left that call for attention
const STAR_MS = 240;
/** Stars won drop in one after another. */
const popIn = (n: number) => ({
  animationName: { '0%': { transform: [{ scale: 0 }, { rotate: '-90deg' }] }, '70%': { transform: [{ scale: 1.4 }, { rotate: '12deg' }] }, '100%': { transform: [{ scale: 1 }, { rotate: '0deg' }] } },
  animationDuration: 460,
  animationDelay: STAR_MS * n,
  animationFillMode: 'both' as const,
});

const BEAT = {
  animationName: { '0%': { transform: [{ scale: 1 }] }, '35%': { transform: [{ scale: 1.45 }] }, '100%': { transform: [{ scale: 1 }] } },
  animationDuration: 420,
  animationTimingFunction: 'ease-out' as const,
};
const FILL = { transitionProperty: 'width' as const, transitionDuration: 420, transitionTimingFunction: 'ease-out' as const };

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
  const [shots, setShots] = useState<Shot[]>(() => (props.fresh && !calm ? dealt(initial) : [])); // still to be shown; the first is on screen
  const [selected, setSelected] = useState<number | null>(null);
  const [asking, setAsking] = useState(false);
  const [mixed, setMixed] = useState(false);
  const [news, setNews] = useState<Power | null>(null); // the power gem made last, to say what it does
  const [hint, setHint] = useState<Shot['wiggle']>(null);
  const busy = useRef(shots.length > 0); // set at once, before React draws, so that no second move slips in

  const end = shots.length ? null : outcome(state);

  const trySwap = (a: number, b: number) => {
    if (busy.current || asking || outcome(state) !== null) return;
    busy.current = true;
    setSelected(null);
    setMixed(false);
    setNews(null);
    const done = swap(state, a, b, Math.random);
    if (!done) {
      setShots(refused(state, a, b));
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
    shot.cues.forEach(feedback);
    if (shot.mixed) setMixed(true);
    if (shot.made.length) setNews(shot.made[0].gem.power ?? null);
    const landing = shot.lands ? setTimeout(() => feedback('land'), shot.ms * TOUCH) : undefined;
    const timer = setTimeout(() => setShots(rest), shot.ms);
    return () => {
      clearTimeout(timer);
      clearTimeout(landing);
    };
    // Each shot starts the next one; the other values are read when it does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shots]);

  usePrepared();

  const idle = !calm && end === null && !shots.length && !asking && selected === null;
  useEffect(() => {
    if (!idle) return;
    const timer = setInterval(() => {
      const options = allSwaps(state.board);
      const [a, b] = options[Math.floor(Math.random() * options.length)];
      setHint(wiggleOf(state.board[a].id, state.board[b].id));
    }, HINT_MS);
    return () => clearInterval(timer);
  }, [idle, state]);

  // The show is heard as well: each shell opens with a crack, and each star won rings.
  const won = end ?? 0;
  useEffect(() => {
    if (!won) return;
    const plan = calm ? [] : showFor(won).map((s) => setTimeout(() => feedback('shell'), s.at + RISE_MS));
    const launches = calm ? [] : showFor(won).map((s) => setTimeout(() => feedback('rocket'), s.at));
    const stars = calm ? [] : Array.from({ length: won }, (_, i) => setTimeout(() => feedback('star'), STAR_MS * (i + 1)));
    return () => [...plan, ...launches, ...stars].forEach(clearTimeout);
    // Once, when the level is won.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [won]);

  const tap = (cell: number) => {
    if (busy.current || asking || end !== null) return;
    if (selected !== cell && (selected === null || !areNeighbours(selected, cell))) feedback('pick');
    if (selected === null) setSelected(cell);
    else if (selected === cell) setSelected(null);
    else if (areNeighbours(selected, cell)) trySwap(selected, cell);
    else setSelected(cell);
  };

  const shot: Shot = shots[0] ?? { ...STILL, board: state.board, score: state.score, ms: SWAP_MS };
  const steps = starScores(level);
  const stars = steps.filter((s) => shot.score >= s).length;
  const goal = steps[Math.min(stars, 2)];
  // A star reached during play is heard and seen at once; at the end the big ones take over.
  const reached = useRef(stars);
  useEffect(() => {
    if (stars > reached.current) feedback('star');
    reached.current = stars;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stars]);
  const few = end === null && state.moves <= FEW;

  return (
    <>
      <View style={styles.row}>
        <View style={[styles.card, { backgroundColor: colors.surface, borderRadius: radius }]}>
          <Body muted style={styles.label}>
            {t('moves')}
          </Body>
          <Animated.Text
            key={few ? state.moves : 'many'}
            testID="moves"
            style={[styles.value, styles.moves, { color: few ? colors.accent : colors.text, fontFamily: display }, few && !calm && BEAT]}
          >
            {state.moves}
          </Animated.Text>
        </View>
        <View style={[styles.card, styles.wide, { backgroundColor: colors.surface, borderRadius: radius }]}>
          <View style={styles.between}>
            <Body muted style={styles.label}>
              {t('score')}
            </Body>
            <Animated.View key={stars} style={stars > 0 && !calm && BEAT}>
              <StarRow count={stars} size={14} />
            </Animated.View>
          </View>
          <Text style={[styles.value, { color: colors.text, fontFamily: display }]}>
            <Text testID="score">{formatNumber(shot.score)}</Text>
            <Text style={[styles.goal, { color: colors.muted }]}>{` / ${formatNumber(goal)}`}</Text>
          </Text>
          <View style={[styles.track, { backgroundColor: colors.background }]}>
            <Animated.View style={[styles.bar, !calm && FILL, { backgroundColor: colors.accent, width: `${Math.min(100, (shot.score / goal) * 100)}%` }]} />
          </View>
        </View>
      </View>
      <Board
        frame={calm ? { ...shot, ms: 0, wiggle: null } : shots.length ? shot : { ...shot, wiggle: hint }}
        ending={end}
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
  moves: { alignSelf: 'flex-start' },
  tight: { gap: 8 },
  note: { fontSize: 13, lineHeight: 16, minHeight: 32, textAlign: 'center' },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  star: { fontSize: 30, lineHeight: 36 },
  goal: { fontSize: 13 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  bar: { height: 6, borderRadius: 3 },
  result: { fontSize: 20, lineHeight: 28, textAlign: 'center' },
});
