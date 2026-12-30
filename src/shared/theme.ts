import { useColorScheme } from 'react-native';

import { useSettings } from './settings';

const light = {
  background: '#E9EFE8',
  surface: '#FFFFFF',
  text: '#14231C',
  muted: '#50635A',
  accent: '#A81C3B',
  onAccent: '#FFFFFF',
};
const dark: typeof light = {
  background: '#0F1814',
  surface: '#1C2A23',
  text: '#E8F0EA',
  muted: '#9FB3A8',
  accent: '#FF8A9F',
  onAccent: '#2B0711',
};

const shared = { space: { s: 8, m: 16, l: 24 }, radius: 16, display: 'Unbounded_600SemiBold' };

export type Theme = typeof shared & { dark: boolean; colors: typeof light };

export function useTheme(): Theme {
  const system = useColorScheme();
  const { settings } = useSettings();
  const isDark = (settings.theme === 'system' ? system : settings.theme) === 'dark';
  return { ...shared, dark: isDark, colors: isDark ? dark : light };
}
