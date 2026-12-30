# Keloynaymiz

Casual games that work without internet. So far: Russian checkers, 2048, color match and Durak.

- Design: `docs/superpowers/specs/2026-12-30-keloynaymiz-design.md`
- Plans: `docs/superpowers/plans/`

## Run it

    npm install
    npm run web          # in a browser, while developing
    npm start            # or on a phone, through the Expo Go app

## Check it

    npm run typecheck
    npm test             # rules, computer player, saving
    npm run e2e          # builds the app and drives it in Chromium (needs Playwright)

## Build and host it

    npm run build:pwa    # writes dist/

Upload `dist/` to any static host that serves HTTPS. For a subfolder, such as
`https://name.github.io/keloynaymiz/`, build with `BASE_URL=/keloynaymiz`. After the
first visit the app works offline; a new version starts at the next launch.

## Playing with friends

`src/shared/friends/` connects phones directly (WebRTC, no server; the QR codes
carry the connection details). `src/games/durak/friends/` holds the host's room
and the guest's side. `public/test.html` is a throwaway page for checking whether
two phones can connect.

## Add a game

Create `src/games/<name>/` exporting a `Game` (see `src/games/types.ts`), add it
to `src/games/registry.ts`, and add its text to `src/shared/i18n.ts`. Keep the
rules free of React so that they can be tested and reused.

`scripts/make-sounds.mjs` and `scripts/make-icons.mjs` regenerate the sounds and icons.
