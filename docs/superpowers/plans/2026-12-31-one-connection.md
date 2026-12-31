# One connection for every game with friends: plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** friends connect once and then play any game with friends, one after another.

**Architecture:** the lines belong to a `Group` on the host's phone. A game under way is a `Table` inside it, which knows
seats and rules but no lines. A friend's `Guest` learns from each message which game it shows. One screen, `/friends`, holds
it all; the games only lead there.

**Tech stack:** Expo Router, React Native Web, Jest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-31-one-connection-design.md`

## Global constraints

- Every visible text in English, Russian and Uzbek (Latin alphabet), in `src/shared/i18n.ts`.
- Phones of friends get only what their player may see; those who wait get no cards and no moves.
- At most six people. `server/` does not change.
- `src/shared/` does not import from `src/games/`: the route hands the games over.
- Fits 390x844 and 320x568, light and dark.

## Decisions

- **Hello** now says `plays: 'group'`. An old host answers `other` to it, and a new host answers `other` to an old friend, so neither hangs.
  The new phone says in words that one of the two has an old version; the host sees the friend's name too.
- **Links** stay `/?game=checkers&room=<code>`: the old app ignores a link without a game it knows. The new app only reads the code.
- **Messages to friends:** `lobby {names}`, `game {plays, game, names, missing, update, votes}`, `people {names, missing, votes}`,
  and new: `waits {names, plays, players}` for those who do not play.
- **Seats** follow the order of the list, so the host has seat 0 only when they play. `Setting.labelFor` names the first player when the host sits out.
- **Saved:** the game under way in `friends`, the place on the internet in `online`. The old `friends:<game>` and `online:<game>` are still
  read, and removed once people go on or start anew.
- **A game opens by itself** also when a friend is looking elsewhere in the app; only when a new game starts.
- **Joining during a game** is possible while there is room: the newcomer waits.

## Review focus

- A waiting friend drops out, or comes back, during a game: no pause, and nobody else notices.
- The host sits out: votes, "Start now", standing in and ending still work for them.
- A player leaves for good, the game goes on with a computer, then everybody returns to the list: the one who left is not on it.
- Three are connected, chess is picked, one of the chosen leaves before the start: Start waits for a new choice.
- The host's app closes during a game while someone waits: that person gets back in and waits again.

### Task 1: the group, the table and the guest

**Files:** create `src/shared/friends/{group,table,saved}.ts`, `group.test.ts`, `src/shared/friends/testing.ts` (`pair()`, `join()`);
change `party.ts`, `guest.ts`, `online.ts`, and the party tests of the games; delete `room.ts`.

**Produces:**
- `MOST_PEOPLE = 6`; `new Group(me)`; `Group.resume(rules, saved, me)`; `welcome(wire)`; `people`, `names()`, `away()`, `isFull()`, `remove(i)`
- `pick(rules)`, `picked`, `mustChoose()`, `toggle(i)`, `plays(i)`, `size()`, `setSize(n)`, `level`, `choices`, `canStart()`, `start()`
- `table: Table | null`, `again()`, `takeOver(seat)`, `toList()`, `end()`, `outdated: string | null`, `online?: HostPlace`
- `Table`: `rules, engine, game, dealt, names(), missing(), missingSeats(), votes(seat), wantAgain(seat), mine, source`
- `new Guest(find: (id) => AnyRules | undefined, wire, me)`; `stage` gains `'waits'`; `plays: string | null`, `players: Names`
- `loadLast(games, first?)`, `saveGame`, `forgetGame`, `loadPlace/savePlace/forgetPlace` without a game id

- [ ] Tests in `group.test.ts` for: two games one after another on the same lines; back to the list, still connected; the host picks two of three and
  the third gets no `update`; the host sits out; the Review focus lines; old versions both ways; six at most; old saves are read. Watch them fail.
- [ ] Write the code; move the games' party tests over. `npx jest src/shared/friends src/games` passes.

### Task 2: the screens

**Files:** create `src/app/friends.tsx`, `src/shared/friends/{Door,HostScreen,GuestScreen,parts,parties}.tsx?`; change `Friends.tsx`, `Invite.tsx`,
`callBack.ts`, `useInvited.ts`, `src/app/{index,_layout,game/[id]}.tsx`, `src/games/{types,registry}.ts`, the games' `index.ts` and `Screen`, `Round.tsx`, `i18n.ts`.

- [ ] Browser test `e2e/group.e2e.mjs`: from the home button three phones connect; chess for two of them while the third sees who plays; "Another game";
  Durak for all three; end early, back to the list; close the group. Then change the older browser tests to the new way in.
- [ ] Write the screens. `npm run typecheck`, `npm test`, `npm run e2e` pass.
- [ ] Look at screenshots of the door, the list, the choice of players, the waiting screen: light and dark, 390x844 and 320x568, three languages.

### Task 3: publish

- [ ] README, STATUS, the design documents. Merge `origin/main`, all checks again, push to `main`, watch the Publish run, try the live app.
