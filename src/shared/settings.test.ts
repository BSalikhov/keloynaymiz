import { defaultSettings, parseSettings } from './settings';

test('defaults follow the phone, with sound and vibration on', () => {
  expect(defaultSettings).toEqual({ theme: 'system', language: 'system', sound: true, vibration: true });
});

test('Uzbek is a valid language', () => {
  expect(parseSettings({ language: 'uz' }).language).toBe('uz');
});

test('parseSettings keeps good fields and defaults bad ones', () => {
  expect(parseSettings({ theme: 'dark', language: 'fr', sound: false })).toEqual({
    ...defaultSettings,
    theme: 'dark',
    sound: false,
  });
  expect(parseSettings(null)).toEqual(defaultSettings);
});
