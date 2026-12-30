import assert from 'node:assert/strict';

const installed = (page) => page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const countSounds = (page) =>
  page.addInitScript(() => {
    window.soundsPlayed = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.soundsPlayed++;
      return start.apply(this, args);
    };
  });

export default {
  'after one visit everything works offline, and moves are kept': async ({ open, url, setOffline }) => {
    const page = await open();
    await installed(page);
    setOffline(true);
    await assert.rejects(fetch(url)); // the server really is gone
    await page.reload();
    await page.getByTestId('tile-checkers').waitFor();
    await page.goto(`${url}/game/checkers`);
    await page.getByTestId('mode-friend').click();
    await page.getByTestId('start').click();
    await page.getByTestId('cell-c3').click();
    await page.getByTestId('cell-d4').click();
    await page.reload();
    await page.getByText('Black to move').waitFor();
    await page.getByTestId('open-help').click();
    await page.getByText('Capturing is mandatory', { exact: false }).waitFor();
    assert.ok(await page.evaluate(() => document.fonts.check('16px Unbounded_600SemiBold')));
  },

  'moves make a sound, also offline, unless sound is off': async ({ open, url, setOffline }) => {
    const page = await open();
    await installed(page);
    setOffline(true);
    await countSounds(page);
    await page.goto(`${url}/game/checkers`);
    await page.getByTestId('mode-friend').click();
    await page.getByTestId('start').click();
    await page.getByTestId('cell-c3').click();
    await page.getByTestId('cell-d4').click();
    await page.waitForFunction(() => window.soundsPlayed === 1);
    await page.goto(`${url}/settings`);
    await page.getByTestId('toggle-sound').click();
    await page.goto(`${url}/game/checkers`);
    await page.getByTestId('cell-d6').click();
    await page.getByTestId('cell-c5').click();
    await page.getByText('White', { exact: false }).first().waitFor();
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.soundsPlayed), 0);
  },

  'nothing is requested from other hosts': async ({ open, url }) => {
    const page = await open('/settings');
    const outside = [];
    page.context().on('request', (r) => {
      if (!r.url().startsWith(url) && !/^(data|blob):/.test(r.url())) outside.push(r.url());
    });
    await page.goto(url);
    await installed(page);
    await page.getByTestId('tile-checkers').click();
    await page.getByTestId('start').click();
    assert.deepEqual(outside, []);
  },

  'the app can be installed': async ({ open, url }) => {
    const page = await open('/game/checkers');
    const href = await page.locator('link[rel=manifest]').evaluate((el) => el.href);
    const manifest = await (await fetch(href)).json();
    assert.equal(manifest.display, 'standalone');
    assert.deepEqual([manifest.name, manifest.short_name], ['Zerikma', 'Zerikma']);
    assert.equal(await page.locator('meta[name=apple-mobile-web-app-title]').getAttribute('content'), 'Zerikma');
    assert.equal(new URL(manifest.start_url, href).href, `${url}/`);
    const icons = [...manifest.icons.map((i) => new URL(i.src, href).href), await page.locator('link[rel=apple-touch-icon]').evaluate((el) => el.href)];
    assert.equal(icons.length, 4);
    for (const icon of icons) assert.equal((await fetch(icon)).headers.get('content-type'), 'image/png', icon);
  },

  'iPhone visitors are told how to install, until they close it': async ({ open }) => {
    const page = await open('/', { userAgent: IPHONE });
    await page.getByTestId('install-hint').waitFor();
    // The home-screen copy has its own storage on iPhones, so it needs one launch online.
    await page.getByText('Open it there once with internet', { exact: false }).waitFor();
    await page.getByTestId('close-hint').click();
    await page.reload();
    await page.getByTestId('tile-checkers').waitFor();
    await page.waitForTimeout(300);
    assert.equal(await page.getByTestId('install-hint').count(), 0);
    const other = await open();
    await other.getByTestId('tile-checkers').waitFor();
    await other.waitForTimeout(300);
    assert.equal(await other.getByTestId('install-hint').count(), 0);
  },
};
