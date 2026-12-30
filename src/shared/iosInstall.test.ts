import { needsIosInstallHint } from './iosInstall';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';

test('iPhones and iPads in a browser get the hint', () => {
  expect(needsIosInstallHint(IPHONE, 5, false)).toBe(true);
  expect(needsIosInstallHint(MAC, 5, false)).toBe(true); // iPads call themselves Macs
});

test('installed apps, Android and real Macs do not', () => {
  expect(needsIosInstallHint(IPHONE, 5, true)).toBe(false);
  expect(needsIosInstallHint(ANDROID, 5, false)).toBe(false);
  expect(needsIosInstallHint(MAC, 0, false)).toBe(false);
});
