// Builds dist/: the web app plus everything that makes it installable and offline.
// Set BASE_URL (for example /zerikma) when it will be hosted in a subfolder.
import { execFileSync } from 'node:child_process';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generateSW } from 'workbox-build';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = `${root}dist`;
const base = (process.env.BASE_URL ?? '').replace(/\/+$/, '');
if (base && !base.startsWith('/')) throw new Error('BASE_URL must start with /');

execFileSync('npx', ['expo', 'export', '-p', 'web'], { cwd: root, stdio: 'inherit', env: { ...process.env, BASE_URL: base } });

const head = `
    <link rel="manifest" href="${base}/manifest.json" />
    <link rel="apple-touch-icon" href="${base}/icons/apple-180.png" />
    <meta name="apple-mobile-web-app-title" content="Zerikma" />
    <meta name="color-scheme" content="light dark" />
    <meta name="theme-color" content="#E9EFE8" media="(prefers-color-scheme: light)" />
    <meta name="theme-color" content="#0F1814" media="(prefers-color-scheme: dark)" />
    <style>
      html { background: #E9EFE8; overscroll-behavior: none; -webkit-tap-highlight-color: transparent; }
      @media (prefers-color-scheme: dark) { html { background: #0F1814; } }
    </style>
    <script>
      if ('serviceWorker' in navigator) addEventListener('load', () => {
        navigator.serviceWorker.register('${base}/sw.js').catch(() => {});
        navigator.storage?.persist?.().catch(() => {});
      });
    </script>
  </head>`;
const index = `${dist}/index.html`;
const html = readFileSync(index, 'utf8');
const finished = html.replace(/<meta name="viewport"[^>]*>/, '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />').replace('</head>', head);
if (!finished.includes('viewport-fit') || !finished.includes('manifest.json')) throw new Error('index.html has changed shape');
writeFileSync(index, finished);
copyFileSync(index, `${dist}/404.html`); // lets GitHub Pages open a game by its address

const { count, size, warnings } = await generateSW({
  globDirectory: dist,
  globPatterns: ['**/*'],
  globIgnores: ['sw.js', '404.html', 'metadata.json'],
  swDest: `${dist}/sw.js`,
  navigateFallback: `${base}/index.html`,
  skipWaiting: false, // a new version starts at the next launch, never mid-game
  clientsClaim: true,
  cleanupOutdatedCaches: true,
  inlineWorkboxRuntime: true,
  importScripts: ['push.js'], // calls people back to a game over the internet
  sourcemap: false,
  maximumFileSizeToCacheInBytes: 10_000_000,
});
if (warnings.length) throw new Error(warnings.join('\n'));
console.log(`Offline copy: ${count} files, ${(size / 1e6).toFixed(1)} MB`);
