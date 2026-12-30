import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Polyline } from 'react-native-svg';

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

/** Sparks that rise from a fire. */
function Embers({ cell, size, reach }: { cell: number; size: number; reach: number }) {
  return Array.from({ length: 6 + reach * 4 }, (_, i) => {
    const [x, y] = [(((i * 7 + cell) % 11) / 5 - 1) * reach, (((i * 5 + cell) % 7) / 3 - 1) * reach];
    const width = size * (0.08 + (i % 3) * 0.03);
    return (
      <Animated.View
        key={i}
        style={[
          styles.ember,
          { left: (colOf(cell) + 0.5 + x) * size, top: (rowOf(cell) + 0.5 + y) * size, width, height: width },
          play(
            { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1.3 }] },
            { opacity: 0, transform: [{ translateX: ((i % 5) - 2) * size * 0.16 }, { translateY: -size * (1 + (i % 4) * 0.35) }, { scale: 0.2 }] },
            460 + (i % 4) * 60,
          ),
        ]}
      />
    );
  });
}

/** The rim of the board lights up when one clearing sets off another, brighter each time. */
export function Rim({ link }: { link: number }) {
  const glow = Math.min(link, 6);
  return (
    <Animated.View
      aria-hidden
      style={[
        styles.rim,
        { boxShadow: `0 0 ${8 + glow * 5}px ${glow * 1.5}px #FFC93C, inset 0 0 ${6 + glow * 3}px ${glow}px #FFC93C` },
        play({ opacity: 1 }, { opacity: 0 }, 620),
      ]}
    />
  );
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

/** A jagged flash through a cell, from edge to edge of the board. */
function Bolt({ cell, size, turn }: { cell: number; size: number; turn: number }) {
  const [length, height] = [size * SIZE * 2.9, size * 0.9];
  const steps = SIZE * 5;
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const jag = (((i * 13 + cell * 5 + turn) % 9) / 8 - 0.5) * (i % 2 ? 1 : -1) * 0.8;
    return `${(i / steps) * length},${height * (0.5 + jag * 0.5)}`;
  }).join(' ');
  const place = { rotate: `${turn}deg` };
  const flicker = {
    '0%': { opacity: 1, transform: [place, { scaleX: 0.1 }, { scaleY: 1 }] },
    '25%': { opacity: 1, transform: [place, { scaleX: 1 }, { scaleY: 1.2 }] },
    '40%': { opacity: 0.35, transform: [place, { scaleX: 1 }, { scaleY: -1 }] },
    '60%': { opacity: 1, transform: [place, { scaleX: 1 }, { scaleY: -0.9 }] },
    '100%': { opacity: 0, transform: [place, { scaleX: 1 }, { scaleY: 0.4 }] },
  };
  return (
    <Animated.View
      style={[
        styles.bolt,
        { left: (colOf(cell) + 0.5) * size - length / 2, top: (rowOf(cell) + 0.5) * size - height / 2, width: length, height },
        { ...play({}, {}, 440), animationName: flicker },
      ]}
    >
      <Svg width={length} height={height}>
        <Polyline points={points} fill="none" stroke="#4FCBFF" strokeOpacity={0.55} strokeWidth={size * 0.26} strokeLinejoin="round" />
        <Polyline points={points} fill="none" stroke="#FFFFFF" strokeWidth={size * 0.08} strokeLinejoin="round" />
      </Svg>
    </Animated.View>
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
  if (kind === 'fire' || kind === 'bigFire') {
    const far = kind === 'fire' ? 1 : 2;
    return (
      <>
        <Ring cell={cell} size={size} reach={far} />
        <Embers cell={cell} size={size} reach={far} />
      </>
    );
  }
  if (kind === 'prism') {
    return (
      <>
        <Ring cell={cell} size={size} reach={reach.length > 40 ? 6 : 1} />
        {reach.length <= 40 && reach.map((to, i) => <Ray key={to} from={cell} to={to} size={size} color={SPARK[i % SPARK.length]} />)}
      </>
    );
  }
  if (kind === 'triple') {
    const inside = [-1, 0, 1].flatMap((n) => [
      { turn: 0, at: cell + n * SIZE, ok: rowOf(cell) + n >= 0 && rowOf(cell) + n < SIZE },
      { turn: 90, at: cell + n, ok: colOf(cell) + n >= 0 && colOf(cell) + n < SIZE },
    ]);
    return (
      <>
        {inside.map(({ turn, at, ok }) => ok && <Bolt key={`${turn}-${at}`} cell={at} size={size} turn={turn} />)}
        <Embers cell={cell} size={size} reach={2} />
      </>
    );
  }
  return (kind === 'star' ? [0, 90, 45, 135] : [0, 90]).map((turn) => <Bolt key={turn} cell={cell} size={size} turn={turn} />);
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
        {link > 1 && <Text style={[styles.chain, { fontFamily: display, fontSize: Math.min(15 + link * 4, 34) }]}>{`×${link}`}</Text>}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', inset: 0, zIndex: 5 },
  splinter: { position: 'absolute', borderRadius: 2 },
  ring: { position: 'absolute', borderWidth: 5, borderColor: '#FFE3A1', backgroundColor: 'rgba(255,140,30,0.45)', boxShadow: '0 0 14px 4px #FF8A1E' },
  bolt: { position: 'absolute' },
  ember: { position: 'absolute', borderRadius: 99, backgroundColor: '#FFC04A', boxShadow: '0 0 6px 2px #FF6A00' },
  rim: { position: 'absolute', inset: 0, borderRadius: 18, pointerEvents: 'none' },
  ray: { position: 'absolute', height: 3, borderRadius: 2, boxShadow: '0 0 6px 1px #FFFFFF' },
  points: { position: 'absolute', width: 120, flexDirection: 'row', justifyContent: 'center', alignItems: 'baseline', gap: 5 },
  number: { fontSize: 22, lineHeight: 32, color: '#FFFFFF', textShadowColor: '#04130C', textShadowRadius: 5, textShadowOffset: { width: 0, height: 2 } },
  chain: { lineHeight: 36, color: '#FFD75A', textShadowColor: '#04130C', textShadowRadius: 5, textShadowOffset: { width: 0, height: 2 } },
});
