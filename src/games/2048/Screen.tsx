import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import { useFeedback } from '@/shared/feedback';
import { HelpButton } from '@/shared/HelpButton';
import { formatNumber, useText } from '@/shared/i18n';
import { load, loadStats, recordStats, remove, save } from '@/shared/storage';
import { swipeDirection, type Direction } from '@/shared/swipe';
import { useTheme } from '@/shared/theme';
import { Body, Button, Page } from '@/shared/ui';

import { saveKey } from '../types';
import { Grid, SLIDE_MS } from './Grid';
import { isOver, isState, move, newGame, slide, toBoard, undo, type State, type Tile } from './rules';

export const GAME_ID = '2048';
export const SAVE_VERSION = 1;
const KEY = saveKey(GAME_ID);

const KEYS: Record<string, Direction> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

/** `fresh`: dealt but not yet played, so neither saved nor counted. */
type Start = { state: State; fresh: boolean; best: number };

export function Screen() {
  const t = useText();
  const [start, setStart] = useState<Start | null>(null);

  useEffect(() => {
    void Promise.all([load(KEY, SAVE_VERSION, isState), loadStats(GAME_ID)]).then(([saved, stats]) =>
      setStart({ state: saved ?? newGame(Math.random), fresh: !saved, best: stats.best }),
    );
  }, []);

  return (
    <Page title={t('title2048')} scroll={false} right={<HelpButton gameId={GAME_ID} />}>
      {start && <Play {...start} />}
    </Page>
  );
}

function Play({ state: initial, fresh: initiallyFresh, best: storedBest }: Start) {
  const t = useText();
  const feedback = useFeedback();

  const [state, setState] = useState(initial);
  const [eaten, setEaten] = useState<Tile[]>([]);
  const [best, setBest] = useState(Math.max(storedBest, initial.score));
  const [asking, setAsking] = useState(false);
  const [deal, setDeal] = useState(0); // a new game draws its tiles afresh
  const [justWon, setJustWon] = useState(false);
  // The game itself. Input may come faster than React draws, so every move starts from here.
  const live = useRef({ state: initial, fresh: initiallyFresh, paused: false });

  const show = (next: State, gone: Tile[] = []) => {
    live.current.state = next;
    setState(next);
    setEaten(gone);
  };

  const go = (dir: Direction) => {
    const { state: before, fresh, paused } = live.current;
    if (paused) return;
    const next = move(before, dir, Math.random);
    if (next === before) return;
    const won = next.won && !before.won;
    const over = isOver(next);
    live.current.fresh = false;
    live.current.paused = won;
    show(next, slide(before.tiles, dir).eaten);
    setBest((b) => Math.max(b, next.score));
    if (won) setJustWon(true);

    if (over) void remove(KEY);
    else void save(KEY, SAVE_VERSION, next);
    if (fresh || won || next.score > before.score) {
      void recordStats(GAME_ID, { played: fresh ? 1 : 0, won: won ? 1 : 0, best: next.score });
    }
    feedback(won ? 'win' : over ? 'lose' : next.score > before.score ? 'capture' : 'move');
  };

  const takeBack = () => {
    const next = undo(live.current.state);
    if (next === live.current.state) return;
    live.current.paused = false;
    setJustWon(false);
    show(next);
    void save(KEY, SAVE_VERSION, next);
  };

  const restart = () => {
    void remove(KEY);
    live.current.fresh = true;
    live.current.paused = false;
    setAsking(false);
    setJustWon(false);
    setDeal((n) => n + 1);
    show(newGame(Math.random));
  };

  const ask = (on: boolean) => {
    live.current.paused = on;
    setAsking(on);
  };

  const keepPlaying = () => {
    live.current.paused = false;
    setJustWon(false);
  };

  // Tiles merged away have slid under their partner by now; stop drawing them.
  useEffect(() => {
    if (!eaten.length) return;
    const timer = setTimeout(() => setEaten([]), SLIDE_MS);
    return () => clearTimeout(timer);
  }, [eaten]);

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'web') return;
      const onKey = (e: KeyboardEvent) => {
        const dir = KEYS[e.key];
        if (!dir || e.ctrlKey || e.metaKey || e.altKey) return;
        e.preventDefault();
        go(dir);
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [feedback]),
  );

  const swiped = useRef(false);
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 8,
    onBegin: () => {
      swiped.current = false;
    },
    // Move as soon as the direction is clear, once per swipe.
    onUpdate: (e) => {
      const dir = swiped.current ? null : swipeDirection(e.translationX, e.translationY);
      if (!dir) return;
      swiped.current = true;
      go(dir);
    },
  });

  const over = isOver(state);
  return (
    <GestureDetector gesture={pan} touchAction="none">
      <View style={styles.area}>
        <View style={styles.row}>
          <Score id="score" label={t('score')} value={state.score} />
          <Score id="best" label={t('best')} value={best} />
        </View>
        <Grid key={deal} tiles={state.tiles} eaten={eaten} label={toBoard(state).join()} />
        {justWon ? (
          <View style={styles.group}>
            <Message id="won" text={t('won2048')} />
            <Button testID="keep-playing" label={t('keepPlaying')} onPress={keepPlaying} />
          </View>
        ) : (
          <View style={styles.group}>
            {over && <Message id="over" text={t('noMoves')} />}
            <View style={styles.row}>
              <Button quiet testID="undo" label={t('undo')} disabled={!state.prev} onPress={takeBack} style={styles.half} />
              <Button
                quiet={!over}
                testID="new-game"
                label={t('newGame')}
                onPress={() => (over || live.current.fresh ? restart() : ask(true))}
                style={styles.half}
              />
            </View>
          </View>
        )}
        {asking && <AskNew onKeep={() => ask(false)} onStartOver={restart} />}
      </View>
    </GestureDetector>
  );
}

