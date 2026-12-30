import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'Zerikma',
  slug: 'zerikma',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'zerikma',
  userInterfaceStyle: 'automatic',
  web: { output: 'single', favicon: './assets/images/favicon.png' },
  plugins: ['expo-router', 'expo-audio', 'expo-localization'],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
    baseUrl: process.env.BASE_URL ?? '',
  },
};

export default config;
