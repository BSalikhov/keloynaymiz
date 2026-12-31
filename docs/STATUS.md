# Where the project stands

Last updated: 2026-12-31

## Done and live

- Home screen, settings, saving, offline use, light and dark, English, Russian, Uzbek
- Checkers (Russian rules): against the computer, two on one phone, or a friend on another phone. The board is
  nearly as wide as the phone and sits in the middle, within reach of the thumb
- Chess, with all the usual rules: against the computer (easy, medium, hard), two on one phone, or a friend on another
  phone, nearby or over the internet. Tapping a piece shows its moves; a king in check turns red; the end says why
- 2048. "New game" asks in a dialog over the board before a game under way is given up
- Color match, 30 levels, with stones in 3D, power gems (fire, lightning, rainbow crystal), its own sounds,
  animations, and fireworks when a level is won
- Durak for 2-6, against computers or people on separate phones. Attackers throw in while the defender thinks, the
  starter goes first (the others wait for "Done"; no person is ever skipped), only the defender's neighbours attack (or everyone, a match setting), and passing on can be
  switched off. Colors show who attacks, waits and defends, and whoever takes says so in a bubble. Cards in 3D that turn over, lean and cast shadows,
  with figures of their own on each jack, queen, king and ace
- The same colors on Android as on the iPhone: Android browsers with a dark mode of their own no longer turn white cards
  and QR codes black (the page says it handles dark itself)
- Playing again with friends: after a game everyone can ask for another, sees who is ready, and the next
  one starts when all are
- One connection for every game with friends: "Play with friends" on the home screen (or inside a game), connect once, then
  play Durak, checkers and chess one after another. The host picks the game, and who plays when more are connected than it
  takes; the others wait and can play next time. Up to six people. Design: `docs/superpowers/specs/2026-12-31-one-connection-design.md`
- Playing with friends without internet, connected by scanning QR codes. Tried on real phones over a hotspot (Durak).
- Playing Durak, checkers and chess over the internet with friends, by link or code, with a notification that calls back whoever
  closes the app during a game. The game server runs on the owner's free Cloudflare account and is updated by each push to
  `main` (README, "Put the server online"). Design: `docs/superpowers/specs/2026-12-30-online-friends-design.md`

## Under way

Nothing.

## Next: the owner decides

- Later, after online play with friends: playing online with strangers. See
  `docs/superpowers/plans/2026-12-30-online-strangers.md`
- Another game. Suggested order, looked up on 2026-12-30:
  1. Block puzzle (fit shapes into a grid, fill lines): alone, small
  2. Tile matching (find and clear matching tiles from a pile): alone, medium
  3. Backgammon (narde): alone or with a friend, medium
  4. Ludo (dice race, 2-4 players): alone or with friends, medium
  5. Dominoes (2-4 players): alone or with friends, medium
  6. Arrow puzzle (send every arrow off the board in the right order): alone, medium
  7. Sea battle: alone or with a friend, medium
- Polishing, after playing with friends
- The app stores. Needs a paid Apple account ($99 a year) for iPhones and a Google Play account.

## Open questions for the owner

- Durak: may you pass in the very first round? It is allowed now.
- Are the cards and the QR code now white on the Android phone? Tested only in Chromium with its forced dark mode. If not:
  which browser? Some versions of Samsung Internet may ignore the page's wish.
- Durak: do the new rules (starter first, both after "Done") play as expected on real phones?
- Color match: do the new sounds please? They were made and measured, but nobody has listened to them yet.
- Color match: does it run smoothly on real phones, and are the levels still neither too easy nor too hard?
- Internet play: does it work on real phones, also on mobile internet and after a visit to Telegram?
- Internet play: does the notification come, on Android and on an iPhone with the app on the home screen? Real
  notifications could not be tested.
- Does the Uzbek read naturally?
- Do sounds work on an iPhone? It could not be tested.
- One connection for all games: does it work on real phones, nearby and over the internet? Tried only in test browsers.
- With friends: a friend who taps "Leave" leaves the group, not only the game. Is that what people expect?
- Do checkers and chess with a friend work on real phones?
- Chess: are the three levels right (easy is meant to be beatable by a beginner), and does "hard" answer within about a
  second on real phones without the screen stopping? Tested only with a slowed-down computer.
- Chess: is a clock wanted, or a way to offer a draw or take back a move? The first version has none.
- Checkers: is the board now easy to reach, and are the squares at the edges easy to tap?

## Known small problems

- The app moved from `/keloynaymiz/` to `/zerikma/` on 2026-12-30. Copies added to a home screen from the old address never
  update; they must be added again from the new one, and their results stay behind.
- Screen readers do not say which checkers are kings.
- An installed (store) version would ask for the microphone without needing it. Before building one, turn off
  recording and background playback in the `expo-audio` plugin in `app.config.ts`.