/** Closing it in any way but "start over" keeps the game. */
function AskNew({ onKeep, onStartOver }: { onKeep(): void; onStartOver(): void }) {
  const t = useText();
  const { colors, display, radius } = useTheme();
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onKeep}>
      <View style={styles.space}>
        <Pressable aria-label={t('close')} testID="close-dialog" style={styles.shade} onPress={onKeep} />
        <View
          testID="ask-new"
          role="dialog"
          aria-label={t('newGameAsk')}
          style={[styles.card, { backgroundColor: colors.background, borderRadius: radius * 1.5 }]}>
          <Text style={[styles.message, { color: colors.text, fontFamily: display }]}>{t('newGameAsk')}</Text>
          <Button testID="confirm-new" label={t('startOver')} onPress={onStartOver} />
          <Button quiet testID="cancel-new" label={t('keepPlaying')} onPress={onKeep} />
        </View>
      </View>
    </Modal>
  );
}

function Message({ id, text }: { id: string; text: string }) {
  const { colors, display } = useTheme();
  return (
    <Text testID={id} role="alert" style={[styles.message, { color: colors.text, fontFamily: display }]}>
      {text}
    </Text>
  );
}

function Score({ id, label, value }: { id: string; label: string; value: number }) {
  const { colors, display, radius } = useTheme();
  return (
    <View style={[styles.score, { backgroundColor: colors.surface, borderRadius: radius }]}>
      <Body muted style={styles.scoreLabel}>
        {label}
      </Body>
      <Text testID={id} style={[styles.scoreValue, { color: colors.text, fontFamily: display }]}>
        {formatNumber(value)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { flex: 1, gap: 16 },
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1, paddingHorizontal: 8 },
  group: { gap: 12 },
  message: { fontSize: 20, lineHeight: 28, textAlign: 'center' },
  space: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  shade: { position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.55)' },
  card: { width: '100%', maxWidth: 360, padding: 20, gap: 12 },
  score: { flex: 1, paddingVertical: 8, paddingHorizontal: 16 },
  scoreLabel: { fontSize: 13, lineHeight: 18 },
  scoreValue: { fontSize: 20, lineHeight: 28 },
});
