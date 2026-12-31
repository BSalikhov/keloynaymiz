# Zerikma: design

Called Keloynaymiz until 2026-12-30.

Items marked **(call)** are proposals made while
writing this up, not things you asked for. Change any of them.

## What it is and why

One mobile app holding several casual games: checkers, 2048, a Russian card
game (Durak) and color match, with room for more. It works without internet.
Playing Durak and checkers offline with friends, each on their own phone, is
wanted too and comes in the second stage.

Assumption, not confirmed: it is eventually for anyone, not only your friends.

## Goals

- All four games playable offline, with no sign-up.
- Stage 1 opens from a link and can be added to the home screen.
- Stage 2 lets people nearby play on separate phones, no internet: Durak for
  2-4 people, checkers for 2.
- A new game can be added without changing the existing ones.

## Not included

Internet play with strangers (planned for later; with friends, by link or code, it was
agreed on 2026-12-30, see `2026-12-30-online-friends-design.md`), accounts, ads, purchases, leaderboards, cloud backup.

## What would make it a failure

- A game stops working without internet after the first load.
- An unfinished game is lost when the app closes.
- The computer opponent cheats by looking at hidden cards.

## Approaches considered

| Approach | Trade-off | Result |
|---|---|---|
| Expo (React Native): PWA first, installed app second | One codebase and early play from a link; nearby play waits for stage 2 | **Picked** |
| PWA only | No store cost, but nearby play needs awkward two-way QR scanning | Rejected |
| Straight to the installed app | Nearby play sooner; stores and Apple fee ($99 a year) from the start | Not picked |
| Flutter | Smooth, but uses Dart and is harder to try on a phone | Not picked |

## Stage 1: the PWA

### Home screen

    +---------------------------+
    |  Zerikma                [*]  |   [*] = settings
    |  +---------+ +---------+  |
    |  | 2048    | | Colors  |  |
    |  | Best    | | Level   |  |
    |  | 12 480  | | 7 of 30 |  |
    |  +---------+ +---------+  |
    |  +---------+ +---------+  |
    |  |Checkers | | Durak   |  |
    |  | 5 wins  | | Resume >|  |
    |  +---------+ +---------+  |
    +---------------------------+

- One tap starts a game's setup, or resumes an unfinished game.
- One saved game per title. Starting a new one over it asks first.
- Portrait layout. On wide screens the game is centred. **(call)**

### 2048

- 4x4 grid; swipe, or arrow keys on a computer.
- New tile after each move that changes the board: 2 (90%) or 4 (10%).
- Each tile merges at most once per move.
- Undo goes back one move; it is available again after the next move.
- Reaching 2048 shows a win, and play can continue. Best score is saved.

### Color match

- 8x8 board, six colors. Each color also has its own shape, so it is playable
  for color-blind people. **(call)**
- Swap neighbours to line up 3 or more. A swap that makes no match reverts.
- Matches clear, tiles fall, new ones drop in; chain reactions score more.
- 30 levels, unlocked in order. Each has a target score and a move limit,
  and awards 1-3 stars. **(call)**
- If no move is possible, the board reshuffles at no cost.
- Bigger groups make power gems, where the gem was moved to: four in a line a fire
  gem (bursts the cells around it), an L or T a lightning gem (its row and column),
  five in a line a rainbow crystal (swapped with a gem, takes that whole color; hit
  by a blast, the most common color). One power gem sets off another.
- Two power gems can be swapped without a line: two fires burst 5x5, two lightnings
  add the diagonals, fire and lightning clear three rows and columns, a crystal lends
  the other gem's power to its whole color, two crystals clear the board.
- The gems are pictures of cut stones, drawn by `scripts/make-gems.mjs`. Gems unite,
  shatter, fall and bounce; blasts show rings, beams and rays. If the phone asks for
  less movement, all of this stays still.
- A level that is won turns the board into a night sky with fireworks in the outlines
  of the six stones; more stars, more shells. Buttons work meanwhile.
- Sounds: struck glass, one step higher for every link of a chain; a drum, a crackle
  or a run of chimes for each kind of blast. Kept above the lowest tones, which phone
  speakers cannot play.
- A swap that lines up nothing shakes both gems. After 8 seconds without a move, two
  gems that can be swapped stir.

### Checkers (Russian rules)

