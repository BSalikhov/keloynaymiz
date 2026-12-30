import { StyleSheet, View } from 'react-native';

import type { Side } from './rules';

export const boardColors = { light: '#DDE6D2', dark: '#3E6E58', frame: '#24473A', mark: '#FFC93C' };

const LOOK = {
  w: { fill: '#FBF8EE', rim: '#CFC9B4', ring: '#DAD4C0', crown: '#A81C3B' },
  b: { fill: '#23282B', rim: '#0B0D0E', ring: '#4A5357', crown: '#FFC93C' },
};

/** A checker that fills its parent. Kings have a colored centre with a diamond. */
export function PieceView({ side, king }: { side: Side; king: boolean }) {
  const look = LOOK[side];
  return (
    <View style={[styles.disc, { backgroundColor: look.fill, borderColor: look.rim }]}>
      <View style={[styles.ring, king ? { borderColor: look.crown, backgroundColor: look.crown } : { borderColor: look.ring }]}>
        {king && <View style={[styles.crown, { backgroundColor: look.fill }]} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  disc: { position: 'absolute', inset: '10%', borderRadius: 999, borderWidth: 1, borderBottomWidth: 3, alignItems: 'center', justifyContent: 'center' },
  ring: { width: '66%', height: '66%', borderRadius: 999, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  crown: { width: '48%', height: '48%', borderRadius: 2, transform: [{ rotate: '45deg' }] },
});
