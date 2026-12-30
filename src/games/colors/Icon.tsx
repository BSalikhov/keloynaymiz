import { StyleSheet, View } from 'react-native';

import { boardColor, GemView } from './GemView';

/** The six gems, in the same shape as the other pictures. */
export function Icon() {
  return (
    <View style={styles.board} aria-hidden>
      {[0, 2, 1, 3, 5, 4].map((color) => (
        <View key={color} style={styles.cell}>
          <GemView color={color} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  board: { flexDirection: 'row', flexWrap: 'wrap', width: '100%', aspectRatio: 1.5, backgroundColor: boardColor },
  cell: { width: '33.333%', height: '50%', padding: 5 },
});
