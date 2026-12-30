// Draws the app icons. Run: node scripts/make-icons.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('..', import.meta.url));

/** Two-by-two board with a white king and a black man; `inset` keeps it clear of round masks. */
const svg = (inset) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100%" height="100%" style="display:block">
  <rect width="100" height="100" fill="#3E6E58"/>
  <g transform="translate(${inset} ${inset}) scale(${(100 - 2 * inset) / 100})">
    <rect width="50" height="50" fill="#DDE6D2"/>
    <rect x="50" y="50" width="50" height="50" fill="#DDE6D2"/>
    <circle cx="75" cy="27" r="19" fill="#0B0D0E"/><circle cx="75" cy="25" r="19" fill="#23282B"/>
    <circle cx="75" cy="25" r="11" fill="none" stroke="#4A5357" stroke-width="2.5"/>
    <circle cx="25" cy="77" r="19" fill="#CFC9B4"/><circle cx="25" cy="75" r="19" fill="#FBF8EE"/>
    <circle cx="25" cy="75" r="12" fill="#A81C3B"/>
    <rect x="20.5" y="70.5" width="9" height="9" rx="1" fill="#FBF8EE" transform="rotate(45 25 75)"/>
  </g>
</svg>`;

const files = [
  ['public/icons/192.png', 192, 0],
  ['public/icons/512.png', 512, 0],
  ['public/icons/maskable-512.png', 512, 14],
  ['public/icons/apple-180.png', 180, 0],
  ['assets/images/icon.png', 1024, 0],
  ['assets/images/favicon.png', 48, 0],
];
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [file, size, inset] of files) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0">${svg(inset)}</body>`);
  await page.screenshot({ path: root + file });
}
await browser.close();
