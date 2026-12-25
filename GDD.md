# Puzzle Mashup: Game Design Document

Version 1.0, 2026-12-21. The owner reviewed and agreed every section. Terms are defined in [GLOSSARY.md](GLOSSARY.md).

This is a from-scratch rewrite of the prototype in `ozokuz/ppm`. That repository is kept untouched for reference.

## How to read the numbers

Rules in this document are agreed. Numbers have different levels of confidence:

- **[Tested]**: confirmed by playtesting the prototype.
- **[Start]**: an agreed starting value that playtests are expected to change.
- No tag: a rule, or a value carried over from the prototype without specific playtest feedback.

All timings are simulation frames at 60 per second unless stated otherwise.

---

## 1. Vision

Puzzle Mashup is a party game for friends. Players compete in four falling-block and matching games, and each player can choose a different one. Clears send garbage to opponents, translated into something the receiving game can handle.

### Pillars

1. **Each game feels like itself.** Every game keeps its own rules, controls and garbage.
2. **Fun before competition.** The project is for a group of friends.
3. **The only way to win is to outlast everyone.** Nothing ends a round except elimination.
4. **No server to run.** One player hosts from inside the game.
5. **Built for many players.** Large lobbies must stay smooth.
6. **Lots of options, good defaults.** The game must be fun without changing a setting.
7. **Original assets.** Names, art, sound and music are the project's own.

### Out of scope

- Matchmaking, ranks, accounts and persistent stats
- Accessibility work
- macOS and mobile
- CI and release automation
- Exact emulation of commercial releases

The targets are Linux and Windows desktop.

---

## 2. The four games

The original titles appear only in design notes, never in the game.

| Name in the game | Inspired by |
| --- | --- |
| **Tetra** | Tetris |
| **Blob** | Puyo Puyo |
| **Capsule** | Dr. Mario |
| **Panel** | Tetris Attack / Panel de Pon |

Each game has two built-in presets, **Classic** (close to the original) and **Modern** (present-day comforts). There is no preset editor at launch. Each game is a module behind one shared board interface, so more can be added later.

### 2.1 Tetra

**Board:** 10 × 20 visible, plus 2 hidden rows. Locked blocks may stay in the hidden rows. A player loses only when a new piece can't spawn or garbage overflows. **[Tested]**

| Option | Classic | Modern |
| --- | --- | --- |
| Randomizer | Uniform random | 7-bag |
| Next pieces shown | 1 | 5 |
| Rotation | SRS shapes, no kicks | SRS with kicks, plus 180° |
| Gravity | 48 frames per row | 42 frames per row |
| Soft drop | 2 frames per row | 2 frames per row |
| Lock | On a failed gravity step | 30 grounded frames, up to 15 resets |
| Sideways repeat (delay / interval) | 16 / 6 | 10 / 2 |
| Hold, ghost, hard drop | No | Yes |
| Combo, back-to-back, spins | No | Yes |

**Clear delay:** full rows stay for 20 frames, on both presets, and only then does the next piece appear. **[Start]** The attack is sent at once. Without a clear, the next piece appears right after the lock.

**Attack, in garbage rows:**

| Clear | 1 line | 2 lines | 3 lines | 4 lines |
| --- | --- | --- | --- | --- |
| Normal | 0 | 1 | 2 | 4 |
| T-spin (Modern) | 2 | 4 | 6 | n/a |
| T-spin mini, or a spin with another piece (Modern) **[Start]** | 0 | 1 | 2 | n/a |

Modern adds:

- **Combo:** `min(4, floor(combo index / 2))` rows. The first clear has index 0.
- **Back-to-back:** consecutive quads or spins send +1 row, plus one more unit for each further one in the streak. **[Tested]** Minis and other spins keep the streak going. A normal clear breaks it; a placement without a clear doesn't.
- **Perfect clear:** +6 rows.

A spin that clears no lines sends nothing.

### 2.2 Blob

**Board:** 6 × 12 visible, plus 1 hidden row that doesn't match. A player loses when the spawn cell in column 3 is occupied after everything settles, or when garbage overflows.

| Option | Classic | Modern |
| --- | --- | --- |
| Colors | 5 | 4 |
| Next pairs shown | 2 | 3 |
| Gravity | 36 frames per row | 30 frames per row |
| Soft drop | 2 frames per row | 2 frames per row |
| Lock | 30 grounded frames, up to 15 resets | Same |
| Sideways repeat | 12 / 4 | 10 / 2 |
| Rotation | Both directions, with kicks | Same, plus 180° |
| Quick turn | Yes | Yes |
| Ghost, hard drop | No | Yes |

