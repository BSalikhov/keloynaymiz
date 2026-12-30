import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';

import { useText, type TextKey } from '@/shared/i18n';
import { swipeDirection } from '@/shared/swipe';

import { Effects, Rim } from './Effects';
import { boardColor, GemView, Preload } from './GemView';
import { Fireworks } from './Fireworks';
import { SIZE, type Gem } from './rules';
import { FALL_MS, TOUCH, type Frame } from './shots';

const PAD = 5;
const LIFTED = {
  animationName: { from: { transform: [{ scale: 1 }] }, to: { transform: [{ scale: 1.13 }] } },
  animationDuration: 380,
  animationIterationCount: 'infinite' as const,
  animationDirection: 'alternate' as const,
  animationTimingFunction: 'ease-in-out' as const,
};
const STEP = { left: [0, -1], right: [0, 1], up: [-1, 0], down: [1, 0] } as const;

type Exit = { delay: number; into: number | null };

function MovingGem(props: {
  gem: Gem;
  cell: number;
  size: number;
  from?: number;
  /** Set while the gem goes: after how long, and the cell where it unites with others. */
  exit: Exit | null;
  /** A power gem that is being made right now. */
  born: boolean;
  selected: boolean;
  calm: boolean;
  /** Changes each time the gem is to shake; 0 when it is not. */
  wiggle: number;
  ms: number;
}) {
  const { gem, cell, size, from, exit, born, selected, calm, wiggle, ms } = props;
  const col = cell % SIZE;
  const row = Math.floor(cell / SIZE);
  const x = useSharedValue(col);
  const y = useSharedValue(from ?? row);
  const scale = useSharedValue(born ? 0 : 1);
  const at = useRef(from ?? row);

  useEffect(() => {
    const timing = { duration: ms, easing: Easing.inOut(Easing.quad) };
    x.set(withTiming(col, timing));
    const drop = row - at.current;
    at.current = row;
    if (ms < FALL_MS || drop <= 0) y.set(withTiming(row, timing));
    else {
      // Falls faster and faster, then bounces a little.
      y.set(
        withSequence(
          withTiming(row, { duration: ms * TOUCH, easing: Easing.in(Easing.quad) }),
          withTiming(row - 0.1, { duration: ms * 0.16, easing: Easing.out(Easing.quad) }),
          withTiming(row, { duration: ms * 0.18, easing: Easing.in(Easing.quad) }),
        ),
      );
    }
    // The length of a slide is fixed when it starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [col, row]);

  useEffect(() => {
    if (!born) return;
    scale.set(withDelay(ms * 0.45, withSequence(withTiming(1.35, { duration: ms * 0.3 }), withTiming(1, { duration: ms * 0.25 }))));
    // Once, when the gem is made.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const leaving = exit !== null;
  useEffect(() => {
    if (!exit) return;
    if (exit.into !== null) {
      const timing = { duration: ms * 0.6, easing: Easing.in(Easing.quad) };
      x.set(withTiming(exit.into % SIZE, timing));
      y.set(withTiming(Math.floor(exit.into / SIZE), timing));
      scale.set(withSequence(withTiming(1.1, { duration: ms * 0.2 }), withTiming(0.6, { duration: ms * 0.4 }), withTiming(0, { duration: ms * 0.1 })));
      return;
    }
    const rest = ms - exit.delay;
    scale.set(withDelay(exit.delay, withSequence(withTiming(1.18, { duration: rest * 0.35 }), withTiming(0, { duration: rest * 0.6 }))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving]);

  const tilt = useSharedValue(0);
  useEffect(() => {
    if (wiggle) tilt.set(withSequence(...[14, -14, 9, -5, 0].map((deg) => withTiming(deg, { duration: 75 }))));
  }, [wiggle, tilt]);

  const position = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() * size }, { translateY: y.get() * size }, { rotate: `${tilt.get()}deg` }, { scale: scale.get() }],
  }));
  return (
    <Animated.View
      testID={`gem-${gem.id}`}
      style={[styles.gem, { width: size, height: size, padding: size * 0.03, zIndex: born ? 2 : 1 }, position]}
    >
      <Animated.View style={[styles.stone, selected && !calm && LIFTED]}>
        <GemView color={gem.color} power={gem.power} calm={calm} />
      </Animated.View>
    </Animated.View>
  );
}

export function Board(props: {
  frame: Frame;
  busy: boolean;
  /** The phone asks for less movement. */
  calm: boolean;
  /** Stars once the level is over (0 when it is lost), or null while it goes on. */
  ending: number | null;
  selected: number | null;
  onTap(cell: number): void;
  onSwipe(from: number, to: number): void;
}) {
  const { frame, busy, calm, ending, selected, onTap, onSwipe } = props;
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

  const nameOf = ({ color, power }: Gem) =>
    power === 'prism' ? t('prismGem') : [t(`gem${color}` as TextKey), ...(power ? [t(`${power}Gem`)] : [])].join(', ');

  // Drawn in a steady order, so that moving a gem never moves its element.
  const gems = [...frame.board.map((gem, cell) => ({ gem, cell })), ...frame.made].sort((a, b) => a.gem.id - b.gem.id);
  const exitOf = (id: number, cell: number): Exit | null =>
    frame.clearing.includes(id)
      ? {
          delay: frame.burst?.gems.find((g) => g.cell === cell)?.delay ?? 0,
          into: frame.made.find((m) => m.from.includes(id))?.cell ?? null,
        }
      : null;

  // Power gems going off shake the board.
  const shake = useSharedValue(0);
  const { burst } = frame;
  useEffect(() => {
    if (!burst?.blasts.length || calm) return;
    const strength = burst.blasts.length > 1 || burst.gems.length > 14 ? 5 : 2.5;
    const swing = [1, -1, 0.6, -0.4, 0].map((k) => withTiming(k * strength, { duration: 55 }));
    shake.set(withSequence(...swing));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [burst?.key]);
  const shaken = useAnimatedStyle(() => ({ transform: [{ translateX: shake.get() }, { translateY: shake.get() * -0.6 }] }));

  return (
    <View style={styles.space} onLayout={(e) => setSpace(Math.min(e.nativeEvent.layout.width, e.nativeEvent.layout.height))}>
      {size > 0 && (
        <Animated.View
          testID="board"
          role="group"
          aria-label={frame.board.map((g) => g.color).join('')}
          aria-busy={busy}
          style={[styles.board, { width: size * SIZE + PAD * 2, height: size * SIZE + PAD * 2 }, shaken]}>
          <Preload />
          <GestureDetector gesture={pan} touchAction="none">
            <View style={[styles.inner, { width: size * SIZE, height: size * SIZE }]}>
              {frame.board.map((gem, cell) => (
                <Pressable
                  key={cell}
                  testID={`cell-${cell}`}
                  role="button"
                  aria-label={`${nameOf(gem)}, ${Math.floor(cell / SIZE) + 1}-${(cell % SIZE) + 1}`}
                  onPress={() => tap(cell)}
                  style={{ width: size, height: size }}>
                  {cell === selected ? <View testID="selected" style={styles.selected} /> : <View style={[styles.dot, (cell + Math.floor(cell / SIZE)) % 2 === 1 && styles.dotOdd]} />}
                </Pressable>
              ))}
              <View style={[styles.gems, ending === 0 && styles.spent]}>
                {gems.map(({ gem, cell }) => (
                  <MovingGem
                    key={gem.id}
                    gem={gem}
                    cell={cell}
                    size={size}
                    from={frame.enter[gem.id]}
                    exit={exitOf(gem.id, cell)}
                    born={frame.made.some((m) => m.gem.id === gem.id)}
                    selected={cell === selected}
                    calm={calm}
                    wiggle={frame.wiggle?.ids.includes(gem.id) ? frame.wiggle.key : 0}
                    ms={frame.ms}
                  />
                ))}
                {burst && !calm && <Effects key={burst.key} burst={burst} size={size} />}
              </View>
              {!!ending && !calm && <Fireworks stars={ending} side={size * SIZE} />}
            </View>
          </GestureDetector>
          {burst && burst.link > 1 && !calm && <Rim key={burst.key} link={burst.link} />}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  space: { flexGrow: 0, flexShrink: 1, width: '100%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  board: {
    padding: PAD,
    borderRadius: 18,
    backgroundColor: '#3C6B57',
    boxShadow: 'inset 0 2px 1px rgba(255,255,255,0.35), inset 0 -3px 2px rgba(0,0,0,0.35), 0 6px 14px rgba(0,0,0,0.3)',
  },
  inner: { flexDirection: 'row', flexWrap: 'wrap', overflow: 'hidden', borderRadius: 11, backgroundColor: boardColor },
  gems: { position: 'absolute', inset: 0, pointerEvents: 'none' },
  spent: { opacity: 0.35 },
  gem: { position: 'absolute', left: 0, top: 0 },
  stone: { flex: 1 },
  dot: {
    position: 'absolute',
    inset: 1,
    borderRadius: 8,
    backgroundColor: '#1D3F32',
    boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.45), 0 1px 0 rgba(255,255,255,0.07)',
  },
  dotOdd: { backgroundColor: '#234A3B' },
  selected: {
    position: 'absolute',
    inset: 1,
    borderRadius: 8,
    backgroundColor: '#5E9A80',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    boxShadow: '0 0 10px 2px rgba(255,255,255,0.6)',
  },
});
