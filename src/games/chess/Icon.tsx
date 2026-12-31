import { StyleSheet, View } from 'react-native';

import { boardColors } from '../duel/look';
import { PieceView } from './PieceView';

/** A corner of the board, three squares by two. */
export function Icon() {
  return (
    <View style={styles.board}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <View key={i} style={[styles.cell, { backgroundColor: i % 2 ? boardColors.light : boardColors.dark }]}>
          {i === 1 && <PieceView side="b" kind="k" />}
          {i === 3 && <PieceView side="w" kind="n" />}
          {i === 5 && <PieceView side="w" kind="p" />}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  board: { flexDirection: 'row', flexWrap: 'wrap', width: '100%', aspectRatio: 1.5 },
  cell: { width: '33.333%', height: '50%' },
});