- Four or more connected blobs of one color pop. Garbage beside a pop also disappears.
- **Quick turn:** pressing rotate twice flips a pair stuck in a one-wide gap.
- **Clear delay:** 42 frames before every pop, the first and each later link. **[Start]** Without a pop, the board settles for 18 frames, and for 24 after the last pop.
- **Score:** `10 × blobs × (chain power + color bonus + group bonus)`, with the bracket limited to 1–999.
  - Chain power: 0, 8, 16, 32, 64, 96, then +32 per link, up to 512.
  - Color bonus for 1/2/3/4/5 colors: 0/3/6/12/24.
  - Group bonus: 0 for 4 blobs, 2–7 for 5–10, and 10 for 11 or more.
- **Attack:** every 70 points sends 1 garbage. The remainder carries over.
- **All clear (Modern):** adds 30 garbage to the first pop of the next chain. It was tested as working; the amount is a starting value.

### 2.3 Capsule

**Board:** 8 × 16 visible, plus 2 hidden rows. It starts with 12 viruses in the bottom 6 rows and never with a ready-made match. There are 3 colors.

| Option | Classic | Modern |
| --- | --- | --- |
| Next capsules shown | 1 | 3 |
| Gravity | 36 frames per row | 30 frames per row |
| Lock | On a failed gravity step | 30 grounded frames |
| Sideways repeat | 12 / 4 | 10 / 2 |
| Rotation | Basic | Kicks, plus 180° |
| Ghost, hard drop | No | Yes |

- Four or more of one color in a straight line clear. Capsule halves fall together until one is cleared. Viruses don't fall.
- **Clear delay:** 18 frames before the first clear after a lock, and 36 before each later link and before a clear made by garbage that landed. **[Start]** Without a clear, the board settles for 18 frames, and for 24 after the last clear.

**Viruses are ammunition.** Clearing a virus sends extra garbage, and raising the board brings in more viruses.

- **Raise:** the player can raise the board at any time. Everything moves up together, including the falling capsule. Each raise adds one row with 3–4 viruses and never a ready-made match. There is a 1-second wait between raises. **[Start]** Pushing anything past the top loses.
- **Emptying the bottle** sends a bonus attack and leaves the board alone, so the player chooses when to raise.
- **Stall protection:** after about 10 seconds without viruses, the board raises itself one row at a time. It never does this while garbage is waiting or the stack is above half height. **[Start]**

**Attack [Start]:** all lines cleared by one move count together, cascades included.

| Target | 2 lines | 3 lines | 4+ lines | Each virus | Emptied bottle |
| --- | --- | --- | --- | --- | --- |
| Another Capsule player (pieces) | 4 | 8 | 12 | +3 | +12 |
| Any other game (units) | 4 | 8 | 12 | +2 | +12 |

### 2.4 Panel

**Board:** 6 × 12 visible, plus 1 hidden row. It starts with 5 rows. The player moves a cursor and swaps the two panels under it, including into empty space.

| Option | Classic | Modern |
| --- | --- | --- |
| Colors | 5 | 4 |
| New row every | 180 frames | 240 frames |
| Loses after touching the top for | 60 idle frames | 120 idle frames |
| Cursor repeat | 12 / 4 | 10 / 2 |

- Three or more of one color in a straight line clear.
- **The player can keep swapping while panels clear**, which makes it possible to build chains by hand. This is the heart of the game's skill.
- **A clear takes 30 frames plus 4 per panel** and 4 per garbage cell that turns with it. **[Start]** The stack stands still while anything clears.
- Combos (4 or more panels) and chain links from ×2 on also pause the rise for 60 frames, up to 180. A plain clear of three adds no pause.
- The player can also raise the stack manually, at one row in 16 frames **[Start]**. It moves only while the button is held and stops where it is let go, also between two rows. This ends a pause. During a clear or chain and at the top it does nothing, and a button still held after the clear raises then.

**Attack:** solid garbage blocks. One cell is one unit.

| Combo size | Blocks sent (width) |
| --- | --- |
| 4 / 5 / 6 / 7 | 3 / 4 / 5 / 6 |
| 8 | 3 + 4 |
| 9 | 4 + 5 |
| 10 | 5 + 5 |
| 11 or more | 6 + 6 |

A chain sends a full-width block, one row shorter than the chain: ×2 is one row, ×3 is two rows. A clear touching a garbage block turns the block's bottom row into panels, one row at a time.

This table comes from Planet Puzzle League. The original SNES values couldn't be confirmed.

---

## 3. Garbage

### 3.1 Strength and shape

Garbage is measured in **units**. 6 units equal one Tetra row.

