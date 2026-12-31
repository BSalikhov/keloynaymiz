import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';

import { useLanguage } from '@/shared/i18n';

import { Figure, hasFigure } from './Figure';
import { rankOf, suitOf, type Card } from './rules';

const SUIT_IDS = 'shdc';
const GLYPHS = '♠♥♦♣';
const RANKS = ['6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const RUSSIAN = ['6', '7', '8', '9', '10', 'В', 'Д', 'К', 'Т'];
const INK = ['#1B2226', '#C8102E', '#C8102E', '#1B2226'];

/** Both sides of a number card, in this many rows. */
const sides = (rows: number) => Array.from({ length: rows }, (_, i) => [0, 1].map((x) => [x, i / (rows - 1)])).flat();
/** Where the suits sit on a number card, by rank from the six: across and down, from 0 to 1. An ace has one. */
const PIPS: number[][][] = [
  sides(3),
  [...sides(3), [0.5, 0.25]],
  [...sides(3), [0.5, 0.25], [0.5, 0.75]],
  [...sides(4), [0.5, 0.5]],
  [...sides(4), [0.5, 1 / 6], [0.5, 5 / 6]],
];

const SHAPES = [
  'M50 6C38 26 10 40 10 62c0 14 10 22 21 22 6 0 11-2 15-7-1 8-5 13-10 17h28c-5-4-9-9-10-17 4 5 9 7 15 7 11 0 21-8 21-22C90 40 62 26 50 6Z',
  'M50 92C20 66 8 50 8 33 8 19 18 9 30 9c9 0 16 5 20 13 4-8 11-13 20-13 12 0 22 10 22 24 0 17-12 33-42 59Z',
  'M50 5 86 50 50 95 14 50Z',
  'M50 6a21 21 0 0 0-17 33A21 21 0 1 0 45 72c-1 9-5 16-10 21h30c-5-5-9-12-10-21a21 21 0 1 0 12-33A21 21 0 0 0 50 6Z',
];

/** For test ids: s6, h10, cA. */
export const cardId = (card: Card) => SUIT_IDS[suitOf(card)] + RANKS[rankOf(card)];

export function useCardName() {
  const ranks = useLanguage() === 'ru' ? RUSSIAN : RANKS;
  return (card: Card) => `${ranks[rankOf(card)]} ${GLYPHS[suitOf(card)]}`;
}

export function Suit({ suit, size, color }: { suit: number; size: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Path d={SHAPES[suit]} fill={color ?? INK[suit]} />
    </Svg>
  );
}

/** The suits in the middle of a card. Those in the lower half stand on their heads, as in any deck. */
function Pips({ suit, places, width }: { suit: number; places: number[][]; width: number }) {
  const size = places.length === 1 ? 100 : 32;
  return (
    <Svg testID="pips" width={width} height={width * 2.45} viewBox="0 0 100 245">
      {places.map(([across, down]) => (
        <Path
          key={`${across},${down}`}
          d={SHAPES[suit]}
          fill={INK[suit]}
          transform={`translate(${across * (100 - size)} ${down * (245 - size)}) ${down > 0.5 ? `rotate(180 ${size / 2} ${size / 2}) ` : ''}scale(${size / 100})`}
        />
      ))}
    </Svg>
  );
}

export const CARD_RATIO = 1.42;

/** The lamp is up on the left: a lit upper edge, the paper's thickness below, and a shadow down to the right. */
const paper = (width: number, edge: string) => {
  const thick = Math.max(1, width * 0.022);
  return [
    `inset ${thick}px ${thick}px 0 rgba(255,255,255,0.9)`,
    `inset ${-width * 0.05}px ${-width * 0.07}px ${width * 0.16}px rgba(20,35,28,0.13)`,
    `${thick * 0.5}px ${thick}px 0 ${edge}`,
    `${width * 0.03}px ${width * 0.055}px ${width * 0.09}px rgba(0,0,0,0.38)`,
  ].join(', ');
};

/** A face-up card. Trumps have a gold edge. */
export function CardView({ card, width, trump, dim }: { card: Card; width: number; trump: boolean; dim?: boolean }) {
  const ranks = useLanguage() === 'ru' ? RUSSIAN : RANKS;
  const suit = suitOf(card);
  const court = hasFigure(rankOf(card));
  return (
    <View
      style={[
        styles.card,
        { width, height: width * CARD_RATIO, borderRadius: width * 0.13, borderColor: trump ? '#E5A500' : '#C4CCC7', boxShadow: paper(width, trump ? '#A87400' : '#98A39D') },
        trump && styles.trump,
        dim && styles.dim,
      ]}>
      <View style={[styles.corner, { left: width * 0.03, width: width * 0.3, top: width * 0.05 }]}>
        <Text
          allowFontScaling={false}
          style={{ color: INK[suit], fontSize: width * 0.29, lineHeight: width * 0.36, fontWeight: '700', letterSpacing: -width * 0.02 }}
          numberOfLines={1}>
          {ranks[rankOf(card)]}
        </Text>
        <Suit suit={suit} size={width * 0.22} />
      </View>
      {court ? (
        <View style={[styles.big, { right: width * 0.04, top: width * 0.09 }, dim && styles.faded]}>
          <Figure rank={rankOf(card)} suit={suit} width={width * 0.6} pip={SHAPES[suit]} />
        </View>
      ) : (
        <View style={[styles.big, { right: width * 0.06, top: width * 0.11 }]}>
          <Pips suit={suit} places={PIPS[rankOf(card)] ?? [[0.5, 0.5]]} width={width * 0.49} />
        </View>
      )}
    </View>
  );
}

/** The back: an ikat, stepped diamonds with soft edges, as on the region's silk. Small ones show only its heart. */
export function CardBack({ width }: { width: number }) {
  const small = width < 24;
  const thick = Math.max(0.5, width * 0.022);
  return (
    <View
      style={[
        styles.back,
        {
          width,
          height: width * CARD_RATIO,
          borderRadius: width * 0.13,
          padding: width * 0.07,
          boxShadow: `inset ${thick}px ${thick}px 0 rgba(255,255,255,0.35), ${thick * 0.5}px ${thick}px 0 #5A0B1E, ${width * 0.03}px ${width * 0.05}px ${width * 0.08}px rgba(0,0,0,0.35)`,
        },
      ]}
    >
      <Svg width="100%" height="100%" viewBox="0 0 60 90" preserveAspectRatio="none">
        <Rect x={1.5} y={1.5} width={57} height={87} rx={5} fill="none" stroke="#F3C9A0" strokeWidth={small ? 5 : 2} />
        {(small ? [45] : [17, 45, 73]).map((y) => (
          <Path key={y} d={diamond(30, y, small ? 22 : 24, small ? 30 : 13)} fill="#F6E3C5" />
        ))}
        {!small && [17, 45, 73].map((y) => <Path key={y} d={diamond(30, y, 17, 9)} fill="#1F6F78" />)}
        {!small && [17, 45, 73].map((y) => <Path key={y} d={diamond(30, y, 9, 5)} fill="#F2A93B" />)}
        {!small && [31, 59].flatMap((y) => [8, 52].map((x) => <Path key={`${x}${y}`} d={diamond(x, y, 5, 8)} fill="#F2A93B" />))}
      </Svg>
    </View>
  );
}

/** A diamond with stepped sides, as threads make it. */
function diamond(x: number, y: number, w: number, h: number): string {
  const steps = 4;
  const corner = (sx: number, sy: number, down: boolean) =>
    Array.from({ length: steps }, (_, i) => {
      const k = down ? i : steps - i;
      const [a, b] = [x + (sx * w * k) / steps, y + (sy * h * (steps - k)) / steps];
      return down ? `L${a} ${b}L${x + (sx * w * (k + 1)) / steps} ${b}` : `L${a} ${b}L${a} ${y + (sy * h * (steps - k + 1)) / steps}`;
    }).join('');
  return `M${x} ${y - h}${corner(1, -1, true)}${corner(1, 1, false)}${corner(-1, 1, true)}${corner(-1, -1, false)}Z`;
}

/** How many cards of a deck are drawn, one on top of another. */
export const layersOf = (count: number) => (count > 1 ? Math.min(8, 1 + Math.ceil(count / 3)) : 0);

/** A pile seen a little from the side. */
export function Deck({ count, width }: { count: number; width: number }) {
  const layers = layersOf(count);
  return (
    <View style={{ width: width + layers, height: width * CARD_RATIO + layers * 1.6 }}>
      {Array.from({ length: layers }, (_, i) => (
        <View key={i} testID="deck-layer" style={[styles.layer, { left: layers - 1 - i, bottom: i * 1.6 }]}>
          {i === layers - 1 ? (
            <CardBack width={width} />
          ) : (
            <View style={[styles.side, { width, height: width * CARD_RATIO, borderRadius: width * 0.13 }, i === 0 && styles.lowest]} />
          )}
        </View>
      ))}
    </View>
  );
}

/** A card that turns over: 0 shows its face, 180 its back. */
export function Turning({ angle, width, children }: { angle: SharedValue<number>; width: number; children: ReactNode }) {
  const face = useAnimatedStyle(() => ({
    opacity: angle.get() < 90 ? 1 : 0,
    transform: [{ perspective: width * 7 }, { rotateY: `${angle.get()}deg` }],
  }));
  const back = useAnimatedStyle(() => ({
    opacity: angle.get() < 90 ? 0 : 1,
    transform: [{ perspective: width * 7 }, { rotateY: `${angle.get() - 180}deg` }],
  }));
  return (
    <View testID="turning">
      <Animated.View style={face}>{children}</Animated.View>
      <Animated.View style={[styles.over, back]}>
        <CardBack width={width} />
      </Animated.View>
    </View>
  );
}

/** What a lifted card throws on the table: further away and softer the higher it is, from 0 to 1. */
export function Shadow({ height, angle, width }: { height: SharedValue<number>; angle: SharedValue<number>; width: number }) {
  const cast = useAnimatedStyle(() => {
    const h = height.get();
    return {
      opacity: Math.min(1, h * 2) * (0.4 - 0.12 * h),
      transform: [{ translateX: h * width * 0.2 }, { translateY: h * width * 0.3 }, { scale: 1 + h * 0.05 }, { scaleX: Math.max(0.1, Math.abs(Math.cos((angle.get() * Math.PI) / 180))) }],
    };
  });
  return <Animated.View style={[styles.shadow, { borderRadius: width * 0.13, boxShadow: `0 0 ${width * 0.22}px ${width * 0.16}px #000000` }, cast]} />;
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderWidth: 1 },
  trump: { borderWidth: 2 },
  dim: { backgroundColor: '#C9D1CC' },
  corner: { position: 'absolute', alignItems: 'center' },
  big: { position: 'absolute' },
  faded: { opacity: 0.65 },
  back: { backgroundColor: '#A81C3B', borderWidth: 1, borderColor: '#6E0F25' },
  layer: { position: 'absolute' },
  side: { backgroundColor: '#F1EDE2', borderWidth: 1, borderColor: '#A9A593' },
  lowest: { boxShadow: '3px 5px 7px rgba(0,0,0,0.45)' },
  over: { position: 'absolute', inset: 0, pointerEvents: 'none' },
  shadow: { position: 'absolute', inset: '14%', backgroundColor: '#000000', pointerEvents: 'none' },
});
