# Zerikma

Casual games that work without internet. So far: Russian checkers, chess, 2048, color match and Durak.

- Design: `docs/superpowers/specs/2026-12-30-zerikma-design.md`
- Plans: `docs/superpowers/plans/`

## Run it

    npm install
    npm run web          # in a browser, while developing
    npm start            # or on a phone, through the Expo Go app

## Check it

    npm run typecheck
    npm test             # rules, computer player, saving
    npm run e2e          # builds the app and drives it in Chromium (needs Playwright, and once: cd server && npm ci)
    cd server && npm test   # the game server, on this computer

## Build and host it

    npm run build:pwa    # writes dist/

Upload `dist/` to any static host that serves HTTPS. For a subfolder, such as
`https://name.github.io/zerikma/`, build with `BASE_URL=/zerikma`. After the
first visit the app works offline; a new version starts at the next launch.

## Playing with friends

`src/shared/friends/` connects phones directly (WebRTC, no server; the QR codes
carry the connection details). The connection belongs to a group, not to a game: `group.ts` is the host's side (who is
connected, which game is next and who plays it), `table.ts` one game under way in it, `guest.ts` a friend's side. All of it
shows at `/friends` (`Friends.tsx`), wherever people came from. A game joins in with a `party.ts` (see `PartyGame`), given
as `party` in its `Game`. Design: `docs/superpowers/specs/2026-12-31-one-connection-design.md`

Over the internet the same messages go through the small server in `server/`, a Cloudflare Worker with one Durable
Object for each group (`online.ts`; design: `docs/superpowers/specs/2026-12-30-online-friends-design.md`). The app offers
this only when it knows the server's address: `SERVER` in `online.ts`, or `EXPO_PUBLIC_ONLINE_SERVER` when building.

## Put the server online

Once, in the Cloudflare dashboard (a free account):

1. Workers & Pages > Create application > import a repository > GitHub > `zerikma`.
2. Name `zerikma` (the same as `name` in `wrangler.jsonc`), deploy command `npx wrangler deploy`, no build command. Leave the root
   directory empty: Cloudflare must find `wrangler.jsonc`, or it puts a copy of the app there instead of the server.
3. Its address is `https://zerikma.<account>.workers.dev`; it answers "Zerikma game server".
   Put `wss://zerikma.<account>.workers.dev` into `online.ts`.

From then on a push to `main` updates it. Under Settings > Build, set the watch paths to `server/*` and `wrangler.jsonc`, so that only changes
to the server do; an update cuts all lines for a moment. If the app moves to another address, change `APP` in `wrangler.jsonc`.
There are no secrets; the server makes its key for notifications by itself.

## Add a game

Create `src/games/<name>/` exporting a `Game` (see `src/games/types.ts`), add it
to `src/games/registry.ts`, and add its text to `src/shared/i18n.ts`. Keep the
rules free of React so that they can be tested and reused.

Board games for two (checkers, chess) share `src/games/duel/`: setup, the board, playing on one phone, against the
computer and with friends. Such a game brings its rules (`DuelRules`) and what its board looks like. A computer player
that thinks for long does so in short stretches, so that the screen never freezes.

`scripts/make-sounds.mjs`, `scripts/make-icons.mjs` and `scripts/make-gems.mjs` regenerate the sounds, icons and gems.
