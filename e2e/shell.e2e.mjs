import assert from 'node:assert/strict';

import { recolored, SPECKS } from './recolored.mjs';

const background = (page) => page.getByTestId('screen').last().evaluate((el) => getComputedStyle(el).backgroundColor);
const LIGHT = 'rgb(233, 239, 232)';
const DARK = 'rgb(15, 24, 20)';

export default {
  'the name is white and green in both themes': async ({ open }) => {
    for (const colorScheme of ['light', 'dark']) {
      const name = (await open('/', { colorScheme })).getByTestId('app-name');
      assert.equal(await name.innerText(), 'Zerikma');
      const colorOf = (el) => el.evaluate((e) => getComputedStyle(e).color);
      assert.equal(await colorOf(name), 'rgb(255, 255, 255)');
      assert.equal(await name.locator('*').innerText(), 'ma');
      assert.equal(await colorOf(name.locator('*')), 'rgb(91, 208, 143)');
    }
  },

  'home shows only the games that exist': async ({ open }) => {
    const page = await open();
    await page.getByTestId('tile-checkers').waitFor();
    assert.equal(await page.locator('[data-testid^=tile-]').count(), 5);
    assert.equal(await page.locator('[data-testid^=resume-]').count(), 0);
  },

  'language can be set and is remembered': async ({ open }) => {
    const page = await open('/settings');
    await page.getByRole('heading', { name: 'Settings' }).waitFor();
    await page.getByTestId('language-ru').click();
    await page.getByRole('heading', { name: 'Настройки' }).waitFor();
    await page.reload();
    await page.getByRole('heading', { name: 'Настройки' }).waitFor();
  },

  'Uzbek can be chosen, fits a small phone, and the page says which language it is in': async ({ open }) => {
    const page = await open('/settings', { viewport: { width: 320, height: 568 } });
    await page.getByTestId('language-uz').click();
    await page.getByRole('heading', { name: 'Sozlamalar' }).waitFor();
    await page.waitForFunction(() => document.documentElement.lang === 'uz');
    const cut = await page.locator('[role=radio] > *').evaluateAll((els) =>
      els.filter((el) => el.getBoundingClientRect().width > el.parentElement.getBoundingClientRect().width).map((el) => el.textContent));
    assert.deepEqual(cut, []);
    await page.goto(new URL('/', page.url()).href);
    await page.getByText('Shashka').waitFor();
  },

  'theme can be set and is remembered': async ({ open }) => {
    const page = await open();
    await page.getByTestId('open-settings').click();
    await page.getByTestId('theme-dark').waitFor();
    assert.equal(await background(page), LIGHT);
    await page.getByTestId('theme-dark').click();
    await page.waitForTimeout(50);
    assert.equal(await background(page), DARK);
    await page.reload();
    await page.getByTestId('theme-dark').waitFor();
    assert.equal(await background(page), DARK);
  },

  'language and theme follow the phone': async ({ open }) => {
    const russian = await open('/', { locale: 'ru-RU' });
    await russian.getByText('Шашки').waitFor();
    const dark = await open('/', { colorScheme: 'dark' });
    await dark.getByTestId('tile-checkers').waitFor();
    assert.equal(await background(dark), DARK);
  },

  // Android browsers can recolor pages in dark mode, which turned Durak's white cards black.
  'an Android phone that darkens pages by itself leaves the colors alone': async ({ open }) => {
    const page = await open('/settings', { colorScheme: 'dark' });
    for (const theme of ['system', 'light', 'dark']) {
      await page.getByTestId(`theme-${theme}`).click();
      const settings = await recolored(page); // the theme has just changed, with the app open
      await page.goto(new URL('/', page.url()).href); // the pictures of all games, cards among them
      await page.getByTestId('tile-durak').waitFor();
      const home = await recolored(page);
      assert.ok(settings < SPECKS && home < SPECKS, `theme ${theme}: settings ${settings}, home ${home}`);
      await page.getByTestId('open-settings').click();
    }
  },

  'sound can be switched off and is remembered': async ({ open }) => {
    const page = await open('/settings');
    const toggle = page.getByTestId('toggle-sound');
    assert.equal(await toggle.getAttribute('aria-checked'), 'true');
    await toggle.click();
    await page.reload();
    await toggle.waitFor();
    assert.equal(await toggle.getAttribute('aria-checked'), 'false');
  },

  'a game opens by address, with rules and statistics': async ({ open }) => {
    const page = await open('/game/checkers');
    await page.getByTestId('open-help').click();
    await page.getByText('Capturing is mandatory', { exact: false }).waitFor();
    assert.equal(await page.getByTestId('stats-played').innerText(), '0');
    assert.equal(await page.getByTestId('stats-won').innerText(), '0');
  },

  'an unknown game leads back home': async ({ open }) => {
    const page = await open('/game/unknown');
    await page.getByText('There is no such game.').waitFor();
    await page.getByTestId('go-home').click();
    await page.getByTestId('tile-checkers').waitFor();
  },
};
