import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useLanguage } from '@/shared/i18n';

import { rankOf, suitOf, type Card } from './rules';

const SUIT_IDS = 'shdc';
const GLYPHS = '♠♥♦♣';
const RANKS = ['6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const RUSSIAN = ['6', '7', '8', '9', '10', 'В', 'Д', 'К', 'Т'];
const INK = ['#1B2226', '#C8102E', '#C8102E', '#1B2226'];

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

export const CARD_RATIO = 1.42;

/** A face-up card. Trumps have a gold edge. */
export function CardView({ card, width, trump, dim }: { card: Card; width: number; trump: boolean; dim?: boolean }) {
  const ranks = useLanguage() === 'ru' ? RUSSIAN : RANKS;
  const suit = suitOf(card);
  return (
    <View
      style={[
        styles.card,
        { width, height: width * CARD_RATIO, borderRadius: width * 0.13, borderColor: trump ? '#E5A500' : '#AEB8B2' },
        trump && styles.trump,
        dim && styles.dim,
      ]}>
      <View style={[styles.corner, { left: width * 0.06, top: width * 0.05, width: width * 0.4 }]}>
        <Text
          allowFontScaling={false}
          style={{ color: INK[suit], fontSize: width * 0.32, lineHeight: width * 0.36, fontWeight: '700', letterSpacing: -1 }}>
          {ranks[rankOf(card)]}
        </Text>
        <Suit suit={suit} size={width * 0.22} />
      </View>
      <View style={[styles.big, { right: width * 0.1, bottom: width * 0.12 }]}>
        <Suit suit={suit} size={width * 0.46} />
      </View>
    </View>
  );
}

export function CardBack({ width }: { width: number }) {
  return (
    <View style={[styles.back, { width, height: width * CARD_RATIO, borderRadius: width * 0.13, padding: width * 0.09 }]}>
      <View style={[styles.backInner, { borderRadius: width * 0.07 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderWidth: 1 },
  trump: { borderWidth: 2 },
  dim: { backgroundColor: '#C9D1CC' },
  corner: { position: 'absolute', alignItems: 'center' },
  big: { position: 'absolute' },
  back: { backgroundColor: '#A81C3B', borderWidth: 1, borderColor: '#6E0F25' },
  backInner: { flex: 1, borderWidth: 1.5, borderColor: '#F0B7C2' },
});
