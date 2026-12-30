import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { useText } from '@/shared/i18n';
import { useTheme } from '@/shared/theme';

import { CARD_RATIO, CardBack, cardId, CardView, Suit, useCardName } from './CardView';
import { suitOf, type Card, type Pair } from './rules';
import { middle, useSpots, type Rect } from './spots';

const FLY_MS = 280;
export const LEAVE_MS = 380;

/** Where the cards go when a round ends: to whoever took them, or off the table. */
export type Leaving = { to: string } | null;

/** A card on the table. It flies in from `from`, and away when the round is over. */
function Played(props: { card: Card; width: number; trump: boolean; from: Rect | string | null; leaving: Leaving; tilt: number }) {
  const { card, width, trump, from, leaving, tilt } = props;
  const spots = useSpots();
  const still = useReducedMotion();
  const nameOf = useCardName();
  const flies = from !== null && !still;
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const scale = useSharedValue(1);
  const turn = useSharedValue(flies ? tilt * 6 : tilt);
  const seen = useSharedValue(flies ? 0 : 1);
  const [origin] = useState(from);
  const name = `table-${card}`;

  useEffect(() => {
    if (origin === null || still) return;
    let current = true;
    void Promise.all([typeof origin === 'string' ? spots.find(origin) : origin, spots.find(name)]).then(([start, end]) => {
      if (!current) return;
      seen.set(1);
      if (!start || !end) return;
      const timing = { duration: FLY_MS, easing: Easing.out(Easing.cubic) };
      const [a, b] = [middle(start), middle(end)];
      x.set(a.x - b.x);
      y.set(a.y - b.y);
      scale.set(typeof origin === 'string' ? 0.4 : start.width / end.width);
      x.set(withTiming(0, timing));
      y.set(withTiming(0, timing));
      scale.set(withTiming(1, timing));
      turn.set(withTiming(tilt, timing));
    });
    return () => {
      current = false;
    };
    // Once, when the card is played.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!leaving) return;
    let current = true;
    void Promise.all([spots.find(leaving.to), spots.find(name)]).then(([goal, now]) => {
      if (!current || !now) return;
      const timing = { duration: still ? 0 : LEAVE_MS, easing: Easing.in(Easing.cubic) };
      const here = middle(now);
      const there = goal ? middle(goal) : { x: here.x + 500, y: here.y - 60 }; // no such place: off to the side
      x.set(withTiming(there.x - here.x, timing));
      y.set(withTiming(there.y - here.y, timing));
      turn.set(withTiming(goal ? 0 : 40 + tilt * 5, timing));
      if (goal) scale.set(withTiming(0.4, timing));
    });
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving]);

  const position = useAnimatedStyle(() => ({
    opacity: seen.get(),
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { rotate: `${turn.get()}deg` }, { scale: scale.get() }],
  }));
  return (
    <View ref={spots.at(name)}>
      <Animated.View testID={`table-${cardId(card)}`} role="img" aria-label={nameOf(card)} style={position}>
        <CardView card={card} width={width} trump={trump} />
      </Animated.View>
    </View>
  );
}

export function Table(props: {
  table: Pair[];
  trumpCard: Card;
  deckCount: number;
  /** Where the newest card came from; null when a saved game opens. */
  from: Rect | string | null;
  leaving: Leaving;
  /** Shown when the person can pass the attack on. */
  onPass: (() => void) | null;
  over: 'pass' | 'table' | null;
}) {
  const { table, trumpCard, deckCount, from, leaving, onPass, over } = props;
  const t = useText();
  const spots = useSpots();
  const nameOf = useCardName();
  const { colors, display } = useTheme();
  const [area, setArea] = useState({ width: 0, height: 0 });
  const trump = suitOf(trumpCard);

  // Up to three pairs across and two down; the beating card sits a little lower and to the right.
  const across = area.width / Math.max(2, Math.min(3, table.length)) - 8;
  const down = area.height / (table.length > 3 ? 2 : 1) - 6;
  const width = Math.max(24, Math.min(86, across / 1.32, down / (CARD_RATIO + 0.2)));
  const pairSize = { width: width * 1.32, height: width * (CARD_RATIO + 0.2) };
  const tiltOf = (card: Card) => ((card * 7) % 5) - 2; // nobody puts cards down quite straight

  return (
    <View style={styles.row}>
      <View ref={spots.at('deck')} testID="trump" role="img" aria-label={`${t('trump')}: ${nameOf(trumpCard)}`} style={styles.deck}>
        {deckCount > 0 ? (
          <View testID="trump-card">
            <CardView card={trumpCard} width={58} trump />
          </View>
        ) : (
          <Suit suit={trump} size={44} color={trump === 0 || trump === 3 ? colors.text : undefined} />
        )}
        <View style={styles.pile}>
          {deckCount > 1 && <CardBack width={16} />}
          <Text testID="deck-count" style={{ color: colors.text, fontFamily: display, fontSize: 15 }}>
            {deckCount}
          </Text>
        </View>
      </View>
      <View
        ref={spots.at('table')}
        testID="table"
        style={[styles.area, { borderColor: over === 'table' ? colors.accent : 'transparent' }]}
        onLayout={(e) => setArea({ width: e.nativeEvent.layout.width - 4, height: e.nativeEvent.layout.height - 4 })}>
        {area.width > 0 &&
          table.map((p) => (
            <View key={p.attack} style={pairSize}>
              <Played card={p.attack} width={width} trump={suitOf(p.attack) === trump} from={from} leaving={leaving} tilt={tiltOf(p.attack)} />
              {p.beat !== null && (
                <View style={{ position: 'absolute', left: width * 0.32, top: width * 0.2 }}>
                  <Played card={p.beat} width={width} trump={suitOf(p.beat) === trump} from={from} leaving={leaving} tilt={tiltOf(p.beat)} />
                </View>
              )}
            </View>
          ))}
      </View>
      {onPass && (
        <View ref={spots.at('pass')} style={styles.passSpace}>
          <Pressable
            testID="pass-zone"
            role="button"
            aria-label={t('passOn')}
            onPress={onPass}
            style={[
              styles.pass,
              { borderColor: colors.accent, backgroundColor: over === 'pass' ? colors.accent : colors.surface },
              over === 'pass' && styles.passOver,
            ]}>
            <Text style={[styles.arrow, { color: over === 'pass' ? colors.onAccent : colors.accent }]}>➜</Text>
            <Text style={[styles.passText, { color: over === 'pass' ? colors.onAccent : colors.text }]}>{t('passOn')}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, minHeight: 0, flexDirection: 'row', gap: 6 },
  deck: { width: 58, alignItems: 'center', justifyContent: 'center', gap: 6 },
  pile: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  area: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 2,
    borderRadius: 16,
    borderStyle: 'dashed',
  },
  passSpace: { width: 72, justifyContent: 'center' },
  pass: { height: 118, borderWidth: 2, borderStyle: 'dashed', borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 2, padding: 2 },
  passOver: { transform: [{ scale: 1.08 }] },
  arrow: { fontSize: 24, lineHeight: 30 },
  passText: { fontSize: 12, lineHeight: 16, fontWeight: '600', textAlign: 'center' },
});