- 8x8, 12 pieces each, white moves first.
- Men move forward and capture forward or backward. Kings fly.
- Capturing is mandatory, and a capture must be continued to its end. With
  several captures available, the player may choose any of them.
- A man reaching the last row mid-capture continues as a king.
- Captured pieces leave the board after the move and cannot be jumped twice.
- No pieces or no legal move means a loss. Draw: the same position three
  times, or 15 moves each with only king moves and no captures. **(call)**
- Against the computer (easy, medium, hard), or two people on one phone.
- Pieces that must capture are highlighted.
- The computer replies within about one second. **(call)**
- Statistics count games against the computer only. **(call)**

### Chess

Chosen by the owner on 2026-12-31, without details; everything marked **(call)** was picked by the builder.

- All the usual rules: castling, en passant, a pawn becomes a queen, rook, bishop or knight as the
  player picks, check, checkmate and stalemate.
- Draws come by themselves, without asking: stalemate, the same position three times, 50 moves
  each without a capture or a pawn move, or too few pieces left for a checkmate. **(call)**
- Against the computer (easy, medium, hard), two people on one phone, or a friend on another
  phone, set up exactly like checkers.
- Tapping a piece shows a dot on every square it can go to and a ring around what it can take.
  The last move is tinted, and the square of a king in check is red. **(call)**
