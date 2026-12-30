import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { load, save } from './storage';

export type Settings = {
  theme: 'system' | 'light' | 'dark';
  language: 'system' | 'en' | 'ru' | 'uz';
  sound: boolean;
  vibration: boolean;
};

export const defaultSettings: Settings = { theme: 'system', language: 'system', sound: true, vibration: true };

export function parseSettings(x: unknown): Settings {
  const s = (typeof x === 'object' && x !== null ? x : {}) as Partial<Settings>;
  const pick = <T,>(value: unknown, allowed: readonly T[], fallback: T) =>
    allowed.includes(value as T) ? (value as T) : fallback;
  return {
    theme: pick(s.theme, ['system', 'light', 'dark'] as const, defaultSettings.theme),
    language: pick(s.language, ['system', 'en', 'ru', 'uz'] as const, defaultSettings.language),
    sound: pick(s.sound, [true, false], defaultSettings.sound),
    vibration: pick(s.vibration, [true, false], defaultSettings.vibration),
  };
}

const anything = (x: unknown): x is unknown => true;

type Value = { settings: Settings; update(change: Partial<Settings>): void };
const Context = createContext<Value>({ settings: defaultSettings, update: () => {} });

export const useSettings = () => useContext(Context);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    void load('settings', 1, anything).then((x) => setSettings(parseSettings(x)));
  }, []);

  if (!settings) return null; // wait, so the theme does not flash

  const update = (change: Partial<Settings>) => {
    const next = { ...settings, ...change };
    setSettings(next);
    void save('settings', 1, next);
  };
  return <Context value={{ settings, update }}>{children}</Context>;
}
