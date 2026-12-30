import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { findGame } from '@/games/registry';
import { formatNumber, useText } from '@/shared/i18n';
import { NoGame } from '@/shared/NoGame';
import { loadStats, type Stats } from '@/shared/storage';
import { useTheme } from '@/shared/theme';
import { Body, Page } from '@/shared/ui';

export default function HelpScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const game = findGame(id);
  const t = useText();
  const { colors, display, radius } = useTheme();
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    void loadStats(id).then(setStats);
  }, [id]);

  if (!game) return <NoGame />;
  const summary = stats && game.summary(stats);
  const numbers = stats && [
    { id: 'stats-played', label: t('played'), value: stats.played },
    { id: 'stats-won', label: t('wins'), value: stats.won },
    ...(summary?.label === 'best' ? [{ id: 'stats-best', label: t('best'), value: stats.best }] : []),
  ];
  return (
    <Page title={t(game.title)}>
      <Text role="heading" style={[styles.heading, { color: colors.text, fontFamily: display }]}>
        {t('help')}
      </Text>
      <Body>{t(game.help)}</Body>
      <Text role="heading" style={[styles.heading, { color: colors.text, fontFamily: display }]}>
        {t('statistics')}
      </Text>
      <View style={styles.row}>
        {numbers?.map((n) => (
          <View key={n.id} style={[styles.stat, { backgroundColor: colors.surface, borderRadius: radius }]}>
            <Text testID={n.id} style={[styles.number, { color: colors.text, fontFamily: display }]}>
              {formatNumber(n.value)}
            </Text>
            <Body muted>{n.label}</Body>
          </View>
        ))}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 16, lineHeight: 24 },
  row: { flexDirection: 'row', gap: 16 },
  stat: { flex: 1, padding: 16 },
  number: { fontSize: 24, lineHeight: 34 },
});
