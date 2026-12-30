# Where the project stands

Last updated: 2026-12-30

## Done and live

- Home screen, settings, saving, offline use, light and dark, English, Russian, Uzbek
- Checkers (Russian rules): against the computer, two on one phone, or a friend on another phone
- 2048
- Color match, 30 levels
- Durak, with throwing in and passing on: against 1-3 computers, or 2-5 people on separate phones
- Playing with friends without internet, connected by scanning QR codes. Tried on real phones over a hotspot (Durak).

## Under way

- Durak, in its own session: throwing in while the defender thinks, the starter's priority, up to 6 players with only
  the defender's neighbours attacking, and match settings for the number of players and for passing.

## Next: the owner decides

- Another game: backgammon (narde), dominoes, sea battle, chess
- Polishing, after playing with friends
- The app stores. Needs a paid Apple account ($99 a year) for iPhones and a Google Play account.

## Open questions for the owner

- Durak: may you pass in the very first round? It is allowed now.
- Does the Uzbek read naturally?
- Do sounds work on an iPhone? It could not be tested.
- Does checkers with a friend work on real phones?

## Known small problems

- Screen readers do not say which checkers are kings.
- An installed (store) version would ask for the microphone without needing it. Before building one, turn off
  recording and background playback in the `expo-audio` plugin in `app.config.ts`.
