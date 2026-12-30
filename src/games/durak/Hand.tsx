import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { CARD_RATIO, cardId, CardView, useCardName } from './CardView';
import { rankOf, suitOf, type Card } from './rules';

const MIN_STRIP = 26; // how much of a covered card stays free to tap
const LIFT = 8;

/** Suits together with colours taking turns, trumps last, low to high. */
function inOrder(hand: Card[], trump: number): Card[] {
  const suits = [0, 1, 3, 2].filter((s) => s !== trump);
  const place = (c: Card) => (suitOf(c) === trump ? 9 : suits.indexOf(suitOf(c))) * 10 + rankOf(c);
  return [...hand].sort((a, b) => place(a) - place(b));
}

export function Hand(props: { hand: Card[]; trump: number; playable: Set<Card>; myTurn: boolean; onPlay(card: Card): void }) {
  const { hand, trump, playable, myTurn, onPlay } = props;
  const nameOf = useCardName();
  const [space, setSpace] = useState(0);

  const width = Math.min(64, space / 5.4);
  const height = width * CARD_RATIO;
  const perRow = Math.max(1, Math.floor((space - width) / MIN_STRIP) + 1);
  const rowCount = Math.max(1, Math.ceil(hand.length / perRow));
  const inRow = Math.ceil(hand.length / rowCount);
  const cards = inOrder(hand, trump);
  const rows = Array.from({ length: rowCount }, (_, r) => cards.slice(r * inRow, (r + 1) * inRow));
  const rowStep = height * 0.52;

  return (
    <View
      style={{ height: space ? height + LIFT + rowStep * (rowCount - 1) : 90 }}
      onLayout={(e) => setSpace(e.nativeEvent.layout.width)}>
      {space > 0 &&
        rows.map((row, r) => {
          const step = row.length > 1 ? Math.min(width + 4, (space - width) / (row.length - 1)) : 0;
          const left = (space - (step * (row.length - 1) + width)) / 2;
          return row.map((card, i) => {
            const can = playable.has(card);
            return (
              <Pressable
                key={card}
                testID={`card-${cardId(card)}`}
                role="button"
                aria-label={nameOf(card)}
                disabled={!can}
                onPress={() => onPlay(card)}
                style={[styles.card, { left: left + i * step, top: r * rowStep + (can ? 0 : LIFT), width, height }]}>
                <CardView card={card} width={width} trump={suitOf(card) === trump} dim={myTurn && !can} />
              </Pressable>
            );
          });
        })}
    </View>
  );
}

const styles = StyleSheet.create({ card: { position: 'absolute' } });