- At the end the reason stands beside the result (Checkmate, Stalemate, ...).
- Easy looks only at captures and judges roughly, so it can lose a pawn or a piece but does not
  give its queen away. Medium also sees the answer to its move, but in about two moves of five it
  is careless and plays like easy. Hard thinks for about a second. (Easy was made smarter and
  medium sillier on 2026-12-31, at the owner's wish.) Medium and hard know some openings, so games differ.
  The computer thinks in short stretches, so the screen never stops. **(call)**
- The board is the one from checkers, with small letters and numbers at the edge. The pieces
  were drawn for this app, so no licence is needed. **(call)**
- No clock, no taking back, no offering a draw in the first version. **(call)**
- Statistics count games against the computer only.

### Durak (throw-in, подкидной)

- 36 cards, 6 each, 2-6 players: one person against computer players. The number
  of players and whether passing on is allowed are chosen before the game.
- The bottom card sets trumps. With six players there is no deck: a random dealt
  card is shown to everyone, with its holder's name, and sets trumps. The lowest trump attacks first; if nobody holds
  a trump, the first attacker is random.
- Only the defender's two neighbours attack, skipping players who are out. A match
  setting, shown for four or more players, lets everyone attack instead. They may
  throw in cards matching a rank on the table, also while the defender thinks.
- The one who started the round throws in first. The others may join once the
  starter taps Done. Then all may
  throw in until the round ends. If the defender takes before that, the starter
  still goes first. After Done a player is asked again only if a new rank appears
  or the defender takes.
- Each player's part shows at their name: red with swords may attack now, a red outline
  waits, a tick is done, blue-green with a shield defends; a pulsing frame marks whom
  the game waits for. The same colors carry this player's own message. A defender who
  gives up says so in a bubble until the cards are gone.
- Nobody is skipped: a round ends only when every attacker still in the game has
  tapped Done, also with nothing that fits (once all is beaten the button then says
  Beaten, «Бито»). Computers do so by themselves.
- At most 6 attack cards per round, but 5 until something has been beaten and put
  aside, and never more than the defender held when the round began.
- Beaten cards lie face down at the right of the table. The person's cards step
  back (smaller, 70% opacity) while others play.
- Defender beats everything: cards are discarded and the defender attacks next.
  Defender takes: they pick up the table and miss their attack.
- Hands refill to 6: attacker first, then others clockwise, defender last.
- With the deck empty, the last player holding cards is the durak. If the last
  players run out together, it is a draw.
- Three computer levels. It uses only its own hand and cards already shown.
- Passing on (переводной): before beating anything, the defender may add a card
  of the same rank; the next player, if holding enough cards, must then answer
  them all. The one who passed is then the starter. On unless switched off.
- A computer defends a little slower while a person could throw in, and computers
  throw in one card at a time.
- A person defending gets no hints about which cards fit. The Pass spot appears
  only when they hold a card of the same rank.
- Cards are tapped or dragged: onto the table to attack, onto an attacking card
  to beat it, onto the Pass spot to pass.
- Cards look solid: lit from the upper left, with thickness and shadows. Those from
  the deck and from other players turn over on the way, beaten ones turn face down.
  A dragged card leans with the finger. The deck is a pile that gets thinner; the
  backs carry an ikat pattern. Jacks, queens, kings and aces follow the classic
  deck, as the owner's sample does, in a plainer drawing of our own: jacks, queens and
  kings are framed, mirrored top and bottom, with white faces and four flat colors; an
  ace is one large suit, and number cards show as many suits as they are worth. The letter stays large at the left, for overlapping cards. Without this movement if the phone asks for less.
- At the end a dialog names everyone who got away and the durak, and offers
  another game with the same settings.

### Shared by all games

- One visual style; light and dark themes following the phone, or set by hand.
- English, Russian and Uzbek (Latin alphabet), following the phone, or set by hand.
- Sound and vibration switches. Vibration is hidden where unsupported.
- A short "how to play" page and basic statistics for each game.
- Progress is saved after every move.

### Offline behaviour

- The first visit needs internet and downloads everything.
- A new version downloads in the background and starts at the next launch.
- iPhone users get a short guide to adding it to the home screen. Safari may
  clear saved progress for sites that are not added.

## Playing with friends in the PWA

Tried on real phones first: a browser can reach another one
over Wi-Fi or a phone's hotspot, without internet, once both have scanned a code.

- Durak for 2-6 people. The host picks how many play, who may attack and whether
  passing is allowed; computers take the empty seats and make room for friends.
- Checkers and chess for 2. The host picks white, black or random, and sides change each
  game.
- The host creates a game. For each friend: the friend scans the host's code, the
  host scans the friend's. The host's phone runs the game and sends each phone
  only its own view. Codes can also be passed on as text.
- After a game everyone gets a Play again button and sees who is ready. The next game
  starts once all have tapped it; the host can also start without waiting.
- If someone drops out, the game waits. They come back to their cards by scanning
  again, or the computer plays for them until they do.
- The host's phone keeps the game; after closing it, friends scan again.
- Games with friends are not counted in the statistics.

## Stage 2: the installed app with nearby Durak and checkers

- iPhone and Android apps from the same code, with all stage 1 games.
- **Create game** opens a lobby; **Join** lists nearby games. Phones share
  Wi-Fi or one person's hotspot. If the list finds nothing, joining by QR code
  or typed address works too. **(call)**
- Durak: 2-4 people. The host can fill empty seats with computer players.
- Checkers: 2 people. The host picks white, black or random. **(call)**
- Both games use the same lobby, connection and rejoin behaviour. Checkers is
  built first, as the simpler test of the connection. **(call)**
- The host's phone runs the game and sends each phone only what that player may
  see.
- Screens stay awake during a nearby game. **(call)**
- A player who drops out has 60 seconds to return, then the computer takes over.
  They can still reclaim the seat later. **(call)**
- In checkers, the remaining player may keep waiting instead of playing the
  computer. **(call)**
- If the host drops out, the game pauses for everyone until the host returns.
  It does not move to another phone. **(call)**
- Phones with incompatible app versions get a clear message to update.
- Progress from the PWA does not carry over to the installed app. **(call)**
- Needs from you: an Apple developer account to install on iPhones, and a Google
  Play account to publish there. Testing needs at least two real phones,
  ideally one iPhone and one Android.

Stage 2 gets its own plan after stage 1 is in use.

## How it is put together

- Expo and TypeScript.
- Each game's rules are plain code with no screen code: state plus a move gives
  a new state. The same rules then serve people, computer players and stage 2.
- Durak supports several human seats and per-player views from the start.
- A list of games drives the home screen; a new game is one folder and one entry.
- Data stays on the device and is versioned so updates do not break saves.
  A save that cannot be read is dropped without crashing the app.

## Order of work

1. Home screen, settings, saving, offline support and checkers: first
   playable link.
2. 2048.
3. Color match.
4. Durak against the computer.
5. Stage 2: nearby checkers, then nearby Durak.

## How we know it works

- Automated tests cover every rule above, including the awkward checkers
  captures and Durak refill, limit and draw cases.
- Computer players play many full games against each other without an illegal
  move or a stuck game.
- All 30 color levels are checked to be winnable by simulated play.
- Browser tests cover resume after closing and play with the network off.
- You try each game on a real phone before the next one starts.

## Left to the builder

Libraries, animation details, exact colors and artwork, computer-player
algorithms, level numbers, and where the PWA is hosted (any free static host;
your account will be needed to publish it).
