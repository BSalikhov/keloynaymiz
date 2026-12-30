import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cubicBezier } from 'react-native-reanimated';

import { SPARK } from './GemView';
import { OPEN_MS, outlineOf, RISE_MS, SHOW_MS, showFor, type Shell } from './show';

const SPARKS = 24;

function Opened({ shell, side }: { shell: Shell; side: number }) {
  const { color, big } = shell;
  const reach = side * (big ? 0.27 : 0.19);
  const dot = side * (big ? 0.022 : 0.018);
  /** One spark: thrown out fast, slowing down, then sinking as it goes out. */
  const spark = ([x, y]: [number, number], i: number, paint: string, size: number) => (
    <Animated.View
      key={`${paint}${i}`}
      style={[
        styles.spark,
        { width: size, height: size, left: -size / 2, top: -size / 2, backgroundColor: paint, boxShadow: `0 0 ${size * 1.6}px ${size * 0.5}px ${SPARK[color]}` },
        {
          animationName: {
            '0%': { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 0.4 }] },
            '1%': { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 0.4 }], animationTimingFunction: cubicBezier(0.1, 0.8, 0.3, 1) },
            '45%': { opacity: 1, transform: [{ translateX: x * reach }, { translateY: y * reach }, { scale: 1.15 }], animationTimingFunction: 'ease-in' },
            '100%': { opacity: 0, transform: [{ translateX: x * reach * 1.06 }, { translateY: y * reach * 1.06 + side * 0.07 }, { scale: 0.2 }] },
          },
          animationDuration: OPEN_MS,
          animationDelay: RISE_MS,
          animationFillMode: 'both' as const,
        },
      ]}
    />
  );
  return (
    <View style={[styles.shell, { left: shell.x * side, top: shell.y * side }]}>
      <Animated.View
        style={[
          styles.rocket,
          {
            animationName: {
              '0%': { opacity: 0, transform: [{ translateY: side * (1 - shell.y) }, { scaleY: 1.4 }] },
              '15%': { opacity: 1 },
              '95%': { opacity: 1, transform: [{ translateY: 0 }, { scaleY: 0.5 }] },
              '100%': { opacity: 0, transform: [{ translateY: 0 }, { scaleY: 0 }] },
            },
            animationDuration: RISE_MS,
            animationTimingFunction: 'ease-out' as const,
            animationFillMode: 'both' as const,
          },
        ]}
      />
      <Animated.View
        style={[
          styles.flash,
          { width: reach, height: reach, left: -reach / 2, top: -reach / 2, borderRadius: reach, backgroundColor: SPARK[color] },
          {
            animationName: { '0%': { opacity: 0, transform: [{ scale: 0.1 }] }, '10%': { opacity: 0.8 }, '100%': { opacity: 0, transform: [{ scale: 2.2 }] } },
            animationDuration: 420,
            animationDelay: RISE_MS - 30,
            animationFillMode: 'both' as const,
          },
        ]}
      />
      {outlineOf(color, SPARKS).map((p, i) => spark(p, i, SPARK[color], dot))}
      {big && outlineOf(color, SPARKS / 2).map(([x, y], i) => spark([x * 0.5, y * 0.5], i, '#FFFFFF', dot * 0.7))}
    </View>
  );
}

/** The board becomes a night sky, and shells open in the shapes of the stones. */
export function Fireworks({ stars, side }: { stars: number; side: number }) {
  const show = showFor(stars);
  const length = SHOW_MS[show.length];
  // Only the shells in the air are on the page; a whole show at once is too much for a slow phone.
  const [up, setUp] = useState<number[]>([]);
  const [over, setOver] = useState(false);
  useEffect(() => {
    const timers = show.flatMap((s, i) => [
      setTimeout(() => setUp((all) => [...all, i]), s.at),
      setTimeout(() => setUp((all) => all.filter((x) => x !== i)), s.at + RISE_MS + OPEN_MS),
    ]);
    timers.push(setTimeout(() => setOver(true), length));
    return () => timers.forEach(clearTimeout);
    // The show is chosen once, when the level ends.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (over) return null;
  return (
    <Animated.View
      testID="fireworks"
      aria-hidden
      style={[
        styles.sky,
        {
          animationName: { '0%': { opacity: 0 }, '8%': { opacity: 1 }, '88%': { opacity: 1 }, '100%': { opacity: 0 } },
          animationDuration: length,
          animationFillMode: 'both' as const,
        },
      ]}
    >
      {up.map((i) => (
        <Opened key={i} shell={show[i]} side={side} />
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sky: { position: 'absolute', inset: 0, zIndex: 8, backgroundColor: 'rgba(8,16,44,0.93)', pointerEvents: 'none' },
  shell: { position: 'absolute', width: 0, height: 0 },
  spark: { position: 'absolute', borderRadius: 99 },
  rocket: { position: 'absolute', left: -1.5, top: 0, width: 3, height: 26, borderRadius: 3, backgroundColor: '#FFE9B8', boxShadow: '0 0 8px 2px #FFB347' },
  flash: { position: 'absolute' },
});
