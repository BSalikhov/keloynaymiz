import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { useText } from '@/shared/i18n';
import { useTheme } from '@/shared/theme';

import { CARD_RATIO, CardBack, cardId, CardView, Suit, useCardName } from './CardView';
import { suitOf, type Card, type Pair } from './rules';

/** A card on the table. It comes in from the side of whoever played it. */
function Played({ card, width, trump, mine }: { card: Card; width: number; trump: boolean; mine: boolean }) {
  const still = useReducedMotion();
  const nameOf = useCardName();
  const y = useSharedValue(still ? 0 : mine ? 90 : -90);
  useEffect(() => {
    y.set(withTiming(0, { duration: 180, easing: Easing.out(Easing.quad) }));
  }, [y]);
  const position = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  return (
    <Animated.View testID={`table-${cardId(card)}`} role="img" aria-label={nameOf(card)} style={position}>
      <CardView card={card} width={width} trump={trump} />
    </Animated.View>
  );
}

export function Table(props: { table: Pair[]; trumpCard: Card; deckCount: number; myMove: boolean }) {
  const { table, trumpCard, deckCount, myMove } = props;
  const t = useText();
  const nameOf = useCardName();
  const { colors, display } = useTheme();
  const [area, setArea] = useState({ width: 0, height: 0 });
  const trump = suitOf(trumpCard);

  // Three pairs across and two down; the beating card sits a little lower and to the right.
  const across = area.width / 3 - 8;
  const down = area.height / 2 - 6;
  const width = Math.max(24, Math.min(60, across / 1.32, down / (CARD_RATIO + 0.2)));
  const pairSize = { width: width * 1.32, height: width * (CARD_RATIO + 0.2) };

  return (
    <View style={styles.row}>
      <View testID="trump" role="img" aria-label={`${t('trump')}: ${nameOf(trumpCard)}`} style={styles.deck}>
        {deckCount > 0 ? (
          <View style={styles.pile}>
            <View style={styles.under}>
              <CardView card={trumpCard} width={40} trump />
            </View>
            {deckCount > 1 && (
              <View style={styles.over}>
                <CardBack width={40} />
              </View>
            )}
          </View>
        ) : (
          <Suit suit={trump} size={34} color={trump === 0 || trump === 3 ? colors.text : undefined} />
        )}
        <Text testID="deck-count" style={{ color: colors.text, fontFamily: display, fontSize: 14 }}>
          {deckCount}
        </Text>
      </View>
      <View style={styles.area} onLayout={(e) => setArea(e.nativeEvent.layout)}>
        {area.width > 0 &&
          table.map((p) => (
            <View key={p.attack} style={[styles.pair, pairSize]}>
              <Played card={p.attack} width={width} trump={suitOf(p.attack) === trump} mine={myMove} />
              {p.beat !== null && (
                <View style={{ position: 'absolute', left: width * 0.32, top: width * 0.2 }}>
                  <Played card={p.beat} width={width} trump={suitOf(p.beat) === trump} mine={myMove} />
                </View>
              )}
            </View>
          ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, minHeight: 0, flexDirection: 'row', gap: 8 },
  deck: { width: 58, alignItems: 'center', justifyContent: 'center', gap: 4 },
  pile: { width: 58, height: 76 },
  under: { position: 'absolute', left: 9, top: 18, transform: [{ rotate: '90deg' }] },
  over: { position: 'absolute', left: 0, top: 4 },
  area: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'center', justifyContent: 'center', gap: 6 },
  pair: { position: 'relative' },
});
