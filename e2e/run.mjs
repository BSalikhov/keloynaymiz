// Serves dist/ and runs every *.e2e.mjs here. Usage: node e2e/run.mjs [name filter]
import { readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

import { startServer } from '../server/local.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../dist', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.wav': 'audio/wav',
  '.ttf': 'font/ttf',
};

async function serve() {
  let offline = false;
  const server = createServer(async (req, res) => {
    if (offline) return req.socket.destroy();
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    const read = (p) => readFile(join(root, p)).then((body) => ({ body, type: TYPES[extname(p)] ?? 'application/octet-stream' }));
    const { body, type } = await read(path).catch(() => read('index.html'));
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }).end(body);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    setOffline: (value) => (offline = value),
    close: () => (server.closeAllConnections(), server.close()),
  };
}

const files = readdirSync(new URL('.', import.meta.url)).filter(
  (f) => f.endsWith('.e2e.mjs') && f.includes(process.argv[2] ?? ''),
);
const games = await startServer(8787, { PUSH_MS: 1500 }); // the address that the e2e build knows
const browser = await chromium.launch();
let full; // the usual test browser shows no notifications; this one does
const fullBrowser = () => (full ??= chromium.launch({ channel: 'chromium' }));
const jobs = [];
for (const file of files) {
  const { default: tests } = await import(`./${file}`);
  for (const [name, test] of Object.entries(tests)) jobs.push({ file, name, test });
}

async function run({ file, name, test }) {
  const server = await serve();
  const contexts = [];
  const errors = [];
  /** Opens a page in a fresh profile, with `storage` already saved. */
  const open = async (path = '/', { notifies, ...options } = {}, storage = {}) => {
    const context = await (notifies ? await fullBrowser() : browser).newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US', ...options });
    context.setDefaultTimeout(8000);
    contexts.push(context);
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e));
    const seed = Object.entries(storage).map(([k, v]) => [`keloynaymiz:${k}`, typeof v === 'string' ? v : JSON.stringify(v)]);
    if (seed.length) {
      await page.route('**/seed', (route) => route.fulfill({ contentType: 'text/html', body: '' }));
      await page.goto(`${server.url}/seed`);
      await page.evaluate((s) => s.forEach(([k, v]) => localStorage.setItem(k, v)), seed);
    }
    await page.goto(server.url + path);
    return page;
  };
  try {
    const limit = new Promise((_, fail) => setTimeout(fail, 90_000, new Error('took over 90 s')).unref());
    await Promise.race([test({ open, ...server }), limit]);
    if (errors.length) throw errors[0];
    console.log(`ok    ${file}: ${name}`);
  } catch (e) {
    process.exitCode = 1;
    console.log(`FAIL  ${file}: ${name}\n${e.stack}`);
  }
  await Promise.all(contexts.map((c) => c.close()));
  server.close();
}

const worker = async () => {
  for (let job; (job = jobs.shift()); ) await run(job);
};
await Promise.all([worker(), worker(), worker(), worker()]);
await browser.close();
await (await full)?.close();
games.stop();
console.log(process.exitCode ? 'e2e: FAILED' : 'e2e: all passed');
