import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useText, type TextKey } from '@/shared/i18n';
import { swipeDirection } from '@/shared/swipe';

import { boardColor, boardLine, GemView } from './GemView';
import { SIZE, type Gem } from './rules';

/** One moment of a move. `enter` gives the row above the board where a new gem starts. */
export type Frame = { board: Gem[]; clearing: number[]; enter: Record<number, number>; ms: number };

const PAD = 4;
const STEP = { left: [0, -1], right: [0, 1], up: [-1, 0], down: [1, 0] } as const;

function MovingGem(props: { gem: Gem; cell: number; size: number; from?: number; clearing: boolean; ms: number }) {
  const { gem, cell, size, from, clearing, ms } = props;
  const col = cell % SIZE;
  const row = Math.floor(cell / SIZE);
  const x = useSharedValue(col);
  const y = useSharedValue(from ?? row);
  const scale = useSharedValue(1);

  useEffect(() => {
    const timing = { duration: ms, easing: Easing.inOut(Easing.quad) };
    x.set(withTiming(col, timing));
    y.set(withTiming(row, timing));
    // The length of a slide is fixed when it starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [col, row]);

  useEffect(() => {
    if (clearing) scale.set(withTiming(0, { duration: ms, easing: Easing.in(Easing.back(2)) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clearing]);

  const position = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() * size }, { translateY: y.get() * size }, { scale: scale.get() }],
  }));
  return (
    <Animated.View testID={`gem-${gem.id}`} style={[styles.gem, { width: size, height: size, padding: size * 0.08 }, position]}>
      <GemView color={gem.color} />
    </Animated.View>
  );
}

export function Board(props: {
  frame: Frame;
  busy: boolean;
  selected: number | null;
  onTap(cell: number): void;
  onSwipe(from: number, to: number): void;
}) {
  const { frame, busy, selected, onTap, onSwipe } = props;
  const t = useText();
  const [space, setSpace] = useState(0);
  const size = Math.floor((space - PAD * 2) / SIZE);

  const swipe = useRef<{ from: number | null; done: boolean }>({ from: null, done: false });
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 8,
    onBegin: (e) => {
      const col = Math.floor(e.x / size);
      const row = Math.floor(e.y / size);
      const inside = col >= 0 && col < SIZE && row >= 0 && row < SIZE;
      swipe.current = { from: inside ? row * SIZE + col : null, done: false };
    },
    onUpdate: (e) => {
      const { from, done } = swipe.current;
      const dir = done || from === null ? null : swipeDirection(e.translationX, e.translationY);
      if (!dir || from === null) return;
      swipe.current.done = true;
      const row = Math.floor(from / SIZE) + STEP[dir][0];
      const col = (from % SIZE) + STEP[dir][1];
      if (row >= 0 && row < SIZE && col >= 0 && col < SIZE) onSwipe(from, row * SIZE + col);
    },
  });
  const tap = (cell: number) => {
    if (swipe.current.done) swipe.current.done = false; // the end of a swipe, not a tap
    else onTap(cell);
  };

  // Drawn in a steady order, so that moving a gem never moves its element.
  const gems = frame.board.map((gem, cell) => ({ gem, cell })).sort((a, b) => a.gem.id - b.gem.id);

  return (
    <View style={styles.space} onLayout={(e) => setSpace(Math.min(e.nativeEvent.layout.width, e.nativeEvent.layout.height))}>
      {size > 0 && (
        <View
          testID="board"
          role="group"
          aria-label={frame.board.map((g) => g.color).join('')}
          aria-busy={busy}
          style={[styles.board, { width: size * SIZE + PAD * 2, height: size * SIZE + PAD * 2 }]}>
          <GestureDetector gesture={pan} touchAction="none">
            <View style={[styles.inner, { width: size * SIZE, height: size * SIZE }]}>
              {frame.board.map((gem, cell) => (
                <Pressable
                  key={cell}
                  testID={`cell-${cell}`}
                  role="button"
                  aria-label={`${t(`gem${gem.color}` as TextKey)}, ${Math.floor(cell / SIZE) + 1}-${(cell % SIZE) + 1}`}
                  onPress={() => tap(cell)}
                  style={{ width: size, height: size }}>
                  {cell === selected ? <View testID="selected" style={styles.selected} /> : <View style={styles.dot} />}
                </Pressable>
              ))}
              <View style={styles.gems}>
                {gems.map(({ gem, cell }) => (
                  <MovingGem
                    key={gem.id}
                    gem={gem}
                    cell={cell}
                    size={size}
                    from={frame.enter[gem.id]}
                    clearing={frame.clearing.includes(gem.id)}
                    ms={frame.ms}
                  />
                ))}
              </View>
            </View>
          </GestureDetector>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  space: { flexGrow: 0, flexShrink: 1, width: '100%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  board: { padding: PAD, borderRadius: 14, backgroundColor: boardColor },
  inner: { flexDirection: 'row', flexWrap: 'wrap', overflow: 'hidden' },
  gems: { position: 'absolute', inset: 0, pointerEvents: 'none' },
  gem: { position: 'absolute', left: 0, top: 0 },
  dot: { position: 'absolute', inset: 1, borderRadius: 8, backgroundColor: boardLine },
  selected: { position: 'absolute', inset: 1, borderRadius: 8, backgroundColor: '#5E9A80', borderWidth: 3, borderColor: '#FFFFFF' },
});
