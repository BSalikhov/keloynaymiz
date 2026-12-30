import { StyleSheet, View } from 'react-native';

import { useState } from 'react';

import { CardView } from './CardView';

/** Three cards in a fan, the same shape as the other pictures. */
export function Icon() {
  const [width, setWidth] = useState(0);
  const card = width * 0.36;
  return (
    <View style={styles.table} aria-hidden onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 &&
        [
          { card: 8 + 27, turn: '-16deg', x: -0.6, y: 0.12 },
          { card: 7 + 9, turn: '0deg', x: 0, y: 0 },
          { card: 6, turn: '16deg', x: 0.6, y: 0.12 },
        ].map((c) => (
          <View
            key={c.card}
            style={{ position: 'absolute', transform: [{ translateX: c.x * card }, { translateY: c.y * card }, { rotate: c.turn }] }}>
            <CardView card={c.card} width={card} trump={false} />
          </View>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  table: { width: '100%', aspectRatio: 1.5, backgroundColor: '#24604A', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
