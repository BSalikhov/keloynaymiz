import { Image, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import type { Power } from './rules';

export const boardColor = '#12291F';

/** Drawn by scripts/make-gems.mjs. Each colour has its own shape, so colour is never the only clue. */
const STONES = [
  require('@/assets/gems/0.png'),
  require('@/assets/gems/1.png'),
  require('@/assets/gems/2.png'),
  require('@/assets/gems/3.png'),
  require('@/assets/gems/4.png'),
  require('@/assets/gems/5.png'),
];
const PRISM = require('@/assets/gems/prism.png');
const SIGNS = { fire: require('@/assets/gems/fire.png'), bolt: require('@/assets/gems/bolt.png') };

/** What splinters and beams of each colour look like. */
export const SPARK = ['#FF5468', '#5AA8FF', '#FFC83A', '#52D77E', '#B77BFF', '#EAF2F8'];
const GLOW = { fire: '#FF9A2E', bolt: '#7FE3FF', prism: '#FFFFFF' };

const beat = (from: object, to: object, ms: number) => ({
  animationName: { from, to },
  animationDuration: ms,
  animationIterationCount: 'infinite' as const,
  animationDirection: 'alternate' as const,
  animationTimingFunction: 'ease-in-out' as const,
});
const LIFE = {
  glow: beat({ opacity: 0.35, transform: [{ scale: 0.9 }] }, { opacity: 0.8, transform: [{ scale: 1.08 }] }, 700),
  fire: beat({ transform: [{ scale: 0.92 }, { rotate: '-4deg' }] }, { transform: [{ scale: 1.06 }, { rotate: '4deg' }] }, 520),
  bolt: beat({ opacity: 0.7, transform: [{ scale: 0.95 }] }, { opacity: 1, transform: [{ scale: 1.08 }] }, 260),
  prism: beat({ transform: [{ rotate: '-22deg' }, { scale: 0.96 }] }, { transform: [{ rotate: '22deg' }, { scale: 1.06 }] }, 1500),
};

/** A gem that fills its parent. `calm` keeps power gems still. */
export function GemView({ color, power, calm }: { color: number; power?: Power; calm?: boolean }) {
  if (!power) return <Image source={STONES[color]} style={styles.fill} />;
  return (
    <View style={styles.fill}>
      <Animated.View style={[styles.glow, { boxShadow: `0 0 9px 4px ${GLOW[power]}` }, !calm && LIFE.glow]} />
      {power === 'prism' ? (
        <Animated.View style={[styles.over, !calm && LIFE.prism]}>
          <Image source={PRISM} style={styles.fill} />
        </Animated.View>
      ) : (
        <>
          <Image source={STONES[color]} style={styles.fill} />
          <Animated.View style={[styles.over, !calm && LIFE[power]]}>
            <Image source={SIGNS[power]} style={styles.fill} />
          </Animated.View>
        </>
      )}
    </View>
  );
}

/** Loads the pictures that are not on the board yet, so that they are there the moment they are needed. */
export const Preload = () => (
  <View style={styles.hidden} aria-hidden>
    {[PRISM, SIGNS.fire, SIGNS.bolt].map((source, i) => (
      <Image key={i} source={source} style={styles.dot} />
    ))}
  </View>
);

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  over: { position: 'absolute', inset: 0 },
  glow: { position: 'absolute', inset: '22%', borderRadius: 99 },
  hidden: { position: 'absolute', opacity: 0 },
  dot: { width: 1, height: 1 },
});
