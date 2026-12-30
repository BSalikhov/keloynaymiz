import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useTheme } from '@/shared/theme';

import { SPARK } from './GemView';
import { SIZE, type Blast } from './rules';

/** What flies about when gems go. It outlives the clearing itself, so it is shown while the next gems fall too. */
export type Burst = {
  key: number;
  gems: { cell: number; color: number; delay: number }[];
  blasts: Blast[];
  gained: number;
  /** Place in a chain reaction; 1 is the move itself. */
  link: number;
};

const LIFE_MS = 520;
const colOf = (cell: number) => cell % SIZE;
const rowOf = (cell: number) => Math.floor(cell / SIZE);

const play = (from: object, to: object, ms: number, delay = 0) => ({
  animationName: { from, to },
  animationDuration: ms,
  animationDelay: delay,
  animationTimingFunction: 'ease-out' as const,
  animationFillMode: 'both' as const,
});

/** Splinters of one gem. */
function Splinters(props: { cell: number; color: number; delay: number; size: number; count: number }) {
  const { cell, color, delay, size, count } = props;
  const width = size * 0.17;
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * 2 * Math.PI + cell; // turned differently on each cell
    const far = size * (0.55 + ((cell * 7 + i * 5) % 5) * 0.1);
    const [dx, dy] = [Math.cos(angle) * far, Math.sin(angle) * far];
    return (
      <Animated.View
        key={i}
        style={[
          styles.splinter,
          {
            left: (colOf(cell) + 0.5) * size - width / 2,
            top: (rowOf(cell) + 0.5) * size - width / 2,
            width,
            height: width,
            backgroundColor: i % 3 ? SPARK[color] : '#FFFFFF',
          },
          {
            ...play({}, {}, LIFE_MS - 60, delay),
            // Unseen until the blast gets here.
            animationName: {
              '0%': { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { rotate: '45deg' }, { scale: 1 }] },
              '5%': { opacity: 1 },
              '100%': { opacity: 0, transform: [{ translateX: dx }, { translateY: dy + size * 0.35 }, { rotate: '260deg' }, { scale: 0.3 }] },
            },
          },
        ]}
      />
    );
  });
}

function Ring({ cell, size, reach }: { cell: number; size: number; reach: number }) {
  const width = size * (reach * 2 + 1.4);
  return (
    <Animated.View
      style={[
        styles.ring,
        { left: (colOf(cell) + 0.5) * size - width / 2, top: (rowOf(cell) + 0.5) * size - width / 2, width, height: width, borderRadius: width },
        play({ opacity: 1, transform: [{ scale: 0.15 }] }, { opacity: 0, transform: [{ scale: 1 }] }, 420),
      ]}
    />
  );
}

/** A line of light through a cell, from edge to edge of the board. */
function Beam({ cell, size, turn, wide = 1 }: { cell: number; size: number; turn: number; wide?: number }) {
  const [length, height] = [size * SIZE * 2.9, size * 0.34 * wide];
  const place = { rotate: `${turn}deg` };
  return (
    <Animated.View
      style={[
        styles.beam,
        { left: (colOf(cell) + 0.5) * size - length / 2, top: (rowOf(cell) + 0.5) * size - height / 2, width: length, height, borderRadius: height },
        play({ opacity: wide > 1 ? 0.75 : 1, transform: [place, { scaleX: 0.05 }, { scaleY: 1 }] }, { opacity: 0, transform: [place, { scaleX: 1 }, { scaleY: 0.1 }] }, 440),
      ]}
    />
  );
}

