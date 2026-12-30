import qrcode from 'qrcode-generator';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

export function QrCode({ text }: { text: string }) {
  const qr = qrcode(0, 'L');
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount();
  let squares = '';
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) if (qr.isDark(row, col)) squares += `M${col} ${row}h1v1h-1z`;
  }
  return (
    <View testID="qr" role="img" aria-label="QR" style={styles.paper}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${size} ${size}`}>
        <Path d={squares} fill="#000000" />
      </Svg>
    </View>
  );
}

// White with a wide edge in both themes; cameras need it.
const styles = StyleSheet.create({
  paper: { width: '100%', aspectRatio: 1, padding: 18, borderRadius: 16, backgroundColor: '#FFFFFF' },
});
