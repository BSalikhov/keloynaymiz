# Playing with friends over the internet: design

The owner agreed on 2026-12-30: friends join by link or code, without signing up. Strangers come later
(`docs/superpowers/plans/2026-12-30-online-strangers.md`). Items marked **(call)** were decided while building.

Since 2026-12-31 the code belongs to a group that plays any of the games: `2026-12-31-one-connection-design.md`.

## What people see

- "Play with friends" asks where the friends are: **Nearby** (as before, no internet) or **Over the internet**.
- The host creates a game and gets a code of 9 digits, and a button that sends a link. Digits, because they are easy
  to read aloud and to type on any keyboard. **(call)**
- A friend opens the link and is in; the first time, the phone asks for a name. Or they open the app, tap Join and type
  the code. iPhones open links in the browser, not in the app on the home screen, so the code matters.
- Durak for 2-6, checkers for 2. Computers fill seats, as nearby.
- The host's phone runs the game. While it is away, everyone waits. Whoever was away comes back by themselves.
- In the lobby a friend who is away for a moment keeps their seat, marked "Not here now". The host may remove them, and
  a newcomer takes such a seat when no other is left. **(call)**
- Whoever closes the app during a game, the host too, gets a notification after a minute: "Your friends are waiting". Tapping it
  opens the same game. The owner asked for this on 2026-12-30. Only once each time, only while someone else is there, and not
  after leaving on purpose. The app asks for permission in the lobby, with a button that says why. On iPhones this works only in
  the app on the home screen; elsewhere, or after a refusal, nothing is shown and the game works as before.
- Reloading the page, or the phone closing it, brings people back: the address keeps the code, and
  "Continue the last game" is there for the app on the home screen.

## Approaches

| Way | Trade-off | Result |
|---|---|---|
| A server passes every message on | Works on every network. A little delay; each message counts towards the free limit | **Picked** |
| Phones talk directly, the server only introduces them (WebRTC) | Fewer messages, but many mobile networks block it, and then a paid relay is needed anyway | Rejected |
| The server runs the game | Needed for strangers, not for friends | Later |

## The server (`server/`)

One Cloudflare Worker, and one Durable Object for each room, which only passes messages on. It never looks inside them.

- `wss://<server>/<code>`. The subprotocols say who is calling: `k1, host.<key>` or `k1, guest`. The host's phone makes up
  the code and a secret key. The first to come with a key owns the room; later only that key opens it as host.
- Texts, server to host: `o<line>` a friend came, `c<line>` left, `m<line>:<message>`. Host to server: `m<line>:<message>`,
  `c<line>` close that friend's line, `end`. To a friend: `h1`/`h0` the host is here/away, `m<message>`. From a friend: `m<message>`.
- `n<address>`, from either side: where to send this person's notifications; `n` alone: nowhere, they are leaving on purpose.
- Notifications (Web Push) carry no text, so no names or cards pass through Google or Apple. The phone keeps the words, in its own language,
  and the link (`callBack.ts`, `public/push.js`). `https://<server>/push-key` gives the public key; the server makes the key pair
  itself and keeps it in its own storage, so there is no secret to handle. Only the browsers' own push services are allowed as addresses.
- `ping` is answered `pong` without waking the room. A phone that is quiet for 45 seconds counts as gone.
- Before closing a line the server says `x<code>`, because phones may notice the closing itself much later. Codes: 4004 no such room, 4008 taken over by another window, 4009 the code belongs to someone else,
  4010 closed by the host, 4013 too many people, 4029 too fast, 4000 quiet for too long.
- Limits: only the app's own address, 60 connections a minute from one network address, 10 friends' lines a room, 4 KB a message from a
  friend and 64 KB from the host, 10 messages a second from a friend and 60 from the host.
- A room ends when the host ends it, or after 24 hours without a message. A host who returns later simply opens it again.
- Nothing about the game is kept there: only the key, the time of the last message, and the addresses for notifications, which go
  when their owner leaves or the room ends.

## Trust

- The host's phone checks every move, as nearby. A friend's id, which brings them back to their seat, goes only to the host.
- Whoever has the code can join the lobby. The host sees everyone and can remove them. With a billion codes, few rooms and the
  limit above, guessing is hopeless.
- The free plan stops when its daily limit is reached; it does not send a bill.

## Free limits (Cloudflare's documentation, read through a search on 2026-12-30)

100,000 requests a day (20 incoming messages on an open line count as one; opening a line counts too) and 13,000 GB-s a day,
which is about 29 hours of play a day even if every room were awake without a pause. Rooms sleep between moves, so really far more.
At the limit new requests fail until 00:00 UTC. The app then says that the game server does not answer.

## Not included

Chat, voice, moving the game to another phone when the host leaves, turning a nearby game into an internet one.
