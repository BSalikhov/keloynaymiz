# One connection for every game with friends: design

The owner agreed on 2026-12-31. Items marked **(call)** were decided while writing this down; change them with a reason.

## Why

In the owner's words: "can we make offline connection global for every game so that when i want to play any game one
connection is enough?" Today a connection belongs to one game, so changing from Durak to chess means scanning again.
Friends who sit together should connect once and then play one game after another.

## What people see

- The home screen has a "Play with friends" button. One person is the host; the others join once, by scanning or, over
  the internet, by one link or code. That holds for all games.
- Then everyone sees who is connected, and the host sees the games that can be played with friends (now Durak, checkers
  and chess).
- The host picks a game, with its settings as now, and it opens on every phone by itself.
- After a game: "Play again" as now, or, for the host, "Another game", which brings everyone back to the list, still connected.
- If the host stops a game early, everyone goes back to the list, still connected. The host's question must say so.
  Closing the whole group is a separate choice, on the list. **(call)**
- With more people connected than the game allows, the host picks who plays. The owner chose this "for now", over two
  pairs playing at once. The host may leave themselves out. **(call)**
- Those who do not play wait and see who is playing. They stay connected and can be picked next time.
  They do not see the game. **(call)**
- "Play with friends" inside a game stays and leads to the same group, with that game already picked. **(call)**
- 2048 and Color match are for one player and are not in the list.

## Limits the owner knows about

- Nearby, whoever closes the app or loses the line scans again; the others stay connected. If the host closes the app,
  everyone scans again. Over the internet people come back by themselves, as now.
- Everyone needs the new version. A phone with an old one must get a clear answer, not hang. **(call)**

## Must keep working

- Friends' phones get only what their player may see; those who wait get nothing about cards or moves.
- "Play again" asks only those who played.
- Computers fill Durak's empty seats and stand in for someone missing. Someone who only waits and drops out must not
  pause the game. **(call)**
- An unfinished game with friends from the previous version opens, or falls back to the start without an error. The same
  for links to a game that were already sent.
- Notifications that call people back lead to the right place.
- The group is for up to six people, the most that any game takes. **(call)**

## Approaches

| Way | Trade-off | Result |
|---|---|---|
| The connection belongs to a group; games run inside it | The start of every game with friends changes, so all of them need testing | **Picked** |
| Keep a room for each game and hand the lines over when the game changes | Less to change, but who is connected would live in several places, and waiting people have no place | Rejected |
| Two pairs play at once | With four people nobody waits, but much more work and more that can go wrong | Not now; the owner may ask later |

## Left to the builder

How the group and the running game are split in `src/shared/friends/` (today `HostRoom` and `Guest` are tied to one game's
rules, and `parties` in `Friends.tsx` is kept by game), the messages, what is saved, the exact words in three languages, and
the look of the list. The server only passes messages on and should not need a change.

## As built

Plan: `docs/superpowers/plans/2026-12-31-one-connection.md`. Decided while building **(call)**:

- One screen for the host: who is connected, the games, the settings of the picked one, "Play". From three people on, a game
  for two asks who plays; the first two are picked already, and a tap on a third replaces the one picked last.
- A game opens on a friend's phone also when they are looking elsewhere in the app.
- While there is room, people can join during a game. They wait.
- A friend's "Leave" leaves the whole group; the question says so.
- "Play with friends" on the home screen becomes "Back to my friends" while connected.
- Two different versions: the friend's new app says so itself. A friend's old app can only say that the host plays a different
  game, so the host's phone names the friend and says what to do.
- Links still carry a game (`?game=checkers&room=...`), only because the previous version ignores links without one.

## Not included

Two games at once, watching others play, moving the group to another phone when the host leaves, strangers.
