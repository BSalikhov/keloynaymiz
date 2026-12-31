import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { games } from '@/games/registry';
import { saveKey, type Game } from '@/games/types';
import { canPlayWithFriends, isConnected, useParty } from '@/shared/friends/parties';
import { useInvited } from '@/shared/friends/useInvited';
import { formatNumber, useText } from '@/shared/i18n';
import { InstallHint } from '@/shared/InstallHint';
import { load, loadStats, type Stats } from '@/shared/storage';
import { useTheme } from '@/shared/theme';
import { AppName, Body, Button, IconButton, Page } from '@/shared/ui';

type Progress = { stats: Stats; unfinished: boolean };

async function readProgress(game: Game): Promise<Progress> {
  const isSave = (x: unknown): x is unknown => game.isSave(x);
  const [stats, saved] = await Promise.all([loadStats(game.id), load(saveKey(game.id), game.saveVersion, isSave)]);
  return { stats, unfinished: saved !== null };
}

function Tile({ game, progress }: { game: Game; progress?: Progress }) {
  const router = useRouter();
  const theme = useTheme();
  const t = useText();
  const summary = progress && game.summary(progress.stats);
  return (
    <Pressable
      testID={`tile-${game.id}`}
      role="button"
      onPress={() => router.navigate({ pathname: '/game/[id]', params: { id: game.id } })}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: theme.colors.surface, borderRadius: theme.radius, opacity: pressed ? 0.8 : 1 },
      ]}>
      <game.Icon />
      <View style={styles.label}>
        <Text style={[styles.name, { color: theme.colors.text, fontFamily: theme.display }]}>{t(game.title)}</Text>
        {progress?.unfinished ? (
          <Body testID={`resume-${game.id}`} style={{ color: theme.colors.accent, fontWeight: '600' }}>
            {t('resume')}
          </Body>
        ) : (
          <Body muted>{summary ? `${t(summary.label)}: ${formatNumber(summary.value)}` : ' '}</Body>
        )}
      </View>
    </Pressable>
  );
}

/** A link from a friend leads here, with a code. */
export default function Index() {
  const room = useInvited();
  if (room) return <Redirect href={{ pathname: '/friends', params: { room } }} />;
  return <Home />;
}

function Home() {
  const router = useRouter();
  const t = useText();
  const connected = isConnected(useParty());
  const [progress, setProgress] = useState<Record<string, Progress>>({});

  useFocusEffect(
    useCallback(() => {
      let current = true;
      void Promise.all(games.map(async (g) => [g.id, await readProgress(g)] as const)).then((entries) => {
        if (current) setProgress(Object.fromEntries(entries));
      });
      return () => {
        current = false;
      };
    }, []),
  );

  return (
    <Page
      title={<AppName />}
      back={false}
      right={<IconButton testID="open-settings" label={t('settings')} symbol="⚙︎" onPress={() => router.navigate('/settings')} />}>
      <InstallHint />
      {canPlayWithFriends() && (
        <Button testID="open-friends" label={t(connected ? 'returnFriends' : 'friendsPlay')} onPress={() => router.navigate('/friends')} />
      )}
      <View style={styles.grid}>
        {games.map((g) => (
          <Tile key={g.id} game={g} progress={progress[g.id]} />
        ))}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  tile: { flexBasis: '45%', flexGrow: 1, maxWidth: '50%', overflow: 'hidden' },
  label: { padding: 12, gap: 2 },
  name: { fontSize: 15, lineHeight: 22 },
});
