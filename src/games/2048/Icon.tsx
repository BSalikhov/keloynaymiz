import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/shared/theme';

import { gridColors, tileLook } from './look';

/** Six tiles on a small board, the same shape as the other pictures. */
export function Icon() {
  const { dark, display } = useTheme();
  const colors = gridColors[dark ? 'dark' : 'light'];
  return (
    <View style={[styles.board, { backgroundColor: colors.board }]} aria-hidden>
      {[2, 0, 8, 128, 32, 2048].map((value, i) => (
        <View key={i} style={styles.slot}>
          <View style={[styles.tile, { backgroundColor: value ? tileLook(value).fill : colors.cell }]}>
            {value > 0 && (
              <Text style={{ color: tileLook(value).text, fontFamily: display, fontSize: value > 1000 ? 11 : value > 100 ? 14 : 20 }}>
                {value}
              </Text>
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  board: { flexDirection: 'row', flexWrap: 'wrap', width: '100%', aspectRatio: 1.5 },
  slot: { width: '33.333%', height: '50%', padding: 3 },
  tile: { flex: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
});
