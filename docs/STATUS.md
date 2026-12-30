# Where the project stands

Last updated: 2026-12-30

## Done and live

- Home screen, settings, saving, offline use, light and dark, English, Russian, Uzbek
- Checkers (Russian rules): against the computer, two on one phone, or a friend on another phone
- 2048
- Color match, 30 levels, with stones in 3D, power gems (fire, lightning, rainbow crystal) and animations
- Durak for 2-6, against computers or people on separate phones. Attackers throw in while the defender thinks, the
  starter goes first (the others wait for "Done"; no person is ever skipped), only the defender's neighbours attack (or everyone, a match setting), and passing on can be
  switched off
- Playing with friends without internet, connected by scanning QR codes. Tried on real phones over a hotspot (Durak).

## Under way

- Playing Durak and checkers over the internet with friends, by link or code, with a notification that calls back whoever
  closes the app during a game. Built and tested on one computer, in the
  published app but hidden. To finish: the owner creates a free Cloudflare account and connects the repository (README,
  "Put the server online"); then put the address into `src/shared/friends/online.ts`, publish, and try it on real phones,
  also on mobile internet. Real notifications could not be tested here: check them on an Android phone and on an iPhone with
  the app on the home screen. Design: `docs/superpowers/specs/2026-12-30-online-friends-design.md`

## Next: the owner decides

- Later, after online play with friends: playing online with strangers. See
  `docs/superpowers/plans/2026-12-30-online-strangers.md`
- Another game: backgammon (narde), dominoes, sea battle, chess
- Polishing, after playing with friends
- The app stores. Needs a paid Apple account ($99 a year) for iPhones and a Google Play account.

## Open questions for the owner

- Durak: may you pass in the very first round? It is allowed now.
- Durak: do the new rules (starter first, both after "Done") play as expected on real phones?
- Color match: does it run smoothly on real phones, and are the levels still neither too easy nor too hard?
- Does the Uzbek read naturally?
- Do sounds work on an iPhone? It could not be tested.
- Does checkers with a friend work on real phones?

## Known small problems

- Screen readers do not say which checkers are kings.
- An installed (store) version would ask for the microphone without needing it. Before building one, turn off
  recording and background playback in the `expo-audio` plugin in `app.config.ts`.
