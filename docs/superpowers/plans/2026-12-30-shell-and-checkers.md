# App Shell and Checkers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A PWA that works offline, with the home screen, settings, saving, and a complete Russian checkers game.

**Architecture:** An Expo Router app exported as a single-page web app, with a Workbox service worker added after export. Each game is a folder with pure rules (`rules.ts`) and a screen, registered in one list that drives the home screen. Shared modules own storage, settings, text, theme, and sound/vibration.

**Tech Stack:** Expo SDK 58, TypeScript, Expo Router, Reanimated, Gesture Handler, AsyncStorage, Workbox, Jest (`jest-expo`), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-30-keloynaymiz-design.md`

This is plan 1 of 4 for stage 1. 2048, color match and Durak each get their own plan, because each is tried on a real phone before the next starts.

## Global Constraints

- Expo SDK 58. Install Expo-related packages with `npx expo install`, never a hand-picked version.
- All commands run from `/home/user/keloynaymiz`.
- No accounts, ads, analytics or runtime network requests to other hosts.
- Every visible string exists in English, Russian and Uzbek.
- Light and dark themes and the language follow the phone unless set by hand.
- `rules.ts` files import nothing from React, React Native or Expo.
- Randomness is passed in as `Rng = () => number` (0 inclusive to 1 exclusive).
- Progress is saved after every move. An unreadable save is dropped without crashing.
- Only registered games appear on the home screen; no "coming soon" tiles.
- Browser tests use the preinstalled Playwright and Chromium. Do not install either.

## Review Focus

1. Tapping while the computer is thinking or a piece is sliding: ignored, and no move is lost or doubled (Task 5).
2. Storage blocked or full, as in some private modes: the game stays playable, just unsaved (Task 2).
3. A damaged or older-format save: the setup screen opens, and settings and statistics survive (Tasks 2 and 5).
4. Closing the app during the computer's turn: on return the computer makes its move (Task 5).
5. Opening a game's address directly while offline: that game loads, not a browser error (Task 6).

## File Structure

| File | Responsibility |
|---|---|
| `app.config.ts` | App name, web export, optional `BASE_URL` for hosting in a subfolder |
| `src/app/_layout.tsx` | Providers and navigation |
| `src/app/index.tsx` | Home screen |
| `src/app/settings.tsx` | Settings screen |
| `src/app/game/[id].tsx` | Opens a registered game's screen |
| `src/app/help/[id].tsx` | "How to play" and statistics |
| `src/games/types.ts`, `registry.ts` | Game contract and list |
| `src/games/checkers/rules.ts`, `ai.ts`, `save.ts`, `Setup.tsx`, `Screen.tsx`, `index.ts` | Checkers |
| `src/shared/storage.ts` | Versioned saves and statistics |
| `src/shared/settings.tsx` | Settings and their provider |
| `src/shared/i18n.ts` | English and Russian text |
| `src/shared/theme.ts` | Colors, spacing, type |
| `src/shared/feedback.ts` | Sound and vibration |
| `src/shared/pwa.ts`, `pwa.web.ts` | Service worker and iPhone install hint |
| `scripts/build-pwa.mjs` | Export plus service worker |
| `scripts/make-sounds.mjs` | Generates the sound files |
| `e2e/run.mjs`, `e2e/*.e2e.mjs` | Browser tests |

---

### Task 1: Project setup and checkers rules

**Files:**
- Create: the Expo project files, `src/shared/rng.ts`, `src/games/checkers/rules.ts`
- Test: `src/games/checkers/rules.test.ts`

**Interfaces:**
- Produces, in `src/shared/rng.ts`: `type Rng = () => number`
- Produces, in `src/games/checkers/rules.ts`:

```ts
type Side = 'w' | 'b';
type Piece = { id: number; side: Side; king: boolean; cell: number }; // cell 0-63, row by row; white starts at the bottom
type State = { pieces: Piece[]; turn: Side; quiet: number; seen: string[] };
type Move = { from: number; path: number[]; captured: number[] }; // landing cells in order; captured cells
newGame(): State
legalMoves(state: State): Move[]
applyMove(state: State, move: Move): State
result(state: State): Side | 'draw' | null // the winner
isState(x: unknown): x is State
```

`quiet` counts single turns with only king moves and no capture; 30 is a draw. `seen` holds position keys since the last capture or man move; a third occurrence is a draw.

- [ ] **Step 1: Scaffold**

Run `git init -b main`. Create the project in the scratchpad with `npx create-expo-app@latest keloynaymiz --template default@sdk-58 --no-install`, then copy it here without its `.git`, keeping `docs/`. Delete the template's demo screens, components, hooks and `scripts/reset-project.js`. Leave one `src/app/index.tsx` showing "Keloynaymiz". Then run:

```bash
npm install
npx expo install @react-native-async-storage/async-storage expo-haptics expo-audio expo-localization
npx expo install jest-expo jest @types/jest -- --save-dev
npm install --save-dev workbox-build
```

Replace `app.json` with `app.config.ts`: name `Keloynaymiz`, slug and scheme `keloynaymiz`/`keloynaymiz`, portrait, `userInterfaceStyle: 'automatic'`, `web.output: 'single'`, and `experiments.baseUrl` set from `process.env.BASE_URL ?? ''`. Add scripts `test` (`jest`) and `typecheck` (`tsc --noEmit`), and the `jest-expo` preset.

- [ ] **Step 2: Verify the scaffold**

Run: `npm run typecheck && npx expo export -p web`
Expected: both exit 0 and `dist/index.html` exists. Make sure `dist/` and `node_modules/` are ignored, then commit: `chore: set up Expo project`.

- [ ] **Step 3: Write the failing tests.** A `pos('w', 'c3 e3', 'd4 Kf6')` helper builds a state from square names (`K` = king), and `show(move)` prints `c3:e5:g7` or `c3-d4`. Required cases:
  - The start has 12 pieces a side, white to move, and exactly 7 moves.
  - A man moves forward only, but captures backward.
  - Any capture removes all quiet moves; a capture must run to its end.
  - With a one-piece and a two-piece capture available, both are legal.
  - A king flies, captures at a distance, and may land on any free square beyond.
  - If some landing squares allow the king to go on capturing, only those are legal.
  - Two adjacent pieces in line block a king's capture.
  - A man reaching the last row mid-capture continues as a king, and stays one.
  - A piece already captured still blocks the way and cannot be jumped twice.
  - A capture may pass over its own starting square.
  - A side with no pieces, or no legal move, loses.
  - The third repeat of a position is a draw, and so is `quiet` reaching 30; a man move or capture resets both.
  - `applyMove` does not change its input.
  - `isState` rejects null, bad cells, light squares, two pieces on one cell, and repeated ids.
  - Counting all move sequences from the start gives 7, 49, 302, 1469, 7482, 37986, 190146 for depths 1-7.
  - 300 random games all finish.

- [ ] **Step 4: Run to see them fail**: `npm test -- rules`. Expected: FAIL, module not found.
- [ ] **Step 5: Implement the rules.**
- [ ] **Step 6: Run to see them pass**: `npm test -- rules && npm run typecheck`. Expected: PASS.
- [ ] **Step 7: Commit** `feat: add checkers rules`

---

### Task 2: Saves, statistics and settings

**Files:**
- Create: `src/shared/storage.ts`, `src/shared/settings.tsx`
- Test: `src/shared/storage.test.ts`, `src/shared/settings.test.ts`

**Interfaces:**
- Produces, in `storage.ts`:

```ts
load<T>(key: string, version: number, isValid: (x: unknown) => x is T): Promise<T | null>
save(key: string, version: number, data: unknown): Promise<void> // never rejects
remove(key: string): Promise<void>                               // never rejects
type Stats = { played: number; won: number; best: number };
loadStats(gameId: string): Promise<Stats>                        // zeros if none
recordStats(gameId: string, change: { played?: number; won?: number; best?: number }): Promise<void>
```

- Produces, in `settings.tsx`:

```ts
type Settings = { theme: 'system'|'light'|'dark'; language: 'system'|'en'|'ru'; sound: boolean; vibration: boolean };
const defaultSettings: Settings // system, system, true, true
parseSettings(x: unknown): Settings
SettingsProvider({ children }): JSX.Element
useSettings(): { settings: Settings; update(change: Partial<Settings>): void }
```

- [ ] **Step 1: Write the failing tests**, using AsyncStorage's supplied Jest mock.

```ts
const isNum = (x: unknown): x is number => typeof x === 'number';
test('round trip', async () => { await save('k', 1, 5); expect(await load('k', 1, isNum)).toBe(5); });
test('missing, other version, invalid data and broken JSON all load as null', async () => {
  expect(await load('none', 1, isNum)).toBeNull();
  await save('k', 1, 5);   expect(await load('k', 2, isNum)).toBeNull();
  await save('k', 1, 'x'); expect(await load('k', 1, isNum)).toBeNull();
  await AsyncStorage.setItem('keloynaymiz:k', '{oops'); expect(await load('k', 1, isNum)).toBeNull();
});
test('blocked storage does not throw', async () => {
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('full'));
  jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('blocked'));
  await expect(save('k', 1, 5)).resolves.toBeUndefined();
  await expect(load('k', 1, isNum)).resolves.toBeNull();
});
test('saves finish in the order they were made', async () => {
  await Promise.all([save('k', 1, 1), save('k', 1, 2), save('k', 1, 3)]);
  expect(await load('k', 1, isNum)).toBe(3);
});
test('stats add up and best never goes down', async () => {
  await Promise.all([recordStats('g', { played: 1, best: 50 }), recordStats('g', { played: 1, won: 1, best: 20 })]);
  expect(await loadStats('g')).toEqual({ played: 2, won: 1, best: 50 });
});
test('parseSettings keeps good fields and defaults bad ones', () => {
  expect(parseSettings({ theme: 'dark', language: 'fr', sound: false })).toEqual({ ...defaultSettings, theme: 'dark', sound: false });
  expect(parseSettings(null)).toEqual(defaultSettings);
});
```

- [ ] **Step 2: Run to see them fail**: `npm test -- shared`. Expected: FAIL, modules not found.

- [ ] **Step 3: Implement.** Keys are prefixed `keloynaymiz:` and stored as `{ v, data }`. All writes and `recordStats` run through one promise queue. The provider renders nothing until settings have loaded, so the theme does not flash.

- [ ] **Step 4: Run to see them pass**: `npm test -- shared && npm run typecheck`. Expected: PASS.

- [ ] **Step 5: Commit** `feat: add saves, statistics and settings`

---

### Task 3: Text, theme, sound and vibration

**Files:**
- Create: `src/shared/i18n.ts`, `src/shared/theme.ts`, `src/shared/feedback.ts`, `scripts/make-sounds.mjs`, `assets/sounds/{move,merge,win,lose}.wav`
- Test: `src/shared/i18n.test.ts`

**Interfaces:**
- Consumes: `useSettings`, `Settings`
- Produces:

```ts
// i18n.ts
type TextKey = keyof typeof en;
resolveLanguage(setting: Settings['language'], deviceCodes: (string | null)[]): 'en' | 'ru'
useText(): (key: TextKey) => string
formatNumber(n: number): string // 12480 -> "12 480", non-breaking space
// theme.ts
useTheme(): Theme // { dark: boolean; colors: { background, surface, text, muted, accent, onAccent }; space: { s: 8, m: 16, l: 24 }; radius: 16 }
// feedback.ts
type Cue = 'move' | 'merge' | 'win' | 'lose';
canVibrate: boolean
useFeedback(): (cue: Cue) => void
```

- [ ] **Step 1: Write the failing tests**

```ts
test('language: setting wins, then the first supported device language, then English', () => {
  expect(resolveLanguage('en', ['ru'])).toBe('en');
  expect(resolveLanguage('system', ['ru', 'en'])).toBe('ru');
  expect(resolveLanguage('system', ['de', 'ru'])).toBe('ru');
  expect(resolveLanguage('system', ['de', null])).toBe('en');
});
test('both languages have the same non-empty keys', () => {
  expect(Object.keys(ru).sort()).toEqual(Object.keys(en).sort());
  for (const v of [...Object.values(en), ...Object.values(ru)]) expect(v.trim()).not.toBe('');
});
test('numbers are grouped', () => expect(formatNumber(12480)).toBe('12\u00a0480'));
```

- [ ] **Step 2: Run to see them fail**: `npm test -- i18n`. Expected: FAIL.

- [ ] **Step 3: Implement.** Use the frontend-design skill for the palette; text needs 4.5:1 contrast in both themes. `make-sounds.mjs` writes four mono 22 kHz tones, each under 0.6 s. `canVibrate` is true on native, and on web only if `navigator.vibrate` exists. Web vibration calls `navigator.vibrate`; native uses `expo-haptics`. A failed sound is ignored. Sounds must not stop music the person is already playing.

- [ ] **Step 4: Run to see them pass**: `node scripts/make-sounds.mjs && npm test && npm run typecheck`. Expected: PASS, four `.wav` files.

- [ ] **Step 5: Commit** `feat: add text, theme and feedback`

---

### Task 4: Home, settings and help screens

**Files:**
- Create: `src/games/types.ts`, `src/games/registry.ts`, `src/games/checkers/index.ts`, a minimal `src/games/checkers/Screen.tsx`, `src/games/checkers/save.ts`, `src/app/settings.tsx`, `src/app/game/[id].tsx`, `src/app/help/[id].tsx`, `e2e/run.mjs`, `e2e/shell.e2e.mjs`
- Modify: `src/app/_layout.tsx`, `src/app/index.tsx`, `package.json`

**Interfaces:**
- Consumes: Tasks 1-3
- Produces:

```ts
// games/types.ts
type Game = {
  id: string; title: TextKey; help: TextKey; color: string;
  saveVersion: number;
  isSave(x: unknown): boolean;
  summary(stats: Stats): { label: TextKey; value: number };
  Screen: React.ComponentType;
};
// games/registry.ts
const games: Game[]
findGame(id: string): Game | undefined
```

- Save key for a game in progress: `save:<id>`. For checkers: id `checkers`, `saveVersion` 1, `isSave: isSave`, summary is wins. `save.ts` has `type Save = { state: State; mode: { kind: 'friend' } | { kind: 'computer'; level: Level; human: Side } }`, `type Level = 'easy' | 'medium' | 'hard'` and `isSave(x: unknown): x is Save`.
- Test ids: `tile-<id>`, `resume-<id>`, `open-settings`, `theme-<value>`, `language-<value>`, `toggle-sound`, `toggle-vibration`, `open-help`, `stats-played`, `stats-won`, `go-home`.
- `e2e/run.mjs` serves `dist/` on a free port with unknown paths falling back to `index.html`, launches Chromium, and runs every `*.e2e.mjs`. Each exports `default async ({ browser, url, setOffline }) => void`; `setOffline(true)` stops the server from answering. It exits 1 if any fails. The script `e2e` is `expo export -p web && node e2e/run.mjs`.

- [ ] **Step 1: Write the failing browser test** `shell.e2e.mjs`, using a 390x844 page with locale `en-US`:
  - Home shows exactly one tile, `tile-checkers`, and no `resume-checkers`.
  - Choosing `language-ru` changes the settings title to `Настройки`; it is still Russian after a reload.
  - Choosing `theme-dark` changes the page background; it stays after a reload.
  - A fresh context with locale `ru-RU` starts in Russian; one with `colorScheme: 'dark'` starts dark.
  - `/game/checkers` opens the game; its `open-help` shows rules and zero played and won.
  - `/game/unknown` shows a message and `go-home` returns to the home screen.

- [ ] **Step 2: Run to see it fail**: `npm run e2e`. Expected: FAIL on the missing `tile-checkers`.

- [ ] **Step 3: Implement.** Two-column grid as sketched in the spec, content at most 480 px wide and centred. Home reloads statistics and saves each time it is shown. A tile shows "Resume" when a valid save exists. The vibration switch is hidden when `canVibrate` is false. Every control has an accessibility label and is at least 44x44.

- [ ] **Step 4: Run to see it pass**: `npm run e2e && npm test && npm run typecheck`. Expected: PASS. Look at screenshots of home and settings in both themes.

- [ ] **Step 5: Commit** `feat: add home, settings and help screens`

---

### Task 5: Playable checkers

**Files:**
- Create: `src/games/checkers/ai.ts`, `src/games/checkers/ai.test.ts`, `src/games/checkers/Setup.tsx`, `e2e/checkers.e2e.mjs`
- Modify: `src/games/checkers/Screen.tsx`

**Interfaces:**
- Consumes: Task 1 rules; `Save`, `Level`; `load`, `save`, `remove`, `recordStats`; `useFeedback`, `useText`, `useTheme`
- Produces: `chooseMove(state: State, level: Level, rng: Rng, now?: () => number): Move`
- Test ids: `mode-computer`, `mode-friend`, `level-<level>`, `side-w`, `side-b`, `start`, `board`, `cell-<a1..h8>`, `status`, `result`, `new-game`, `confirm-new`, `cancel-new`. `board`'s accessibility label lists pieces as `w:c3,Kd4 b:f6`.

- [ ] **Step 1: Write the failing AI tests**
  - Every level always returns a legal move, across 20 games against random play.
  - Medium and hard take a win in one, and avoid a move that gives away a piece for nothing.
  - Out of 20 games with alternating colors, hard beats easy at least 16 times and never loses more than 1.
  - Hard returns within 900 ms from the start and from an open king ending.
- [ ] **Step 2: Implement the AI.** Alpha-beta search. Easy looks 1 move ahead and picks at random 30% of the time; medium looks 4 ahead; hard deepens until 600 ms. Captures are searched past the depth limit. Equal moves are chosen by `rng`. Run `npm test -- ai`; expected PASS. Commit `feat: add checkers computer player`.
- [ ] **Step 3: Write the failing browser test**, seeding `keloynaymiz:save:checkers` where a position is needed:
  - Setup offers the computer (three levels, either color) or a friend; the last choice is not required to start.
  - Against a friend: tapping c3 then d4 moves the piece and passes the turn. Tapping an illegal square does nothing.
  - When a capture is available, only pieces that must capture are highlighted. A two-step capture can be tapped square by square.
  - Against the computer, it replies to a move; fast extra taps meanwhile change nothing.
  - Playing black, the computer moves first and black is at the bottom.
  - A save made on the computer's turn makes it move after loading.
  - A reload keeps the board, and home shows `resume-checkers`.
  - A final capture shows `result`, removes the save, and counts one win. Friend games do not count in statistics.
  - `new-game` asks first during play.
  - A damaged save opens setup without a page error.
  - At 320x568 the board and controls fit without scrolling.
- [ ] **Step 4: Run to see it fail**: `npm run e2e`. Expected: FAIL.
- [ ] **Step 5: Implement the screen.** Pieces are drawn by `id` and slide in 180 ms per step, or instantly with reduced motion. The computer starts thinking after the slide ends. Save after every move. For two people the board stays fixed, with white at the bottom. If only one continuation exists after the first tap, the piece still moves only where tapped; tapping the final square of an unambiguous capture plays the whole capture.
- [ ] **Step 6: Run to see it pass**: `npm test && npm run e2e && npm run typecheck`. Expected: PASS. Look at screenshots in both themes.
- [ ] **Step 7: Commit** `feat: add playable checkers`

---

### Task 6: Offline PWA

**Files:**
- Create: `public/index.html`, `public/manifest.json`, `public/icons/{192,512,maskable-512,apple-180}.png`, `src/shared/pwa.ts`, `src/shared/pwa.web.ts`, `src/shared/pwa.test.ts`, `scripts/build-pwa.mjs`, `e2e/offline.e2e.mjs`, `README.md`
- Modify: `src/app/_layout.tsx`, `src/app/index.tsx`, `package.json`

**Interfaces:**
- Consumes: `load`, `save`, `useText`
- Produces: `registerPwa(): void` (does nothing on native); `needsIosInstallHint(ua: string, touchPoints: number, standalone: boolean): boolean`
- Scripts: `build:pwa` runs `node scripts/build-pwa.mjs`; `e2e` now runs `build:pwa` in place of the plain export.

- [ ] **Step 1: Write the failing tests**

`pwa.test.ts`: `needsIosInstallHint` is true for an iPhone user agent and for an iPad reporting as `Macintosh` with 5 touch points. It is false for Android, for a Mac with 0 touch points, and whenever `standalone` is true.

`offline.e2e.mjs`:
  - After one visit with an active service worker, `setOffline(true)`: home reloads, and `/game/checkers` opened directly loads and accepts a move.
  - A move made offline is still there after an offline reload.
  - No request goes to any other host.
  - Every icon in the manifest loads, and `start_url` opens the home screen.
  - With an iPhone user agent, the hint `install-hint` appears on home; once closed, it stays closed after a reload.

- [ ] **Step 2: Run to see them fail**: `npm test -- pwa; npm run e2e`. Expected: FAIL.

- [ ] **Step 3: Implement.** `build-pwa.mjs` runs the web export, then Workbox `generateSW` over all of `dist/` including fonts and sounds, with `navigateFallback` set to `<BASE_URL>/index.html`, `skipWaiting: false`, and `cleanupOutdatedCaches: true`. A new version therefore starts at the next launch. `registerPwa` runs in production only and also requests persistent storage. The manifest uses relative addresses, `display: standalone`, and `orientation: portrait`. Icons are drawn from one SVG through Chromium. The README covers running, testing, building, and hosting with `BASE_URL`.

- [ ] **Step 4: Run to see them pass**: `npm test && npm run e2e && npm run typecheck`. Expected: PASS.

- [ ] **Step 5: Check a subfolder build**: `BASE_URL=/keloynaymiz npm run build:pwa`. Expected: `dist/index.html`, the service worker fallback and script addresses all begin with `/keloynaymiz/`.

- [ ] **Step 6: Commit** `feat: make the app installable and offline`

---

## After this plan

Hosting needs the owner's account, so publishing is a separate step done with them. They then try checkers on a real phone before 2048 starts.
