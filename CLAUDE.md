# Keloynaymiz

A mobile web app (PWA) with games that work without internet, alone or with friends nearby.
Live: https://bsalikhov.github.io/keloynaymiz/

Start with `docs/STATUS.md`: what is done, what is under way and what comes next.
Update it as part of every task. How things are built: `README.md`. What was agreed: `docs/superpowers/specs/`.

## Working with the owner

- Plain, short language; no code terms. They try things on their phone and report back.
- One session for each big task.
- Finished work goes straight to `main`, without a pull request. A push to `main` publishes the app, so push only
  when every check passes, then see that the Publish run succeeded and the live app works.
- After a release, remind them to close the app and open it again (perhaps twice). Friends must update too.

## Rules for the code

- Write a failing test first. Before pushing: `npm run typecheck`, `npm test`, `npm run e2e`
  (first `npm ci` in `server/`). After changing `server/`, also `npm test` there.
- Look at screenshots, in light and dark, at 390x844 and 320x568. Tests do not see everything.
- Every visible text exists in English, Russian and Uzbek (Latin alphabet), in `src/shared/i18n.ts`.
- Game rules (`rules.ts`) contain no screen code. Computer players and friends' phones get only what they may see.
- Saved games from the previous version must still open, or fall back to the setup screen.

## Traps

- In Claude's cloud sessions, set `EXPO_OFFLINE=1` for `expo install`; its version service is blocked there.
- Playwright and Chromium come with those sessions; do not install them.
- Playwright's `setOffline` also cuts phone-to-phone connections. Do not use it to test playing with friends.