/** A ray from a crystal to one of the gems it takes. */
function Ray({ from, to, size, color }: { from: number; to: number; size: number; color: string }) {
  const [dx, dy] = [(colOf(to) - colOf(from)) * size, (rowOf(to) - rowOf(from)) * size];
  const length = Math.hypot(dx, dy);
  const place = [{ rotate: `${Math.atan2(dy, dx)}rad` }];
  return (
    <Animated.View
      style={[
        styles.ray,
        {
          left: (colOf(from) + 0.5) * size + dx / 2 - length / 2,
          top: (rowOf(from) + 0.5) * size + dy / 2 - 1.5,
          width: length,
          backgroundColor: color,
        },
        play({ opacity: 1, transform: [...place, { scaleY: 1.6 }] }, { opacity: 0, transform: [...place, { scaleY: 0.3 }] }, 420),
      ]}
    />
  );
}

function Hit({ blast, size }: { blast: Blast; size: number }) {
  const { cell, kind, reach } = blast;
  if (kind === 'fire' || kind === 'bigFire') return <Ring cell={cell} size={size} reach={kind === 'fire' ? 1 : 2} />;
  if (kind === 'prism') {
    return (
      <>
        <Ring cell={cell} size={size} reach={reach.length > 40 ? 6 : 1} />
        {reach.length <= 40 && reach.map((to, i) => <Ray key={to} from={cell} to={to} size={size} color={SPARK[i % SPARK.length]} />)}
      </>
    );
  }
  const turns = kind === 'star' ? [0, 90, 45, 135] : [0, 90];
  return turns.map((turn) => <Beam key={turn} cell={cell} size={size} turn={turn} wide={kind === 'triple' ? 5 : 1} />);
}

export function Effects({ burst, size }: { burst: Burst; size: number }) {
  const { display } = useTheme();
  const { gems, blasts, gained, link } = burst;
  // The more goes at once, the fewer splinters each: slower phones have to keep up.
  const count = gems.length > 24 ? 2 : gems.length > 10 ? 4 : 6;
  const middle = (of: (cell: number) => number) => gems.reduce((n, g) => n + of(g.cell), 0) / gems.length + 0.5;
  return (
    <View style={styles.layer} aria-hidden>
      {blasts.slice(0, 12).map((blast, i) => (
        <Hit key={i} blast={blast} size={size} />
      ))}
      {gems.map((g) => (
        <Splinters key={g.cell} {...g} size={size} count={count} />
      ))}
      <Animated.View
        style={[
          styles.points,
          { left: Math.min(SIZE - 1.5, Math.max(1.5, middle(colOf))) * size - 60, top: Math.max(0.8, middle(rowOf)) * size - 20 },
          play({ opacity: 1, transform: [{ translateY: 6 }, { scale: 0.6 }] }, { opacity: 0.9, transform: [{ translateY: -size * 0.5 }, { scale: 1.1 }] }, LIFE_MS),
        ]}
      >
        <Text testID="points" style={[styles.number, { fontFamily: display }]}>
          {`+${gained}`}
        </Text>
        {link > 1 && <Text style={[styles.chain, { fontFamily: display }]}>{`×${link}`}</Text>}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', inset: 0, zIndex: 5 },
  splinter: { position: 'absolute', borderRadius: 2 },
  ring: { position: 'absolute', borderWidth: 5, borderColor: '#FFE3A1', backgroundColor: 'rgba(255,140,30,0.45)', boxShadow: '0 0 14px 4px #FF8A1E' },
  beam: { position: 'absolute', backgroundColor: '#F2FDFF', boxShadow: '0 0 14px 5px #5AD4FF' },
  ray: { position: 'absolute', height: 3, borderRadius: 2, boxShadow: '0 0 6px 1px #FFFFFF' },
  points: { position: 'absolute', width: 120, flexDirection: 'row', justifyContent: 'center', alignItems: 'baseline', gap: 5 },
  number: { fontSize: 22, lineHeight: 32, color: '#FFFFFF', textShadowColor: '#04130C', textShadowRadius: 5, textShadowOffset: { width: 0, height: 2 } },
  chain: { fontSize: 17, lineHeight: 32, color: '#FFD75A', textShadowColor: '#04130C', textShadowRadius: 5, textShadowOffset: { width: 0, height: 2 } },
});
