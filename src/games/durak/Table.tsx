import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { useText } from '@/shared/i18n';
import { useTheme } from '@/shared/theme';

import { CARD_RATIO, CardBack, cardId, CardView, Suit, useCardName } from './CardView';
import { suitOf, type Card, type Pair } from './rules';
import { middle, useSpots, type Rect } from './spots';

const FELT = '#2B6B53';
const FELT_EDGE = '#1D4B3A';
const PILE_MOST = 9; // backs drawn in the beaten pile; more would not show
const FLY_MS = 280;
export const LEAVE_MS = 380;

/** Where the cards go when a round ends: to whoever took them, or to the beaten pile. */
export type Leaving = { to: string } | null;

/** A card on the table. It flies in from `from`, and away when the round is over. */
function Played(props: {
  card: Card;
  width: number;
  trump: boolean;
  from: Rect | string | null;
  leaving: Leaving;
  tilt: number;
}) {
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
      if (!goal) return;
      const there = middle(goal);
      x.set(withTiming(there.x - here.x, timing));
      y.set(withTiming(there.y - here.y, timing));
      turn.set(withTiming(tilt * 20, timing));
      scale.set(withTiming(0.3, timing));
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
  /** With six players the trump card is in somebody's hand; this says whose, while it is there. */
  trumpHolder: string | null;
  /** Where each card came from; those that were there when a saved game opened are not in it. */
  from: Map<Card, Rect | string>;
  leaving: Leaving;
  /** Shown when the person can pass the attack on. */
  onPass: (() => void) | null;
  over: 'pass' | 'table' | null;
  /** How many cards have been beaten and put aside. */
  beaten: number;
}) {
  const { table, trumpCard, trumpHolder, deckCount, from, leaving, onPass, over, beaten } = props;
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
    <View testID="felt" style={[styles.row, { borderColor: over === 'table' ? '#FFC93C' : FELT_EDGE }]}>
      <View
        ref={spots.at('deck')}
        testID="trump"
        role="img"
        aria-label={`${t('trump')}: ${nameOf(trumpCard)}`}
        style={styles.deck}
      >
        {deckCount > 0 || trumpHolder !== null ? (
          <View testID="trump-card">
            <CardView card={trumpCard} width={52} trump />
          </View>
        ) : (
          <Suit suit={trump} size={44} color={trump === 0 || trump === 3 ? '#FFFFFF' : '#FF8A9F'} />
        )}
        {trumpHolder !== null ? (
          <Text testID="trump-holder" numberOfLines={2} style={styles.holder}>
            {trumpHolder}
          </Text>
        ) : (
          <View style={styles.pile}>
            {deckCount > 1 && <CardBack width={16} />}
            <Text testID="deck-count" style={{ color: '#FFFFFF', fontFamily: display, fontSize: 15 }}>
              {deckCount}
            </Text>
          </View>
        )}
      </View>
      <View
        ref={spots.at('table')}
        testID="table"
        style={styles.area}
        onLayout={(e) => setArea({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
      >
        {area.width > 0 &&
          table.map((p) => (
            <View key={p.attack} style={pairSize}>
              <Played
                card={p.attack}
                width={width}
                trump={suitOf(p.attack) === trump}
                from={from.get(p.attack) ?? null}
                leaving={leaving}
                tilt={tiltOf(p.attack)}
              />
              {p.beat !== null && (
                <View style={{ position: 'absolute', left: width * 0.32, top: width * 0.2 }}>
                  <Played
                    card={p.beat}
                    width={width}
                    trump={suitOf(p.beat) === trump}
                    from={from.get(p.beat) ?? null}
                    leaving={leaving}
                    tilt={tiltOf(p.beat)}
                  />
                </View>
              )}
            </View>
          ))}
      </View>
      <View style={[styles.side, onPass && styles.sideWide]}>
        <View ref={spots.at('discard')} style={styles.discard}>
          {beaten > 0 && (
            <View testID="discard" role="img" aria-label={`${t('beaten')}: ${beaten}`} style={styles.discard}>
              {Array.from({ length: Math.min(PILE_MOST, Math.ceil(beaten / 2)) }, (_, i) => (
                <View
                  key={i}
                  style={[
                    styles.beaten,
                    {
                      transform: [
                        { translateX: ((i * 5) % 7) - 3 },
                        { translateY: ((i * 3) % 5) - 2 },
                        { rotate: `${((i * 47) % 70) - 35}deg` },
                      ],
                    },
                  ]}
                >
                  <CardBack width={20} />
                </View>
              ))}
            </View>
          )}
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
              ]}
            >
              <Text style={[styles.arrow, { color: over === 'pass' ? colors.onAccent : colors.accent }]}>➜</Text>
              <Text style={[styles.passText, { color: over === 'pass' ? colors.onAccent : colors.text }]}>{t('passOn')}</Text>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flex: 1,
    minHeight: 0,
    flexDirection: 'row',
    gap: 4,
    padding: 6,
    borderRadius: 20,
    borderWidth: 3,
    backgroundColor: FELT,
  },
  deck: { width: 54, alignItems: 'center', justifyContent: 'center', gap: 6 },
  holder: { color: '#FFFFFF', fontSize: 11, lineHeight: 14, textAlign: 'center' },
  pile: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  area: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  side: { width: 36, alignItems: 'center', gap: 6 },
  sideWide: { width: 70 },
  discard: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  beaten: { position: 'absolute' },
  passSpace: { flex: 1, width: '100%', justifyContent: 'center', paddingBottom: 24 },
  pass: {
    height: 112,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    padding: 2,
  },
  passOver: { transform: [{ scale: 1.08 }] },
  arrow: { fontSize: 24, lineHeight: 30 },
  passText: { fontSize: 12, lineHeight: 16, fontWeight: '600', textAlign: 'center' },
});