- **Same game:** a sender and receiver playing the same game use that game's own garbage. This applies to each pair of players, even when others in the match play something else.
- **Different games:** the sender's clear decides the **strength**, and the receiver's game decides the **shape**.

| Receiver | What arrives |
| --- | --- |
| Tetra | Rows with a hole, 6 units each |
| Blob | Loose garbage, 1 unit each |
| Capsule | Loose colored halves, 1 unit each, taking turns with garbage rows of viruses, 8 units each **[Start]** (3.3) |
| Panel | One solid block: a full-width row per 6 units, plus a narrower block for a remainder of 3–5. Less than 3 waits. |

**Against the same game, attacks arrive at 100% by default (3.2),** so Tetra, Blob and Panel keep the attacks of their originals. Capsule vs Capsule has raising and virus attacks, which the original doesn't.

### 3.2 Matchup percentages

Each sender and receiver has one percentage for Classic and one for Modern. **The receiver's rule preset decides** when two players use different ones; mixed presets aren't balanced for. Fusion has no preset and keeps a single percentage (4.3).

**To a Classic receiver:**

| Sender ↓ / Receiver → | Tetra | Blob | Capsule | Panel |
| --- | --- | --- | --- | --- |
| **Tetra** | 100% | 30% **[Start]** | 68% **[Start]** | 130% **[Start]** |
| **Blob** | 60% **[Start]** | 100% | 45% **[Start]** | 55% **[Start]** |
| **Capsule** | 200% **[Start]** | 52% **[Start]** | 100% | 205% **[Start]** |
| **Panel** | 80% **[Start]** | 14% **[Start]** | 34% **[Start]** | 100% |

**To a Modern receiver:**

| Sender ↓ / Receiver → | Tetra | Blob | Capsule | Panel |
| --- | --- | --- | --- | --- |
| **Tetra** | 100% | 15% **[Start]** | 25% **[Start]** | 40% **[Start]** |
| **Blob** | 85% **[Start]** | 100% | 35% **[Start]** | 50% **[Start]** |
| **Capsule** | 415% **[Start]** | 90% **[Start]** | 100% | 200% **[Start]** |
| **Panel** | 160% **[Start]** | 33% **[Start]** | 48% **[Start]** | 100% |

**A game against itself is at 100% by default.** The host can change it, as the others. Early on, Blob vs Blob and Panel vs Panel were weakened to make rounds last a minute. Short rounds are fine now.

The other values come from rounds between CPUs of the top level, 6 ([balance report](docs/reports/versus-balance/README.md)). They aim at 40–60% of the wins for each game and at most 5 minutes for the median round. Lower levels aren't balanced, because CPUs gain differently from level to level. Nobody has played with these values yet.

### 3.3 From clear to landing

1. A clear produces an attack at full strength.
2. The attack is multiplied by the overall multiplier, the matchup percentage for the game and rule preset of the opponent it goes to, and the growth of 3.4. Leftover fractions carry over to the sender's next attack.
3. The scaled attack first cancels the sender's own waiting garbage. What's left is sent. So cancelling 10 garbage takes an attack that would send 10.
4. Attacks that two players send each other on the same frame cancel out.
5. The rest travels for 20 frames, then waits for a chance to land.

| Receiver | When garbage lands | Most at once |
| --- | --- | --- |
| Tetra | After a placement that clears nothing | 8 rows |
| Blob | After a placement that pops nothing | 24 **[Tested]** |
| Capsule | After every placement, once everything has settled | 4 halves, or one garbage row |
| Panel | When nothing is clearing | 4 full rows; no limit in Panel vs Panel |
| Fusion | After a placement that clears nothing, when no chain is active | 16 |

Anything over the limit keeps waiting.

- **Opener protection:** during a player's first 14 placements (Panel counts swaps instead; its number will be tuned in playtests), defense cancels twice as much when the scaled attack is smaller than the waiting garbage.
- **Capsule's garbage alternates**, also in Capsule vs Capsule: up to 4 halves, then one garbage row, then halves again. It starts with halves, and starts over when nothing is waiting.
  - A garbage row moves the stack up like a raise. It uses up 8 waiting garbage **[Start]** and brings 3–4 viruses. It never comes with a ready-made match. Pushing anything past the top loses.
  - With fewer than 8 ready to land when a row is due, halves land instead and the row stays due.
  - Garbage rows share no wait with raises, and have their own random viruses. They don't change how many viruses later raises bring or in which columns, but they can change their colors: a raise never makes a ready-made match, so its colors depend on what lies above.
- **Tetra holes:** each attack gets a new hole position, and its rows line up.
- Pieces, garbage positions and other random choices use separate random streams, so garbage never changes a player's upcoming pieces.

