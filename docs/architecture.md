# Architecture

How the code is laid out and how to extend it. The rules of the game are in [GDD.md](../GDD.md); choices it leaves open are in [decision-log.md](decision-log.md).

## Commands

| Command | Does |
| --- | --- |
| `pnpm start` | Builds and opens the game |
| `pnpm typecheck` | Checks the core and `src/net/*.ts` alone (no DOM or Node types), then everything |
| `pnpm test` | Headless tests, as in CI |
| `pnpm test:app` | Builds and drives the real app. Needs a display. Screenshots go to `test-results/screenshots/` |
| `pnpm playtest step-1` | Plays a step's automated playtest on worker threads. Without a name it lists plans and options |
| `pnpm inspect` | For agents: a playtest round's boards at one frame, or every CPU decision of many rounds. See [Inspecting rounds](#inspecting-rounds) |
| `pnpm benchmark` | Builds, then measures 99 boards against GDD 9.3. Run nothing else meanwhile |
| `pnpm cpu-cost` | Measures how long 99 CPU players think per frame. Run nothing else meanwhile |
| `pnpm opener-swaps` | Measures `PANEL_OPENER_SWAPS`: how many swaps opener protection lasts in Panel |
| `pnpm build` | Bundles into `dist/` with esbuild. Downloads the Electron binary the first time |
| `pnpm package` | Builds, then makes a zip for Windows and one for Linux in `release/`, for players without Node. Needs `zip`. Takes a version like `1.2.3`, or uses the one in `package.json` |

### Releasing

Push a tag like `v1.2.3` from `main`. `.github/workflows/release.yaml` runs the tests, packages that version and publishes both zips as a GitHub Release. The version comes from the tag, so `package.json` needs no change. Started by hand, the workflow only builds the zips and keeps them with the run.

## Parts

