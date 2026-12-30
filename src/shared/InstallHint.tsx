import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { useText } from './i18n';
import { needsIosInstallHint } from './iosInstall';
import { load, save } from './storage';
import { useTheme } from './theme';
import { Body, Button } from './ui';

const isTrue = (x: unknown): x is true => x === true;

function onIosInBrowser() {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return false;
  const standalone =
    (navigator as { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;
  return needsIosInstallHint(navigator.userAgent, navigator.maxTouchPoints, standalone);
}

export function InstallHint() {
  const t = useText();
  const { colors, radius } = useTheme();
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (onIosInBrowser()) void load('hintClosed', 1, isTrue).then((closed) => setShown(!closed));
  }, []);

  if (!shown) return null;
  const close = () => {
    setShown(false);
    void save('hintClosed', 1, true);
  };
  return (
    <View testID="install-hint" style={[styles.card, { backgroundColor: colors.surface, borderRadius: radius }]}>
      <Text style={[styles.title, { color: colors.text }]}>{t('installTitle')}</Text>
      <Body muted>{t('installText')}</Body>
      <Button quiet testID="close-hint" label={t('close')} onPress={close} style={{ backgroundColor: colors.background }} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 8 },
  title: { fontSize: 16, lineHeight: 24, fontWeight: '600' },
});
