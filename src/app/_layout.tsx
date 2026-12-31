import { Unbounded_600SemiBold } from '@expo-google-fonts/unbounded/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { useGameOpens } from '@/shared/friends/parties';
import { useLanguage } from '@/shared/i18n';
import { SettingsProvider } from '@/shared/settings';
import { useTheme } from '@/shared/theme';

function Screens() {
  const theme = useTheme();
  const language = useLanguage();
  useGameOpens();

  useEffect(() => {
    if (Platform.OS === 'web') document.documentElement.lang = language; // for screen readers and translators
  }, [language]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    // Android browsers recolor dark pages unless told not to ("only"): white cards turned black.
    document.querySelector('meta[name=color-scheme]')?.setAttribute('content', theme.dark ? 'only dark' : 'only light');
  }, [theme.dark]);

  return (
    <>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.background } }}>
        {/* A swipe in a game is a move, not a way back. */}
        <Stack.Screen name="game/[id]" options={{ gestureEnabled: false }} />
        <Stack.Screen name="friends" options={{ gestureEnabled: false }} />
      </Stack>
    </>
  );
}

export default function Layout() {
  const [ready, error] = useFonts({ Unbounded_600SemiBold });
  if (!ready && !error) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SettingsProvider>
        <Screens />
      </SettingsProvider>
    </GestureHandlerRootView>
  );
}