- **`src/core/`**: the simulation. It imports nothing from the other parts and uses no DOM, Node, clock or `Math.random`.
- **`src/app/`**: Electron, screens, input, drawing and the simulation worker.
- **`tools/`**: the playtest, `pnpm inspect` and the benchmark. They may import from `src/`, never the other way round. `scripts/tool.ts` bundles and runs `tools/<name>/cli.ts`.
- **`src/net/`**: online rooms and rounds. It may import `core`, not `app`. Only `net/node/` uses Node. See [Online play](#online-play).

## Core

| File | Holds |
| --- | --- |
| `match.ts` | `Match`, the main interface: `createMatch(setup, seed)`, `step(buttons, garbage)`, `view`, `checksum`, `save`, `restoreMatch` |
| `seat.ts` | One player's board, or in Swap all their boards, and waiting garbage. An attack cancels its own waiting garbage here. `createSeat`, `seatRules`, `scheduleGarbage` and `stepSeat` work without a match, for a computer that runs only its own board. `stepSeat` returns a `SeatReport`: what is left of its attacks for each kind of opponent, and whether the player topped out |
| `attack.ts` | Scaling. `AttackShare` is an attack on its way through waiting garbage from several games. `wholeUnits` rounds and keeps the fraction |
| `swap.ts` | Swap: the clock (`activeBoard`), a seat's boards (`boardsOf`), what a match may ask for (`checkBoards`), leaving one board for another (`swapTo`), and the swap combo (`countClear`) |
| `swapGarbage.ts` | Waiting garbage in Swap: how much of each attack is left, and what that is on the active board |
| `referee.ts` | Everything between players. `judgeFrame` takes every living seat's report for one frame and returns garbage deliveries, who fell and the winners. `RefereeState.eliminations` lists who fell on which frame, together or not |
| `targeting.ts` | GDD 5.2. `TargetingChoice` is a strategy or an opponent's seat, `TargetingInput` that choice with its seat and frame. `chooseTargets` works out who each player's next attack goes to, and `isTargetingChoice` checks untrusted data |
| `tuning.ts` | `MatchTuning`, the five settings of GDD 3.5 with both 3.2 tables, by the receiver's rule preset. `matchupPercent` and `setMatchup` read and change a percentage, Fusion's single one included. Also the values a host can pick, and `readTuning` for untrusted data |
| `longRounds.ts` | GDD 3.4: `speedAt` and `strengthAt` for a round frame |
| `board.ts` | `BoardModule`, the shared board interface; the list of built games; `BoardSetup` and `PreparedBoard` |
| `roundStats.ts` | What a player has done in the round: `RoundTally` counts, `statsOf` turns it into the numbers beside the board. The score tables of GDD 7 |
| `garbage.ts` | Waiting garbage: accepting, cancelling, landing, and the shapes each game receives (`GARBAGE_SHAPES`) |
| `boardView.ts` | `BoardView`: what a person can see. The renderer and CPUs read only this |
| `buttons.ts`, `repeat.ts` | Button bitmasks and sideways repeat by the times of a game's rules, for CPUs and cursors |
| `handling.ts` | `Handling`, a player's own settings for falling pieces with its limits and `isHandling`, and `FrameHandling`, one frame of a seat that has one. See [Handling](#handling) |
| `room/lobby.ts` | `Lobby`: match setup, seats and readiness, and who may pause. `changeSetup`, `chooseBoard`, `addSeat`, `removeSeat`, `setCpu`, `setReady`, `canStart`, `matchSetupOf`. See [Seats in the lobby](#seats-in-the-lobby) |
| `room/series.ts` | Scoring (GDD 5.3): the host's `ScoringChoices`, the `Scoring` that `scoringFor` makes of them for a number of players, and `MatchSeries`, the rounds, points, round wins and winners of one match. `currentRound` gives the next seed and who plays, `recordRound` adds a result and ends a tie that three tiebreak rounds can't decide, `dropPlayers` takes players out between rounds, `standings` gives the positions |
| `cpu/` | CPU players. See [CPU players](#cpu-players) |
| `replay/` | Rounds as inputs, and whole matches as files. See [Replays](#replays) |
| `random.ts`, `plainData.ts` | Separate seeded streams; generic clone and checksum |
| `falling.ts` | A frame of a piece in play, for any game with falling pieces: `moveInPlay` moves it sideways and `fallOrLock` ends the frame, with the fall clock and the lock delay with its resets. Also dealing the next piece and coming to rest, for boards that settle after every piece |
| `falls.ts` | `fallsBetween` tells which tiles fell from where between two moments of a board, for the events that animations need |
| `tetra/` | Tetra's pieces, kicks, T-spin check, rules as data, attack scoring and board |
| `capsule/` | Capsule's rules as data with the attack table, board, and virus placement. `capsuleCells.ts` has the tiles, falling and lines on bare cells, for players that plan ahead |
| `blob/` | Blob's rules as data, scoring and board. `blobCells.ts` has settling, groups and pops on bare cells, for players that plan ahead |
| `fusion/` | Fusion: several games on one board. See [Fusion](#fusion) |
| `panel/` | Panel's rules as data, attacks, and board. `panelCells.ts` has matching and the garbage tiles, for players that plan ahead |

Rules to keep:

- **State is JSON-shaped and integer-only.** Save, restore and checksum are generic because of this, and `checksum` throws on a fraction.
- **A seat depends only on its setup, seeds, own buttons and stamped garbage.** Garbage stamped for a frame already played is refused. Garbage for a later frame is left out of the checksum, since computers may hear of it at different times.
- **A board knows nothing about opponents.** It emits `attack` in units at full strength, and calls `context.takeGarbage()` when its rules let garbage land. `takeGarbage(8)` takes exactly that many or nothing, regardless of the landing limit, which Capsule's garbage rows use. `context.garbageWaiting()` only asks, for rules such as Capsule's stall protection. An attack that differs against the same game adds `sameGame`, a list of parts that arrive as separate pieces: Capsule's piece counts and Panel's blocks go there.
- **Garbage goes board → own seat (cancel) → referee (pick the target, scale for it, cancel same-frame attacks, stamp) → other seat (wait, land).** Offline, `Match` asks the referee after every frame, so garbage reaches the other seat on the next one. Online, only the host asks it, once it has every seat's report for a frame, and passes `nextFrame` so that nothing is stamped for a frame the receiver has played. A delivery has the `frame` it appears on, the `readyFrame` it can land from, and the seat it is `from`.
- **A seat never knows its target.** It knows every board in the setup, so it cancels each piece of waiting garbage by the table of the board that sent it, and reports what is left for every kind of opponent board (`AttackAmounts`, by `boardKind`). The referee takes the entry of the target.
- **A targeting choice is an input.** `Match.step` takes it stamped with the frame at hand, and a recording's `targeting` holds them all. It counts once that frame is judged, so `Match.targets` before a frame is always what its attacks hit. It is in the referee's state, not in a board's.
- **An elimination can be ordered from outside.** `Match.step` takes `OrderedElimination`s stamped with the frame at hand, and a recording's `eliminations` hold them all. The seat falls on that frame instead of playing it (`eliminateSeat`). For the referee it is a top-out like any other, so those of one frame share a position.
- **What a player targets needs each stack's height,** which `BoardModule.stackHeight` gives and each `SeatReport` carries.
- **What scaling leaves over** is in `SeatState.fraction`, so it is in the board's checksum and travels with a repaired board. Only when the opponents' boards differ does the referee keep what sending leaves over, in `RefereeState.fractions`.
- **Two-player checksums are the ones from before many seats.** What only matters with more players, such as `from` and the targets, is left out of them (`comparableSeat`, `comparableReferee`). `tests/core/twoPlayers.test.ts` replays recorded rounds. If a later rule changes two-player rounds on purpose, record them again. Never do it just to make the test pass.
- **Round numbers are counted in the seat.** `stepSeat` adds up `SeatState.tally` from the seat's own events, so saving, repairing and reconnecting carry it and no replayed frame counts twice. Nothing in the game reads it, and `comparableSeat` leaves it out of the checksum. What a seat has sent is known only to whoever plays the referee's part, so `Match` and `OnlineRound` add `tally.sent`. `Match.stats(seat)` gives the finished numbers.
- **`RefereeState.targets` is always the target that the next attack hits.** `judgeFrame` reads it, and chooses again only after a frame with a delivery or an elimination. The work per frame grows with the number of seats, not its square: keep it so.
- **A garbage row in Capsule** emits `virusesRaised` with `garbage` set, and `garbageLanded` with 8 units on the same frame. A raise emits only `virusesRaised`, without `garbage`. Whether a row is due is `rowDue` in the board's state, and its viruses come from `rowStream`.
- **Panel has no falling piece.** Each cell has a phase (still, swapping, hovering, falling, clearing) and may carry the chain flag. Garbage blocks are objects that can reach far above the board, and the cells under them hold a plain garbage tile. Its frame order is fixed: input, finished clears, falling, matches, end of chain, rise, garbage, top-out. A raise has no state of its own: `rise` only looks at whether the button is held on that frame. `BoardView` shows its `cursor` and `rising` row.
- **A clear delay is a wait in the board's state,** and `BoardView.clearing` has the cells that go when it ends. Tetra counts `clearFrames`, with the full rows still in `cells` and no falling piece. Blob and Capsule count `settling.frames`. Where a clear and no clear wait for different times, `clearDelayOr` picks the length on the frame the wait begins. Each game's `CLEAR_FRAMES` is beside its other waits in `<game>Rules.ts`. Fusion takes `SETTLE_FRAMES` and `LINK_FRAMES` from Blob, and not `CLEAR_FRAMES`.
- **Tetra's view has an empty `falling` during a clear,** as Blob's and Capsule's do while they settle. `activity` is `settling` then, so that held buttons don't touch a piece that isn't there.
- **Opener protection counts `pieceLocked`, or `panelsSwapped` in Panel.** `openerActions` in `tuning.ts` turns the host's setting into swaps.
- **Speed is `context.speed`**, in tenths of normal: 10 for the first 3 minutes and up to 40.
- **Rows count from the bottom.** Row 0 is the floor; rows from `visibleHeight` up are hidden.
- **A `Match` plays one round.** `MatchSeries` strings rounds into the match the players see.
- **A round tells every position, not only its winner.** `finish` in the `roundOver` event lists the players best first, in groups that share a position. `finishingGroups` makes it from the referee's eliminations.
- **A round has seats only for those who play it.** In a tiebreak round these are the tied leaders. `currentRound(series).players` turns a round's seat into the lobby's, and `matchSetupOf(lobby, players)` makes the setup. The series and everything in a room count lobby seats; a `Match` and its events count their own.
- **Lobby and series are plain JSON data.** Functions return a new value and never change the old one, so any computer can hold a copy. They know nothing about screens or devices.
- **Pausing means not stepping**, so every clock counted in frames stops too.

### Handling

`SeatSetup.handling` holds a player's settings (GDD 6.5). Times are whole tenths of a frame, and `sdf` is a whole factor or `"instant"`, so a setup stays plain integers and strings in JSON.

- **A seat without it plays by the times of its game's rules.** That is how CPUs, the playtest and the golden two-player rounds (`tests/support/goldenRounds.ts`) play, so no player's handling reaches them, and their checksums stay as they were. Replays keep the handling that everyone played with.
- **The seat works out the sideways moves**, not the board, and keeps their progress in `SeatState.handling`. So a held direction goes on through settling, swaps and Panel. A board gets a `FrameHandling` in `context.handling`, null on a board that was left, and uses it through `moveInPlay` and `fallOrLock` (`falling.ts`). Boards still run `stepSideways`, because Panel goes on from its state after a swap.
- **`FrameHandling.notice` hears the board's events.** `pieceRotated` starts the DAS cut delay, `pieceLocked` makes it start with the next `takeMoves`, and a `pieceLocked` without `hardDropped` the guard against accidental hard drops. A new game with falling pieces has to emit them, and to call `moveInPlay` on every frame on which a piece can be played, and only then.
- **From profile to match:** `matchHandling(lobby, of)` takes everyone's handling once, when a match starts, and `matchSetupOf(lobby, players, handling)` puts it into each round's setup. `LocalRoom` and `HostRoom` keep it until the next match. It isn't in `LobbySetup`, so changing it costs nobody their readiness.
- **Online,** each computer sends the handling of its own people with `handling`, on entering and after every change. The host sends everyone's with every `round`, and with `match` to those who come in late. `RoomState.handling` has it by seat of the lobby. Both sides refuse anything that `isHandling` does.

### Swap

`matchType: "swap"` gives each `SeatSetup` 1–3 `otherBoards` after its `board`, and the match its `swapFrames`.

- **The active board follows from the round frame**, so nothing has to be sent and pauses hold it back. A swap happens at the start of a frame. What happened on the frame before it, such as a top-out, is already decided.
- **`SeatState.board` is always the active board's state.** The others are in `SeatState.swap.left`. A seat stays one plain value, so saving, restoring, checksums and repair cover all its boards. Seats without Swap have no such field, and keep their checksums.
- **A board knows that it was left by `context.left`.** It then finishes what it was doing and brings in no piece, garbage, row or raise. When `BoardModule.activity` says "rest", the seat stops playing it. The seat keeps track of whether the piece in play was touched, by the board's events and soft drop.
- **Events carry `board`,** because a board that was left still clears and attacks. `BoardView` shows the active board, and `BoardView.swap` the clock and the others.
- **Waiting garbage keeps its `attack` at original strength, its `fromBoard`, and what is `left` of it** in parts of a unit, measured by the board in `forBoard`. `units` is only what that comes to on the active board, and can be 0 while something is left. Boards still get plain pieces: `takeInSwap` offers them, and takes what they used off `left`. A delivery carries the same fields, and every copy of the receiver's board needs them.
- **The swap combo is in `SwapState.combo`,** counted from the boards' clear events. Its bonus is part of the attack's `growth`, so it applies before cancelling. `BoardView.swap.combo` shows the bonus and the frames left.
- **Held buttons:** the core ignores what was held before a swap until it is released, for everyone who supplies masks. A key can mean something else in the next game, so `SeatButtons` in `app/sim/heldButtons.ts` takes a mask for every board and does the same with keys. The screen sends all masks, and the worker takes the one for the exact frame.
- **In the lobby,** a `SwapChoice` lists the games in order. `choiceOf` gives a seat's choice in any match type, and `boardsOfSeat` its boards. `boardOf` is only the first one. `LobbySetup.swapSeconds` is the interval.
- **On the screen,** `placeBoards` gets the sizes of all of a seat's boards, so that no slot moves at a swap. `BoardPlace.others` says where the other boards go, and is empty without room. `swapClock` is the place of the one clock, above everything else, and `BoardScene.clock` what it shows. `playScreen` tells the simulation through `showOthers` which seats those are, and the views of all others leave `swap.others` empty. Only the first frame of a round has everyone's.

## Replays

| File in `src/core/replay/` | Holds |
| --- | --- |
| `runs.ts` | One seat's buttons as text: a mask and for how many frames it was held, over and over |
| `recording.ts` | `RoundRecording`, `RoundRecorder`, which takes a round down while it is played, and `readRecording` for untrusted data |
| `replayRound.ts` | `ReplayRound` plays a recording with the real `Match`, from any frame. `seek` starts from the nearest saved state, and `explore` runs ahead to save them |
| `replay.ts` | `Replay`: the rounds, and `ReplayInfo` for the list. `writeReplay`, `readReplay`, and `readReplayHeader` for the first line alone. `REPLAY_VERSION` and `RULES_VERSION` |

- **A recording has only what counted.** Besides buttons, that is targeting choices, eliminations by order and, online, `late`: garbage that got to a receiver who had played on by then. With those, `Match.step` gives the same round, checksums included. CPUs' buttons are recorded like anyone else's, so better CPUs change no replay.
- **Raise `RULES_VERSION` whenever a round with the same inputs would go differently**, together with `PROTOCOL_VERSION`. `tests/replay/rules.test.ts` compares what random rounds of every game look like, and fails until it is raised. New default percentages need nothing, because every recording has its own.
- **Online, the host records**, because it alone knows what was judged and when (`OnlineRound.recording`). `net/recordings.ts` has both ends of handing it out: `RecordingShelf` keeps the latest two matches at the host, and `RecordingRequests` asks for a round one part at a time, so nothing piles up on a slow link. `onReplay` of both rooms calls with a `PlayedMatch` once it is complete. After `leaving` or `closing` the host goes on answering `wantRecording` until the guest hangs up, so both rooms must keep their worker for a moment after `leave`.
- **Saving:** `App.saveMatch`, or `saveReplay` for somebody who plays alone, writes the file when the last round is decided, before any result is shown. `main/replayStore.ts` keeps one file per match in `replays/` in the user data folder, and is done with it before the call returns. The page names a replay by its id, never by a path.
- **Listing** reads the first line of each file, which has everything but the rounds. A file that can't be read is an entry like any other.
- **Playing:** `sim/replayWorker.ts` plays one round, and seeks and explores in slices of a few milliseconds, so that it always hears the next command. `ReplayClient` is the UI's handle on it, with a `RoundPlay` for `playScreen`. `ui/screens/replayScreen.ts` puts the bar under it and takes all input. After a jump, `SimFrame.jumped` tells `playScreen` to forget notices, effects and the end of the round.

## Seats in the lobby

- **`LobbySetup.seats` is a list of 0 to 99.** Each seat has a `player` and its own `choices`. It is what gets saved, sent and checksummed. `Lobby.seats` is a second list in the same order, with names, readiness and whether the player is here or elsewhere, as this computer sees it.
- **A person is a `computer` and a `localPlayer`** on it, both from 0. The host's computer is 0. Removing a seat never changes anyone else's device or profile, though names count places and do change.
- **The host may have no seat.** `hostSeat(setup)` is the seat of computer 0's local player 0, or null. The shared choice is in `LobbySetup.shared`.
- **To add a match type,** add it to `MATCH_TYPES` and its choice to `BoardChoices`, its default to `DEFAULT_CHOICES` and its check to `readChoices`.
- **`readLobbySetup` also reads setups from before #29,** which had exactly two seats in three lists.

## Fusion

A Fusion board is a `FusionBoardSetup`: `gameMode: "fusion"` and `games`, with no rule preset. `BoardView.rulePreset` is null for it. `fusionBoards()` lists the combinations that can be played, and `builtBoards()` stays the single games. The match type is in `LobbySetup.matchType`; each seat's `choices` keep the match types apart, and `choiceOf` gives the one that counts.

| File in `src/core/fusion/` | Holds |
| --- | --- |
| `fusionRules.ts` | Sizes, timings and `FUSION_GAMES`, from which `fusionCombinations` makes every combination of 2–4 |
| `fusionCells.ts` | What each tile is (`fusionTile`: game, shared color, loose or solid), falling, `CLEAR_RULES` with one rule per game, and removing matches |
| `fusionPieces.ts` | `KINDS`: per game how pieces look, spawn and turn, and its share of a bag. `HELPERS`: what `dealPieces` puts between the bag's pieces |
| `fusionAttack.ts` | `ATTACKS`: per game what its matches of one link send, plus the bonus for later links |
| `fusionViruses.ts` | Starting viruses, and the row that a raise brings in |
| `fusionSwap.ts` | The swap cursor, its meter, and trading two cells |
| `fusionBoard.ts` | Play: the falling piece, sinking, rain, the shared chain, garbage, raising and freezing |

- **After a piece locks** the board settles in this order: sink, rain, links until nothing clears, garbage, next piece. The view's `falling` is empty meanwhile, and a sinking piece is in `cells`.
- **All clears of one check are one link** and give one `fusionCleared` event and at most one `attack`.
- **Solid tiles** have `loose: false`. Viruses are solid too, and unlike Tetra blocks they also stay when a line below them clears.
- **Linked capsule halves** say in their tile where the partner is, as in Capsule. Empty a cell with `removeCell`, so that the other half becomes single. `CAPSULE_TILE_COLORS` counts the green that only Fusion uses.
- **Swapping** keeps the piece in play. A match made by a swap starts a `Settling` with `afterSwap`, which goes back to the same piece and lets no garbage land. While the board changes around the frozen piece, its cells hold `BLOCKED`. The view has `swapMeter` whenever Panel is chosen, and `cursor` only while the piece is frozen.
- **Loose pieces can float** after a raise or on a frozen piece. The next lock lets them fall.
- **Rows for a new clear rule, piece or attack** go in `CLEAR_RULES`, `KINDS` and `ATTACKS`. Letters go in `tileOf` and `parsePieces` in `fusionBoard.ts`.
- **Helpers** (fillers and shifters) come from `helperStream`. A piece says so in `helper`, and the view in `PiecePreview.helper` and `BoardView.fallingHelper`, for the look only: `kindOf` tells a piece's shape from its game and number of tiles. On the board, a helper's blocks are ordinary ones.
- **A shifter** has all its shapes in `shapes`, and the one it shows in its own `game` and `tiles`, so everything else treats it as an ordinary piece. `shifted` gives the piece after a change. The view lists the other shapes in `becomes` and `fallingBecomes`, the next one first.
- **CPUs:** `cpu/fusionPlanner.ts` makes one planner per combination, because the chosen games decide what clears. It tries placements on copies of the board with the functions of `fusionCells.ts`, for a shifter those of every shape.
- **Tests:** `tests/core/fusion.test.ts`. In prepared rows, `IJLOSTZ` are Tetra blocks, `rgby` blobs, `uvwx` single capsule halves, `RGBY` viruses, `1234` panels and `#` garbage, with colors always red, green, blue, yellow. `pieces` are separated by spaces, such as `"T rg uv 123"`, a `+` marks a filler, such as `"+I +rg"`, and a `*` a shifter with its shapes in order, the one it shows first: `"*T/rg/uv/123"`. A prepared board gets no starting viruses. `tests/core/fusionCombinations/` plays random rounds of every combination, and `tests/core/cpu/fusion/` tests the CPU on each.

## CPU players

`createSeatCpu(seatSetup, level, roundSeed, seat, { identity })` gives the `Cpu` of a seat in any match type. Call `buttons(view)` once per frame with that seat's own view, and it returns an ordinary button mask for the next frame. Whoever runs the match runs its CPUs: `simWorker.ts` does so offline. Online, the host can send the masks like a person's. The setup, the round's seed and the CPU's `identity` decide all of its play. The identity is the match's seed and the seat in the lobby, and stays the same for the whole match.

| File in `src/core/cpu/` | Holds |
| --- | --- |
| `cpuThreads.ts` | `createCpus` makes a round's CPUs. With `CpuThreads`, other threads do their searches; each of those runs a `ThinkingThread`. See [CPU threads](#cpu-threads) |
| `thought.ts` | `Thought`: one decision's search, done here or by a helper |
| `levels.ts` | `CPU_SKILLS`: per level the thinking time, input rate, look-ahead, breadth, mistake chance and how many playstyles the CPU knows (`playstyles`), the same for every game. `CPU_LEVEL_NAMES` has their names |
| `playstyles.ts` | Which playstyles each game has per tier (`playstylesFor`), and `rollPersonality`: a CPU's playstyle, aggression, speed and variation for a match. `boldness` and `devotion` are what planners calculate with |
| `cpuPlayer.ts` | Everything games share: when to think, mistakes, tapping and holding, and the CPU's own preference. `PLANNERS` lists the games |
| `planner.ts` | `CpuPlanner`, what a game has to write: `decides` (is there something new?), `search` (plans, best first), `steer` (the next input towards a plan) and `describe` (a plan as data, for tools). A search tells its options and scores to `report`, which it only gets while a tool watches |
| `beamSearch.ts` | Looks ahead piece by piece along the best few placements, for any game with falling pieces. `perFrame` is how many boards a planner follows in one frame. Among first placements that lead to about equally good ends, the CPU's preference decides |
| `tetraPlanner.ts` | Tetra's placements and its search. Levels that look at one piece only use `expandTidily`. With a playstyle it saves up for quads, on Modern until garbage shows. Levels that look ahead use `expandWithTactics` with the CPU's `TetraStyle`, which also lets the visible garbage land and be cancelled while it looks ahead. Only there, and only with Modern's bonuses, does a placement need more than a straight drop. `Opener` follows the 4-wide that CPUs with that playstyle open their rounds with, so every CPU gets a planner of its own |
| `tetraPlacements.ts` | Every way to place the piece at hand or the held one, for both of Tetra's searches |
| `tetraSequences.ts` | Tetra's second search, for levels that look ahead, on Modern. It follows all the visible pieces towards a perfect clear or along a combo. `tetraPlanner.ts` runs it beside the beam search and takes its plan when that sends more |
| `tetraReach.ts` | Where a Tetra piece can go with slides, soft drops, turns and kicks. `restsBelow` finds all such places for the search at once, with one bit per column. `nextPress` finds the way to one of them, button by button, and looks for another way if gravity moved the piece |
| `tetraBits.ts` | Tetra boards as one bit mask per row: placing a piece, removing full rows, landing garbage, and measuring heights and holes. They work on `scratch`, one board that is reused, because CPUs look at very many |
| `tetraRating.ts` | How Tetra rates a board: `WEIGHTS` for levels that look at one piece, `TACTICS` for those that look ahead. `styleOf` works out what a playstyle and personality change in `TACTICS`. `rateForSpins` rates a board as if a T that is coming already filled the best T-spin slot, and `rateForFourWide` rates it as a 4-wide. They share one measurement of `heights` |
| `blobPlanner.ts` | How Blob rates its boards. Every board on the way has a mood: `build`, `hurry` or `survive`. It decides which chains are worth setting off (`preference`), by the length that the playstyle wants (`PLANS`) and, for 3-chains, their size. Waiting garbage lands on the imagined board as soon as a pair pops nothing |
| `capsulePlanner.ts` | How Capsule rates its boards, with the points in `WEIGHTS`, which `tasteOf` changes by playstyle and personality. It also plays the garbage rows from `BoardView.incoming` in advance, one landing per capsule |
| `fusionPlanner.ts` | One basic planner for every combination: places pieces, a shifter in any of its shapes, keeps its colored tiles for a chain while the stack is low (`CHAIN_TILES`), counts a clear as the next link of a running chain if it gets there in time (`RunningChain`), uses hold, raises when no virus is left, and makes a single swap when it clears at once and leaves a better best placement than there is without it, or when every placement without it loses |
| `panelPlanner.ts` | Plans lists of cursor moves and swaps, and decides again after each. If nothing clears, it prepares a clear, evens out its columns, raises, looks for a clear over several swaps of any kind, or brings panels of a color closer together, in this order. With nothing useful left, it trades two panels, or moves one, only to keep moving. `Effort` counts the boards of all these searches together, so a decision never takes more than `DECISION_FRAMES`. Garbage never counts as panels. Everything in a plan is relative to the cursor, which rises with the stack. Raise stays down until the row is in, while the CPU already thinks and swaps on (`keepsHolding`). It lets go when garbage would bring the stack too high or a clear begins |

- **Playstyle and personality last for a match,** and the preference below for a round. Whoever starts a round gives `createCpus` the match (`RoundOfMatch`): its seed, and the lobby seats of the round's players, because a tiebreak numbers its seats anew. Without it, a round is a match of its own, as in single playtest rounds.
- **To add a playstyle,** add it to `Playstyle` and `ADDED` in `playstyles.ts` and to its planner's `tasteOf` (`styleOf` in Tetra). Then show in `tests/core/cpu/playstyles/` that it plays differently from the others.
- **In Swap, each board has its own `CpuPlayer`,** with its own planner, playstyle and random stream, and only the active one is asked. After a swap it `lookAgain`s: whatever it had planned for the board is gone, and it thinks before the first input, as for a new piece. On the frame that a swap begins with, the CPU presses nothing, because the view still shows the old board. It looks at the other boards no more than that. Planners know nothing of Swap.
- **Thinking is counted in frames.** `search` is a generator, and one step is one frame's work. It must not use a clock or unseeded randomness. A longer search delays the CPU's first input, so check that a deeper level doesn't become a slower one.
- **A planner sees only the `BoardView`.** Reading the board's state would be cheating.
- **What a planner expects of garbage comes from `DEFAULT_TUNING`,** so new defaults change CPU play too. A host's own tuning can't be seen on the board.
- **Watching never changes play.** `createCpu` takes an optional observer, which gets a `CpuDecision` when a decision starts; the CPU fills it in once it has chosen. Whatever only a tool needs, such as Fusion's `bestPlacements`, is worked out only with an observer, without the CPU's random stream and without frames of its search.
- **Two equal CPUs choose differently.** They are dealt the same pieces, so with equal choices their attacks would be equal and cancel. Each CPU has a `preference`, one number for the whole round from its own random stream. `beamSearch` turns it into up to `PREFERENCE_POINTS` for each first placement and adds them only at the end, to the best score that the placement led to. It counts for a CPU's first `PREFERRED_DECISIONS` decisions, until the boards differ, and is null after that. A planner gets this by passing the `preference` on. Panel's planner doesn't use it, because its CPUs differ without it.
- **To add a game,** write a planner with `report` and `describe`, and add it to `PLANNERS`. A plan can be a placement or a list of buttons. `steer` returns null when a plan is done, for games without falling pieces. Then add the game's buttons to `tests/support/cpu.ts` and its files to `tests/core/cpu/`, `tests/core/pairings/` and `tests/net/pairs/`.

### CPU threads

- **Threads never change play.** A search takes as many frames as it has steps, wherever it runs. A thread runs all steps at once and sends the plans with the number of steps. `Thought` keeps them until the frame on which the search would have ended.
- **Nobody waits for a thread.** `CpuPlayer.buttons` answers at once. If an answer isn't there 2 frames before the CPU needs it, the simulation does that search itself, spread over those frames. If every thread is lost, it does the same work as with no threads at all.
- **A planner may remember things only when `search` is called,** not while the generator runs. All searches of one planner go to one thread in order, and the simulation begins each of them too, without running it. That keeps both copies of the memory equal.
- **Many searches at once.** In Swap all 99 CPUs begin to think on the same frame. A thread therefore does the search that is due first (`due`, a round frame), whichever came first, and `CpuThreads.helper` shares out each turn's boards by how much work their games are. `tests/core/cpu/swapBurst.test.ts` counts, without a clock, that threads as slow as those of the measured app are in time.
- **Plans are copied between threads.** If a planner compares part of a plan by identity, as Tetra does with `shape`, `cpuThreads.ts` must put the original back (`withOwnShape`).
- **Warming up** takes about half a second. The lobby starts the threads when a CPU gets a seat (`app.sim.prepareCpus()`, or `roomWorker.ts` by itself for an online host), and a round waits up to 1.5 seconds for them before its first frame.
- **In the app,** `sim/cpuThreads.ts` starts up to 8 `cpuWorker.ts`, fewer on small machines. Answers are messages, so the simulation's worker must return to its event loop between frames.
- **Online,** only the host's `roomWorker.ts` has threads, and hands them to `HostRoom` as `cpuThreads`. Guests get the CPUs' buttons like anyone else's. `tests/net/several/cpuThreads.test.ts` compares whole rooms, with a pause and a late spectator.
- `tests/core/cpu/threads.test.ts` and `fusion/threads.test.ts` play the same rounds on 0 to 4 threads, with delayed and lost answers, and on real threads.

## Online play

| File in `src/net/` | Holds |
| --- | --- |
| `onlineRound.ts` | `OnlineRound`, one computer's copy of a round, with any number of computers and seats. The host's judges |
| `inputCode.ts` | The short form of what a seat pressed and when it let garbage in |
| `hostRoom.ts`, `guestRoom.ts` | The two sides of a room: joining, lobby, pausing, rounds and results. Disconnects are in `hostRoom.ts` too. Both are an `OnlineRoom` (`room.ts`) with a `RoomState`, `act(action)`, `chooseTarget` and `tick(buttons)` |
| `lobbyActions.ts` | `applyLobbyAction`: what a computer may do to the lobby and what comes of it. The host decides with it, and every screen foresees the answer with it |
| `lobbyForecast.ts` | `LobbyForecast`: the lobby with the presses that the room hasn't answered yet |
| `protocol.ts` | Every message with its fields and limits, `PROTOCOL_VERSION`, and `readGuestMessage` / `readHostMessage`, which return null for anything malformed |
| `link.ts`, `simulatedLink.ts` | `Link`, a connection. The simulated one has delay, jitter and hiccups in ticks, can be `cut` or go silent, and repeats exactly |
| `address.ts`, `node/interfaces.ts`, `node/sockets.ts` | Typed addresses; this computer's own; the WebSocket server and client as `Link`s |
| `discovery.ts`, `node/discovery.ts` | What a room announces on the local network, and `readAnnouncement`, which refuses anything else; `announceRoom` and `searchRooms` |

- **Computers and seats.** The host's computer is number 0 and guests count from 1, with the lowest free number for a newcomer. `SeatPlayer.computer` says who has which seat. A computer may have several seats, or none. The host's plays all CPUs. Everyone is connected only to the host.
- **How a round works.** `owners` gives the computer of each of the round's seats. Each computer steps its own seats every tick and sends their buttons. It reproduces all other seats from the buttons that arrive, so those boards run some frames behind. The host judges frame N with `judgeFrame` once every seat that isn't out has played N. That is why attacks and top-outs of the same frame still meet, however far apart the computers are.
- **One message each way.** `play` carries everything new. A guest sends its own seats' inputs, choices and checksums. The host sends each guest garbage, the inputs of all other seats, who is out, targets, choices and checksums, in the order in which they count. `ticksPerMessage` makes it rarer in large rooms. `tests/net/several/bandwidth.test.ts` measures it.
- **Garbage.** The host sends deliveries in its order, stamped no earlier than the receiver's next frame as far as it knows. The receiver may have played on by then. So the receiver's computer lets garbage in at its next frame and says so in its inputs. All other computers let it in on the same frame. In Swap a `GarbageRow` also carries `fromBoard`, `forBoard` and `attack`, without which no copy could work out what it is worth after a swap. A guest refuses a row that has them outside Swap, lacks them in Swap, or names a board that the seat doesn't have.
- **Messages arrive in order, and a seat's copy never has to wait:** the garbage that inputs mention was sent before them. Inputs that skip a frame, or take garbage nobody sent, are refused.
- **Targets.** A choice is sent with its frame, and the host hands it to the referee when it judges that frame. Only the host works out targets. Guests show what it says.
- **Who is out** is for the host to say. A seat that has topped out on its own computer goes on sending empty frames until then, so a damaged copy can't hang the round.
- **End of a round.** The host's `roundOver` stops everyone. A board that had played past the deciding frame stays as it is. Inputs still on their way are played, so all computers end with the same boards.
- **Pausing** stops each seat at the frame it has reached, and everyone learns those frames from the inputs. A guest's own boards stop at once and go on when the host says so.
- **Keeping level.** `clock` and `heard` (from a guest `from` and `knows`) tell how far each guest and the host are apart. Nobody ever holds back for another. Whoever has fallen behind plays an extra frame in some ticks until level, so one `tick` can play two frames. With 5 seconds of nothing from a computer that still plays, play waits (`isWaiting`, `SimFrame.waiting`).
- **Checksums.** Owners send those of their own boards, and the host those of its copies, once a second. A mismatch is listed in `OnlineRound.desyncs`.
- **Repair.** The host settles every mismatch. It plays the board again from its last snapshot and the inputs and garbage since then, corrects its own copy if that was the wrong one, and sends the whole board in `state`. The guest puts it in place and replays what it has played since then. A guest that finds a mismatch asks with `outOfStep`. The host never takes a board from a guest.
- **Lobby messages from guests name a `player`,** the number of someone at their own computer, never a seat. So a guest can't act for others, and nothing shifts when a seat is removed. In a round seats are fixed, and the host checks who owns them.
- **Every press in the lobby gets one answer.** `RoomState.answered` counts the calls of `act` that are settled, refused ones too. A guest gets `answered` with the `lobby` or `ready` message that its request led to, or else `unchanged`. Until then `LobbyForecast` applies the press to whatever state arrives, so screens must read `Room.lobby`, not a `RoomState`. A new lobby action needs its rule in `applyLobbyAction` and nothing more there.
- **What the host refuses:** see `readGuestMessage` for shape and size, and `OnlineRound.receive` for seats, frame order, garbage and targets. `knows` also says which of the host's messages had arrived, so a guest can hold back garbage for 5 seconds at most. Whoever sends such a message is disconnected. One that merely came too late is ignored.
- **Lost connections.** `Link.onClose(lost)` tells a broken connection from one that was closed. After `SILENCE_MS` without anything arriving a connection counts as broken. `node/sockets.ts` pings four times a second for that, also in the lobby and in pauses. Its `ServerLimits` cover silent callers, repeated tries at the room code, floods of messages and the number of connections.
- **Coming back.** The host gives each computer a random token in `welcome`. After a loss it keeps the computer's number and seats (`RoomState.absent`), and a `hello` with that token gets them back. The token never leaves the worker, so it can't be shown or logged. The guest's `GuestRoom` asks for connections with `onCutOff` until it is in again, and shows `cutOff` meanwhile.
- **Full state.** A computer that enters during a match gets `match` (the room as it was when the round began), one `state` per seat, and a `play` with all targets and who is out (`OnlineRound.bringIn`). It puts everything in place at once (`arrive`). In a round that it was in before, it plays the frames that the host hadn't heard again on the host's board and sends them once more. So its own boards don't jump back.
- **Interruptions.** `HostRoom.updatePause` alone decides about GDD 5.4: play stands still while someone with a seat is absent, then counts down, by itself or once the host has resumed. It counts ticks, not time. Guests only show what `paused` says. The clocks of GDD 3.4 go by frames played, so they stand still too.
- **Going on without someone.** `OnlineRound.eliminate` stamps the first frame that the host hasn't had from the players, and `play.eliminate` tells everyone. From then on such a seat is `given`: nobody plays it and nobody waits for it, even before the referee gets to that frame. `HostRoom.eliminate` is for one round, `drop` for the rest of the match, after a kick or when somebody has left.
- **Who is out of the match** is in `RoomState.outOfMatch`: seats that were kicked or have left. The message `outOfMatch` tells the guests, always with the whole list and before the `roundOver` that it may lead to. While a round is on, `RoomState.series` stays as it was when the round began, because `currentRound` says who plays in it. `recordRound` takes them in at the end. The lobby's seats stay too until the match is over, since the series counts by them (`HostRoom.staying`).
- **Spectators** are guests' computers without a seat in the lobby. Nothing else marks them, so the rules for seats keep them from pausing, playing or being waited for. `RoomState.absent` leaves them out. A newcomer and a returning computer go through the same `HostRoom.bringIn`. Those who joined during a match to play have `wantsSeat`, and `seatWaiting` seats them when the lobby opens. While they wait, a rematch opens the lobby.
- **Slow connections.** A `Link` breaks once more than `MAX_BACKLOG` characters wait to be sent, so nobody can make the host's memory grow. The guest then comes back as after any loss. In tests, `LinkQuality.rate` makes a link slow.
- **Raise `PROTOCOL_VERSION`** when a message changes, and also when any game's rules or the garbage defaults do. An older version would replace a percentage that it doesn't offer with its own default.
- **In the app,** sockets are in the main process (`main/roomBridge.ts`) and the room is in `sim/roomWorker.ts`. Each connection is a `MessagePort` between them, so the UI thread never carries play. `room/onlineRoom.ts` turns `RoomState` into screens. `App.reconnect` makes the new connections. Before the game quits, `roomBridge.ts` closes its links, so that the others hear that it has left.

- **Finding rooms on the LAN.** An open room whose host allows it (`Settings.findableOnLan`) sends its name, address and version to a UDP multicast group every second, once per network of the computer. A search joins that group and drops rooms it hasn't heard for 4 seconds. Nothing is asked or answered, so a computer that isn't searching never reacts. `main/roomBridge.ts` starts and stops both: announcing follows the room server and the setting, and searching follows `roomSearchScreen.ts`. Typed addresses don't use any of this. Keep the fields of an announcement as they are, because other versions read them too.

## App

`main/` is the Electron process, with `preload.ts` exposing `DesktopBridge` as `window.desktop`. The page is served from `app://game/`. `app.ts` builds the `App` object that every screen receives.

- **Simulation:** `sim/simWorker.ts` steps an offline match at 60 frames per second (`FrameClock`, `SeatButtons`) and posts views and events. `sim/matchFrame.ts` makes its frames and those of replays. `SimClient` is the UI's handle on it. A crash logs the recording of the round so far, for `ReplayRound`. Once a round is decided, its recording goes to the `onRecorded` of `SimClient.round`.
- **Drawing:** `SpriteBatch` draws everything in one instanced WebGL call from an atlas. `BoardRenderer.draw(scene)` draws `app.boards`: views, notices, effects and places. Below 10 pixels per cell, boards use `drawSmallTile`, which keeps games and colors apart. With `flatSmallBoards`, those of a single game have plain squares instead. Below 4 the stack is only an outline (`stackOutline.ts`) in the color of the game's frame.
- **Layout:** `placeBoards` in `render/boardLayout.ts` alone decides where each board and caption goes, how large, and whether next, hold, the garbage bar and the round's numbers fit beside it. It is a pure function in CSS pixels. `playScreen` calls it when a round begins, when the window changes and when boards swap, and moves the captions, which are HTML. Local players are on the left and opponents in a grid on the right. Two players get equal halves. Boards of one group, the local players or the opponents, have equal heights and stand on one floor per row. Cells are whole pixels, so heights can differ by a few: `render/equalHeights.ts` finds the cells for each mix of games. What is around a board (frame, bar, boxes, texts) follows its height and not its cells, by the measures of `edgeOf`, so it is alike in every game. `enlarged` gives opponents more of the grid without changing anyone's place or hiding anyone.
- **Round numbers:** `SimFrame.stats` has them for the seats played here and null for all others. `BoardPlace.stats` is their place: a column at the lower left of the board, or a line right under it where that column is too narrow to read, as with 8 players here and a crowd. `ui/roundNumbers.ts` words and shows them: the score alone, APM and VS Score against others.
- **Targeting:** `SimFrame.targeting` has every seat's target and choice, and whose garbage waits for the people here. Without it, as between two players, nothing is shown or taken. `input/targetPicker.ts` turns a press or click into a choice, `RoundPlay.chooseTarget` hands it to the match, and `ui/targetDisplay.ts` works out the marks and words. `seatAt` and `seatBeside` in `boardLayout.ts` find boards on the screen.
- **Menus** are HTML above the canvas.
- **Assets:** `assets/assets.ts` defines `AssetSet`: everything the game shows or plays. `drawnAssets.ts` is the current set, with one file per game in `assets/drawn/`, and `synthSounds.ts` has its sounds. There are two sets, alike in everything but the pieces: `drawnAssets`, the familiar look, and `colorBlindAssets`. To replace all of it, write another `AssetSet` and export it as `drawnAssets`. To replace a part, spread the current set and override that part: `{ ...drawnAssets, drawTile: ... }`. A `SoundSource` may also play a decoded file.
  - **Pictures instead of shapes:** every `draw…` function gets a canvas and a size, and may call `context.drawImage`. Each is called once per picture, not per frame, so load the images before `new App`. `SpriteBatch` keeps the results in one atlas of 2048 × 2048 pixels.
  - **What to give:** `drawTile` for cells from 10 pixels on and `drawSmallTile` for smaller ones, painted at their exact size. `boards` has the frame and fill of each game's board, `drawRow` one row of its empty cells, and `drawCorner` the studs of its frame. `drawIcon` is for the menus. The rest are marks over tiles, tinted by `colors`.
  - **Joined tiles:** a capsule half or a slab must paint a little over its open sides, or a gap shows between two of them. Blobs join by bridges in `tileColor`, so their bodies must have exactly that color.
  - **Two looks:** in `drawnAssets.ts`, `FAMILIAR` and `COLOR_BLIND` hold what differs: tiles, flat colors, ghosts, the joints of blobs, and whether tiny boards of a single game show plain squares. The familiar pieces are in `drawn/familiarTiles.ts`, copied from before ticket 50, and `tests/render/familiarLook.test.ts` compares every drawing with that code by checksums. The choice is `colorBlindLook` in a player profile, so it goes along in profile files. The screen follows the profile of the first local player. When it or the theme changes, `App.updateLook` gives the new set to `BoardRenderer.use`, which paints its atlas anew, and to `useArtOf` for the pictures on open screens: everything made with `picture` in `ui/gameArt.ts`, which are icons, the boards of Play alone and the falling pieces. It never reaches the simulation or the network.
  - **Colors:** `drawn/palette.ts` has those of the frames and of the color-blind look. `tests/render/colors.test.ts` measures how far apart they are, also for color-blind people, and `tests/app/artLook.test.ts` does so for tiles as painted at each size. Red, green, blue, yellow and purple are the same in every game, and so are their signs (`drawSign`), because in Fusion they match each other.
- **Themes:** `shared/themes.ts` makes every theme from a hue, a strength and an accent color, and has the few colors that are alike in all of them (`fixedColors`). `Settings.theme` is the choice. `App.updateLook` applies it at once in two places, from the same numbers:
  - **Menus:** `applyTheme` in `ui/theme.ts` sets the variables of `ui/styles.css`, such as `--surface` and `--accent`. The comment at the top of that file says what each is for. Use them and no other colors. `tests/render/themes.test.ts` measures the contrast of every pair.
  - **Canvas:** `withTheme` in `assets/themedAssets.ts` replaces the four colors of `AssetSet.colors` that are around the boards. Read `this.assets.colors` in every draw and keep no copy, and the theme is followed. Whatever lies on a board has a color of its own, as `OUT_SHADE` does. `tests/render/themedCanvas.test.ts` compares the boards.
- **Focus:** the class `focused` gives an item the accent color. Nothing else may have that color.
- **Fonts:** `assets/fonts/` has Barlow Semi Condensed in weights 400, 500 and 600, and `PuzzleMashupSymbols.ttf` with the signs that Barlow lacks: `←→↑↓↺⚠✔⏮⏭⏸▶◎Ⓐ`, from Noto. A new sign must be added to that file, or `tests/app/ownFonts.test.ts` finds a system font. Names that players type can have any letters, and those may need one. `loadFonts` runs before `new App`, because the canvas keeps the letters it has painted. `scripts/build.ts` copies the licenses to `dist/licenses/`, and `scripts/package.ts` also puts them beside the game.
- **Size:** one `rem` is 16 pixels at 1280 × 800 and follows the window, so every window is at least 80 rem wide and 50 rem high. `interfaceScale()` in `ui/scale.ts` is the same for script and goes to `placeBoards` as `scale`. Take text sizes from the `--type-…` variables, which never go under 13 pixels. `unreadableTexts` in `tests/support/readable.ts` checks size and contrast of a screen in the running app.
- **Sounds:** `sound/matchSounds.ts` maps match events to sound names; `SoundPlayer` plays them. `playSwapSounds` there compares two views for the ticks before a swap.
- **Music:** `playScreen` picks one track per round with `pickTrack(app.settings.songList)` from `shared/songLists.ts`, which has every track's name and each song list. `musicDanger(views, people)` in `sound/musicDanger.ts` turns the boards on show into a danger from 0 to 1. It reads nothing but `BoardView`s, and nothing goes back to the simulation. `playScreen` calls it for every frame and tells `MusicPlayer` to play, pause or stop. The player keeps the round's track until `stop`. It has its own `AudioContext`, whose time it stops for a pause.
- **Tracks:** `AssetSet.music` has a `MusicSource` per track name: a base layer (`base`) and, optionally, one that fades in with danger. `assets/synthMusic.ts` holds the tracks as notes and renders one in `musicWorker.ts` when a round first plays it. To add a track, name it in `shared/songLists.ts` and write its notes. To use an audio file, put it beside the code, `import march from "./files/march.ogg"` in `drawnAssets.ts`, and set `music: { ...SYNTH_MUSIC, march: fileTrack(march) }`. OGG, FLAC and WAV loop cleanly; MP3 usually has a short silence at its ends.
- **Fusion's displays:** `BoardView.sinking`, `sharedChain` and `swapMeter` say what goes on now. What the rules do at once but people need time to see, crushing and rain, comes from the `piecesCrushed` and `piecesReturned` events: `render/boardEffects.ts` turns them into short animations by match frame, and `drawBoard` takes them beside the view. They never reach the board's state. The other animations work the same way, see below. `tests/app/fusionLook.test.ts` draws prepared moments at exact frames, large and small. Add a scene to `tests/support/fusionScenes.ts` to see another one. `tests/app/artLook.test.ts` and `artScenes.ts` do the same for the single games, for mixed matches and for color blindness.
- **Animations:** `EffectTimeline` (`render/boardEffects.ts`) takes every frame's events and says how a board differs from its view on a given match frame: `looks` per cell, tiles that are `gone`, the hard drop's trail, and the shake. It is asked whenever a board is drawn, so Options → Effects shows in a paused round.
  - **Where tiles came from:** boards move loose tiles at once and tell it with `tilesSettled`, whose `frames` is the time until the board goes on. `fallsBetween` (`core/falls.ts`) compares the cells before and after. `stackMovedUp` keeps what is under way on its tiles. A board that waits before it clears must emit both, or its tiles jump.
  - **Swap:** `swapProgress` of the timeline says how far a seat's boards are with trading places, and `render/swapMotion.ts` where they stand then. `SpriteBatch.scaled` draws a whole board larger or smaller. `tests/render/swapDisplay.test.ts` checks it, and `tests/app/swapLook.test.ts` draws the scenes of `tests/support/swapScenes.ts`.
  - **Always back to the view:** a look counts only while the view still has that tile there. A swap keeps each board's own timeline, a jump starts a new one, a top-out drops the player's, and the round's end drops all. A clear that nobody told of, as after a jump or a repair, gets the plain marks. A clear that is late, as on an opponent's board online, keeps its last look for up to 15 frames.
  - **Tests:** `tests/render/animations.test.ts` has exact frames, `animationsInPlay.test.ts` whole rounds of every kind of board, and `tests/net/animations.test.ts` online ones. `tests/app/animationLook.test.ts` draws the scenes of `tests/support/animationScenes.ts`.
- **Clear notices:** `ui/notices.ts` turns `linesCleared` and `blobsPopped` events into words, with the size at which they pop in. The renderer draws them, and hold and streaks from the `BoardView`.
- **Input:** `Keyboard` and `Controllers` are `InputDevice`s that report a `Press`, a `NavCommand` or a change in what is held. `input/bindings.ts` holds the defaults as data, per game mode and device. `heldButtons(bindings, devices)` makes a board's mask. `SeatControls` in `input/seatControls.ts` is one seat's bindings and devices. `app.localControls(localPlayer, gameMode)` and `app.soloControls(gameMode)` make them from the current profiles, and `sharedAmong` finds overlaps. In a round, `isPlayPress` keeps what one person plays with from choosing targets for another. Each controller is its own device. The mouse isn't one: `Screen.onMouse` hears its buttons, whose bindings stand among the `keyboard` ones of `targeting`. `app.mouseOwner` says whose it is.
- **Profiles:** `shared/profiles.ts` holds `Profile` and the functions that change one. A profile stores only rebound actions, so `bindingsOf(profile, set)` follows the defaults for the rest, and a new game needs nothing there. It keeps handling the same way: `handlingOf` fills in the defaults, and `withHandling` changes it. A binding set is a game mode, `fusion` or `targeting`, which counts in every game; the screens list every set that has defaults. `shared/localPlayers.ts` says which device and profile each local player uses. Change them through `app.saveProfiles`, `updateProfile` and `setLocalPlayer`.
- **Profile files:** `shared/profileFile.ts` writes a profile as JSON with a version, and reads and checks untrusted files. It carries the handling, and covers every set in `BINDING_SETS` with the actions in its defaults, so a new binding set needs nothing there. `main/profileFiles.ts` shows the system's file dialogs and does the reading and writing. The page passes only a profile's id and never a path. `ui/screens/profileFileScreens.ts` waits for the dialog and says how it went.
- **Screens:** a `Screen` has an element and handlers, and `ScreenStack` shows, pushes and pops them. Only the top one gets input. Start work in `onOpen`, not while building the screen, because the replaced screen's `onClose` runs in between.
- **The title:** `titleScreen.ts` stays in the stack under what it opens, and leaving the last of that is `onReturn`. It has `menuStays`, so `ScreenStack.push` gives the class `beside` to the element of what opens from it, and of what that opens in turn, up to a screen with `fillsWindow`. The style sheet puts those to the right of the menu. The screens themselves don't know where they stand: Options, profiles, bindings and the rest are the same outside the title, without that class. Only the menu's own rows can be clicked meanwhile, and not under an element with the class `modal`, which waits for a press or a file. A replay takes the whole window and hides the title.
- **Falling pieces:** `fallingPieces()` in `ui/fallingPieces.ts` returns an element that fills a screen, for behind its content. The style sheet moves the pieces, without any script per frame, for as long as the element is on the page and shown. Reduced motion pauses them where they would begin. Small text over them needs a solid ground, such as that of a `.card`.
- **Boards of Play alone:** `ui/gamePreview.ts` plays a prepared board for a moment with the real rules and draws its `BoardView`.
- **Rooms:** `Room` in `room/room.ts` is what the lobby and results screens draw and call. `LocalRoom` has everyone at this computer. `OnlineRoom` is this computer's side of an online room. "Guests" in the lobby swaps one for the other, so no port is open before. Seats in `Room` are the lobby's, and `playRound` turns them into the round's, with `roundSeats` for what the people here play with. When another computer changes the lobby, screens get `onRoomChanged`.
- **CPU seats:** `cpuLevels(setup)` gives a level or null per seat. CPUs are always ready. `MatchSetup` doesn't mention them, because CPUs play by the same rules. They only have no `handling`.
- **The lobby:** one `Menu`, whose items stand in four parts of the screen: the match setup on the left, and on the right the buttons that add players, the players, and "Start" with who isn't ready. New setup rows go in `setupItems`, and what is about one player in `items` of `seatRows` (`lobbyScreen.ts`), which the side panel shows. The list is made again when the seats change. `SeatIds` (`ui/seatIds.ts`) gives each player a number that stays while seats move up, so focus and an open panel follow the player and not the seat.
- **Many CPUs:** `ui/screens/cpusScreen.ts` changes them all with `setCpuCount` and `changeCpus` from `lobby.ts`. Online they are lobby actions, which only the host's computer may take.
- **Local players:** `settings.localPlayers` has a device and profile for each, up to 8. A seat's `localPlayer` says which one plays there. `app.localPlayer(index)` adds one when its seat is new.
- **Rounds:** `playScreen` plays any `RoundPlan`: who plays here, who presses pause (`pausers`, also someone who only watches, with any device), the menu that opens instead where none of them may (`menuText`), whether everyone here only watches (`isWatching`, which a kick can change), controls per seat, captions, and what happens after. Its `RoundPlay` runs the round, offline from `app.sim.round(...)` or from an online room. Playing alone is in `soloResultsScreen.ts`.
- **Scoring on screen:** `ui/scoring.ts` has the lobby's scoring rows and the line between rounds, `ui/standings.ts` the standings for the side panel after a round and for the results of a match, and `ui/score.ts` the captions and who won. `resultsScreen` (`ui/screens/resultsScreen.ts`) lays out the whole window after a match or a round played alone.
- **Menus:** `Menu` has one focused item and takes `NavCommand`s from any device. Items can have a value that left and right change. `setItems` replaces a list whose length changes, usually from `onReturn`, which runs when a screen above has closed. In a list that changes by itself, give items a `key`, and focus stays on them. `menuCard` wraps a menu in a titled side panel whose list scrolls. An item with `beside` shares a row with the one before it. `into` puts items in elements of the screen's own, as on the cards of Play alone, and `below` adds something under an item, as the pictures of the themes. Items with a `part` go into that part's own list, which `menu.part(name)` gives the screen to place; up and down still go through all of them, `nextPart` jumps, and `onAcross` says what left and right do on an item without a value. `columns` adds texts to a row. Items can stand under a heading, be hidden or be dimmed. `games` puts the icons of games on an item. Options opens over any screen with `app.openOptions()`.
- **Side panels:** `sidePanel(name, ...content)` in `ui/screens/sidePanel.ts` makes one, and `menuCard` one with a menu. `ScreenStack.push` gives the class `side-panel` to everything that opens over the lobby, a match, a replay or the results of a match, so a screen like Options needs nothing for it. What opens from the title gets the class `beside` instead. A screen of its own, such as the lobby or the results, has `fillsWindow` and gets neither. Over a replay the panel ends above the bar, which can still be clicked. The lobby or the boards stay visible and dimmed behind it. When a panel changes the lobby, `ScreenStack.changedOnTop` has the screens behind it drawn again (`onRoomChanged`), and `settingsChangedOnTop` does so after a change in the settings (`onSettingsChanged`).
- **Typing text:** `textEntryScreen(app, { title, initial, maxLength, onDone })` takes a keyboard or, for controllers, keys on the screen. `characters` replaces the rows of keys.
- **Match tuning:** `ui/screens/tuningScreen.ts` changes it over the lobby, for every built game. It shows the percentages of one rule preset at a time; which one isn't part of the setup. `ui/tuning.ts` words it, also for the summary that the lobby always shows.
- **Waiting garbage:** `BoardView.incoming` holds it in the receiver's shapes, from the board module's `garbageShape`. A game whose landings differ from each other has `incoming` instead, which plays them in advance: Capsule's pieces and garbage rows both there and in play come from `nextLanding`. `render/garbageBar.ts` turns it into the rows it will fill, and those into the parts of the bar at the left edge of the board. Single pieces count as the rows they would fill, and garbage too small for any shape shows as a sliver. In Swap that includes garbage that comes to less than a unit on the active board (`BoardView.waitingFraction`), which counts for nothing until a swap or another attack makes it whole.
- **Settings:** add a field, default and check in `shared/settings.ts`. The main process saves them to `settings.json` in the user data folder.
- **Changing garbage defaults:** saved setups hold every value. In `core/tuning.ts`, add the values you replace to `OLD_DEFAULTS` unless they are there, change `DEFAULT_TUNING` and raise `DEFAULTS_VERSION`, so that hosts who never changed them get the new ones. Settings store the version as `tuningDefaultsVersion`, so old values that a host picks after the update stay. `TUNING_CHOICES` offers every default, old and new, or a host's own setup would lose them. Raise `PROTOCOL_VERSION` too. `readTuning` also reads the single table from before #67, for both presets. `readLobbySetup` never does this, because guests read the host's setup with it and must play exactly that.

## Playtests

A playtest is data plus a runner. Reports from finished steps are in `docs/reports/`.

| File in `tools/playtest/` | Holds |
| --- | --- |
| `plans.ts` | `PLANS`: per step, a list of `PlaytestCase`s with match setup, players, rounds, first seed, optional garbage from nobody and what each seat targets. `step7.ts` makes the plan with more than two players, and `step10.ts` all earlier plans once more |
| `players.ts` | `Player` (view and own events in, buttons out), `PlayerSpec` and `createPlayer`. Add a kind of player here |
| `balance.ts` | `compareMatchups`: wins and lengths per matchup, over both seat orders, and whether they meet `TARGETS`. It judges every same-preset matchup between CPUs of the top level with at least 200 rounds and both seat orders, which only the `balance` plan has |
| `report.ts` `compareLevels` | Win rates between neighboring CPU levels. A plan with them passes only if every 95% interval is above half |
| `step8.ts` | The cases of `step-8` and `step-8-trial`, with their seeds and numbers of rounds |
| `step8Matches.ts` | The cases of `step-8-matches`: whole Swap matches of 3 to 99 players, online with `TROUBLES` or on one computer |
| `swapSets.ts` | Swap's `gameSets`, `boardsFor` (a set in another order, with alternating presets), `swapMatch` and `swapCrowd` |
| `swapUse.ts` | `compareSwaps`: between equal CPUs, by level and by set of games, how long rounds take, how many end before a swap, how often swap combos happen and how far they get, and how many players lose right after a swap |
| `step9.ts` | The cases of `step-9` and `step-9-trial`, which differ only in their seeds |
| `fusionUse.ts` | `FusionUse` counts fillers and shifters: placed, held, changed, and whether something cleared. `compareLengths` and `comparePlay` make the report's tables of round lengths, helpers and chains |
| `caseRound.ts` | `CaseRound`: a round of a case, frame by frame, with its players and outside garbage. `playRound.ts` and `pnpm inspect` both play it |
| `playRound.ts` | One round: play, check each frame, count, then replay and compare. Stops at 30 simulated minutes |
| `crowdRules.ts` | `CrowdRules`: a second model of everything between players, checked on every frame. It works out all targets, the balance of garbage sent, landed and cancelled, and the finishing order by itself, and compares |
| `playOnline.ts` | One round on two computers over a simulated link, for cases with a `link`. Both must agree on boards, events and winners |
| `playMatch.ts` | A whole match, for cases with `scoring`: rounds until it is over |
| `scoringRules.ts` | `ScoringRules`: GDD 5.3 worked out a second time. `playMatch.ts` and `playRoom.ts` compare it with the game's series after every round |
| `playRoom.ts` | A whole online match in a real `HostRoom` with `GuestRoom`s, for cases that also have a `room`. `TROUBLES` are the things that go wrong in it. After every round all computers must show the same room and boards |
| `crowds.ts` | `compareGroups`: how often each game or targeting strategy wins, and its mean finishing position, for cases with `compared` |
| `parts.ts` | `splitRounds` for `--part`, and `join`, which puts the files of all parts together |
| `combine.ts` | `combine`, for `--join` with a plan: puts plans that share out its cases back together |
| `invariants.ts` | `checkFrame`: the rules a board must keep, per game mode |
| `stats.ts` | `countEvent`: named counters. New ones reach the reports by themselves. `countSwap` adds Swap's: combos by the bonus they reached, clears on boards that were left, and placements, attacks, landed garbage and top-outs by game |
| `pool.ts`, `report.ts` | Rounds on worker threads (`tools/workers.ts`); summaries as `report.json` and `report.md` in `test-results/playtest/<plan>/` |

- `step-5` plays all four games: about 9 minutes on 8 threads.
- `step-6` plays every Fusion combination: about 4 minutes on 18 threads, so about 10 on 8. `--case ", level "` plays only the comparison of CPU levels.
- `step-9` plays full Fusion, with fillers, shifters and many players. `step-9-trial` is the same on other seeds, for trying things out.
- `swap` is a quick look at Swap: every set of games at every level, with random buttons and scripts, over a poor link, and 8 players. For a plan with Swap, `plans.ts` has `swapping` for any players and `swapLevels` to compare CPU levels.
- `step-8` plays every set of games in Swap with a swap every 10, 30 and 120 seconds: equal CPUs, each level against the one below, random buttons, online and with 3 to 99 players. It is meant to be [played in parts](#playing-a-plan-in-parts). `step-8-trial` has the same cases with fewer rounds, on seeds of its own.
- `balance` plays every same-preset Versus matchup between CPUs of the top level, 200 rounds each, and judges it by the targets of #93 ([ADR 2](adr/0002-same-game-baseline-and-top-cpu-balance.md)). A missed target is shown but doesn't fail the playtest. Its seeds are for the final run only. Use `--seed` with others while tuning; the used ones are in the [balance report](reports/versus-balance/README.md).
- `step-7` plays 3, 4, 8 and 99 players in Versus and Fusion, with every scoring mode and targeting strategy, on one computer and online. It is meant to be [played in parts](#playing-a-plan-in-parts). `step-7-trial` has the same cases with one in ten rounds, on seeds of its own. The whole plan takes about 70 minutes on 4 threads.
- `step-10` repeats all of these on fresh seeds: 75,367 rounds in the final run, about three hours on 4 threads. Fewer since #93, which shortened `balance`. See [below](#the-last-plan-in-shares).
- The `capsule-levels` plan only ranks Capsule's CPU levels, for a quick check after changing its planner.
- A crash, broken rule, wrong score, disagreement between computers or different replay fails the playtest. A round over 30 minutes is listed but doesn't fail it.
- Every problem saves its inputs. `pnpm playtest --replay <file>` plays them again with the same checks.
- Reports hold no times or machine details, so the same code and plan give the same bytes.

### Playing a plan in parts

```sh
pnpm playtest step-7 --part 1/8 --out test-results/step-7     # and so on up to 8/8, anywhere and in any order
pnpm playtest --join test-results/step-7                      # once all part files are in one folder
```

Each part gets some rounds of every case, so parts take about equally long. It writes `part-1-of-8.json`, which also says how many seconds each round took. `--join` refuses parts of another plan and says which part is missing. The report is the same as from a single run.

`step-8` can also be played in two halves, for when some percentages may still change. `step-8-waiting` has the cases where those count (`OPEN_PERCENTAGES`), and `step-8-settled` the rest, with the same seeds:

```sh
pnpm playtest step-8-settled --part 1/12 --out test-results/step-8-settled
pnpm playtest step-8-waiting --part 1/6 --out test-results/step-8-waiting
pnpm playtest step-8 --join test-results/step-8-settled --join test-results/step-8-waiting
```

`--join` with a plan puts several folders together and refuses cases that are missing, there twice or not the plan's. It can't see whether other code changed in between, so check that nothing did that the settled cases use.

### The last plan in shares

`step-10` has five shares, which are plans of their own: `step-10-versus` and so on. After a change, play only the share that it touches again, then join all five:

```sh
pnpm playtest step-10-open --part 1/8 --out test-results/step-10/open     # and so on, for every share
pnpm playtest step-10 --join test-results/step-10/versus --join test-results/step-10/balance \
  --join test-results/step-10/swap --join test-results/step-10/fusion --join test-results/step-10/open
```

The rounds and minutes are those of the final run in step 10, before #93:

| Share | Holds | Rounds | Minutes on 4 threads |
| --- | --- | --- | --- |
| `versus` | Versus of steps 1 to 5 and 7, and the CPU levels of Panel and Capsule | 17,359 | 25 |
| `balance` | The balance plan. It has had 3,200 rounds since #93, and 800 more in `open` | 16,000 | 27 |
| `swap` | Swap | 4,652 | 7 |
| `fusion` | All Fusion, also of steps 6 and 7 | 10,640 | 55–75 |
| `open` | Every round of any plan with an attack whose percentage is provisional (`OPEN_PERCENTAGES` in `step8.ts`) | 26,716 | 65 |

Shares may come from different commits if nothing changed in between that the older ones use. Play some of their rounds again on the newer commit to check. The [step 10 report](reports/step-10/README.md#playtest-of-all-steps) did that.

A change to Fusion only needs `fusion`, and a change to those percentages only `open`. A change to rules or CPUs of a single game touches several shares, so play them all again.

## Inspecting rounds

Playtest reports only have totals. When you need to know why a board or CPU did something, look at the round instead of guessing:

```sh
pnpm inspect step-6 --case "fusion blob+panel, level 2 vs 1, higher in seat 1" --seed 10001 --frame 1200
pnpm inspect step-6 --case "fusion blob+panel, level 2 vs 1" --seed 10001 --rounds 100 --decisions test-results/decisions.jsonl
pnpm inspect --replay test-results/playtest/step-6/problems/<file>.json --frame 1200
```

- **One frame** prints every board as it is before that frame is played, which is what the CPUs see, and each CPU's latest decision. The first lines explain the letters. `--state <file>` saves the full state for `restoreMatch`. `--case` must fit one case, or be the whole name of one; a text that fits several lists their names.
- **Many rounds** write one JSON line per decision and print a few lines of summary. The file can be 0.5 MB per round, so search or add it up with a script, and never print it. The same code and arguments give the same bytes. The file gets its name when every round is done; a run that was killed leaves a `.part` file. To see the board of a decision, inspect its `seed` and `frame`.
- **A recording** has boards but no decisions, because it doesn't hold the CPU levels. To see those, inspect the case and seed it came from.
- Rounds over simulated links and whole matches can't be inspected. A problem in an offline match is saved as a recording of its round, which `--replay` shows.
- **In Swap,** a frame shows all of a seat's boards, the active one first, and a decision's `game` is the board it was for.

A line of the file is a `DecisionRecord` (`tools/inspect/decisions.ts`). Seats count from 1, as in case names; in a saved state they count from 0. Columns, rows and frames count from 0.

| Field | Holds |
| --- | --- |
| `options`, `optionCount` | The first 6 options in the CPU's order, which include every one it can take, and how many there were |
| `chosen`, `mistake` | An index into `options`, and whether the CPU deliberately took less than the best. `chosen` is null when the board changed or the round ended before the CPU chose |
| `score`, `scoreKind` | An option's score at once. Compare only scores of the same kind and game: a Fusion `swap` counts what it clears, and a `placement` also how the board looks afterwards. Panel's raising and waiting have none. A score of a million or a billion below 0 stands for losing |
| `ahead` | The best score that looking ahead reached from that option, and after how many pieces. It can put an option first whose own score is lower. Null for options that weren't followed |
| `preference` | The points that the CPU's own preference adds, always fewer than 4. Of the options followed the furthest, the first has the highest `ahead` score plus `preference`; without look-ahead, the highest `score` plus `preference`. None for Panel and for swaps, and 0 after a CPU's first 200 decisions |
| `sequence` | Only for Tetra's first option, when it was taken for a perfect clear or a combo over all the visible pieces. How many pieces that takes and the attack units it expects. Another option can then have the better `ahead` |
| `board` | For a swap: the rating of the board before it and after everything has settled, with the rating that placements use |
| `placementScores` | For the one swap that the CPU compared with placing the piece: the best placement's score without it, and after it with what the swap clears included. Both are placement scores, one piece ahead. A swap that was turned down comes after all placements, so it is counted in `optionCount` but seldom among the 6 |
| `placements` | Fusion only: the best placement without and with hold, by the level's own look-ahead over just those. `considered` says whether the CPU scored it for this decision; it doesn't score hold at levels 0 and 1, which never hold. Their `ahead` is what the CPU would have found with only that sort to follow, so it can beat the chosen option's: the CPU may not have looked that far from it. `withHold` is null while the rules don't allow hold |
| `followed` | Clears, the furthest chain link, and garbage sent and cancelled |

In a plan, `x` is where a piece goes: the leftmost column in Tetra (with `y` for its lowest row, `spin`, and `straight` for whether a straight drop leads there), the pivot in Blob, the left or bottom half in Capsule, and the piece's origin in Fusion, which can be outside the board. `rotation` counts clockwise turns. `first` is what comes before moving, and `shape` the game whose shape a shifter gets. With `"raise"`, the option was scored for the board without the new row, and the CPU decides again once the board has risen, so the placement itself rarely happens.

**What followed is a window of time, not an effect.** It runs from the decision's frame until the same seat's next decision or the end of the round. A clear can come from an earlier decision, and one that this decision causes can come after the next has started. In Panel that is common. In Fusion a swap changes the board, so the CPU decides again at once, and the swap's own clear nearly always shows two decisions later. Never read an empty window after a swap as a swap without a clear: follow the seat's next lines. To prove a cause, change that one thing and play the same seeds again.

## Benchmark

`pnpm benchmark` records a round first and then measures a replay, so players' thinking isn't counted. It measures in Node and in the built app, with the game's own renderer. Options: `--lineup tetra|mixed|swap` (mixed takes turns over every built game and preset, swap over every set of games, with a swap every 10 seconds), `--window`, `--size`, `--seconds`, `--boards`, `--switches` for Chromium, `--skip-screen`, `--out`.

`--cpus 0`–`6`, `mixed` (all levels in turns) or `all` (each of those, one after another) plays live CPUs instead, which send each other real garbage. With them, `--lineup fusion` takes turns over every combination. In Node all thinking is on the simulation's thread. In the app it runs on the CPU threads as in play, and the report counts the frames that the simulation missed and the answers that came late. A level takes about 30 seconds with `--seconds 12`.

Only the reference machine with a real GPU can give "met" or "missed"; anything else is "unverified". It uses the game's own layout, with one local board, and draws the animations with Effects at Full.

## Adding a game mode

1. Write `src/core/<game>/` with a `GameModule`, and its rules as data. Its type asks for what Swap needs: `activity`, and `heldBefore` and `sideways` in the state.
2. Register it in `BOARDS` (`board.ts`), check its entry in `GARBAGE_SHAPES` (`garbage.ts`), and give its tiles a range in `tiles.ts`.
3. Add its tile looks to `assets/drawn/`, with its board in `palette.ts` and `boards.ts`, and its default keys to `input/bindings.ts`. The ready-made second profile must rebind all its actions (`SECOND_KEYBOARD` in `shared/profiles.ts`); a test checks this.
4. Say what its own events mean to the player: what they add to VS Score and score in `removedUnits` and `pointsFor` (`core/roundStats.ts`), clear notices in `ui/notices.ts`, sounds in `sound/matchSounds.ts`, what a round adds up in `RoundSummary` (`ui/screens/playScreen.ts`), the rows shown after playing alone in `ui/screens/soloResultsScreen.ts`, and how its clears look in `clearingLooks` (`render/boardEffects.ts`). For its other animations it emits `tilesSettled`, `stackMovedUp` and `hardDropped`, see [App](#app). Nothing fails if one is missing.
5. Give it a frame check in `tools/playtest/invariants.ts`, counters in `stats.ts`, and a scripted player if one helps. Without a scripted player the benchmark presses random buttons, and those boards top out early.

It then appears on the title screen, in the lobby and in the randomized and determinism tests, which cover everything `builtBoards()` lists. Extend `BoardView` if the game shows something new. A new rule preset only needs its rules and an entry in the module's `rulePresets`.

## Tests

- `tests/core/` drives the headless match. `SoloDriver` in `tests/support/drive.ts` plays one seat by frame, `VersusDriver` two and `CrowdDriver` in `tests/support/crowd.ts` more. `tests/core/crowds/` plays rounds of 3 to 99 seats to the end. `SwapDriver` in `tests/support/swap.ts` plays Swap seats, and can swap on any frame. `tests/core/swapSets/` plays every set of games.
- Start from a prepared board with `start: { rows, pieces }`. Rows run top to bottom and rest on the floor. In Tetra, `.` is empty, `#` is garbage and `IJLOSTZ` are blocks. In Blob, `RGBYP` are colors and `pieces` are pairs, pivot first. `BlobDriver` in `tests/support/blob.ts` plays one. `pieces` are dealt before the random ones. Capsule: `RYB` are viruses, `ryb` single halves, `123` left halves whose partner is the letter to the right, and `456` bottom halves whose partner is above; `CapsuleDriver` is in `tests/support/capsule.ts`. Without `start`, a Capsule board gets random viruses. In Panel, letters are colors, each rectangle of `#` or `=` is one garbage block, and `pieces` are rows of six that rise first. `PanelDriver` in `tests/support/panel.ts` plays one.
- `VersusDriver` in `tests/support/versus.ts` plays two boards against each other, with ready-made boards for a quad, a double and a two-link chain. `skipTo` moves the round clock.
- `playRandomly` in `tests/support/randomPlay.ts` checks every frame with the playtest's `checkFrame`, prints the setup and seed of any failure and saves a recording to `test-results/recordings/`. `replay(recording)` plays it again.
- `tests/inspect/` tests `pnpm inspect`: that it changes no round, what it prints and what it refuses. `tests/core/cpuDecisions.test.ts` tests what CPUs report. `CpuAlone` in `tests/support/cpu.ts` is one CPU playing alone on a prepared board, with or without garbage.
- `tests/playtest/` tests the playtest runner and how the benchmark is judged, never its timing. The runner's own models of the rules are tested there too: they must agree with the game and notice frames that are broken on purpose.
- `tests/core/room/` plays whole matches headlessly, and tests readiness and saved setups.
- `tests/net/` plays rounds and rooms over the simulated link, and a few over real sockets. `OnlinePair` in `tests/support/online.ts` is one round on two computers, `RoomTable` a host with guests, whose connections can be `cut`, `silence`d and brought `back`. `swap/` plays every set of games between four computers and one that watches. There, `lobbyWithSwap` stands in for the lobby module, so that real rooms play Swap with games and an interval that a lobby doesn't offer. `swap/lobby.test.ts` goes through the real lobby. `several/disconnect.test.ts` breaks them at random moments of whole matches, and `several/spectators.test.ts` has people join at every point of one. `reliability.test.ts` has poor links, damaged boards, bad data and lost connections. `tests/support/twoApps.ts` launches two real apps, and `cable.ts` is a proxy between them that a test can cut, pull and mend. `discovery.test.ts` finds rooms over loopback only, and `DesktopApp` keeps the app to loopback too, with `PUZZLE_MASHUP_DISCOVERY`.
- `tests/input/` compares the default bindings with GDD 6.1 and 6.2, and checks profiles and that two players' inputs stay apart.
- `tests/replay/` compares every replayed frame with the round as it was played, offline and over simulated links, with losses, kicks and spectators. It also breaks files in many ways. `expectReplay` in `tests/support/replays.ts` checks any online round.
- `tests/app/` uses `DesktopApp`, which can plug in a pretend controller (`connectController`, `pressPad`), which gives each launch its own user data folder and collects console errors. `prepare` starts rounds from given boards and `fixSeed` with a given seed. Both are for offline rounds; `watchOnline` lets a test read the views and events of an online one. `answerFileDialogs` replaces the system's file dialogs from outside the app, which has no switch for it. Pick menu items by label with `choose` or `chooseWithPad`, never by counting presses. In the lobby, `choose("Game", "Player 2")` goes through that player's side panel, `playerRow` reads a row and `addCpus` adds CPUs of a level. `screenshotSizes` captures 1280×800 and the smallest window.