### 3.4 Stopping endless rounds

Two things start after 3 minutes of play:

- Garbage strength grows by 0.008× per second, for sending and cancelling alike.
- Falling and rising speed goes up by 10% of normal every 30 seconds, up to 4× normal. That limit is reached after 15 more minutes, 18 minutes into the round. **[Start]**

Countdowns and pauses stop these clocks.

### 3.5 Match tuning

The host can change five things: the overall multiplier, matchup percentages for each rule preset, how much lands at once, travel time and opener protection. Everyone can see them. The prototype's other garbage options stay fixed in code until a playtest shows a need.

---

## 4. Match types

Versus, Swap and Fusion are all headline modes. In each one, the host chooses **shared** selection (everyone uses the host's games and presets) or **per-player** selection.

### 4.1 Versus

Each player plays one game.

### 4.2 Swap

Each player rotates through 2–4 games, with a separate board for each.

- Everyone swaps at the same moment. The host sets the interval from 10 to 120 seconds; the default is 30. The last 5 seconds are counted down on every board, with a tick each.
- **The board you leave** finishes what it's doing and then freezes.
  - If the player moved, rotated or dropped the falling piece, it keeps falling, locks and can clear.
  - If the player never touched it, it vanishes when it lands.
  - If the board ends up blocked, the player loses when it swaps back in, not immediately.
- **Swap combo:** clears on different boards within 5 seconds of each other form a combo. Each further clear sends 25% more, up to double. **[Start]** For example, a quad that lands after the swap can be extended with a Blob pop.
- **Garbage** targets the active board. Waiting garbage follows the player and is recalculated for the new game's matchup percentage, by its rule preset. Garbage already on a board stays there.
- A loss on the same frame as a swap is decided before the swap.

### 4.3 Fusion

Each player combines 2–4 games on one shared board. The base is the Fusion mode from the Puyo Puyo Tetris games, extended with Capsule and Panel.

**Board and pieces**

- The board is **8 × 16** for every combination.
- Pieces come from a shuffled bag with equal shares of each chosen game. Panel's piece is a row of three panels.
- Every kind of piece can be held.
- Pieces turn in both directions and by 180°, each kind as in its own game's Modern rules.
- Blobs, capsules and panels share four colors.
- A player loses when the middle of the top row is blocked.
- Fusion has one ruleset of its own, with no Classic or Modern.

**How the games interact**

- **Tetra pieces sink** through blobs, capsules and panels until they reach the floor, a Tetra block or a virus. The crushed pieces rain back in from the top.
- **Only Tetra blocks** count toward a full line.
- **Color matches** need at least one piece from the game whose rule is used. Same-colored pieces from other games can join in. One panel and two blobs in a row clear as a Panel match; three blobs in a row don't.

| Chosen game | Rule it adds |
| --- | --- |
| Tetra | Full lines |
| Blob | 4 connected |
| Capsule | 4 in a straight line |
| Panel | 3 in a straight line |

- **Viruses are solid.** They never fall, tetrominoes land on them, and only a color match removes them. The board starts with a few when Capsule is chosen, and the raise button adds more.
- **One shared chain:** a clear from any game extends it. It ends after about half a second without a clear.

**Swapping panels**

When Panel is chosen, holding the Swap button freezes the falling piece and shows a cursor for swapping loose pieces. A meter limits this to about 3 seconds and refills with clears. **[Start]** The stack never rises by itself.

**Helpers**

- **Shifter pieces** change between the chosen games' shapes at a button press. About 1 in 10 pieces. **[Start]**
- **Small fillers** are one or two blocks. About 1 in 10 pieces. **[Start]**
- Bombs and row clearers may come later if playtests need them.

**Attack and garbage**

- Each clear sends its own game's normal attack, using the mixed-match values for Capsule.
- Later links in the chain are stronger. Blob uses its chain power table; the other games add 6 units per earlier link. **[Start]**
- Every Fusion player's attacks start at 100%, whichever games they chose.
- Garbage arrives as grey pieces. They disappear when crushed or when something clears beside them.

---

## 5. Multiplayer

### 5.1 Lobby

- Up to **99 players**, counting humans and CPUs but not spectators. Everyday play is expected to be 2–8.
- Any mix of local players, remote players and CPUs. Guests can add local players on their own computer.
- The host can manage the room without playing.
- Every seat must be ready before the match starts. Changing the setup clears guests' readiness.
- People who join during a match watch until the next one starts.
- The host's last match setup is remembered between sessions.

### 5.2 Targeting

| Strategy | Target |
| --- | --- |
| **Even** (default) | The opponent who has received the least garbage |
| **Eliminations** | The opponent with the tallest stack, relative to board height |
| **Random** | A random opponent |
| **Payback** | Whoever attacked you last; random if there is nobody |

A player can also pick a **specific opponent**. That lasts until the player chooses a strategy or the opponent is eliminated, which switches to Random.

Garbage already sent stays in play if its sender is eliminated. It disappears if its receiver is eliminated.

Large lobbies use the same attack rules as small ones.

### 5.3 Scoring

A match is a series of rounds. The last player standing wins a round.

- **First-to:** the first player to win a chosen number of rounds. This is the default for 2 players, at 3 wins. In a true draw, each tied player gets the win.
- **Placement:** points for finishing position. This is the default for 3 or more players.
  - It ends after a round limit (default 5) or at a target score.
  - **Player-count points** (default for 3–8 players): first place gets the number of players, second gets two fewer, then one fewer per place down to 0. Four players get 4, 2, 1 and 0.
  - **15-point curve** (default for 9 or more): first place gets 15. Everyone else gets `round(12 × ((players − place) / (players − 1))²)`.
  - A tie for the lead is settled with tiebreak rounds between the leaders. The host can choose a shared victory instead.
- Players eliminated at exactly the same moment share the position and its points, and the next positions are skipped.

### 5.4 Pausing and disconnects

- Any player can pause. The host can restrict pausing to themselves.
- A disconnect pauses the round immediately.
  - Under 5 seconds: play resumes automatically after a 1-second countdown.
  - 5 seconds or longer: the host resumes play with a 5-second countdown.
- The host can kick an absent player, who takes the next elimination position.
- The host can choose to **eliminate disconnected players instead of pausing**, which suits large lobbies.

### 5.5 Spectators

Eliminated players keep watching. Others can join a room as spectators without taking a seat.

### 5.6 CPU players

- CPUs can play every game and every match type. They may be weaker at Fusion at first.
- There are **7 CPU levels**, set per seat, with the middle one as the default: 0 Starter, 1 Very Easy, 2 Easy, 3 Medium, 4 Hard, 5 Very Hard and 6 Insane. Levels change speed, how far ahead the CPU looks, how often it makes mistakes and which playstyles it knows.
- **Playstyles:** for every match, each CPU gets one of those that its level knows for its game. In Swap it gets one for each board. Levels 0 and 1 know none: they only clear and survive. **[Start]**

| Game | From level 2 | From level 3 | From level 5 |
| --- | --- | --- | --- |
| Tetra (Modern) | Quads | Back-to-back with T-spins and quads | Perfect clears; T-spin doubles and triples from an overhang; a 4-wide |
| Tetra (Classic) | Quads | – | A 4-wide |
| Blob | 3-chains | 5-chains | Chains of 6 or more |
| Capsule | Viruses | Three lines or more in one move | – |
| Panel | Many small chains | Large chains | – |
| Fusion | Clearing at once | Building up the shared chain | – |

- **Personality:** each CPU also gets its own aggression, speed (up to 15% more or less thinking time) and readiness to leave its playstyle. They stay for the whole match and have the same bounds at every level. The game shows neither these nor the playstyle. **[Start]**
- CPUs use the same inputs as people and see only the visible next pieces.
- **Under pressure, surviving comes first,** whatever the playstyle. A CPU for T-spins on Modern slides and turns pieces under overhangs. One for 4-wides opens every round with one, and on Modern builds others once garbage has reached it. In Tetra, CPUs that look ahead also take a perfect clear or a long combo when the visible pieces send clearly more that way. In Blob, CPUs for 5-chains and longer settle for a large 3-chain when room or time runs short.

---

## 6. Controls

Players have named local profiles with separate keyboard and controller bindings for each game and for Fusion, and with their own [handling](#65-handling). Each action can have up to 8 inputs. Profiles can be imported and exported. Swap uses the active game's bindings.

### 6.1 Keyboard defaults

| Action | Tetra | Blob | Capsule | Panel | Fusion |
| --- | --- | --- | --- | --- | --- |
| Move | A / D or ← / → | ← / → | ← / → | Arrows (cursor) | ← / → |
| Soft drop | S or ↓ | ↓ | ↓ | n/a | ↓ |
| Rotate clockwise | W, E or ↑ | X | X | n/a | X |
| Rotate counterclockwise | Q or comma | Z | Z | n/a | Z |
| Rotate 180° | X | A | A | n/a | Q |
| Hard drop | Space or Enter | Space | Space | n/a | Space |
| Hold | C or Right Shift | n/a | n/a | n/a | C |
| Swap panels | n/a | n/a | n/a | Z or X | Hold A, then Z or X |
| Raise | n/a | n/a | Shift | Shift | Shift |
| Change shifter | n/a | n/a | n/a | n/a | S |
| Pause | P | P | P | P | P |

### 6.2 Controller defaults

The D-pad and left stick move, and Start pauses.

| Action | Tetra | Blob | Capsule | Panel | Fusion |
| --- | --- | --- | --- | --- | --- |
| Rotate clockwise | A | B | A | n/a | A |
| Rotate counterclockwise | B | A | B | n/a | B |
| Rotate 180° | Y | Y | X | n/a | LT |
| Hard drop | Up or RB | RB | RB | n/a | D-pad up |
| Hold | X or LB | n/a | n/a | n/a | X |
| Swap panels | n/a | n/a | n/a | A or B | Hold LB, then A or B |
| Raise | n/a | n/a | LB | LB or RB | RB |
| Change shifter | n/a | n/a | n/a | n/a | Y |

### 6.3 Targeting

| Action | Keyboard and mouse | Controller |
| --- | --- | --- |
| Even / Eliminations / Random / Payback | 1 / 2 / 3 / 4 | Right trigger cycles |
| Pick an opponent | Click their board | Right stick moves around the grid |
| Move around the opponent grid | I / J / K / L | Right stick |

All of these can be rebound. When people share a computer, the mouse belongs to one chosen local player.

### 6.4 Menus

Every menu works with keyboard and controller, and the focused item is always visible. Address and room-code entry has an on-screen keyboard for controllers.

### 6.5 Handling

Each profile says how falling pieces answer its player, alike in Tetra, Blob, Capsule and Fusion and on both rule presets. These settings take the place of the soft drop and sideways repeat in section 2, which still hold for CPUs. Panel's and Fusion's cursors keep their own repeat.

| Setting | Range | Default |
| --- | --- | --- |
| Auto repeat rate (ARR): frames per automatic move | 0.0 to 5.0, where 0 goes to the wall at once | 2.0 |
| Delayed auto shift (DAS): frames from the press to the first automatic move | 1.0 to 20.0 | 10.0 |
| DAS cut delay (DCD): frames that automatic moves pause after a piece turns or locks | 0.0 to 20.0 | 0.0 |
| Soft drop factor (SDF): times gravity | 5 to 40, or infinity, which goes to the floor at once | 20 |
| Prevent accidental hard drops: none for 6 frames after a piece has locked by itself | On or off | On |
| Cancel DAS when changing directions | On or off | Off |
| Prefer soft drop over movement: where soft drop is faster than a row per frame, the piece falls before it moves | On or off | On |

A match keeps the handling it started with. What a rule preset leaves out, such as hard drop in Classic, stays out.

---

## 7. Screens

```
Title ─┬─ Play alone ──► game and rule preset ──► Round
       ├─ Host ──► Lobby ──► Match ──► Results ─┬─ Rematch
       ├─ Join ──► address + room code,         └─ Match setup
       │           or LAN search ──► Lobby
       ├─ Replays ──► Replay
       ├─ Options
       └─ Quit
```

- **Title:** the menu stays on the left. What Play alone, Join, Replays and Options open appears to its right. Host goes straight to the lobby.
- **Lobby:** the match setup is on the left, and the players are on the right with one row each. Selecting a player opens their settings in a side panel. At large sizes, the player list scrolls, readiness is summarized and CPUs can be added in bulk.
- **Side panels:** pause, match tuning, CPU players, a player's settings, and Options outside the title open in a panel at the right edge.
- **Match:** local players get the large area. Opponents sit in a grid and shrink to simple stack outlines as the count grows. **Every opponent stays visible, even at 99.** The current target and attackers are shown larger.
- **Board heights:** in each group, the local players' boards and the opponents' grid, the visible part of every board is equally high, whatever its game. Floors are level. Cells are whole pixels, so heights may differ by a few pixels. Only the enlarged target and attackers stand out.
- **Beside each local board:** hold and active streaks on the left, next pieces on the right.
- **In Swap:** the time to the next swap stands once at the top center of the screen, for everyone. A player's other boards are side by side below their next pieces, the next one first and brightest, on the same floor as the active board. The swap combo is listed with the streaks, or along the board's top edge where there is no room.
- **Waiting garbage:** a vertical bar at the board's left edge, as high as the rows it will fill. What lands first is at the bottom, with a gap between attacks. Orange lands at the next chance, and blue is on the way. A bar taller than the board stops at the top and shows the remaining rows as a number. Opponents have the bar too while their boards show details. It doesn't show the garbage's exact shape.
- **At the lower left of each local board,** beside the garbage bar: the round's numbers so far. Where many boards leave too little room there, they are in a line under the board. Opponents have none.

  | Number | Shown | Meaning |
  | --- | --- | --- |
  | PPS | Always | Pieces placed per second. Panel has SPS, swaps per second. In Swap, it is that of the active board's kind. |
  | Score | Alone | See below |
  | APM | Against others | Tetra rows of garbage sent per minute, after cancelling and the matchup percentage |
  | VS Score | Against others | Rows of garbage sent and removed per 100 pieces, or per 100 swaps in Panel. Cancelled garbage counts as removed. |
- **After a round,** a side panel shows the score for a few seconds, over the boards. In a large match it has the leaders and the players here.
- **After a match,** the results take the whole screen: the winner's name, all standings and what to do next. A round played alone ends on the same screen, with its score and numbers.
- **Options** can be opened from the title, lobby, pause and results screens without leaving the room.
- F11 toggles fullscreen, and the choice is remembered.

### Score

A round played alone has a score. It decides nothing.

| Game | Points |
| --- | --- |
| Tetra | 100, 300, 500 and 800 for 1–4 lines; 800, 1200 and 1600 for T-spins with 1–3 lines. Other spins and minis double the lines' points. Back-to-back is worth half as much again. Each further clear of a combo adds 50. |
| Blob | The points of section 2.2 |
| Capsule | The lines' points as in Tetra, plus 100 per virus, times the chain link |
| Panel | 10 per panel, plus 20 for each after the third, times the chain link |
| Fusion | 10 per tile, plus the lines' points and 100 per virus, times the chain link |

- An empty Tetra or Blob board and an emptied bottle add 2000.
- Soft drop gives 1 point per row and hard drop 2.
- In Swap, all boards count together.

### Replays

- Every match that is played to its end is saved by itself: alone, at one computer, with CPUs and online. Online, every computer that is in the room at the end saves it, spectators too.
- The 50 newest are kept. A new one takes the place of the oldest, and any can be deleted.
- **Replays** in the title menu lists them with date and time, match type, players, result and length.
- A replay plays the match again with the real rules, seen as its players here saw it. It has play and pause, speeds of 0.5×, 1×, 2× and 4×, steps of 5 seconds, a timeline to go anywhere in the round, and a choice of round.
- A replay from before a change of the rules can't be played any more, and says so. So does a damaged one, or one from a newer version.

---

## 8. Art and audio

**The interface stays out of the player's way:** dark and quiet, with color kept for pieces and for what matters in play.

- **Themes:** Darker ocean (the default), Violet, Graphite, Pine and Plum. A theme colors the menus and what is around the boards. Pieces, board backgrounds, game frames, and the garbage, target and attacker colors are the same in all of them. The choice belongs to the computer, not to a player profile.
- **Color meanings:** the theme's accent color only marks the focused item. Yellow marks a player's own row, round wins and the first local player's target.
- **Type:** Barlow Semi Condensed, bundled with the game.
- **Size:** the interface scales with the window. It is designed for 1920 × 1080, looks right at 1280 × 800 and stays usable at 960 × 600. Text is never smaller than 13 pixels.
- **Falling pieces:** pale pieces of all four games fall slowly behind the title, what opens from it, and the match results. The title's menu lies over them on a see-through, slightly blurred background. The lobby and matches have none.
- **Motion in menus:** panels slide in within 150 ms, focus moves at once, and match results appear within a second. Input always works meanwhile. The system's setting for reduced motion turns all of it off and stops the falling pieces.
- Bright, flat shapes with a distinct style for each game, drawn in code at first.
- Viruses are original creatures. Linked capsule halves are visibly joined.
- Clear notices are outlined text on the board, without a background box. They pop in with a quick scale.
- **Animations** show what the rules have done. They change no rule and no timing, so a round is the same with and without them. Only boards with cells of 10 pixels or more have them, opponents and replays included.

  | Where | Animation |
  | --- | --- |
  | **Tetra** | Full rows flash white, then the stack above drops, all within the clear delay |
  | **Blob** | Loose blobs and garbage fall one row per frame. Blobs spring without leaving their cell, then grow together with their neighbors. Popping blobs flash 5 times and shrink away. |
  | **Capsule** | After a clear, loose halves hover for 9 frames, then fall one row per frame. Garbage falls in at once. Clears flash twice in their own color and shrink away. |
  | **Fusion** | Each tile lands as in its own game, but everything falls at once, without hovering. Clears flash twice, Capsule tiles in their own color. A long fall is faster, so that at least 8 frames are left for the flashes **[Start]**. |
  | **Panel** | Swapped panels slide past each other and are in place on the third frame, also in Fusion. A clear flashes once, then its panels pop one by one, 4 frames apart. The last is gone 13 frames before the clear is over. Panels are squashed for a moment when they land. |
  | **Swap** | In the last 5 seconds, each second pops in like a clear notice in the middle of the board. At the swap, the boards trade places within 18 frames, most of the way in the first 6: the new one grows out of its place below the next pieces, and the old one shrinks into its own. Play goes on meanwhile. |
  | **Hard drop** | A Tetra piece leaves a fading trail and a short line where it lands, also in Fusion. Every piece nudges the board down by a twentieth of a cell for 6 frames, only for players at this computer. What is beside it stands still. |

- **Effects** in Options is Full (the default) or Reduced, and belongs to the computer. Reduced has one brightening instead of flashes, and no shake, trail, springs or scaling notices. In Swap, the new board fades in instead of moving. Falling, connecting, sliding swaps and shrinking stay.
- Synthesized sound effects at first.
- Original music tracks that intensify when the player is in danger, added after the gameplay works. Options has three song lists: Calm and Battle with four tracks each, and Random with all of them, which is the default. Each round plays one random track of the chosen list from start to end, through Swap's changes of board too.

The owner may later replace shapes and sounds with externally generated assets, so both must be easy to swap out.

---

## 9. Technology

**Stack:** TypeScript and Electron, with no separate browser version.

### 9.1 Connecting

- The host's game runs the room. Friends join with an address and room code, over LAN or a VPN such as Tailscale or ZeroTier.
- LAN discovery is optional and off by default.
- The room closes when the host leaves.

### 9.2 Simulation

- The simulation is deterministic: the same seed and inputs always give the same result. It uses no wall-clock time and no unseeded randomness.
- **A player's own board responds instantly**, without waiting for the network.
- Computers exchange **inputs and garbage events**, not whole boards. The host decides the order of garbage and eliminations.
- Periodic checksums detect boards that disagree. Full board state is sent only when someone joins, reconnects or falls out of step.
- Simulation and CPU planning run outside the UI thread.

### 9.3 Performance targets

Measured on the reference machine, an Intel i7-13700H:

- 99 mixed boards simulated in under 4 ms per frame
- 60 fps with 99 boards on screen
- Tests with 99 CPU players

All boards are drawn on one WebGL canvas. Small opponent boards use less detail and can update less often.

### 9.4 Lessons from the prototype

- Playtest each feature before building the next. Most of the prototype was never played.
- Keep the core simulation, networking and interface separate. The prototype's main client file mixed screens, lobby state and input.
- Keep the randomized tests across every combination of games and presets.

---

## 10. Build order

Each step ends with a playtest.

1. **Tetra** for one player, plus the performance benchmark
2. **Local Tetra vs Blob** with garbage
3. **CPU players** for both, with difficulty levels
4. **Online play** for two players
5. **Capsule and Panel**
6. **Rough Fusion prototype** to find out early whether it's fun
7. **Three or more players:** targeting, scoring, disconnect rules and the 99-CPU test
8. **Swap**
9. **Full Fusion**
10. **Polish:** profile import/export, LAN discovery, music and final art

---

## 11. Details to settle while building

These don't block the start. Each belongs to the build step in brackets.

- How many swaps Panel's opener protection lasts. Panel players swap much faster than other players place pieces, so it will probably need more than 14. (5)

These Fusion questions wait until all four games are built and tested:

- How many viruses a Fusion board starts with.
- What raising does when Capsule isn't chosen.
- What else removes grey garbage when Tetra isn't chosen.

## 12. Maybe later

- Knockout bonuses, or garbage scaled by player count, in large lobbies
- More garbage options for the host
- Custom presets
- More games
- More Fusion helpers

## 13. References

- [Puyo Nexus: Scoring](https://puyonexus.com/wiki/Scoring)
- [Puyo Nexus: Fusion](https://puyonexus.com/wiki/Fusion)
- [Puyo Nexus: Swap](https://puyonexus.com/wiki/Swap)
- [Sega: Puyo Puyo Tetris lessons](https://puyo.sega.com/tetris/mode/lesson/index.html)
- [Planet Puzzle League](https://en.wikipedia.org/wiki/Planet_Puzzle_League) (garbage block sizes)
- [Dr. Mario 64 manual](https://archive.org/download/Nintendo64Manuals_201812/Dr.%20Mario%2064%20%28USA%29_text.pdf) (garbage pieces per combo)
- [Tetris Wiki: Super Rotation System](https://tetris.wiki/Super_Rotation_System)
