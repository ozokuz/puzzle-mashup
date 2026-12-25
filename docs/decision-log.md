# Decision log

Choices made where [GDD.md](../GDD.md) is silent. The owner can overrule any of them. Each entry says where to change it.

## Ticket 4: Classic Tetra and foundations

### Game

| Question | Choice | Where |
| --- | --- | --- |
| Delay between a lock, a line clear and the next piece | None without a clear: the next piece appears on the frame the last one locks. Since #105 full rows stay for 20 frames first, see [below](#issue-105-clears-take-time). | `tetra/tetraBoard.ts`, `lock` |
| Where pieces appear | In the two hidden rows, centered, rounding left | `tetraBoard.ts`, `spawn` |
| Showing the hidden rows | Drawn as a dim area above the board, so a new piece and any blocks there are visible | `render/boardRenderer.ts` |
| Full lines in the hidden rows | They clear like any other | `tetraBoard.ts`, `fullRows` |
| Soft drop on a grounded Classic piece | Its next step fails and locks the piece, because soft drop is faster gravity | `tetraBoard.ts`, `step` |
| Left and right held together | The one pressed last wins. Releasing it hands over to the other. | `core/repeat.ts` |
| Sideways repeat when a new piece appears | A held direction keeps its repeat | `core/repeat.ts` |
| Order within a frame | Rotate, move sideways, then fall | `tetraBoard.ts`, `step` |
| Clockwise and counterclockwise pressed on the same frame | They cancel out | `tetraBoard.ts`, `step` |
| Pieces dealt to players of the same game | The same sequence for everyone. Garbage positions differ per seat. | `core/random.ts`, `seedsForSeat` |
| Under 6 units waiting for a Tetra board | They wait for a full row, as #3 settles. They join the next attack and use its hole. | `core/garbage.ts`, `takeGarbage` |
| Garbage that pushes blocks past the hidden rows | The player tops out at once | `tetraBoard.ts`, `landGarbage` |

### Interface

| Question | Choice | Where |
| --- | --- | --- |
| Playing alone, which GDD 7's screen map doesn't show | "Play alone" in the title's menu, with a card per game and an item for each of its presets. Until issue 98, each was an item of the title itself. | `ui/screens/playAloneScreen.ts` |
| Keys in menus | Arrows move, Enter or Space selects, Escape goes back | `input/keyboard.ts` |
| Escape during play | Pauses, like P | `ui/screens/playScreen.ts` |
| Resuming from pause | Immediately. GDD 5.4 gives countdowns only after a disconnect. | `ui/screens/playScreen.ts` |
| Results after playing alone | Time, lines and pieces, shown 0.9 seconds after the top-out. Input is ignored for the first 0.4 seconds, so mashed keys don't pick an item. | `ui/screens/soloResultsScreen.ts` |
| Keyboard layouts | Bindings name physical key positions, so the letters in GDD 6.1 are where they sit on a US keyboard | `input/bindings.ts` |

### Technology

| Question | Choice |
| --- | --- |
| Build tooling | esbuild alone, run by one script. App tests use `playwright-core`'s Electron driver through Vitest. |
| Electron download | On the first `pnpm build`, not on install, so CI doesn't fetch it |
| After a stall of more than 6 frames | Play continues from now instead of racing to catch up |
| Pause, fullscreen and settings storage | Ticket 5 lists these, but GDD 6.1 and 7 are in ticket 4's scope too, so ticket 4 built a minimal version. Ticket 5 added Options. |

## Ticket 5: Modern Tetra and full controls

### Game

| Question | Choice | Where |
| --- | --- | --- |
| 180° kicks, which SRS doesn't define | The table most current games use. Its values come from a third-party source. | `tetra/tetraKicks.ts` |
| Rotating or kicking above the hidden rows | Not possible. The board ends at row 22. | `tetraBoard.ts`, `fits` |
| What the 30 grounded frames count | Frames on the ground after the one it landed on. A successful move or turn restarts them. A new lowest row gives all 15 resets back. After the 15th, moves still work but restart nothing. | `tetraBoard.ts`, `lockDelayOver` |
| Turns that kick a grounded piece upward | They use up the lock time too, so a piece can't be kept up forever | `lockDelayOver` |
| Soft drop on a grounded Modern piece | Doesn't lock it sooner | `tetraBoard.ts`, `step` |
| Order within a frame | Hold, rotate, move sideways, then hard drop or fall | `step` |
| Hold | Once per piece. The piece comes back in its spawn orientation. If the new piece has no room, the player tops out. | `tetraBoard.ts`, `hold` |
| Full T-spin or mini | Three corners, as #3 settles. It is full if both corners beside the point are filled, or a quarter turn used its fifth kick. The space above the board counts as empty. | `tetraBoard.ts`, `spinOf` |
| A T that fails the three-corner rule but can't move | Not a spin | `spinOf` |
| **Two readings: do minis and other spins get the back-to-back bonus?** GDD 2.1 gives it to "consecutive quads or spins", then says minis and other spins "keep the streak going". | They count as spins: they lengthen the streak and get its bonus. The other reading is that they only keep it alive. | `tetra/tetraAttack.ts` |
| Back-to-back size | The 2nd in a row adds 6 units, the 3rd 7, the 4th 8. "One more unit" is a garbage unit, not a row. | `tetraAttack.ts` |
| Perfect clear | The hidden rows must be empty too. The 6 rows add to everything else, and it doesn't affect back-to-back by itself. | `tetraAttack.ts` |

### Controls and interface

| Question | Choice | Where |
| --- | --- | --- |
| "Up" for hard drop in GDD 6.2 | D-pad up and stick up, since both move. Only the stick's stronger axis counts, so steering sideways doesn't drop the piece. | `input/bindings.ts`, `input/controllers.ts` |
| Controller in menus | A selects and B goes back. The pause button also resumes. | `controllers.ts` |
| What Options holds | Fullscreen, player profiles since ticket 9, a music volume since #49, and a song list since #87. A sound volume was removed again, because the GDD has none. Sounds play at what was its default, and older settings files still load. | `ui/screens/optionsScreen.ts` |
| Streak numbers | Clears in a row, this one included. Combo shows from 2, back-to-back from 1, because the first quad already strengthens the next. | `tetraBoard.ts`, `view` |
| Clear notices | Every clear, for 80 frames. Four lines are a "Quad". | `ui/notices.ts` |
| A button let go and pressed again within one frame | The board sees it up for one frame and then down, so no tap is lost | `sim/simWorker.ts` |

## Ticket 6: Benchmark and step 1 playtest

| Question | Choice | Where |
| --- | --- | --- |
| When 99 boards count as "under 4 ms per frame" | 99% of frames must be under it, not only the average. Only the simulation counts, not building views for the screen. | `tools/benchmark/results.ts` |
| When the screen counts as 60 fps | At least 59.5 on average, and at most 1% of pictures over 25 ms after the last | `results.ts` |
| Which GPU | The one the app gets by default, the integrated one on the reference machine | `tools/benchmark/screen.ts` |
| What 99 boards look like | One large board and 98 in a grid. Since #29 this is the game's own layout. | `render/boardLayout.ts` |
| Pressure on boards without an opponent | Some playtest cases send garbage from nobody | `tools/playtest/plans.ts` |
| Rounds over 30 simulated minutes | Listed with their inputs, but they don't fail the command, because #3 makes them a finding | `tools/playtest/report.ts` |

## Ticket 7: Blob

| Question | Choice | Where |
| --- | --- | --- |
| Pair colors | Each blob is random on its own, evenly over the preset's colors | `blob/blobBoard.ts`, `spawn` |
| Where pairs appear | Upright in column 3, the pivot in the top visible row and the other blob in the hidden row | `spawn` |
| Kicks | A blocked turn moves the pair one cell away from what blocks it: a wall, a blob, the floor or the top of the hidden row | `turnTo` |
| How long a quick turn waits for its second press | Until the pair turns or locks. The second press may be either direction. | `tryTurn` |
| Lock delay | Counted as in Tetra. The pair is on the ground when either half is. | `core/falling.ts` |
| Halves that fall after the lock | They land at once. The 18 settling frames follow, or the clear delay of 42 if something pops (#105). | `lock` |
| Settling when nothing pops | Also 18 frames before the next pair. After the last pop, the next pair comes 24 frames later. | `settleStep` |
| Holding a direction while the board settles | Keeps its repeat going, so the next pair moves at once. Other buttons do nothing. | `step` |
| Hidden row and garbage | Garbage there isn't beside a pop either | `blobCells.ts` |
| All clear | The hidden row and garbage must be gone too. A second all clear before the bonus is used doesn't add to it. The bonus is 30 units at full strength, sent with the first pop even if its points are worth none. | `popLink` |
| Garbage columns | Everything landing together fills whole rows first. What's left goes to different random columns. | `landGarbage` |
| After garbage lands | 18 settling frames, then the top-out check and the next pair. Garbage has no color, so it makes no pop. | `settleStep` |
| Points for soft or hard drops | None. GDD 2.2 lists none. | `blobScore.ts` |
| Showing chains | Blobs about to pop are ringed. Each link gets a notice, and the chain counts beside the board from 2. | `ui/notices.ts`, `render/boardRenderer.ts` |
| Results after playing Blob alone | Time, score, longest chain and pairs | `ui/screens/soloResultsScreen.ts` |
| Testing the 512 and 999 limits and 3 to 5 colors | On the score function itself, because a real board can't reach the limits | `tests/core/blobChains.test.ts` |
| Blob's playtest | Started as plan `step-2`, Blob alone. Ticket 10 added the matchups. | `tools/playtest/plans.ts` |

## Ticket 8: Local two-player Versus

### Match

| Question | Choice | Where |
| --- | --- | --- |
| A draw that takes both players to the winning number | They share the match win. GDD 5.3 gives each tied player the round win and has tiebreaks only for Placement. | `core/room/series.ts` |
| How many wins can be chosen | 1 to 9 | `core/room/series.ts`, `SCORING_NUMBERS` |
| Defaults the GDD doesn't give | Per-player selection, and Tetra Modern for both | `lobby.ts`, `DEFAULT_LOBBY_SETUP` |
| What counts as changing the setup | Anything in `LobbySetup`: the match type, selection, games, seats, scoring, who may pause, what a lost connection does, and the tuning. A player's own change counts too. Controls don't. Only guests lose readiness, as GDD 5.1 says, so the host stays ready. | `lobby.ts`, `changeSetup` |
| The guest's choice while selection is shared | Kept, and back when selection is per player again | `lobby.ts`, `boardOf` |
| Between rounds | With two players and First-to, the score shows for 2.2 seconds, and then the next round starts by itself. It can't be paused there. Standings show for 4 seconds (#31). | `ui/screens/roundResultScreen.ts` |
| Rematch | Starts at once with the same setup, without readying up again. Going back to match setup clears everyone's readiness. Online, the match setup opens instead while somebody waits for a seat ([Issue 36](#issue-36-spectators-and-joining-during-a-match)) or if only one player is left ([Issue 35](#issue-35-going-on-without-a-missing-player)). | `room/localRoom.ts` |

### Controls and interface

| Question | Choice | Where |
| --- | --- | --- |
| Who moves through the lobby | Any device can change and ready every seat of this computer | `ui/screens/lobbyScreen.ts` |
| Title screen | "Host" comes first, as in GDD 7. Playing alone stays below it. | `ui/screens/titleScreen.ts` |
| Game and preset | One lobby item goes through every built pair | `lobbyScreen.ts` |

## Ticket 9: Player profiles

These replace ticket 8's temporary input choices.

| Question | Choice | Where |
| --- | --- | --- |
| How two people at one keyboard get going | There are two profiles at first. "Standard" has the GDD's defaults. "Shared keyboard" is an ordinary profile already rebound, and player 2 starts with it. It can be changed, renamed or deleted, and restoring its defaults gives the GDD's. | `shared/profiles.ts`, `DEFAULT_PROFILES` |
| Keys of "Shared keyboard" | J L move, K down, I U O turn, `;` drops, H holds, M raises, U or O swaps, Backspace pauses. No game's defaults in GDD 6.1 use them, but GDD 6.3 gives I J K L to targeting. See [Issue 30](#issue-30-targeting) for its targeting keys. | `profiles.ts`, `SECOND_KEYBOARD` |
| Device and profile | Chosen separately per player. Two players may choose the same device, and the lobby then warns if they share inputs. | `shared/localPlayers.ts` |
| Playing alone | Uses player 1's profile, on every device at once | `app.ts`, `soloControls` |
| What counts as an overlap | The same input on the same device for any two local players, in the games they have chosen now, pausing included | `input/seatControls.ts`, `sharedInputs` |
| Escape when only the host may pause | It pauses only if the host is the only one at the keyboard. Otherwise the host uses their own pause input. | `seatControls.ts`, `escapeMayPause` |
| One input for two actions of the same game | Allowed, and shown beside the input. GDD 6.1 itself does this in Fusion. | `ui/screens/bindingsScreen.ts` |
| Actions without any input | Allowed, except pausing, which keeps at least one | `profiles.ts`, `canRemoveInput` |
| Inputs that can't be bound | Escape and F11, which the app uses, and Ctrl, Alt and Meta, because the app leaves key combinations to the system | `profiles.ts`, `input/keyboard.ts` |
| Canceling while the game waits for a new input | Escape, or 5 seconds without a press, since any controller button may be the one wanted | `bindingsScreen.ts` |
| Names | 1 to 16 characters. A name already taken gets a number. | `profiles.ts`, `freeName` |
| Deleting | Asks first. Players using the profile get the first one, and the last profile can't be deleted. | `profilesScreen.ts` |
| Key names on screen | As on a US keyboard, because bindings are key positions | `ui/names.ts` |
| Rebinding during a pause | Counts as soon as play goes on | `ui/screens/playScreen.ts` |

## Ticket 10: Garbage between players

### Rules

| Question | Choice | Where |
| --- | --- | --- |
| When an attack reaches the other player | On the next frame, still on the way. It can be cancelled from then on, and can land 20 frames after the clear. | `core/referee.ts` |
| Which waiting garbage is cancelled first | The oldest attack, whether on the way or about to land | `core/seat.ts`, `resolveAttack` |
| **What opener protection leaves of a smaller attack** | Nothing is sent, even if cancelling double needed only part of it. Otherwise a smaller attack could send more than one as large as the waiting garbage. | `core/seat.ts`, `resolveAttack` |
| When the first 14 placements end | The 14th piece and the chain it starts are still protected. Each link counts as its own attack. | `seat.ts`, `resolveAttack` |
| Growing garbage strength | It multiplies the other scaling, so since #70 it counts for cancelling too. It rises once per whole second: 1.008 at 3:01. | `core/longRounds.ts` |
| Growing speed | The first 10% comes at 3:30, which reaches 4× at 18:00 as the GDD says. Soft drop speeds up too, up to one row per frame. Lock and settling times stay. | `longRounds.ts` |
| Playing alone after 3 minutes | Speeds up as well, since GDD 3.4 makes no exception | `longRounds.ts` |
| Fractions | One remainder per sender, whoever they attack, kept in integers. #28 splits it when the opponents' boards differ. | `seat.ts` |
| Garbage sent on the frame its sender tops out | Counts, because GDD 5.2 keeps sent garbage in play | `referee.ts` |

### Match tuning and display

| Question | Choice | Where |
| --- | --- | --- |
| Values the host can pick | Multiplier 0.25–3 in steps of 0.25. Percentages 5–200 in steps of 5, plus the default. Most at once: 1–20 rows, or 6–120 in steps of 6 for Blob. Travel 0–120 frames in steps of 5. Opener protection 0–40 placements, where 0 is off. | `core/tuning.ts`, `TUNING_CHOICES` |
| Where everyone sees them | The lobby always shows the ones that count for the chosen games. All of them are under "Match tuning", for the games that are built. | `ui/tuning.ts`, `ui/screens/tuningScreen.ts` |
| Colors of waiting garbage | Blue while on the way, red when about to land. The soonest is at the bottom. | `assets/drawnAssets.ts` |
| Holes of waiting Tetra rows | Shown where they will be, as part of the shape | `tetra/tetraBoard.ts`, `garbageShape` |
| Units that don't make a row yet | A number beside the word "GARBAGE", such as +4 | `render/boardRenderer.ts` |

## Ticket 11: Step 2 playtest

| Question | Choice | Where |
| --- | --- | --- |
| Whether Blob's short rounds are a bug | No. Cancelling, scaling, carry-over and landing matched a separate model of GDD 3.3 in about 1,000 rounds, so no number was changed. See the [step 2 report](reports/step-2/README.md). | `core/referee.ts`, `core/seat.ts` |
| Whether to make the scripted Blob player more cautious | No. It survives steady garbage longer but attacks less, and most Modern Blob rounds still end within a minute. | `tools/playtest/scriptedBlob.ts` |
| Garbage that lands while the attacker's chain is still going | Allowed, because GDD 3.3 lets it land 20 frames after each clear. The original game holds it until the chain ends. | `core/referee.ts` |

## Ticket 12: CPU players

Levels are numbered 1 to 5 here and in every section before [issue 90](#issue-90-cpu-levels-0-to-6-and-playstyles). Since then, 1 and 2 are the same numbers, and 3, 4 and 5 are 4, 5 and 6.

| Question | Choice | Where |
| --- | --- | --- |
| What each level does | Thinks for 48, 34, 24, 15 or 8 frames, presses every 12, 9, 6, 4 or 2 frames, looks at 1, 1, 2, 2 or 3 pieces, and makes mistakes in 30, 16, 8, 3 or 0% of decisions. These are starting values, tested only against each other. | `core/cpu/levels.ts` |
| Uneven thinking time | Up to a quarter shorter or longer, at random per decision. Otherwise two level 5 CPUs with the same pieces mirror each other and no round ends. | `cpu/cpuPlayer.ts`, `unevenly` |
| Look-ahead on Classic Tetra | At most 2 pieces, because only one next piece is shown. Since #63, levels 4 and 5 also weigh every piece that could follow. | `core/cpu/beamSearch.ts` |
| What a mistake is | One of the next five options after the best, never a random placement | `core/cpu/cpuPlayer.ts` |
| Hold | Only from level 3, because deciding to hold means looking at another piece | `cpu/tetraPlanner.ts` |
| Building chains in Blob | Only from level 3. Levels 1 and 2 gather colors and pop them. Issue 66 has what levels 4 and 5 add. | `cpu/blobPlanner.ts` |
| Whether a CPU looks at the opponent's board | No, only at its own, waiting garbage included | `cpuPlayer.ts` |
| Spins and sliding under overhangs in Tetra | CPUs don't do them on purpose. Since #64, levels 4 and 5 do on Modern. | `tetraPlanner.ts` |
| Readiness of CPU seats | Always ready. A person who takes the seat back isn't. | `core/room/lobby.ts`, `newSeat` |
| "Only the host pauses" when the host has no seat | Anyone here may pause, or nobody could | `lobby.ts`, `mayPause` |
| Pausing while only CPUs play | Escape or any local player's pause input | `room/localRoom.ts` |
| Names | "CPU 2 (level 3)", numbered by seat | `lobby.ts` |
| What "clearly stronger" means in the playtest | The 95% interval of the higher level's win rate lies above 50%. Draws are left out. | `tools/playtest/report.ts` |

## Ticket 13: Online play

### Rounds

| Question | Choice | Where |
| --- | --- | --- |
| **Who stamps garbage for a receiver who has already played on** | The host decides the order and the earliest frame. The receiver's computer lets it in at its next unplayed frame and reports that frame with its inputs. The host can't know the exact frame without making the receiver wait. | `net/onlineRound.ts`, `play` |
| Attacks and top-outs on the same frame | Compared by round frame, not by when they arrive. A top-out one frame later wins, even if the host hears of it first. | `onlineRound.ts`, `judge` |
| Boards that played past the deciding frame | They stop where they are and aren't rewound. The result still counts from the deciding frame. | `onlineRound.ts`, `finish` |
| Where a pause stops the boards | Each at the frame it has reached, usually a few frames apart. Nobody's board jumps, and both computers know both frames. | `hostRoom.ts`, `setPaused` |
| A computer that falls behind the other | Catches up alone. Nobody waits for it. [Issue 33](#issue-33-online-with-several-guests) has the numbers. | `onlineRound.ts`, `isExtraDue` |
| Nothing heard from the other computer's play | Play waits after 5 seconds. A connection that is silent altogether pauses the round after 2, see [Issue 34](#issue-34-disconnects-and-coming-back) | `onlineRound.ts`, `MAX_LEAD` |

### Rooms

| Question | Choice | Where |
| --- | --- | --- |
| How a room is opened to others | "Host" opens the lobby. "Guests" in it starts listening and shows the address and code, since [Issue 33](#issue-33-online-with-several-guests). Players who only play here never open a port. | `ui/screens/lobbyScreen.ts` |
| Whether the room is online again next time | No. The setup is remembered, but the host opens the room anew. | `room/localRoom.ts` |
| Port | 47600, or any free one if it is taken. The address shows a port only when it isn't 47600. | `net/address.ts` |
| Address shown | Every IPv4 address of the computer, since only the players know which network or VPN they share | `net/node/sockets.ts` |
| Room code | 4 letters without I and O, new for each room. Capitals don't matter when typing it. | `room/onlineRoom.ts` |
| Names | By place in the list, as offline, with "(you)" for the own seats. Profile names aren't sent. | `core/room/lobby.ts` |
| Device and profile online | Each local player's own, as offline | `app.localPlayer` |
| Readiness that crosses a change of setup | Doesn't count. The guest says which setup they agree to. | `net/protocol.ts`, `ready` |
| Removing a guest | "Remove" in the lobby, since [Issue 33](#issue-33-online-with-several-guests) | `net/lobbyActions.ts` |
| Rematch online | The host decides, as offline. The guest can leave instead. | `ui/screens/matchResultsScreen.ts` |
| Resuming | Anyone who may pause may also resume. It closes any Options screen that is open on the other computer. | `ui/screens/playScreen.ts`, `onPaused` |
| "Only the host pauses" when the host has no seat | Online the host can still pause, so the guests can't | `net/room.ts`, `mayPauseOnline` |
| A malformed or impossible message | Ends that connection, and the room goes on | `net/hostRoom.ts`, `receive` |
| WebSocket library | `ws`, since Node has no WebSocket server of its own | `net/node/sockets.ts` |

## Ticket 14: Online play on poor connections

| Question | Choice | Where |
| --- | --- | --- |
| **Which copy counts when a board differs** | The host's, played again from its record of inputs and garbage. So damage on either computer is repaired, and a guest can't send a made-up board. | `net/onlineRound.ts`, `fellOut` |
| Attacks that a damaged copy has already sent | They stay. Only frames the host hasn't judged yet are judged by the repaired board. | `onlineRound.ts`, `playAgain` |
| What a player sees of a repair | Only the corrected board. What they played since then is played again on it, so no time is lost. | `onlineRound.ts`, `adopt` |
| A guest that keeps back garbage | Refused as soon as its own messages show that the garbage had arrived. It can deny that for 5 seconds at most, because play waits then. | `onlineRound.ts`, `receiveFromGuest` |
| When a silent connection counts as lost | After 2 seconds, since [Issue 34](#issue-34-disconnects-and-coming-back) | `net/link.ts`, `SILENCE_MS` |
| Words for leaving and losing the connection | Different ones. Closing the game's window counts as leaving, since [Issue 34](#issue-34-disconnects-and-coming-back). | `app/room/onlineRoom.ts`, `app/app.ts` |
| Someone who connects and says nothing | Cut off after 5 seconds. At most 16 such callers are connected at once. | `sockets.ts`, `ServerLimits` |
| Guessing the room code | One try per half second and address. All 331,776 codes would take about two days. | `sockets.ts`, `ServerLimits` |
| Links in the playtest, one way | Good is 17–33 ms, average 50–100 ms and poor 150–350 ms. On the poor one, 1% of messages take half a second longer. | `tools/playtest/plans.ts`, `LINKS` |

## Ticket 15: Capsule

| Question | Choice | Where |
| --- | --- | --- |
| **"Basic" rotation in Classic** | Turns both ways without kicks, except that a capsule lying down against something on its right moves one cell left, as in the original. Otherwise it could never lie down at the right wall. | `core/capsule/capsuleBoard.ts`, `tryTurn` |
| Kicks in Modern | Standing up tries right, down, then both. Lying down tries left, up, then both. A 180° turn swaps the colors in place. | `capsuleBoard.ts` |
| Where capsules appear | Columns 4 and 5 of the top visible row. A capsule standing there can still be raised without passing the top. | `capsuleRules.ts` |
| Soft drop, which GDD 2.3 leaves out | 2 frames per row, as in Blob | `capsuleRules.ts` |
| Lock resets in Modern, also left out | None. Moving buys no time, and only falling further starts the 30 frames again. | `capsuleRules.ts` |
| Lines in the hidden rows | They don't clear, as in Blob | `capsuleCells.ts` |
| What counts as a line | Each straight run of 4 or more is one, however long. Crossing runs are two. | `capsuleCells.ts`, `findLines` |
| One line with a virus | Sends the virus bonus alone | `capsuleRules.ts`, `capsuleAttack` |
| Starting viruses | 4 of each color, never with the same color two cells apart, which is the original's rule. Players of the same game get the same ones. | `capsule/viruses.ts` |
| **Halves above the gaps of a raised row** | They move up with everything else and stay up until the next capsule locks. Then they fall, and lines they make count for that move. | `capsuleBoard.ts`, `raise` |
| Raising while the board settles | Happens when the next capsule appears | `capsuleBoard.ts`, `raiseAsked` |
| Holding the raise button | Raises once a second | `capsuleBoard.ts`, `step` |
| "Pushing anything past the top" | Includes the falling capsule | `capsuleBoard.ts`, `raise` |
| Stall protection's "one row at a time" | One row brings viruses, so the 10 seconds start over once those are gone | `capsuleBoard.ts`, `hasStalled` |
| Columns of landing halves | As in the original: 4 or 3 are two columns apart, 2 are four apart. A single one lands anywhere. | `capsuleBoard.ts`, `garbageColumns` |
| Colors of garbage | Random, also from another Capsule player. The original sends the colors of the cleared lines. | `capsuleBoard.ts`, `garbageColor` |
| Lines made by landing garbage | They clear and attack like any others. Since #59 they count as a move of their own, see below. | `capsuleBoard.ts`, `settleStep` |
| When a CPU raises | With few viruses, a low stack and no waiting garbage. Fewer than 2, 4 or 3 viruses for levels that look at 1, 2 or 3 capsules. | `core/cpu/capsulePlanner.ts` |

## Ticket 16: Panel

The timings come from an open-source clone of the original that was tuned against it, not from the original's maker. Issue 60 made clears shorter than that. Both presets use the same ones.

### Rules

| Question | Choice | Where |
| --- | --- | --- |
| Timings the GDD doesn't give | Swap 4 frames, hover 9, then one row per frame. How long a clear takes is in GDD 2.4 since issue 60. | `panel/panelRules.ts` |
| **When the 60-frame pause of the rise runs** | After the clear, not during it. A clear of four already takes 46 frames, so most of a pause that ran at the same time would do nothing. The stack also holds still while a chain is going. | `panel/panelBoard.ts`, `rise` |
| Which row is the hidden one | The one above the top, where garbage comes in, as in the other games. The rising row is extra. | `panelRules.ts` |
| What counts as touching the top | A panel or landed garbage in the top visible row or above it. The rise stops then. | `panelBoard.ts`, `reachesTop` |
| **What counts as an idle frame there** | One in which nothing clears, hovers or falls and no pause is left. A clear holds the count, and an empty top row resets it. | `watchTop` |
| **Garbage reaching past the top** | Counts as touching the top. It doesn't lose at once, though the glossary calls overflowing garbage a top-out, because GDD 2.4 gives Panel its own rule. | `watchTop` |
| Raising by hand | One row in 16 frames, only while held since issue 85. It ends the pause and never pushes anything past the top. | `rise` |
| Swaps that aren't possible | With garbage, clearing or hovering panels, under a hovering panel, and between two empty cells. The last don't count for opener protection. | `canSwap`, `swap` |
| What continues a chain | Panels that fall because of a clear, and panels made from garbage, until they have landed without clearing | `finishClears`, `clearMatches` |
| When attacks are sent | A combo's at once, a chain's when the chain is over. A clear can count for both. | `clearMatches`, `endChain` |
| **Garbage blocks touching a block that turns** | They turn a row too, as in the original. GDD 2.4 only speaks of the block a clear touches. | `blocksBeside` |
| Colors of panels made from garbage | Random, never three alike side by side, from a stream of their own | `turnRow` |
| How garbage comes in | As one tower: per attack a full-width block, and the rest on top of it at a random place | `bringInGarbage` |
| **When the next garbage may land** | 60 frames after the last has landed. Panel has no placements to wait for, and without a gap the limit of 4 rows would mean nothing. | `panelRules.ts`, `GARBAGE_GAP_FRAMES` |
| While the stack touches the top | Garbage still comes in, on top of everything there, because GDD 3.3 only makes it wait for clears | `bringInGarbage` |
| First panels and rising rows | Random, without a ready-made match. The row coming in shows only as far as it has risen. | `dealRow` |

### Opener protection

- **`PANEL_OPENER_SWAPS` was 18, and is 23 since issue 61** (`core/tuning.ts`). #3's method: how many swaps level 3 CPUs make in the median time other games take for 14 placements, and at least 15.
- Measured on 2026-12-23 with Tetra, Blob and Capsule: `pnpm opener-swaps`, 40 rounds for each of 12 pairings with Panel, seeds 1–40. The 14 placements took these median frames: Tetra 1086 in Classic and 683 in Modern, Blob 1437 and 834, Capsule 1232 and 954. The median of all is 1018 frames, in which Panel CPUs swapped 18 times (9–26). Without Capsule it was 989 frames and also 18 swaps, so ticket 17 changed nothing.
- The host's setting stays one number. It scales the swaps too: 28 placements are 46 swaps, and 0 turns both off.

### CPU players and interface

| Question | Choice | Where |
| --- | --- | --- |
| What levels change in Panel besides speed and mistakes | Swaps planned at once: 1, 2, 5, 6 or 6. Level 1 doesn't aim at garbage. From level 3 on, CPUs plan for combos and chains and raise a low stack. Levels 4 and 5 also swap under falling panels to lengthen a chain. | `cpu/levels.ts`, `cpu/panelPlanner.ts` |
| Whether each level beats the one below | Yes, in 65.5 to 85% of 200 rounds per step and preset, seeds 1–200, every 95% range above half: `pnpm playtest panel` | `tools/playtest/plans.ts` |
| Title screen with four games | One row per game, Classic left and Modern right. Up and down stay in a column. | `ui/screens/titleScreen.ts`, `ui/menu.ts` |
| Clear notices | Combos from 4 and chains from 2. Plain threes are too common. | `ui/notices.ts` |
| Results after playing alone | Time, panels, longest chain and swaps | `ui/screens/soloResultsScreen.ts` |
| Either Shift raises | GDD 6.1 says only "Shift" | `input/bindings.ts` |
| A combo of two blocks | Counts as two pieces of garbage sent, so that both computers online count alike | `core/referee.ts` |

## Ticket 17: Step 5 playtest

| Question | Choice | Where |
| --- | --- | --- |
| How the 16 matchups are counted | Every game and preset in the first seat against every one in the second, so 64 pairings. Garbage goes both ways in each. | `tools/playtest/plans.ts`, `step-5` |
| Rounds per case | 2 per pairing and level, so 4 for each pair of different boards. Levels: 200 per step for Blob and Panel, where neighbors are closest, and 80 for Tetra and Capsule. Fixed before the run. | `plans.ts` |
| Fewer seeds in `pnpm test` | Random play went from 25 seeds per setup to 10, and online CPU pairings from 2 seeds to 1, because the suite took 105 s. Every pairing is still tested. The `step-5` plan plays 25 random and 2 online rounds of all 64 pairings with the same checks. | `tests/support/determinism.ts`, `onlinePairs.ts` |
| Time limit per headless test | 60 s instead of 20, because long online rounds took up to 16 s on a busy computer | `vitest.config.ts` |
| Long test files | Split by game, so that they run side by side. A test fails if a new game lacks its files. | `tests/core/cpu.test.ts` |

## Ticket 18: Fusion with Tetra and Blob

The values in #3's table (gravity, lock delay, repeat, next pieces, removing garbage) are used as given.

### Rules

| Question | Choice | Where |
| --- | --- | --- |
| Where pieces appear | In 2 hidden rows above the 16. Blocks left there stay, as in Tetra. They take no part in color matches. | `fusion/fusionRules.ts` |
| The middle of the top row | Columns 4 and 5 of row 16, checked once everything has settled. A new or held piece without room is a top-out too. | `FUSION_LOSS_COLUMNS` |
| Equal shares of a bag | 7 pieces per game: one of each Tetra shape, and 7 blob pairs with random colors | `fusion/fusionPieces.ts` |
| Turning | Tetra pieces kick as in Modern. Blob pairs turn and quick-turn as in Blob. No half turns, since GDD 6 gives Fusion none. | `fusionPieces.ts` |
| When a Tetra piece sinks | After it locks on whatever it touches first. The ghost shows that place, not where it ends up. | `fusionBoard.ts` |
| Sinking speed | 2 frames per row, or at once after a hard drop | `FUSION_RULES.sinkFrames` |
| How crushed pieces come back | Each in its own column and in the same order, before anything is checked for clears. They land at once, as Blob's garbage does. What has no room is lost. | `rain` |
| When the next piece comes | After sinking, rain and clears are over. The original lets the player go on meanwhile. | `settleStep` |
| Pauses | Blob's 18 frames before the first check and 24 between links | `blob/blobRules.ts` |
| The chain's half second | 30 frames, counted on every frame once the last clear has settled, also while later pieces settle. A piece that locks in time can still extend the chain when it has settled. | `FUSION_RULES.chainFrames` |
| Several games in one link | One link. Each game's own attack counts, and the 6 units per earlier link are added once. Blob uses its power table instead. | `fusion/fusionAttack.ts` |
| Tetra's combo, back-to-back, spins and perfect clear, and Blob's all clear | Left out. They belong to a rule preset, and the shared chain already rewards clears in a row. | `fusionAttack.ts` |
| Garbage that finds a column full | It is lost. Only the middle of the top row decides a loss. | `landGarbage` |
| Fusion against single games | Can't happen: the match type holds for everyone, so only Fusion → Fusion has a percentage | `core/tuning.ts` |

### Setup and interface

| Question | Choice | Where |
| --- | --- | --- |
| Where Fusion is chosen | "Match type" at the top of the match setup. Each match type remembers its own games. Fusion isn't on the title screen's list for playing alone. | `lobbyScreen.ts`, `room/lobby.ts` |
| CPUs | Offered since ticket 20. A CPU keeps its seat and level when the match type changes. | `room/lobby.ts` |
| Bindings for later features | All of GDD 6's Fusion actions can be rebound now. Changing a shifter does something since ticket 43. | `input/bindings.ts` |
| Second keyboard profile | Y freezes the piece and N changes the shifter. Profiles saved by an older version use the defaults for Fusion. | `shared/profiles.ts` |
| Match tuning in Fusion | Shows only Fusion's percentage and limit | `tuningScreen.ts` |

## Ticket 19: Capsule and Panel in Fusion

### Open questions for the owner

GDD 11 leaves these three open until all games are built. The values below come from #3 and exist only so that the prototype runs.

| Question in GDD 11 | Provisional value | Where |
| --- | --- | --- |
| How many viruses does a Fusion board start with? | 4, one of each color, in the bottom 6 rows | `FUSION_RULES.startingViruses` |
| What does raising do when Capsule isn't chosen? | Nothing | `fusionBoard.ts`, `step` |
| What else removes grey garbage when Tetra isn't chosen? | Nothing else: only a clear beside it | `fusionCells.ts`, `cellsRemoved` |

### Rules

| Question | Choice | Where |
| --- | --- | --- |
| Does a virus count as Capsule's piece? | Yes. Three pieces of any game and a virus in a line clear by Capsule's rule. | `CLEAR_RULES` |
| Panel's piece | It always stays a row. Turning clockwise moves the right end to the left. The panels fall apart when they land. | `fusionPieces.ts` |
| Turning a capsule | As in Modern Capsule. The half turn came with #83. | `fusionPieces.ts` |
| A crushed capsule | Its halves come back as single ones, and a half that wasn't crushed is single too | `sinkRow` |
| A virus above a line that clears | It stays, since viruses never fall, and holds up what is on it | `removeMatches` |
| Raising | As in Capsule: 3–4 viruses, no ready-made match, 1 second between raises, and pushing the stack past the top loses. A press during the wait or while the piece is frozen is remembered. | `raise` |
| Raising while the piece is in the top hidden row | The piece stays and only the stack moves up. Losing for it would punish a raise right after a piece appears. | `raise` |
| Capsule's stall protection | Left out: GDD 4.3 says the stack never rises by itself | |
| Capsule's attack | Per link, not per move, because the shared chain rewards later links. Virus and emptied-bottle units need a Capsule match; other games' matches remove viruses for no extra units. | `ATTACKS` |
| Panel's attack | Its combo table, counting every cell of the link's Panel matches. Its chain blocks are left out, since the 6 units per earlier link are worth the same. | `ATTACKS` |
| What can be swapped | Blobs, capsule halves and panels, also with an empty cell. Not garbage, viruses, Tetra blocks, the frozen piece, or what is about to clear. | `swapCells` |
| Swapping a capsule half | It leaves its partner. With both halves under the cursor, they trade colors and stay linked. | `swapCells` |
| The meter | 180 frames, full at the start. It runs down while Swap is held, and every link gives back 45 frames. | `FUSION_RULES` |
| Time while the piece is frozen | Gravity and lock delay stop. The chain's half second goes on, so freezing doesn't keep a chain alive. | `step` |
| Swap still held with an empty meter | The piece falls and can be moved, but turning and hard drop do nothing, so that a button meant for the cursor doesn't drop it | `step` |
| A swap that makes a match | Clears after the usual pauses while the piece stays frozen. The player can go on swapping. No garbage lands, as nothing was placed. | `Settling.afterSwap` |
| Moving the cursor up | ↑, and D-pad up or the stick. GDD 6 gives Fusion no key for it. On the D-pad it shares hard drop's button, which only works when the piece isn't frozen. | `input/bindings.ts` |
| Opener protection | Counts only locked pieces in Fusion, not swaps | `core/seat.ts` |
| The meter's place | Under the hold. It turns red in the last quarter. | `boardRenderer.ts` |

## Ticket 20: Fusion CPUs

GDD 5.6 allows CPUs to be weaker at Fusion at first.

| Question | Choice | Where |
| --- | --- | --- |
| Is knowing the combination visible information? | Yes. The lobby shows everyone's games, so the planner is told them. Everything else comes from the board's view. | `fusionPlanner(games)` |
| Levels | The same speeds, look-ahead and mistakes as in the other games. Hold and swapping start at level 2. | `levels.ts`, `fusionPlanner.ts` |
| Swapping | One swap at a time, only if it clears something at once, at least 30% of the meter is left, and it beats placing the piece (below) | `clearingSwaps`, `search` |
| Raising | From level 3, once no virus is left and the stack is at most 5 rows high | `wantsRaise` |
| Building chains on purpose | Not directly. The CPU takes the best clear it can see, and longer chains come from looking ahead. Since ticket 43 it also keeps its colored tiles while the stack is low. | `CHAIN_TILES` |

### Swap or place? (ticket 23)

Until this ticket, the CPU took any swap that cleared something. That cost level 2 its lead over level 1 in Blob + Panel, because small swaps used up much better placements. Ticket 23 has the evidence.

| Question | Choice | Where |
| --- | --- | --- |
| When does a swap beat placing the piece? | When the best placement after the swap, with what the swap clears added, scores higher than the best one without it. Both are ordinary placement scores and include hold where the level uses it. On a tie it places, since a swap takes time. | `search` |
| Which swap is compared? | Only the one that clears the most, counted as for placements: on a high stack, clears count triple. Comparing all of them won no more in tuning (65% against 64%) and costs more. | `search` |
| Every placement loses | It swaps if any swap clears, which at least puts the loss off | `search` |
| How far ahead does the comparison look? | One piece, at every level, so it takes no extra frame. The placements it has scored are used again for the search. | `search` |
| Keeping the thinking time | Tiles are looked up in a list instead of a map, which more than pays for the comparison. The rules are the same. | `fusionCells.ts` |
| Rounds in the step 6 playtest | 200 for level 2 vs 1 in Blob + Panel and in Blob + Capsule + Panel, 400 for level 3 vs 2 in Tetra + Capsule, which tuning put at 62%, and 40 for every other step | `CLOSE_FUSION_STEPS` |
| Seeds of the level steps | From 60001. They were chosen, with the rounds, before any of them was played. | `plans.ts` |

Seeds that are used up, so a later change needs others for its final check: 10001–10100 (finding the cause), 200001–200100 (choosing between variants), 210001–210050 (all level steps, to set the rounds), 90001–90006 (measuring thinking time) and, from the final check, 60001–60400.

## Issue 24: Versus balance

Targets, evidence and results are in the [balance report](reports/versus-balance/first-balance/README.md). Every value here comes from CPUs, so it is **[Start]**, not **[Tested]**.

### Numbers

All are matchup percentages in `core/tuning.ts`, `DEFAULT_TUNING`. Landing limits, travel time, opener protection, Capsule's attack table and everything in Fusion stay.

| Sender → receiver | Old | New | Reason |
| --- | --- | --- | --- |
| Tetra → Blob | 50% | 35% | At 50%, no value of Blob → Tetra got Modern rounds to a minute, and from 50% down Tetra won 83–100% of them. Both sides have to send less for rounds to last. This was **[Tested]** and is **[Start]** again. |
| Blob → Tetra | 100% | 45% | One chain of 5 ended rounds in half a minute |
| Tetra → Capsule | 33% | 75% | Rounds took about 6 minutes. Both sides send more, so they end sooner. 50% against 150% was enough for the length, but left Classic Tetra at 87.5% at level 5. |
| Capsule → Tetra | 100% | 200% | The same, and it keeps Classic near even |
| Tetra → Panel | 50% | 25% | Classic Tetra won 86%. Lower values make Panel win the Classic rounds and still don't help it in Modern. |
| Blob → Blob | 75% | 10% | The first chain decided every round. At 15%, Modern rounds still lasted under a minute in the median. 12% met the target in a small run, and 10% leaves more room. |
| Capsule → Blob | 100% | 60% | Classic Capsule won 93% |
| Blob → Panel | 50% | 10% | Modern rounds lasted about half a minute, and still about one at 15% |
| Panel → Blob | 75% | 40% | With only Blob weakened, Classic Panel won five of six rounds |
| Capsule → Capsule | 100% | 275% | Rounds took 7–8 minutes. At 225%, Classic ones still took over 5. 250% missed once and met once. |
| Capsule → Panel | 100% | 40% | Capsule won 99% |
| Panel → Capsule | 33% | 60% | Evens the wins without making rounds longer than 5 minutes, which weakening Capsule further did |
| Panel → Panel | 100% | 50% | Median rounds lasted just under a minute. 75% and 60% met the target by at most a few seconds on Classic. |

**These aren't the few, small changes that #25 asks for.** Each percentage counts in one matchup only, and 17 of 20 matchups missed a target. The report lists which smaller changes were tried, and which would probably do too. It also covers travel time and opener protection, which were tried and helped too little, and what wasn't tried.

**Some matchups were tuned although CPUs are part of the cause,** which #25 advises against. No single bad habit explained them when the numbers were chosen, but nine of the 17 matchups that missed a target were only inspected afterwards. That showed Panel idling, Blob holding back chains, and Capsule losing to one full column. None was shown to cause a miss, and the numbers stayed. Measure them again when the CPUs change (#53, #54, #55).

### Rules and saved setups

| Question | Choice | Where |
| --- | --- | --- |
| **Should a chain's garbage wait until the chain ends?** | No, it lands as before. The rule was tried and missed the bar set beforehand: defenders got 0.8 more placements before the first hit, where at least one was asked for, and the placements per unit missed too. They cancelled no clearly larger share of Blob's chains, but did of Panel's, which the bar left out. With nearly final percentages it came closer and still just missed. The report has the results, and the owner may weigh them differently. | [Report](reports/versus-balance/first-balance/README.md#the-chain-rule) |
| When does saved match tuning move to the new defaults? | If it equals the old defaults in every value and was saved before they changed. A host who picks the old values later keeps them, until the defaults change again (#67). | `renewTuning`, `DEFAULTS_VERSION` |
| What does a guest do with a host's old values? | Plays with them. Only a computer's own saved setup moves. | `readLobbySetup` |
| Can the old defaults still be picked? | Yes, each of them, 33% included | `TUNING_CHOICES` |
| Do computers with old and new defaults play each other? | No. `PROTOCOL_VERSION` became 8, because an older version can't read 275% and would play with its own value. | `net/protocol.ts` |
| Panel's opener protection | Not measured again, because the default placements didn't change | `PANEL_OPENER_SWAPS` |
| Two parts of a matchup's target missed in different presets | A percentage counted for both presets until #67. The value with the smallest misses over both was taken, and one that meets everything in one preset if that costs little in the other. | `DEFAULT_TUNING` |

## Issue 59: Capsule's garbage alternates

The rule and its reasons are in #58, and GDD 3.3 has it now. Before and after are in the [report](reports/spec-58/issue-59.md).

| Question | Choice | Where |
| --- | --- | --- |
| **Lines made by garbage that lands after a clear** | A move of their own with its own attack. The capsule's attack has to go first, because it cancels garbage before any lands. | `capsuleBoard.ts`, `settleStep` |
| Does garbage land again after such lines? | No, once per capsule | `Settling.garbageLanded` |
| "Starts over when nothing is waiting" | However the last of it went, landed or cancelled. Garbage that is still on the way counts as waiting. | `capsuleBoard.step` |
| Garbage on the way when a row is due | It doesn't pay for the row, because it can't land yet | `core/garbage.ts`, `takeGarbage` |
| Halves above the gaps of such a row | As with a raise, they stay up until the next capsule locks | `landRow` |
| Time a row takes | 18 frames before the next capsule, as when pieces land | `landGarbage` |
| A raise that the player asked for meanwhile | Still happens when the next capsule appears | `raiseAsked` |
| **Can a garbage row change later raises?** | Only the colors of their viruses. Rows have their own random stream, so the number of viruses in a raise and their columns stay the same. But a raise never makes a ready-made match, so its colors depend on what lies above, and a garbage row changes that. This can't be avoided. | `capsule/viruses.ts`, `placeRaisedViruses` |
| What the display assumes | The next landing takes what is ready now. By the ones after it, everything on the way has arrived. A row with any garbage still on the way in it is shown as on the way. | `incoming` |
| Viruses on a waiting row | The ones it would bring if the stack stayed as it is, so they can still change with the bottom rows | `incoming` |
| A row that pushes something past the top | The player loses, and the row doesn't count as landed garbage | `landRow` |
| CPUs | Unchanged here. They expect rows since #62. | `capsulePlanner.ts` |
| Where is the combo shown? | Beside the clock: the bonus of the last clear, and a bar with the time left. On small boards, at the top edge. | `boardRenderer.ts` |
| Playing with older versions | Not possible: this change made `PROTOCOL_VERSION` 9 | `net/protocol.ts` |

## Issue 60: Panel's waits

The numbers before and after are in the [report](reports/spec-58/issue-60.md). Issue 85 replaced everything here about raises: no press is remembered anymore.

| Question | Choice | Where |
| --- | --- | --- |
| Which garbage cells count towards a clear's length | One row of every block that turns, also of blocks that turn only because they touch another. Those cells become panels, whatever the blocks' height. | `panelBoard.ts`, `clearMatches` |
| A clear of three beside a chain that isn't a link of it | Adds no pause, like any plain clear | `clearMatches` |
| **What counts as a press during a clear or chain** | Pressing the button anew. One still held from the row that caused the clear doesn't, or a long press would bring a second row. A button held until the clear is over raises then, as before. | `rise` |
| Several presses during one clear | One row | `rise` |
| **A raise under way when a clear starts** | It is dropped, as before, and the clear keeps the pause it earns. Decided by the owner. Only a press during the clear or chain is remembered. | `clearMatches` |
| **A raise after a clear, and the pause of a combo or chain** | A raise pressed during the clear or chain ends the pause, like any raise, even if the clear has just earned it. | `rise` |
| Time to act at the top | The top-out rules are unchanged, but a plain clear there buys less: its own 42 frames instead of 73 and a pause of 60. A combo or chain link still adds its pause. | `watchTop` |
| The other waits | Unchanged: swap 4, hover 9, panels made from garbage 21, and 60 between batches of garbage | `panelRules.ts` |
| Do older versions play along? | No, `PROTOCOL_VERSION` was raised | `net/protocol.ts` |

## Issue 70: Cancelling costs as much as sending

An attack is scaled first and then cancels. This changes steps 2 and 3 of GDD 3.3. No percentage changed; #68 tunes them. Numbers are in the [report](reports/spec-58/issue-70.md).

| Question | Choice | Where |
| --- | --- | --- |
| What does opener protection do with a fraction? | A smaller attack sends nothing, but the fraction that scaling leaves still goes to the next attack. It was never part of what the attack cancels or sends. | `core/seat.ts`, `resolveAttack` |
| What if scaling leaves less than 1 unit? | Nothing is cancelled yet, and the fraction waits for the next attack | `resolveAttack` |
| What scales an attack without an opponent? | The overall multiplier and the growth after 3 minutes, at 100% instead of a matchup percentage. Only playtests with garbage from nobody have such attacks. | `seatRules` |
| Where is the scaling done? | In the seat, because cancelling happens there and both computers must do it alike. Same-frame attacks still meet in the referee, which since #28 also picks the amount for the target. | `core/seat.ts`, `core/referee.ts` |
| Playing with older versions | Not possible: this change made `PROTOCOL_VERSION` 11 | `net/protocol.ts` |

## Issue 61: The Panel CPU keeps playing

The cause and the numbers are in the [report](reports/spec-58/issue-61.md). All new numbers are **[Start]**.

| Question | Choice | Where |
| --- | --- | --- |
| What counts as panels to work with | The panels in each column. Garbage counts only for how close the stack is to the top. | `cpu/panelPlanner.ts`, `panelHeights` |
| **What a CPU does when no plan clears anything** | From level 3 on, it drops a panel so that the next plan clears. If that isn't possible either, any level evens out its columns, and then raises. **If it can't raise either,** from level 3 on it looks through orders of a few swaps for a clear, as many as the time for a decision allows (`slide`). Without one, any level brings panels of a color closer together (`gather`). With nothing useful left at all, it trades the nearest two panels, or moves one if no two can trade, which doesn't help and only keeps it moving (`pastime`). The owner may prefer that it waits then: see the issue's report. | `search` |
| How high it raises | To 11 rows at most, one below the top row, as if all waiting garbage had landed. It checks again when it presses, because the stack may have risen since. | `RAISE_LIMIT` |
| Raising although something could clear | As before, only from level 3 on, with few panels and no waiting garbage. New: garbage on the stack doesn't prevent it up to 9 rows. | `EAGER_RAISE_LIMIT` |
| Raising during a clear | It doesn't, because the stack holds still then | `isBusy` |
| Panels carried over gaps | They may slide over a gap with something right below it, such as along the floor | `carries` |
| When it still waits | While something clears and no swap helps, and when garbage locks in every panel. High garbage that forbids a raise no longer makes it wait: it uses `gather` or `pastime`. | `search` |
| Do higher levels do more? | Only levels 3 to 5 drop panels to prepare a clear and use `slide`. Every level evens out, raises, and uses `gather` and `pastime`. Speed, mistakes and the swaps planned at once are unchanged. | `cpu/levels.ts` |
| Thinking time | The search never delays the first input: all its parts together take at most 6 frames, the least that level 5 thinks for. On average it is 1.9. `slide` comes last and gets what is left. | `DECISION_FRAMES`, `Effort` |
| Panel's opener protection | 23 swaps instead of 18, by the method of ticket 16, seeds 1–40, because CPUs swap more. The median of the others' 14 placements was 1033 frames. | `PANEL_OPENER_SWAPS` |
| Playing with older versions | Not possible: this change made `PROTOCOL_VERSION` 12, because opener protection changed | `net/protocol.ts` |

## Issue 62: Capsule CPUs and full columns

The causes, seeds and results are in the [report](reports/spec-58/issue-62.md). All points are **[Start]** and in `WEIGHTS` in `core/cpu/capsulePlanner.ts`.

| Question | Choice | Where |
| --- | --- | --- |
| **Which column stands alone?** | One more than 4.5 rows above the average of the 3rd to 5th highest. It costs points by the square of what is beyond. | `rate` |
| **How does it come down?** | From above, line by line. The run of one color on its top doesn't count as height and earns extra points. A bonus for lines across the column made the CPU no better, so there is none. | `rate`, `aloneRun` |
| When is a column too high? | When a line on its top no longer fits below row 17. Less than 4 rows left over already costs points. | `rate`, `stuck`, `nearStuck` |
| What does the CPU expect of a garbage row? | The one that the incoming display shows, viruses included, after the capsule that it lands after. A placement that leaves no room for it loses. | `landingsOf`, `landRow` |
| And of pieces? | Nothing, because nobody can see their columns | `landingsOf` |
| Does a clear cancel a coming row? | Counted at 100% against another Capsule player, because the view shows no percentages | `runMove` |
| A placement that loses, looked at further ahead | Stays lost, and losing later is better. Before, the scores of later capsules hid the loss. | `expand` |
| Attack against safety | A unit of garbage counts 32 points instead of 14, and height counts from row 5 instead of 7 | `WEIGHTS` |
| Which levels? | All of them rate boards alike. Speed, look-ahead and mistakes still make the difference, and no level searches longer than before. | `levels.ts` |

## Ticket 63: Tetra CPUs play for quads

Results are in the [report](reports/spec-58/issue-63.md).

| Question | Choice | Where |
| --- | --- | --- |
| Which levels play for quads? | 4 and 5. Levels 1 to 3 only keep the right column open on a low board. Their one change is the next row. | `cpu/levels.ts`, `tactics` |
| When do levels 1 to 3 save up for a quad? | On a board of up to 10 rows, as before. On Modern, only while no garbage shows: with garbage, they clear whatever they can. They used to build on top of garbage whose holes were elsewhere, and #58 asks Tetra to dig first under pressure. Classic stays as it was, because level 3 seemed to get worse there. | `cpu/tetraPlanner.ts`, `expandTidily` |
| Where is the well? | Wherever the stack is lowest, with a small bonus at a wall. So the hole of a garbage row becomes the well as well. | `cpu/tetraRating.ts`, `rateForQuads` |
| When is there danger? | When the stack and the waiting rows together are higher than 14 rows, or 8 while any garbage shows. Then every clear is welcome. **[Start]** | `TACTICS.safeHeight` |
| Waiting garbage | The CPU lets the visible rows land and be cancelled while it looks ahead. It assumes the default limit, 8 rows today, because the board doesn't show a host's own limit. | `cpu/tetraPlanner.ts`, `LANDING_ROWS` |
| **A placement that loses, looked at further ahead** | At levels 4 and 5 it stays lost, and losing later is better, as in Capsule since #62. Before, the next piece's score hid the loss, and garbage that had no room was forgotten. Level 3 keeps its search: on 16,691 boards the same change made no difference. | `expandWithTactics`, `expectAnyPiece` |
| How far do levels 4 and 5 look ahead? | One piece further than in other games, and along twice as many boards. They follow 3 or 4 boards per frame, so the first input doesn't come later. **[Start]** | `tetraPlanner.ts`, `WIDER`, `BOARDS_PER_FRAME` |
| Looking past Classic's only next piece | The CPU averages over all seven pieces. It knows no more than a person, but doesn't count on the piece it needs. | `expectAnyPiece` |
| Same numbers for both presets? | Yes. Both were tuned and ended close together. | `TACTICS` |

## Issue 66: Blob CPUs choose their attack

All numbers are **[Start]**, tuned mostly against the CPU before this change. Before and after are in the [report](reports/spec-58/issue-66.md).

| Question | Choice | Where |
| --- | --- | --- |
| **When is time short?** | With 6 or more garbage waiting or lying on the board, or more than 38 blobs on the board and on the way. The CPU sees only its own board, so the garbage there has to tell what the opponent's attacks leave time for. | `cpu/blobPlanner.ts`, `moodOf` |
| When does only survival count? | With more than 44 on the board and on the way, or a high spawn column. Then every blob that goes counts, single pops included. | `moodOf` |
| **What is a large 3-chain?** | One of at least 16 blobs. The smallest has 12. While time is short, levels 4 and 5 add 300 points to a large one and take 300 off a small one, so they build on if they can still make it larger. A small one still goes off when garbage would bury it. | `LARGE_BLOBS`, `HURRIED_CHAIN` |
| Chains of 4 and 5 | Not aimed at, and they cost levels 4 and 5 1000 points while time is short. They still go off when nothing better is likely. Making them cost more gave fewer of them, but lost on Classic. | `HURRIED_CHAIN` |
| Why did so many end at 4 or 5 before the review? | Most went off when the spawn column was 8 high, which counted as danger although the rest of the board had room. Now it takes 10 at levels 4 and 5. It stays at 8 for the others, which lost more rounds with 10. | `HIGH_SPAWN_COLUMN` |
| Which levels save up for 6 or more? | 4 and 5. Level 3 still takes any chain from 3. | `levels.ts`, `tactics` |
| **Why did CPUs fill their own board (#54)?** | They counted on chains whose spot no pair could reach any more, waited for the one color that sets off the best chain, and built towers beside empty columns. Now only spots within reach count, chains for several colors are worth more than one, and towers cost points. This goes for every level that builds chains. | `chainWorth`, `rate` |
| What the CPU expects of waiting garbage | That it lands in full rows after the next pair that pops nothing, at most 24 at once. Where the rest goes is random, so that is left out. | `land` |
| How much an attack cancels in its plans | The lowest of Blob's default percentages for its rule preset: 15% on Classic and 12% on Modern since #68. A CPU doesn't know the match tuning, and expecting too much is worse than too little. | `CANCELLED_PERCENT` |
| Look-ahead and thinking time | Unchanged. Looking a fourth pair ahead took too many frames and won less. | `levels.ts` |

## Ticket 64: Tetra CPUs make T-spins

Results are in the [report](reports/spec-58/issue-64.md). All new numbers are **[Start]**.

| Question | Choice | Where |
| --- | --- | --- |
| Which CPUs slide and spin? | Levels 4 and 5 on Modern. Classic and levels 1 to 3 play exactly as before. Classic would allow slides, but the ticket keeps it as it is. | `cpu/tetraPlanner.ts`, `expandWithTactics` |
| Which slots does it build? | Those for a T that points down, with a block over one end. It rates the board as if the T were already in the best one. Other T-spins, minis and spins with other pieces are only taken when they turn up. | `cpu/tetraRating.ts`, `rateForSpins` |
| When does it build one? | Only while a T is falling, held or among the visible next pieces | `readyForT` |
| What does the time for a slide cost? | A few points for each row the piece is lowered through, because soft dropping takes longer than a hard drop | `TACTICS.slowRow` |
| What if gravity moves the piece off its way? | It looks for another way from where the piece is, and plans again if there is none | `cpu/tetraReach.ts`, `nextPress` |
| Slides on a high stack | None above 16 rows. Kicks need room, and there it has to clear quickly. | `HIGHEST` |
| How does it know how far an I, S or Z has turned? | From the order of the falling cells in its view. Two of their turns look alike but turn on differently. A person knows from their own presses. | `poseOf` |

## Ticket 65: Tetra CPUs take perfect clears and long combos

Results are in the [report](reports/spec-58/issue-65.md). All new numbers are **[Start]**.

| Question | Choice | Where |
| --- | --- | --- |
| Which CPUs do this? | Levels 4 and 5 on Modern. It changed nothing for Classic and levels 1 to 3: they pressed the same buttons as before up to `2b88c9c`. The CPU preferences, merged in `dfd596e`, changed them later. | `cpu/tetraPlanner.ts`, `searchWithSequences` |
| How does it find them? | A second search follows all the visible pieces, but only placements that clear a line or can still empty the board. It runs beside the usual search and stops with it, so the first input doesn't come later. | `cpu/tetraSequences.ts` |
| How does it choose between them and quads or T-spins? | By attack units: what the plan sends, less 4 for every piece it takes and less the bonus of a back-to-back that it breaks. A perfect clear has to win by 20 and the start of a combo by 35, for the stack they use up. A combo in a 4-wide needs no such lead. | `worthOf`, `leastForCombo` |
| When does it build a 4-wide? | Apart from an opening, only while garbage shows, and with a back-to-back of at most 3. Without these limits it won more often, but built almost nothing else, and #63 and #64 ask for quads and T-spins. | `TACTICS.fourWideStreak` |
| Does it open a round with a 4-wide? | **Yes, in 25% of rounds. The owner decided this for variety,** after seeing what it costs. It wins no more rounds. Over whole rounds, two equal level 5 CPUs make about 25% fewer quads (26 instead of 35 per player) and 19% fewer T-spin doubles (18 instead of 22). At level 4 it is 19% and 18%. See the [report](reports/spec-58/four-wide-opener.md). | `TACTICS.openerPercent`, `Opener` |
| Which rounds, and until when? | Each CPU decides from the round's seed and its seat, so both, one or neither may open. The opening is over for good after its first combo of 2 or more, or once the stack and the waiting garbage pass 15 rows. Then the CPU plays as usual. | `Opener` |
| Where is the 4-wide? | At either wall | `rateForFourWide` |
| When does its combo start? | At 12 rows, or as soon as garbage waits. Until then it builds on, up to 15 rows. | `leastForCombo` |
| What is danger? | For building: more than 15 rows, waiting ones included. For following a combo or perfect clear: more than 20. The usual search then decides alone. It may still clear line by line when that is the best defense. | `TACTICS.fourWideHeight`, `sequenceHeight` |
| How much does the second search do per frame? | It looks at up to 90 boards. What a combo may send after the last visible piece counts as seven, one for each piece that may come. It was 60 at first, which left some perfect clears unfound. With 90, fewer choices differ from those of a search without a limit than before these seven were counted. | `SequenceSearch.spend` |
| Perfect clears with garbage waiting | Only if every piece on the way clears a line, because garbage lands after any other | `SequenceSearch.empty` |
| How high can a perfect clear be? | 4 rows. More take more pieces than show. | `HIGHEST_PERFECT_CLEAR` |
| The first clear of a combo | The board shows a combo only from the second clear on. The CPU notices the first from the frame before, as a person would. | `hasJustCleared` |

## CPU preferences

**The owner decided this for the CPU part of #58:** each CPU gets a small preference of its own, so that two equal CPUs of one game stop mirroring each other. Both players still get the same pieces. The numbers are in the [report](reports/spec-58/cpu-preferences.md). All new numbers are **[Start]**.

| Question | Choice | Where |
| --- | --- | --- |
| Where does a preference come from? | One number for the whole round, from the CPU's own random stream, so from the round's seed and the seat | `cpu/cpuPlayer.ts`, `CpuCharacter` |
| Does it change the CPU's other random choices? | No. It is read from a copy of the stream, so mistakes and thinking times are drawn as before, and Panel's CPU plays exactly as before. | `cpu/cpuPlayer.ts` |
| What does it change? | Which first placement the CPU takes, when several lead to about equally good boards. It counts only after the search, so the search still finds the same boards. | `cpu/beamSearch.ts` |
| How close is "about equally good"? | Less than 4 points apart, in every game. 12 broke the mirroring faster, but changed what CPUs did on prepared boards more often. | `PREFERENCE_POINTS` |
| How long does it count? | For a CPU's first 200 decisions. By then the boards differ, or a preference wouldn't help either. Following it all round long cost Modern Tetra about 2 to 3 of 100 rounds. | `PREFERRED_DECISIONS` |
| Can it choose a losing move? | Only when every option loses | `cpu/beamSearch.ts` |
| What does it cost? | About 2 of 100 rounds in Capsule and Modern Blob, against the same CPU without one. **The owner accepted that.** | |
| Which games? | Tetra, Blob and Capsule, on every level, by the same code. Panel's CPUs differ without it. Fusion's got it later, in [ticket 45](#ticket-45-step-9-playtest), because its CPUs were out of scope in #58. | the planners |
| Two Tetra tests that rested on a few rounds | **The owner decided:** their numbers stay, but the average of 10 rounds has to reach them. Seeds count up from 1. Playing as usual after the opening is still checked in every round. Level 4's streaks averaged 2.9 over 80 rounds, and 3.2 without a preference, so the owner set 2.5 for it. Level 5 keeps 4. | `tetraSpins.test.ts`, `tetraOpener.test.ts` |
| Tetra's 4-wide openings | Each CPU decides by its preference whether it opens with one, still in 25% of rounds. They aren't the same rounds as before. | `cpu/tetraPlanner.ts`, `Opener` |
| Tetra's perfect clears and combos | Unchanged. They are chosen by what they send. | `cpu/tetraPlanner.ts`, `searchWithSequences` |

## Issue 67: Percentages per rule preset

Classic and Modern have their own matchup percentages, and the receiver's rule preset decides. Both start with the values of #56; #68 tunes them. The check that results didn't change is in the [report](reports/spec-58/issue-67.md).

| Question | Choice | Where |
| --- | --- | --- |
| Which attacks and cancelling does the receiver's preset scale? | Both, since #70 scales an attack once, before it cancels | `core/seat.ts`, `seatRules` |
| Where is Fusion's percentage? | Beside the two tables, as `fusionPercent` | `core/tuning.ts` |
| Which preset does the tuning screen show first? | The shared one, or the one in the first seat. Guests can switch too, since it only changes what they see. | `tuningScreen.ts` |
| Does "Restore defaults" restore both presets? | Yes, and everything else, as before | `tuningScreen.ts` |
| How does the lobby show mixed presets? | It names the receiver's preset: "Tetra → Blob Classic 35%". With equal presets it shows only the games. | `ui/tuning.ts`, `tuningSummary` |
| **Which saved tuning moves to the new defaults?** | Any that equals the first defaults or those of #56 in every value and was saved before this. That includes first defaults that a host picked again by hand after #56, because #58 counts both as old. | `OLD_DEFAULTS`, `renewTuning` |
| What if a host had changed anything? | Every value stays, and each percentage now counts for both presets | `readTuning` |
| What if a host picks old values from now on? | They stay until the defaults change again | `DEFAULTS_VERSION`, then 3 |
| Which percentages can be picked? | As before, plus each preset's own default. Old defaults are offered for both. | `TUNING_CHOICES` |
| Do older versions play along? | No, `PROTOCOL_VERSION` was raised | `net/protocol.ts` |

## Ticket 48: Finding rooms on the LAN

| Question | Choice | Where |
| --- | --- | --- |
| **What is a room called?** | "Room" and three random digits, new for each room. The computer's, user's or profile's name could tell strangers who is playing. The lobby shows the name to the host, who can pass it on. Hosts can't choose one yet. | `main/roomBridge.ts`, `randomName` |
| What does an announcement hold? | The game, a random id, the version, the name and the address. Never the code. | `net/discovery.ts` |
| How do computers find each other? | The host sends to a multicast group every second, and guests listen. The number is 47600, as for rooms. Routers don't pass it on, and most VPNs don't carry it, so friends on a VPN still type the address. | `net/node/discovery.ts` |
| When is a room gone? | After 4 seconds of silence. There is no goodbye, because anyone could fake one. | `MISSED_ANNOUNCEMENTS` |
| Which rooms announce themselves? | Every room that listens for guests, also when it is full or playing. A guest is then told that it is full, as with a typed address. | `roomBridge.ts`, `updateAnnouncement` |
| Where is the host's option? | In the lobby of a room that is open to others. It isn't part of the match setup, so changing it clears nobody's readiness. | `lobbyScreen.ts` |
| Where does a guest search? | On a screen of its own, opened from the join screen. Only that screen searches. | `ui/screens/roomSearchScreen.ts` |
| Rooms of another version | Listed with "Different version", and can't be picked | `roomSearchScreen.ts` |
| A room heard over several networks | Listed once, with the address heard first | `searchRooms` |
| Announcements that lie | An address must be the sender's own, so nobody can send guests to a third computer. Anyone on the network can still announce a false room. | `readAnnouncement` |
| Floods | At most 50 rooms, 4 from one address. Rooms already listed stay. The list changes at most 4 times per second. | `MAX_ROOMS`, `MAX_ROOMS_PER_SENDER` |

## Issue 47: Profile files

| Question | Choice | Where |
| --- | --- | --- |
| What is in a file? | A format name, version 1, and the profile's name and rebound actions, as JSON. Its id isn't, because it only counts on its own computer. | `shared/profileFile.ts` |
| Do actions that were never rebound go along? | No. They follow the defaults of the app that imports, as in saved profiles. Two versions with different defaults can differ there. | `writeProfileFile` |
| When does the version rise? | When an older app would misread the file. A new binding set or action doesn't raise it: an older app leaves out what it doesn't know. | `VERSION` |
| Refuse or repair? | A wrong shape anywhere refuses the whole file. Inputs, actions and binding sets that the app doesn't know are left out. | `readProfileFile` |
| An action whose inputs were all left out | It has none, as in saved profiles. Pausing follows the defaults instead, because it must keep one. | `shared/profiles.ts`, `readChanges` |
| Ctrl, Left Alt and Meta | Now refused in files and saved profiles too. The keyboard never reports them, so they could not work. Right Alt stays, because some layouts report it as AltGr. | `isBindable` |
| Largest file | 512 KiB, several times the largest profile | `MAX_PROFILE_FILE_BYTES` |
| How is a file told from others? | By its content. Its name ends in `.json`, and the import dialog can also show all files. | `main/profileFiles.ts` |
| Where are the commands? | Import is in the list of profiles, export in a profile's own menu. A message says how it went, and the new name if the old one was taken. | `ui/screens/profileFileScreens.ts` |
| While the file dialog is open | The game ignores input, so a controller can't change anything behind it. An online match goes on. | `waitForFile` |
| What if a match starts meanwhile? | How it went is shown on the first menu after the match, never during it | `ScreenStack.pushOutsidePlay` |
| Which id does a new profile get? | Never that of the ready-made "Shared keyboard", even if that one was deleted. Otherwise, reading saved profiles could give it other targeting keys. | `createProfile` |
| Who uses an imported profile? | Nobody, until a player picks it | `profileFileScreens.ts` |

## Issue 49: Music

Nobody has judged how the music sounds. Tests only measure that it plays, loops, gets louder and stops.

| Question | Choice | Where |
| --- | --- | --- |
| The tracks | D minor, 132 beats per minute (now `march`). F major, swung, 112 (`bounce`). C minor with half steps, 120 (`sneak`). A major, 144 (`sprint`). Each has 16 bars, 27–34 seconds. Until [issue 87](#issue-87-song-lists) each belonged to a game. | `assets/synthMusic.ts` |
| How music intensifies | A second layer fades in over the first: drums, a faster bass and a fast run of notes. Speed and pitch stay. | `synthMusic.ts` |
| Stack height | Rows up to the first empty one above everything that never falls: viruses, and in Fusion Tetra blocks too. So viruses above an empty row count, with whatever rests on them, and pieces still in the air don't. | `sound/musicDanger.ts` |
| Garbage about to land | Only what the board shows as landing at the next chance, not what is still on the way. It counts as the rows it will fill. | `musicDanger.ts` |
| When danger begins and is greatest | When stack and garbage together fill half of the visible rows, and 90% of them. Every game starts a round below half. | `musicDanger.ts` |
| How fast it changes | Two thirds of the way in 0.6 seconds | `sound/musicPlayer.ts` |
| A local player who has topped out | No longer in danger | `musicDanger.ts` |
| Nobody at this computer plays | Every board counts for danger | `musicDanger.ts` |
| Waiting for the other computer | Pauses the music too, because play stands still | `ui/screens/playScreen.ts` |
| Between rounds and in menus | No music. Each round starts its track from the beginning. | `playScreen.ts` |
| Volume | 0 (off) to 10, at first 6. While it is off, no track is made. | `shared/settings.ts` |
| A file without a danger layer | Plays at 60% while calm and gets louder | `musicPlayer.ts` |
| A track that can't be loaded | The game goes on without it, and the error is logged | `musicPlayer.ts` |
| **Does a board that was left count for danger?** (**provisional**) | No, only the active board. GDD 8 and #49 speak of the player's danger without saying which board, and by GDD 4.2 a board that was left can't lose the round until it is back. The alternative is to count all of a player's boards, or the next one during the warning, so that a high board is heard coming. That is one line in `dangerOf` and its test. | `musicDanger.ts` |
| Sound of a swap (**provisional**) | A quick rise, once per computer, however many people play there. Opponents' swaps are silent, also for people who only watch. | `sound/matchSounds.ts`, `playSwapSounds` |
| Sound of the warning (**provisional**) | One tick at 5, 4, 3, 2 and 1 seconds, each half a step higher, together with the numbers on the board. It began at 3 seconds until the owner asked for 5 (see [Swap's display](#swaps-display)). | `playSwapSounds` |
| Volume of these sounds | Like all sounds. Options has a volume for music only. | `synthSounds.ts` |

## Issue 87: Song lists

This replaces one track per game (#49). Nobody has judged how the new tracks sound either.

| Question | Choice | Where |
| --- | --- | --- |
| The four battle tracks | E minor, 152 beats per minute (`clash`). G minor, 160 (`surge`). F sharp minor with half steps, 168 (`chase`). A minor, 176 (`storm`). Each has 16 bars, 22–25 seconds. | `assets/synthMusic.ts` |
| What makes them more energetic | Speed, a bass on every eighth, and kicks and snares in the base layer already. A test measures that even without danger much more is struck per second than in any calm track. All tracks are equally loud. | `tests/sound/synthMusic.test.ts` |
| Names of the tracks | Names of their own instead of the games', because any track can play in any game. Players don't see them. | `shared/songLists.ts` |
| May two rounds in a row have the same track? | Yes. Every track of the list is equally likely each round. | `pickTrack` |
| Online | Each computer picks from its own song list, so players may hear different tracks. Nothing is sent. | `ui/screens/playScreen.ts` |
| Another song list chosen during a round | Counts from the next round on | `playScreen.ts` |
| When a track is made | When a round first plays it, which takes a second or two at that round's start. It is kept until the game closes. | `sound/musicPlayer.ts` |

## Issue 28: Rounds with any number of seats

Rounds take 1–99 seats, and every attack goes to an opponent chosen by Even. Two-player rounds play exactly as before.

| Question | Choice | Where |
| --- | --- | --- |
| **What does "the least garbage" count for Even?** | Units after scaling, as they are delivered, cancelled later or not. That is "received garbage" in the glossary. A receiver with a low percentage, such as Blob, therefore draws more attacks than one with a high percentage. Garbage that cancels out on the same frame or disappears with its receiver doesn't count. | `core/referee.ts` |
| When is a target chosen? | At the start of the round, and after every frame that delivered garbage or eliminated someone. All attacks of a frame go by the targets from before it. | `core/targeting.ts` |
| What if the target falls on the frame of the attack? | The garbage disappears, like any for an eliminated player. The next attack goes to someone else. | `judgeFrame` |
| How does an attack cancel garbage from several games? | Oldest first. Each piece uses up the share of the attack that it costs by its own sender's percentage, and by pieces if both play Capsule. The rest of the share goes to the target by the target's percentage. | `core/attack.ts` |
| How exact is that share? | Between garbage of the same percentage it is exact. From one percentage to another it is rounded up to the next hundred-millionth of a unit, so nobody loses a unit to it. | `AttackShare` |
| **Where do fractions go when opponents' boards differ?** | The seat can't know what sending leaves over, because that depends on the target. So the referee keeps that for the sender's next sent attack, and the seat keeps what cancelling leaves. An attack that gets through takes the seat's fraction along. Nothing is lost, but a fraction left by sending can't cancel. If all opponents have the same percentage, there is one remainder as before. | `seat.ts`, `referee.ts` |
| When is an attack "smaller" for opener protection? | When it can't cancel everything that waits, whoever sent it. It then cancels as much once more, and nothing is sent. | `resolveAttack` |
| Can small rests from different senders land together? | Yes, as rests from one sender always could. Until then each keeps its sender. | `core/garbage.ts`, `takeGarbage` |
| Panel, with garbage from Panel and from others waiting | Up to 4 rows from the others land, and everything from Panel players. Panel garbage doesn't wait behind garbage that is over the limit. | `takeGarbage` |
| Waiting garbage of an eliminated player | It isn't shown any more | `viewSeat` |
| Garbage from nobody, in tests and playtests | Cancelled at 100%. Between two players it still counts as the opponent's. | `seatRules`, `stepSeat` |
| Playing with older versions | Not possible. `PROTOCOL_VERSION` was raised, because a repaired board now says who sent its garbage. | `net/protocol.ts` |

## Issue 38: Swap

A player rotates through 2–4 boards. What happens to garbage and clears across them is under [issue 39](#issue-39-garbage-and-combos-across-boards).

| Question | Choice | Where |
| --- | --- | --- |
| When exactly is a swap? | At the start of a round frame that is a multiple of the interval. The frame before it is judged first, so a top-out on it counts, and a blocked board loses on the first frame of its turn. | `core/swap.ts` |
| Boards that haven't had their turn | They stand still, with their first piece in place | `LeftBoard.busy` |
| When does an untouched piece vanish? (**provisional**) | On the frame after it reaches the ground, without waiting for the lock delay. If it was on the ground already, on the first frame of the swap. | the boards' `step` |
| Does a move, turn or drop without effect touch the piece? (**provisional**) | A move or turn that has no room doesn't. Soft drop does as soon as it is held while the piece is in play, also on the ground. | `core/seat.ts`, `stepBoard` |
| What about a piece that was moved and then held? | The piece that comes out is untouched | `stepBoard` |
| When does the next piece appear? | On the first frame of the board's next turn, and buttons pressed on that frame already move it | `rest` in the boards' states |
| **Raises in Capsule** (**provisional**) | None on a board that was left, neither asked for nor by stall protection. One that was asked for comes when the player is back. | `capsuleBoard.ts` |
| **Panel** | Neither the stack nor a raise moves, and a pause that a clear earned waits as well. Garbage that was already coming in lands. Time at the top goes on where it was. | `panelBoard.ts` |
| Which board does garbage count for when it is sent? | The one the target plays on the frame of the attack | `core/referee.ts` |
| By which percentage is garbage cancelled? | By that of the sender's board it came from, also if that board was left by then | `BoardRules.tableOf` |
| Buttons held through a swap | They do nothing until released, over any number of swaps. A direction keeps its rhythm if the key means the same in both games. | `swapTo`, `SeatButtons` |
| A key pressed between the last frame of a turn and the next | It counts by the next game's bindings | `SeatButtons` |

### In the app

| Question | Choice | Where |
| --- | --- | --- |
| How are the games chosen? (**provisional**) | One row, "Games", shows them in order and opens a card with a place for each. Left and right change a place, and offer only games that no other place has. Selecting a game moves it one turn later. | `ui/screens/swapBoardsScreen.ts`, `core/room/swapChoice.ts` |
| What does a new seat play? (**provisional**) | Tetra Modern, then Blob Modern | `DEFAULT_CHOICES` |
| Which intervals can the host pick? (**provisional**) | 10 to 120 seconds in steps of 5 | `SWAP_INTERVALS` |
| Where do the clock, combo and other boards go? (**replaced**, see [Swap's display](#swaps-display)) | Above or beside the board, whichever leaves the boards larger. The next one comes first, and the later ones are darker. Nothing changes place at a swap, only the boards' sizes do. | `render/boardLayout.ts`, `divide`, `placeSwap` |
| Who gets them? | Every board with its next pieces beside it: all players here, and an opponent where there is room | `BoardPlace.others` |
| And the other opponents? | Their active board, with the combo along its top edge. Their other boards aren't even worked out. | `boardRenderer.ts`, `drawSmallCombo`, `RoundPlay.showOthers` |
| Who only watches many small boards? | One clock at the top of the window | `placeBoards` |
| The warning (**replaced**, see [Swap's display](#swaps-display)) | For 3 seconds a red frame around the board, a number over its top, and a red clock. Its sound is under [issue 49](#issue-49-music). | `drawWarning` |
| Clear notices | They go with their board. What a board that was left still clears isn't announced over the active one. | `ui/notices.ts` |
| Shared inputs in the lobby | Any two games of two players are compared, though some never meet, because their turns can differ in number | `sharedAmong` |

## Issue 39: Garbage and combos across boards

Waiting garbage fits the active game after every swap, and clears on different boards make a swap combo. Only Swap has any of this. Versus and Fusion rounds play as before.

| Question | Choice | Where |
| --- | --- | --- |
| What does waiting garbage keep? | The attack before any percentage, the sender's board at that time, and how much is left. A swap changes none of these, only how many units they come to. | `core/swapGarbage.ts` |
| How exact is it? | To a hundred-millionth of a unit, rounded up. That is done only when something lands or is cancelled, never at a swap. | `leftOn`, `takeInSwap` |
| **What about fractions of waiting garbage?** | They aren't shown and can't land, but they stay. Fractions of all waiting attacks add up, oldest first, so ten attacks of a quarter unit count for two. Another board can make whole units of the same fraction. | `measureGarbage` |
| And fractions left by sending? | They go to the sender's next attack, as in every match type. They were never sent, so a swap by the target doesn't change them. | `judgeFrame` |
| Garbage on its way, or sent on the last frame of a turn | It counts for the board that is active when it arrives, and again after each swap | `stepSeat` |
| Same-game garbage | Decided by the sender's board then and the receiver's board now. A Panel combo that is several blocks on Panel is one attack on any other board, and several blocks again when Panel is back. | `piecesInSwap` |
| Attacks sent in Swap | Each is one delivery and one `garbageSent`, also a Panel combo of several blocks | `judgeFrame` |
| Garbage from nobody, in tests and playtests | The same number of units on every board | `leftOn` |
| **Does the clear that starts a swap combo get a bonus? (provisional)** | Yes, 25%, and the most is reached with the fourth clear after the first. The GDD says each further clear sends 25% more, and in its example the Blob pop after the quad is one. #39 can also be read as giving the bonus only from the clear after that. | `core/swap.ts`, `countClear` |
| When is a clear in time? | Up to and including 300 round frames after the last clear, whichever board that was on. Pauses don't count. | `comboFramesLeft` |
| Clears on one board only | They never start a combo, but the last of them can be what a clear on another board follows | `countClear` |
| Which bonus does an attack get that comes after its clears, as in Capsule and at the end of a Panel chain? | That of the last clear on its own board. A clear elsewhere in between doesn't add to it. | `SwapCombo.bonuses` |
| Clears without an attack | They count like any others | `CLEARS` |
| Opener protection | A placement on any board uses up 1/14 of it and a Panel swap 1/23, by default. It lasts until more than all of it is used. | `seatRules`, `openerRules` |
| Chains that hold back their garbage | Nothing to do: #25 tried it and didn't adopt it, so garbage of a chain on a board that was left is sent with each link, as always | [Issue 24](#issue-24-versus-balance) |
| Playing with older versions | Not possible: `PROTOCOL_VERSION` was raised | `net/protocol.ts` |

## Issue 29: Local matches with three or more players

The GDD leaves these open. Choices marked **provisional** wait for the owner's word.

### Lobby

| Question | Choice | Where |
| --- | --- | --- |
| Who is the host among several people here? (**provisional**) | Local player 1. Without a seat for them, the host only runs the match. | `core/room/lobby.ts`, `hostSeat` |
| How does the host give up their seat? | By removing it or giving it to a CPU. The next person added here gets it back, at the end of the list. | `freeLocalPlayer` |
| Fewest players for a match | 2. The lobby can have fewer meanwhile, but not start. | `MIN_SEATS` |
| What does a new seat play? | Tetra Modern, or in Fusion the first combination | `DEFAULT_CHOICES` |
| Does adding or removing a seat count as changing the setup? | Yes. It clears readiness, except the host's and CPUs'. | `withSetup` |
| Names (**provisional**) | By place in the list, so they move up when someone above is removed. Devices and profiles stay with their person. | `named` |
| What is shared when "Same for everyone" is turned on? | The last shared choice. In a setup saved before this, it is the first seat's. | `LobbySetup.shared` |
| Device of a third or later local player | The first connected controller that nobody holds, or else the keyboard, with the first profile. Remembered from then on. | `shared/localPlayers.ts`, `withLocalPlayer` |
| How does the list stay readable? | One row per player at every count, since [Issue 99](#issue-99-the-lobby-in-two-halves-and-side-panels). Selecting it opens a side panel. In that row, left and right change readiness or a CPU's level. | `ui/screens/lobbyScreen.ts` |
| Several overlaps at once | The warning names the pairs, three at most, instead of the inputs | `ui/overlaps.ts` |
| Garbage percentages with many games | Up to 9 are listed. More are counted, and "Match tuning" has them all. | `ui/tuning.ts`, `MATCHUPS_SHOWN` |
| When can a friend join online? | Whenever the room is open to guests, since [Issue 33](#issue-33-online-with-several-guests) | `lobbyScreen.ts`, `GUESTS_ITEM` |

### Match

| Question | Choice | Where |
| --- | --- | --- |
| Two players | Boards of equal size, as before | `render/boardLayout.ts` |
| How large are opponents? (**provisional**) | The local boards get as much room as they can use. Opponents keep at least half their height or 150 pixels, up to what 55% of the window allows. They are at most 80% as tall as a local board. | `boardLayout.ts` |
| Nobody plays here | All boards are in one grid | `boardLayout.ts` |
| What is left out around small boards? | Next, hold, streaks and waiting garbage, where a board would have to shrink too much for them. Names go in slots under 70 pixels. | `boardLayout.ts` |
| How is an eliminated player shown? | Their board is dimmed and says "OUT" | `render/boardRenderer.ts`, `drawOut` |
| Sounds with more than two players (**provisional**) | Only those of the players here, and every top-out. With only CPUs, everyone's. | `ui/screens/playScreen.ts`, `isHeard` |
| Order in the score | By position in the standings, then by seat. Placement counts points, First-to round wins. | `core/room/series.ts`, `standings` |
| Do older versions play along? | No. The lobby message changed, so `PROTOCOL_VERSION` was raised. | `net/protocol.ts` |

## Ticket 31: Placement

All of these are **provisional** until the owner has seen them.

| Question | Choice | Where |
| --- | --- | --- |
| Which numbers can the host pick? | Wins 1–9 as before, a round limit of 1–20, and a target score of 5–300 in steps of 5 | `room/series.ts`, `SCORING_NUMBERS` |
| **The default target score**, which GDD 5.3 doesn't give | 30 points. That is two first places on the 15-point curve, and at least four rounds with 8 players or fewer. | `DEFAULT_SCORING` |
| When does a target score end the match? | After the round in which someone reaches it. Whoever then has the most points wins, not whoever got there first. | `recordRound` |
| Does a tiebreak round give points? | No. It only decides the lead, so totals stay as they were. | `recordRound` |
| Who stays in after a tiebreak round? | Its winner has won the match. If several fall together as the last ones, those play another. | `recordRound` |
| **Tiebreak rounds that decide nothing (provisional, #37)** | After three in a row that everyone tied loses together, they share the match. With lost connections eliminating, a tie between players who are all away would otherwise never end. Three leaves them time to come back. | `recordRound`, `UNDECIDED_TIEBREAKS` |
| Positions after a tiebreak | The winner is first. The others who were tied for the lead share second place, however long they lasted. | `standings` |
| Do tiebreak rounds count toward the round limit? | No, they come after it | `recordRound` |
| What do people watching a tiebreak round see? | Only the boards of those who play, in the large area if they are at this computer. Anyone who may pause still can. | `localRoom.ts` |
| Players who are level in the standings | They share the position, and the next ones are skipped, as in a round | `standings` |
| Setups saved before there was Placement | Their number of wins is kept. The mode follows the number of players, because nobody could have chosen it. | `readScoring` |
| How long do standings show between rounds? | 4 seconds with three or more players or with Placement, and 2.2 as before for First-to between two | `roundResultScreen.ts` |
| First-to with three or more players | Uses the same table, with round wins as the total. Two players keep their row of circles. | `ui/score.ts` |
| Names in long standings | With more than 10 players there are several columns, and a CPU's level is left out to fit. Everyone stays in view without scrolling, even 99 at 960×600. | `ui/standings.ts` |

## Issue 30: Targeting

Choices marked **(provisional)** wait for the owner.

### Rules

| Question | Choice | Where |
| --- | --- | --- |
| **From when does a choice count?** | From the next frame on. An attack on the frame of the press still hits the target that was shown. | `core/referee.ts`, `judgeFrame` |
| How is a stack measured for Eliminations? | Rows up to the highest cell at rest, divided by the board's visible rows, at the end of every frame. The piece in play and garbage on its way in don't count. | `BoardModule.stackHeight` |
| When does Random pick again? | After each attack that sends at least 1 unit, also if it is cancelled on the way, and when its target falls. The new target can be the same player. Choosing Random twice doesn't pick again. | `core/targeting.ts` |
| **Who "attacked you last" for Payback? (provisional)** | The sender of the last garbage that was delivered to the player, cancelled later or not. If that player falls, there is nobody, so it is random until the next attack. Earlier attackers aren't remembered. | `rememberAttackers` |
| Several attackers on one frame | One of them at random. If the last one before is among them, they stay. | `rememberAttackers` |
| Picking an opponent who is out already | Means Random, as if they had fallen just after. The app doesn't offer it, but an online guest may be late. | `chooseTargets` |
| Random numbers | Random picks from a stream of its own, so it never changes how ties are broken | `RefereeState.randomStream` |

### Choosing

| Question | Choice | Where |
| --- | --- | --- |
| What does moving around the grid do? | It picks the living opponent beside the current target at once. There is no separate cursor. | `input/targetPicker.ts` |
| Where does cycling go from a specific opponent? | To Even, the first strategy | `choiceFor` |
| Can the click be rebound? | Yes, to other mouse buttons or keys. In the menus, mouse buttons stand among the keyboard's inputs. Only targeting takes them. | `input/bindings.ts` |
| **Keys of "Shared keyboard"** | 7, 8, 9 and 0 for the strategies, and T F V G to move. A saved copy from before this gets them too. | `profiles.ts`, `SECOND_TARGETING` |
| **"Standard" and "Shared keyboard" at one keyboard (provisional)** | I J K L are the first's keys for moving around the grid (GDD 6.3) and the second's keys for playing. A key that someone else here plays with only plays. So the first player chooses with 1 to 4 and the mouse, or rebinds. The lobby warns only about inputs that act twice. | `playScreen.ts`, `seatControls.ts` |
| Who has the mouse at first? | Local player 1. It can be changed in the lobby and under "Player profiles". If its owner isn't playing, the first local player has it. | `app.mouseOwner` |
| Two players | There is nothing to choose, so targets are neither shown nor taken | `simWorker.ts` |

### Display

| Question | Choice | Where |
| --- | --- | --- |
| **Who counts as an attacker? (provisional)** | A living opponent whose garbage waits for the player, on the way or about to land. Not everyone who aims at them: with Even that is often everybody. | `Match.attackers` |
| How do target and attacker differ? | A whole frame in the player's color, and red corners with a red name. The strategy and target stand with the player's name, in the same color. | `render/boardRenderer.ts`, `drawMark` |
| How much larger? | Up to twice the space of the others in the grid, as long as every other opponent keeps at least 60% of their size and their name. Where the grid leaves no room to grow, the others shrink to 75% instead. No opponent's board gets larger than a local one. | `render/boardLayout.ts`, `enlarge` |
| How often do sizes change? | At most twice a second, or at once when a player here chooses. The frames and corners always change at once. | `playScreen.ts`, `RESIZE_FRAMES` |
| A target or attacker at the same computer | Marked, but not enlarged, because local boards are the largest already | `boardLayout.ts` |

## Issue 33: Online with several guests

Choices marked **(provisional)** wait for the owner.

### Rooms

| Question | Choice | Where |
| --- | --- | --- |
| How does the host open the room? | "Guests" in the lobby. Selecting it again closes the room, and says how many players that sends away. | `lobbyScreen.ts`, `GUESTS_ITEM` |
| Which seat does a guest get? | A new one at the end. Nobody has to free one first, but whoever sat here to wait for a friend has to be removed. | `net/hostRoom.ts`, `greet` |
| Can somebody join during a match? | Yes, see [Issue 36](#issue-36-spectators-and-joining-during-a-match) | `greet` |
| What if a guest removes their last player? | They stay in the room and watch, see [Issue 36](#issue-36-spectators-and-joining-during-a-match) | `net/lobbyActions.ts` |
| **What if the host removes a guest's last player? (provisional)** | The guest is out of the room and is told so. They can come back with the code. Spectators, who have no player to remove, stay. | `hostRoom.ts`, `dismiss` |
| **Are guests' seats remembered? (provisional)** | No, only the host's players and CPUs. Before, a guest's seat became one for a person at the host's computer, which made up to 8 players that nobody had asked for. | `core/room/lobby.ts`, `rememberedSetup` |
| Can the host choose or get ready for a guest? | No. They can only remove them. | `net/lobbyActions.ts` |
| Do quick presses in the lobby all count? | Yes. The screen shows each press at once, and the next one goes on from there. Before, a press made before the last one's answer repeated it: two on "First to" took off only one. | `net/lobbyForecast.ts` |
| What if the host refuses, or somebody else changed something meanwhile? | The host's answer counts, and the screen shows it. Changes to different things all stay. For the same thing the last one to reach the host wins. | `lobbyForecast.ts`, `RoomState.answered` |
| What if seats move up while a press is on its way? | It is for the person who sat there, never for the one who does now | `lobbyActions.ts`, `seatNow` |
| Who paused? | Everyone reads the player's name, or "the host" | `onlineRoom.ts`, `pausedBy` |
| A guest who leaves during a match | The others go on without them, see [Issue 35](#issue-35-going-on-without-a-missing-player) | `hostRoom.ts`, `loseGuest` |

### Rounds

| Question | Choice | Where |
| --- | --- | --- |
| What does a guest get? | One message with everything new: garbage, the other seats' inputs, who is out, targets and checksums. Nothing is sent per seat. | `net/protocol.ts`, `play` |
| **How often? (provisional)** | 60 times per second up to 8 players, 30 up to 16, 20 up to 24, and 15 beyond. A round of 99 then shows others up to 50 ms later, and most of its bytes are inputs instead of headers. Own boards never wait. | `net/onlineRound.ts`, `ticksPerMessage` |
| When is a frame judged? | Once every seat that isn't out has played it. Whoever is out holds up nothing, even if their computer falls silent. | `onlineRound.ts`, `judge` |
| **How does a computer that fell behind catch up?** | Alone, as the owner's story 42 wants. It plays one extra frame every 4 ticks while it is 30 or more behind, so 25% faster, and otherwise every 15 ticks, from 2 frames on. After a freeze of 4 seconds that takes about 20 seconds. Everyone else plays on at normal speed. | `onlineRound.ts`, `isExtraDue` |
| **Whom does it catch up with?** | A guest with the host. The host with the guests, once more than half of them are ahead, so one fast clock hurries nobody. | `isExtraDue` |
| How is that measured? | A guest estimates it, less whatever a slow connection could explain. The host counts only frames that it has already heard of. If both estimated, they would hurry each other on. So a host may stay behind by as long as a message takes. | `onlineRound.ts`, `Peer.measure` |
| A computer that can't keep up at all | Falls further behind. Once it is 5 seconds behind, the existing limit makes everyone wait for it. | `MAX_LEAD` |
| How much does the host keep for repairs? | The last 10 to 20 seconds of each board, instead of the whole round for up to 99 boards. Boards are compared once a second, so an error is found long before. | `onlineRound.ts`, `SNAPSHOT_FRAMES` |
| Many boards to repair at once | One every 10 ticks, so that the host keeps playing | `onlineRound.ts`, `REPAIR_TICKS` |
| A guest asks for a board that the host is already repairing | Once is allowed if the host found the error itself, because both can find it at the same time when that player goes out. Whoever asks more often is put out. | `Peer.mayAskAgain` |
| Do older versions play along? | No. The messages of a round are new, and so are the host's answers in the lobby. `PROTOCOL_VERSION` was raised. | `net/protocol.ts` |

### Limits

| Question | Choice | Where |
| --- | --- | --- |
| **How many guests? (provisional)** | 198 computers: 99 with a player each and as many that watch. The GDD sets no limit for spectators. | `protocol.ts`, `MAX_GUESTS` |
| Do callers take guests' places? | No. 16 may be connected without having said anything, on top of the guests. | `net/node/sockets.ts`, `ServerLimits` |
| A guest who floods the host with messages | Put out after about 1,200 more than play needs. That is 10 seconds of catching up after a gap. | `ServerLimits`, `messagesAhead` |
| Message size | A guest's have at most 8 KB. A host's have at most 256 KB, because a full lobby and a whole board are long. | `protocol.ts` |

## Issue 34: Disconnects and coming back

Choices marked **(provisional)** wait for the owner.

### Pausing

| Question | Choice | Where |
| --- | --- | --- |
| What counts as a disconnect? | A connection that breaks off, or 2 seconds in which nothing at all arrives. The game sends a sign of life four times a second, also in the lobby and in pauses. | `net/link.ts`, `net/node/sockets.ts` |
| **Whose disconnect pauses? (provisional)** | That of every computer with a seat in the match, as GDD 5.4 says, even if all its players are already out or only watch a tiebreak round. A computer without a seat pauses nothing. | `net/hostRoom.ts`, `updatePause` |
| From when do the 5 seconds count? | From the pause, by the host's clock, until everyone is back | `LONG_BREAK_TICKS` |
| **Somebody else is lost during that pause or its countdown (provisional)** | It is still the same pause. The countdown stops, and the 5 seconds go on from the first loss. | `updatePause` |
| **A disconnect while someone has paused (provisional)** | The 5 seconds count from the disconnect. Afterwards the player's own pause still holds. When it ends, the countdown follows, because play was interrupted as well. | `updatePause` |
| **Pausing during a countdown (provisional)** | Possible for anyone who may pause. The countdown then starts again from its beginning. After a long break the host has to resume again. | `updatePause` |
| An ordinary pause | Still ends at once, without a countdown. GDD 5.4 has one only for disconnects. | `setPaused` |
| **Someone is away when a round begins (provisional)** | The round begins paused, before its first frame, and its 5 seconds count from there. That goes for a rematch too. | `startRound` |
| Who stays away for good | The host can kick them, see [Issue 35](#issue-35-going-on-without-a-missing-player) | `drop` |

### Coming back

| Question | Choice | Where |
| --- | --- | --- |
| How does the host know a computer again? | By a random token of 128 bits, which it got when it joined. It is kept in memory only, so a game that was restarted joins as a newcomer. | `greet`, `takeBack` |
| Guessing a token | Refused after the same checks and waits as a wrong room code. The room code is needed too. | `greet`, `node/sockets.ts` |
| Where do one's own boards go on? | At the last frame played there. What the host hadn't heard is played again on its copy, so nobody loses what they did during the 2 silent seconds. | `net/onlineRound.ts`, `arrive` |
| How long does a guest try? | Until it is in, the host refuses it, or its players give up. About every 0.7 seconds. | `app/app.ts`, `reconnect` |
| **A disconnect in the lobby (provisional)** | The seat waits there too, marked "Connection lost" and not ready. The host can remove it. | `loseContact` |
| Coming back before the host has noticed the loss | Counts as a loss and a return, so there is a short pause with its countdown | `takeBack` |
| Closing the game's window | Says goodbye now. Otherwise guests would go on trying to reach a room that is gone. | `app/main/roomBridge.ts` |
| Do older versions play along? | No, `PROTOCOL_VERSION` was raised | `net/protocol.ts` |
| A message that is too long | Breaks the protocol, instead of counting as a lost connection | `node/sockets.ts` |

## Issue 35: Going on without a missing player

Choices marked **(provisional)** wait for the owner.

### Falling by order

| Question | Choice | Where |
| --- | --- | --- |
| On which frame does somebody fall who is kicked, lost or gone? | On the first one that the host hasn't had from their computer. They don't play it, and their board stays as it was. All computers and replays use that frame. | `core/seat.ts`, `eliminateSeat`; `net/onlineRound.ts`, `eliminate` |
| **Somebody else had already topped out on a later frame (provisional)** | The one who was lost still falls first, because positions go by frames. It can only happen within the last seconds before the pause. | `eliminate` |
| Two who are kicked one after the other | The second falls at least one frame later, so they never share a position. If their computer had played less than that, they play the missing frames without pressing anything. | `eliminate`, `afterOthers` |
| Lost together, with "eliminate instead of pausing" | They share a position. So do all who are still away when a round begins, from whichever computer, because all of them fall on its first frame. | `hostRoom.ts`, `eliminate` |
| **Several who leave together from one computer (provisional)** | They share a position too, since they go at the same moment (GDD 5.3) | `loseGuest` |
| **The only one left to win is away as well (provisional)** | The round ends without waiting for them, and they win it | `eliminate` |
| **A kick leaves only one player who is still in the round (provisional)** | There is no countdown and nothing to resume. The round ends as soon as that player has played as far as the one who was kicked. | `updatePause`, `isDecided` |

### Out of the match

| Question | Choice | Where |
| --- | --- | --- |
| Points for the round in which somebody is kicked | They get those of their position, and keep all that they had. The others' points go by everyone who started the round. | `core/room/series.ts`, `recordRound` |
| Can somebody who was kicked still win? | No, not even with the most points or enough round wins. In Placement the best of the others does, and First-to goes on until one of them has enough. | `settle` |
| **Their points reach the target score (provisional)** | The match still ends after that round | `recordRound` |
| Only one player is left | They win the match at once, also between rounds, and stand first in the standings, whatever the points | `lastLeft`, `standings` |
| **The last ones all go at the same moment (provisional)** | The best of the latest round win | `lastLeft` |
| A player who was tied for the lead is kicked | The others who were tied go on. One alone wins without another round. | `settle` |
| Kicking somebody whose board is already full, or who only watches a tiebreak round | Possible, because they hold up play too. They get no new position. | `drop` |
| **Coming back after a kick (provisional)** | They watch the rest of the match and have their seat again in the next one. If they are still away when the lobby opens or a rematch begins, the seat is gone and so is their place in the room. | `staying` |
| Leaving, or being put out for a broken message | As with a kick, but nothing pauses. The seat is gone after the match. | `loseGuest` |
| **A pause by somebody who has gone (provisional)** | It ends, because nobody should have to end it for them. Somebody who was kicked can't pause any more. | `eliminate`, `mayPauseOnline` |
| **A rematch when only one player is still there (provisional)** | The lobby opens instead | `rematch` |

### The option and the screens

| Question | Choice | Where |
| --- | --- | --- |
| Where is the option? | In the lobby of an open room, as "Lost connection: Pauses the round / Eliminates the player". It is part of the match setup: everyone sees it, a change clears guests' readiness, and it is remembered. Off at first. | `LobbySetup.eliminateAbsent` |
| Does a very short break count? | Yes, every lost connection does. A computer that is back after a second still watches until the next round. | `loseContact` |
| Kicking with the option on | Possible while the game is paused. Without a kick they are in every round, and fall at once if they are away. | `pauseOf` |
| Where does the host kick? | On the pause screen, with one entry for each player who is away. "Options" has the focus at first, so nobody is kicked by a key that was meant for the board. | `ui/screens/pauseScreen.ts` |
| What the standings show for those who are out | "Out" instead of the points of a round that they weren't in | `ui/standings.ts` |
| Do older versions play along? | No, `PROTOCOL_VERSION` was raised | `net/protocol.ts` |

## Issue 36: Spectators and joining during a match

Choices marked **(provisional)** wait for the owner.

### Taking a seat or watching

| Question | Choice | Where |
| --- | --- | --- |
| How does somebody join as a spectator? | "Join as: Player / Spectator" on the join screen. Player is the default. | `joinScreen.ts` |
| How do guests switch in the lobby? | "Only watch" gives up all seats of their computer. "Add a player here" takes one again (called "Add a player" since [Issue 99](#issue-99-the-lobby-in-two-halves-and-side-panels)). Removing the last player does the same as "Only watch". | `lobbyScreen.ts` |
| **Do spectators who joined during a match get a seat by themselves? (provisional)** | Yes, when the lobby opens after the match, if there is one and they joined as a player. Whoever joined as a spectator goes on watching. | `net/hostRoom.ts`, `seatWaiting` |
| **A rematch while somebody waits for a seat (provisional)** | Opens the match setup instead, and both sides are told so beforehand. GDD 5.1 lets newcomers watch only "until the next one starts", and nobody may start without having been ready. | `hostRoom.ts`, `handle` |
| **Joining a lobby with 99 players (provisional)** | Refused as before for a player, with the hint that a spectator may still get in. Nobody is made a spectator without asking for it. | `greet` |
| **Can the host put a spectator out? (provisional)** | No, only by closing the room. The "Guests" row says how many there are. | `lobbyScreen.ts`, `guestsText` |
| Do guests see who watches? | No. Only the host sees how many. | `RoomState.watching` |

### During a match

| Question | Choice | Where |
| --- | --- | --- |
| What does a spectator see? | The grid with all boards, names, scores, targets of the others, standings and results, as an eliminated player does | `playScreen.ts` |
| What does pressing pause do for them? | It opens a menu with the options and the way out. Play goes on behind it. | `watchScreen.ts` |
| Who counts as watching? | Everyone at a computer without a player in the match. That includes a guest whose players were all kicked and who came back, for the rest of the match. | `net/room.ts`, `seatsInMatch` |
| **A guest who plays while only the host can pause (provisional)** | Their pause input opens the same menu, titled "The round goes on". Their board plays on without input meanwhile. | `input/seatControls.ts`, `asksForMenu` |
| **Two players at one computer, one of them kicked (provisional)** | The kicked one's pause input does nothing. The other one can pause, and the pause screen has the way out. A menu would take away the input of whoever still plays. | `asksForMenu` |
| A spectator who asks the host for a pause, readiness or a game | Ignored, because the request may only have come too late. Inputs and targets in a round put them out, since no working game sends them. | `receiveFromGuest`, `OnlineRound.receive` |

### Connections

| Question | Choice | Where |
| --- | --- | --- |
| A spectator is lost | Nothing pauses and nobody is told. They get back in by themselves, and see every board as it stands then. | `updateAbsent` |
| **How long is a lost spectator's place kept? (provisional)** | Until a newcomer needs it, with 198 computers in the room | `freeComputer` |
| **A connection too slow for the round (provisional)** | It is broken off once 1 MB waits for it, and the guest comes back to the boards as they are then. That is about 2 minutes of a round of 8 players or 40 seconds of one of 99. All 99 boards take 0.13 MB. The limit holds for players too, whose slowness already makes play wait after 5 seconds. | `net/link.ts`, `MAX_BACKLOG` |
| Boards that need a repair | Players' come before spectators' | `onlineRound.ts`, `repairNext` |
| Do older versions play along? | No, `PROTOCOL_VERSION` was raised | `net/protocol.ts` |

## Issue 32: 99 players on one computer

The GDD leaves these open. Choices marked **provisional** wait for the owner's word.

| Question | Choice | Where |
| --- | --- | --- |
| **What if a CPU's thinking isn't done in time?** | The simulation does that search itself, spread over the last 2 frames before the CPU acts. The CPU never waits or plays differently. | `core/cpu/thought.ts` |
| Which search does a thread do first? | The one whose CPU acts first. On a swap 99 CPUs ask at once, and in the order of their seats the most urgent ones came too late. | `core/cpu/cpuThreads.ts` |
| How many threads think? | Up to 8, and one fewer than half of the machine's threads if that is less, but at least one | `app/sim/cpuThreads.ts` |
| When does a round start while the threads warm up? | Once they are ready, or after 1.5 seconds. They start when a CPU gets a seat, so normally nobody waits. The same goes for an online host. | `app/sim/cpuThreads.ts`, `warmedUp` |
| Adding CPUs in bulk (**provisional**) | A side panel "CPU players", from "All CPUs" in the lobby: how many, add or remove 10, fill the room, remove all, and one level and game for all | `ui/screens/cpusScreen.ts` |
| Which CPUs go first? | The last ones in the list. People keep their seats. | `lobby.ts`, `setCpuCount` |
| "A mix of all" games | CPUs take turns over every game and preset, or in Fusion over every combination | `cpusScreen.ts` |
| How does nobody scroll past 99 rows to start? | "Start" is always in view under the list, and one press of Tab or RB away from it, since [Issue 99](#issue-99-the-lobby-in-two-halves-and-side-panels) | `ui/screens/lobbyScreen.ts` |
| How does the host find who isn't ready? | The text beside "Start" counts who is and names up to three who aren't. Selecting it goes to the next one who isn't. | `lobbyScreen.ts` |
| When does a board become an outline? | Below 4 pixels per cell. The falling piece stays visible. | `render/boardRenderer.ts`, `OUTLINE_CELL` |
| Who may change CPUs in bulk online? | Only the host. Guests' readiness is taken back, as after any change of the setup. | `net/lobbyActions.ts` |
| Do older versions play along? | No, `PROTOCOL_VERSION` was raised | `net/protocol.ts` |

## Issue 37: Step 7 playtest

These settle how the playtest judges more than two players. They change no rule of the game.

| Question | Choice | Where |
| --- | --- | --- |
| How are targeting strategies compared? | Between equal CPUs with the same game that differ only in their strategy. Every strategy plays in every seat equally often. Among 99, each also gets every game equally often. | `tools/playtest/step7.ts`, `compareTargeting` |
| What do CPUs target in play? | Even, always. Only the playtest gives them other strategies. | `core/match.ts` |
| What is a win rate worth among many players? | The report also gives the mean finishing position, because with 99 players a win is too rare to compare. 100 is always first, 50 is chance. | `tools/playtest/crowds.ts` |
| Rounds won by several together | They count as nobody's win, and those who share a position get the middle of the places they take up | `crowds.ts`, `compareGroups` |
| What goes wrong online, and when? | Everything in `TROUBLES` happens in every round, at random moments that follow from the seed: short and long breaks, silence, a pulled cable, a kick, leaving, a pause, a spectator and a late player | `tools/playtest/playRoom.ts` |
| Does a difference in strength between games or strategies fail the playtest? | No. It is reported, and the owner judges it. | `tools/playtest/report.ts` |
| **Blob and Even (open, for the owner)** | Left as GDD 5.2 and #29 have it. Blob players almost never win among three or more. Even counts garbage after the matchup percentages, which costs Blob 30 to 40 places in 100: at level 3 among 8 players it wins none of 80 rounds with Even and 25 with Random. Alternatives: count garbage before the percentages, which changes one line and every recorded round with three or more players; percentages of their own for more than two players; or nothing. | `core/targeting.ts`, [report](reports/step-7/README.md#games-against-each-other) |
| Garbage from nobody in the target check | Doesn't count for Even, as in the game. The benchmark has such garbage. | `tools/playtest/crowdRules.ts` |
| How is a record put together from runs on two commits? | By whole cases, with the plan's seeds. Only cases that the newer commit changes are played again, and a sample of the others is compared with their recordings. | `tools/playtest/combine.ts` |

## Issue 40: Swap against CPUs and online

| Question | Choice | Where |
| --- | --- | --- |
| How does a CPU move between its boards? | It plays each with its game's own planner, as if it were the only one. It doesn't prepare for a swap or play for swap combos. | `core/cpu/cpuPlayer.ts`, `SwapCpu` |
| What does it do right after a swap? | It looks at the board anew and thinks for as long as over a new piece, at every level. What it had planned there before is forgotten. | `CpuPlayer.lookAgain` |
| And on the frame that a swap begins with? | It lets go of everything, because that frame is played on a board it doesn't see as active yet | `SwapCpu` |
| Mistakes and preferences | Each board has its own random stream, so a CPU chooses differently on each | `createSeatCpu` |
| Which interval does the benchmark use? | The shortest, 10 seconds, because then most boards go on after they were left | `tools/benchmark/lineups.ts` |
| What do guests hear about garbage? | In Swap also which board it came from, which board its units count for, and the attack at its original strength. Every computer works out for itself what it is worth after a swap. | `net/protocol.ts`, `GarbageRow` |
| What does a guest get who comes back or begins to watch? | All boards of every player, with garbage that is still on its way in the same form as during play | `net/protocol.ts`, `state` |
| Is a swap announced online? | No. It follows from the round frame, which is the same for everyone. | `core/swap.ts`, `activeBoard` |
| What does a repair send? | All boards of the player at once, because a board that was left goes on by itself and can differ too | `net/onlineRound.ts` |
| Can an older version play along? | No. `PROTOCOL_VERSION` was raised. | `net/protocol.ts` |

## Issue 41: Step 8 playtest

These settle how the playtest judges Swap. They change no rule and no number of the game. The results are in the [step 8 report](reports/step-8/README.md).

| Question | Choice | Where |
| --- | --- | --- |
| What are a short and a long interval? | 10 and 120 seconds, the ends of the range in GDD 4.2, beside the default of 30 | `tools/playtest/step8.ts`, `INTERVALS` |
| At which interval must a CPU level beat the one below? | At all three, for each of the 11 sets of games by itself. Between equal CPUs, every round at 10 seconds gets past a swap. At 120 about two in three don't, so those steps mostly compare the first game of the set. | `step8.ts` |
| Do both players of a level step have the same games? | Yes, in the same order and on the same presets, so that only the level differs. The set starts with another game at each interval. | `step8.ts` |
| And equal CPUs? | Each has the set in another order, so that different games meet | `step8.ts` |
| Which seeds? | From 8000001 for the record and from 8100001 for the trial, which has the same cases with fewer rounds. #40 used 4000001 onwards. | `RECORD_SEED`, `TRIAL_SEED` |
| How many rounds has a level step? | 100, but 400 where the higher level won under 75% of the trial's rounds and 200 where it won under 85%. The trial had 30 rounds of each step up to level 3 and 40 of each one above, which were played again after #58's last fix to Tetra. So a real lead gives an interval above 50%, and a missing one still fails. | `STEP_ROUNDS`, `CLOSE_STEPS` |
| In which order is the record played? | Cases where a percentage counts that the owner may still change come last, as a plan of their own, so that only they are repeated after a change. They are chosen from the finished plan, so all seeds and rounds are fixed beforehand all the same. | `step8.ts`, `OPEN_PERCENTAGES` |
| What counts as a swap combo in the report? | One that got at least 25%, which the first clear on another board gives. Each is counted once for every bonus it reached. | `swapUse.ts` |
| Does it matter for passing how often swap combos happen, or which games win? | No. It is reported, and the owner judges it. | `report.ts` |

## Ticket 42: Fillers in Fusion

| Question | Choice | Where |
| --- | --- | --- |
| When does a filler come? | Every piece has a chance of 1 in 10 to be one, by a roll of its own. So the share counts all pieces, and two fillers can follow each other. | `dealHelpers`, `FUSION_RULES.piecesPerHelper` |
| Do players get the same fillers? | Yes, with the same games, as for the bag's pieces | `helperStream` |
| One block or two? | Equally often, whatever the game | `dealFiller` |
| Two blobs or two capsule halves | An ordinary blob pair or capsule, which plays as usual. It only counts as a filler for the share and the look. | `kindOf` |
| Which Tetra block? | The color of the I piece for all of them. The color has no effect on play. | `FILLER_TILES` |
| How do they turn? | Two Tetra blocks turn and kick like a capsule, and two panels trade places. Turning one block changes nothing, but counts as a turn for the lock delay, like turning an O. | `ONE_BLOCK`, `TWO_BLOCKS` |
| Opener protection | A filler counts as a placement | `core/seat.ts` |
| CPUs | The planner needed no rule for fillers: it tries every place, as for other pieces | `fusionPlanner.ts` |
| Do older versions play along? | No, `PROTOCOL_VERSION` was raised | `net/protocol.ts` |

## Ticket 43: Shifters in Fusion

| Question | Choice | Where |
| --- | --- | --- |
| Which shape does a shifter start with? | Any of the chosen games', evenly, so that someone who never changes it keeps equal shares. The order of the changes is that of the chosen games. **Provisional.** | `dealShifter` |
| Which shapes? | One piece of each chosen game: any of the 7 tetrominoes, and any colors | `dealShifter` |
| How does the new shape come in? | As it was dealt: unturned, at the same height, and as far from where it would appear as the last shape was. A wider one moves in from the wall, since a wall isn't what the GDD means by no room. **Provisional.** | `tryShift` |
| Does a change on the ground buy time? | Yes, like a turn, with the same limit | `fusionBoard.ts`, `step` |
| While swapping panels | The frozen piece doesn't change | `fusionBoard.ts`, `step` |
| In hold | It keeps the shape it showed, and can be changed again once it is back in play | `hold` |
| How is it recognized? | A white outline, with its other shapes small beside it, the next one first. Ticket 44 has the final look. | `boardRenderer.ts` |
| Sound | The one for turning | `matchSounds.ts` |
| CPUs | At every level, all shapes are options like any other placement | `fusionPlanner.ts`, `Shapes` |
| Do older versions play along? | No, `PROTOCOL_VERSION` was raised | `net/protocol.ts` |

### Why CPUs lost to random buttons in Blob + Panel

The test against random buttons failed for this combination at different levels with every new deal. It is the only combination of those tried where that happens.

- **Random buttons aren't weak here.** They leave tiles lying, and with four colors and matches of three, chains of 4 or 5 happen by accident. In the lost rounds they sent about 100 to 500 units.
- **The CPU had nothing to send back.** It spent every small match at once, for the room it made, even on a nearly empty board. About as many clears as its opponent's sent about a tenth of the garbage. Then 100 or more units landed on it.
- **The fix:** below the high stack, and with at least 7 colored tiles on the board, a color match is worth its attack only (`CHAIN_TILES`). With fewer tiles, two links aren't possible and it clears as before. Full lines count as before.
- **Tried without effect:** rewarding cleared garbage, punishing garbage on the board or on colors, and counting waiting garbage as height. Never counting the room on a low board helped most, but then CPUs leave the only useful clear on a nearly empty board, which the tests for fillers, shifters and swaps rule out.

## Ticket 44: Fusion that is easy to follow

Only the display changed. The rules, their timing and `PROTOCOL_VERSION` are as before. All of these are **provisional** until the owner has played with them.

| Question | Choice | Where |
| --- | --- | --- |
| How do the games differ on small boards? | Below 10 pixels per cell, Tetra fills its cells, blobs are round, capsules have a white rim, panels a white middle, viruses are crosses and garbage is a small grey block. Each is painted at the very size it is shown, so that they still differ at 3 pixels, the size with 99 players in the smallest window. Boards of a single game keep their flat colors. | `drawFamiliarSmallTile` in `assets/drawn/familiarTiles.ts`; the color-blind look has `drawSmallTile` in `smallTiles.ts` |
| How do viruses differ from blobs? | On a Fusion board they stand on a dark plate with bolts, because they never fall and Tetra pieces land on them. Capsule's own boards stay as they are. | `drawSolidBase` |
| How can sinking be followed? | The sinking piece carries arrows. What it crushes cracks and is pressed flat where it was, and waits in small above the board in the column where it will come back. Garbage cracks too, but doesn't wait there. | `BoardView.sinking`, the `piecesCrushed` event |
| And rain? | The rules put crushed pieces back at once. They are drawn falling for 14 frames, within the 18 frames before anything clears, and then have a white frame that fades for half a second. | `piecesReturned`, `render/boardEffects.ts` |
| What about crushed pieces without room? | They are lost, as before, and nothing marks it | – |
| When does the shared chain show? | From its first clear on, because the time to extend it counts from there. The bar is full until the clear has settled. When it is empty, the number turns pale: only a piece that is still settling can extend the chain. | `BoardView.sharedChain` |
| How does the swap meter run low? | From a quarter on it is orange and says SWAP LOW, then SWAP EMPTY. It has a line at every second. While swapping it also stands above the frozen piece, and both meters and the cursor blink when it is low. | `drawMeter` in `render/boardRenderer.ts` |
| How does a frozen piece look? | Under ice, with its colors showing through. Its ghost is hidden meanwhile, because it covered what can be swapped. | `drawFrozen` |
| Do Fusion boards need a cue of their own among other boards? | No. A match is Fusion for everyone or for nobody, so they never stand beside boards of a single game. | `boardOf` in `core/room/lobby.ts` |
| How is a shifter marked? | A badge with two circling arrows on each of its blocks, the white outline, and its other shapes small beside it, the next one first. The small shapes are hidden while it is frozen, because it can't change then. Blocks under 6 pixels have no outline, which would hide the piece. | `drawHelperMark`, `drawShapesBeside` |
| How is a filler marked? | A small plus on each of its blocks while it is in play, next or held. Once it has landed, its blocks are ordinary ones. | `drawHelperMark` |

## Ticket 45: Step 9 playtest

The numbers are in the [step 9 report](reports/step-9/README.md).

### Fusion CPUs

Three flaws of the planner made rounds between equal CPUs much longer than they are now. All were fixed before anyone looked at Fusion's numbers, as #46 asks. Apart from the preferences, which are decided, this is **provisional** until the owner has seen how the CPUs play now.

| Question | Choice | Where |
| --- | --- | --- |
| Does a clear go on with a chain that is still running? | Yes, if the piece can lock before the chain's time is over at the level's usual speed. It then counts as the next link. Before, the planner counted every clear as a first link, and left clears that would have made a chain longer. In practice only levels 4 and 5 are fast enough. | `RunningChain` in `fusionPlanner.ts` |
| And clears further ahead? | They still count as the first links of a new chain. Carrying the chain on through the look-ahead was no better in a small trial. Swaps don't count a running chain either: where the cursor is doesn't show until the piece is frozen. | `expand` |
| Do Fusion's CPUs have a preference of their own? | **The owner decided on 24 December: yes,** like those of the other games. This is final. Without one, nothing landed in the first 3 minutes between two level 5 CPUs in 9 of 11 combinations. #58 had left Fusion out because its CPUs weren't in its scope. All numbers of this playtest are with preferences. | `fusionPlanner.ts` |
| A shifter that has no room for its next shape, on the way to a later one | Left as it is: the CPU keeps trying where it stands, and drops the piece after 14 presses at the latest. In 198 rounds of CPUs that happened to 3 of 52,444 pieces, and it got to that drop for none. | `steer` |
| What does a CPU do while a swap's clear settles? | It waits. The board takes no buttons then, and a hold that was lost there put the wrong piece where another one was planned. People see it by the chain's bar, which stays full until then. | `isSettling` |
| Tried and left out | Letting waiting garbage land in the look-ahead, and counting no room for full lines: neither won more rounds. Saving up for lines of three and four lost most rounds in Tetra + Blob. Seeing chains that one more tile would set off won 32 of 40 rounds, but costs much more thinking time, is more than a fix, and didn't bring Tetra + Blob under 5 minutes. | |

### The playtest

| Question | Choice | Where |
| --- | --- | --- |
| Which seeds? | From 9000001 for the record and from 9100001 for the trial, which plays the same cases. Used up while looking for causes: 9150001–9160030. | `tools/playtest/step9.ts` |
| How many rounds per level step? | 100, half of them in each seat, and 400 for level 3 vs 2 in Tetra + Capsule. There both levels mostly lose to their own stack, and level 3 gets there sooner because it is faster. It won 27 of 40 rounds before the trial, 27 of 40 without raising, and 21 of 40 without looking ahead, so the look-ahead helps. | `CLOSE_STEP_ROUNDS` |
| What are "many players"? | Four with different combinations, 12 with all levels, and one round with 99 | `fullFusion` |
| Which rounds count for the length? | Those of #46's aim: both players with the same combination at the same level, 3 to 5 together, on one computer | `compareLengths` |
| When has a helper cleared something? | If any clear came before the next piece, including one that a swap made in between | `FusionUse` |
| How is a chain's length counted? | Once, by its last link: the links of one length less those one longer | `comparePlay` |

## Issue 50: The art of the four games

Only the display changed. All of this is **provisional** until the owner has seen it.

The rows on pieces, their colors and signs, and small boards describe what is now the **color-blind look**. The familiar pieces are the default again ([Two looks](#two-looks)). Boards, frames, menus, clocks and marks are the same in both.

| Question | Choice | Where |
| --- | --- | --- |
| What sets the games apart? | Material and place. Tetra is cut stone on a blue ruled board, Blob is jelly on plum with drops, Capsule is white shells on green with plus signs, and Panel is enamel buttons on brown stripes. Fusion's violet board mixes all four. Each frame has studs of its own. | `assets/drawn/` |
| How are colors told apart without seeing them? | Each has a sign: red a bolt, green a sprout, blue waves, yellow a sun, purple a moon. Light colors have dark signs and dark ones white signs. | `drawSign` in `drawn/shapes.ts` |
| The same signs in every game? | Yes, and the same five colors. In Fusion, a red blob, half and panel match each other, and now they say so. | `MATCH_COLORS` |
| Which colors? | Found by a search for the largest smallest difference (CIEDE2000) between any two, for normal sight and three kinds of color blindness. Before, blue and purple blobs differed by 2.3 for people without green cones, and two Tetra colors by 0.7 for people without red ones. Now nothing is under 13.5. | `drawn/palette.ts`, `tests/render/colors.test.ts` |
| Panel's old signs | Replaced. Heart, triangle, diamond, star and circle are the signs of the game that inspired Panel. | `drawn/panelTiles.ts` |
| Blob's old faces | Replaced. Round blobs with two large white eyes looked too much like those of the game that inspired Blob. Its garbage is a cracked pebble now. | `drawn/blobTiles.ts` |
| Tetra's old colors | Replaced. They gave each piece the color it has in many well-known versions. No piece has that color any more, and each has an engraved mark. | `drawn/palette.ts` |
| Viruses | Four creatures grown from the signs: a jagged one with bolts for horns, a ball of rays with three eyes, a one-eyed drifter with waving arms, and a sleepy bulb with leaves | `drawn/capsuleTiles.ts` |
| Linked halves | Rim and shine run through both, and a white clasp holds the middle. On small boards one rim runs around both. | `drawHalf`, `drawSmallTile` |
| Small boards of a single game | They now have the small signs of their game that Fusion's had, instead of flat colors | `tile` in `render/boardRenderer.ts` |
| Garbage about to land | Orange, at the bottom of the garbage bar. Until issue 100 its shape stood on the board, with an arrow beside it. | `drawGarbageBar` in `render/boardRenderer.ts` |
| The ghost | A little brighter, because dark colors were hard to see on the tinted boards | `GHOST` |
| Menus | Items about games show their icons. The title written on the games' tiles and the band of colors on every card went with issue 97. | `ui/gameArt.ts` |
| Swap's clock and combo | On round plates like the other things beside a board, until the owner had them moved (see [Swap's display](#swaps-display)). The icons on a Games row are in the order of play. | `drawClock` in `render/boardRenderer.ts` |
| Outlined stacks under 4 pixels | In the color of the game's frame with a lighter edge, instead of the same gray in every game | `drawOutline`, `OUTLINE_LIGHT` |
| Tiles of 4 to 9 pixels | Panel's mark is a shade of the panel's color, and Capsule's rim takes on some of the color under 8 pixels. The eye mixes all pixels of such a tile, and white and dark marks made two panels as close as 3.3. Now no two mixed colors of a game are closer than 8. | `drawn/smallTiles.ts`, `tests/app/artLook.test.ts` |

### Two looks

On 24 December the owner asked for the familiar pieces back, with the new ones as an option: "I need my familiar colors to play correctly." The new signs were distracting too.

| Question | Choice | Decided by |
| --- | --- | --- |
| What does everyone see at first? | The pieces from before this ticket: colors, eyes, signs, viruses and garbage | Owner |
| What does the option change? | "Color-blind look" in Options switches all pieces to the drawings of this ticket. Frames and board tints stay in both. | Owner |
| **The familiar look is close to the original games.** | This ticket had replaced Blob's eyes, Panel's signs and Tetra's colors for that reason too. They are the default again. **To weigh before a public release.** | Open |
| Where is it saved? | In the player profile, so that export and import carry it. The screen follows the profile of "Player 1 and playing alone". | Provisional |
| What about two players at one computer? | They share the screen and so the look | Provisional |
| Tiny boards in the familiar look | Plain squares in single games and small signs of each game in Fusion, as before. Under 4 pixels the stack is an outline in both looks. | Owner: as before |
| Marks over pieces, such as clearing, landing garbage and Panel's cursor | The same in both looks, as this ticket drew them | Provisional |

## Issue 51: The final pass

| Question | Choice | Where |
| --- | --- | --- |
| Which plans does `step-10` repeat? | Every plan whose rounds are for the record: steps 1 to 9, `step-8-matches`, `swap`, `panel`, `capsule-levels` and `balance`. Trials are left out, and so are `step-8-settled` and `step-8-waiting`, because `step-8` has their cases. | `tools/playtest/step10.ts`, `EARLIER_PLANS` |
| Fresh seeds | They start at 10,000,001, with 100,000 for each plan, so no round has been played before and none counts twice | `FIRST_SEED` |
| Can only some of it be played again? | Yes, five shares are plans of their own, split by what can still change: `versus`, `balance`, `swap`, `fusion`, and `open` for every round with one of the four attacks whose percentages are provisional | `SHARES`, `shareOf` |
| **Where do Fusion's rounds from steps 6 and 7 count?** | In `fusion`, not with their steps. A new value for Fusion changes them too. | `shareOf` |
| Must all shares come from one commit? | No, but nothing may change in between that the older shares use. The tool can't see that. In the final run, `fusion` came later than the other four, so 507 of their rounds were played again on its commit. All were identical. | [report](reports/step-10/README.md#playtest-of-all-steps) |
| **Which percentages are still provisional?** | Modern Tetra to Capsule (25%), Modern Blob to Blob (12%), Modern Blob to Capsule (33%) and Classic Capsule to Capsule (240%), until the owner has played. After a change, only `open` is played again. | `OPEN_PERCENTAGES` |
| **What happens with Fusion's length?** (#46) | No value changed. 5 of 11 combinations miss the aim, and no value tried fixes that: a smaller chain bonus helps the short ones, but makes others too long. Open for the owner to judge by playing. | [Fusion tuning](reports/fusion-tuning/README.md) |

## Issue 68: Versus balance per rule preset

Classic and Modern are tuned separately, with the rules and CPUs of #58. The targets are those of #24. Results are in the [report of that time](reports/versus-balance/per-preset/README.md). **#93 replaced the targets, set every same-game percentage to 100% and changed most of the others,** see [below](#issue-93-100-in-same-game-matches-and-balance-at-the-top-level). Every value here comes from CPUs, so all are **[Start]**. They were in the game until #93, and four stayed [provisional](#issue-51-the-final-pass) until the owner has played. Only matchup percentages changed.

**The receiver's preset alone picks the table** (#67), so the tables below are for a Classic and for a Modern receiver, whatever the sender plays. They were tuned with both players on the same preset. Mixed presets are neither tuned nor judged.

In the tables, wins are at levels 3 / 4 / 5 and medians over the three levels together. Numbers for the old and new values are from the final run, with 200 rounds per level. Those for other values are from tuning, with fewer rounds. **Modern Tetra vs Capsule was chosen again** after Tetra's levels 1 to 3 learned to dig (#63), from a scan of 60 rounds per level.

### Classic

Tetra → Blob (35%), Tetra → Capsule (75%) and Tetra → Tetra (100%) stay.

| Sender → receiver | Old | New | Reason |
| --- | --- | --- | --- |
| Blob → Tetra | 45% | 50% | Blob should send more. The median is 1:04, and Tetra wins only 18% at level 3, about as before (17%). |
| Blob → Blob | 10% | 15% | Blob should send more. It meets the length, with little room: 1:04. |
| Blob → Capsule | 33% | 45% | Blob should send more, and it won only 17% |
| Capsule → Blob | 60% | 45% | The same. Together, wins are at 56% and the median at 1:33. |
| Blob → Panel | 10% | 20% | Blob should send more, and it won no round |
| Panel → Blob | 40% | 10% | Blob needs this to survive: 73 / 63 / 33% in 4:04. Panel's attacks count for little here. |
| Capsule → Tetra | 200% | 175% | The smallest step that brought Tetra above 35% together (now 37%). Level 3 still misses: 1 / 31 / 80%. |
| Capsule → Capsule | 275% | 240% | Capsule should send less. 230% took 5:02, 240% takes 4:48. |
| Capsule → Panel | 40% | 150% | Capsule won 1% |
| Panel → Capsule | 60% | 45% | The same. Wins are at 51% together, but levels 3 and 5 miss: 86 / 60 / 8%. |
| Tetra → Panel | 25% | 120% | Tetra won no round. Old values took three quarters of its attack away. |
| Panel → Tetra | 100% | 90% | The same. Tetra now wins 35 / 51 / 57% in 2:16, inside every target. |
| Panel → Panel | 50% | 70% | Panel's CPU survives longer. 50% took over 5 minutes at every level, 70% takes 4:06 / 3:58 / 3:41. |

### Modern

Blob → Capsule (33%), Capsule → Tetra (200%) and Tetra → Tetra (100%) stay.

| Sender → receiver | Old | New | Reason |
| --- | --- | --- | --- |
| Tetra → Blob | 35% | 15% | Tetra won 77%, in 27 seconds |
| Blob → Tetra | 45% | 30% | Rounds have to last a minute: they take 1:33 now. Tetra wins 14 / 51 / 98%, and no pair tried met both levels 3 and 5. |
| Blob → Blob | 10% | 12% | Blob should send more. **This gives up the length: 0:50.** 10% meets it, exactly at the limit: 1:00. |
| Capsule → Blob | 60% | 90% | Blob won 86%. Wins are even now, but **the length misses: 0:51.** It was 0:54 before. |
| Blob → Panel | 10% | 25% | Blob should send more, and it won 1% |
| Panel → Blob | 40% | 35% | Together with the last one: 56 / 46 / 35% in 1:20 |
| Tetra → Capsule | 75% | 25% | Tetra won 99%. In the scan, 25% missed only level 5, with 63% together. **In the final run it misses more:** 20 / 83 / 99%, 67% together, in 4:59. It wasn't chosen again on the final seeds. At 20%, rounds took over 5 minutes in the scan, and at 30% Tetra won 74% together. |
| Capsule → Capsule | 275% | 200% | Capsule should send less. 185% took 5 minutes, 200% takes 4:38. |
| Capsule → Panel | 40% | 170% | Capsule won no round |
| Panel → Capsule | 60% | 50% | Together with the last one: 66 / 46 / 40% in 3:41 |
| Tetra → Panel | 25% | 40% | At 25% Tetra won 9% at level 3 and 35% together, in 6:07 |
| Panel → Tetra | 100% | 120% | Balances the last one: 22 / 75 / 84% in 4:51. Only level 5 misses. 170% against 65% had rounds of 0:45 at level 5. |
| Panel → Panel | 50% | 70% | The same as on Classic: 50% took over 5 minutes at every level, 70% takes 4:39 / 3:57 / 3:09 |

### Choices

| Question | Choice | Where |
| --- | --- | --- |
| **Which of the owner's wishes went before a target?** | "Blob sends more", in two Modern matchups. Blob vs Blob went from 10% to 12%, though 10% meets the length. Blob → Capsule stays at 33%, though 20% against 75% meets every target, because Blob would send about a third less per minute. | `DEFAULT_TUNING` |
| Where does Blob not send more? | Modern Blob → Tetra went down to 30%, because rounds were far too short. Blob still sends more there per minute (139 instead of 117), because it lives longer. In Modern Blob vs Capsule it sends less (107 instead of 145). | `DEFAULT_TUNING` |
| Did "Capsule vs Capsule sends less" cost a target? | No. But each player sends only 8% less per minute on Classic and 18% on Modern. In a run of 100 rounds per level, 200% on Classic sent 12% less, with a median of 5:38. | `DEFAULT_TUNING` |
| Why do levels 3 and 5 miss so often? | CPUs of one level gain differently from level to level (#53), and one percentage counts for all levels | – |
| Which saved tuning moves to the new defaults? | Any saved before this that equals the first defaults or those of #56 and #67 in every value. One changed value keeps them all, for both presets. | `renewTuning`, `DEFAULTS_VERSION`, now 4 |
| Can 12% and 240% be picked? | Yes. Each preset offers its own defaults and all old ones besides the usual steps of 5% up to 200%. | `TUNING_CHOICES` |
| Do older versions play along? | No, `PROTOCOL_VERSION` was raised | `net/protocol.ts` |
| How do tests of garbage rules stay valid when defaults change? | They set their own percentages. Only tests of the defaults name them. | `tests/support/percentages.ts` |

## Issue 88: Piece handling

| Question | Choice | Where |
| --- | --- | --- |
| **Default ARR, DAS, DCD and SDF** | 2.0, 10.0, 0.0 and 20×. The first three are Modern's own times in every game. Soft drop was 2 frames per row everywhere, which no single factor gives: 20× makes 2.1 in Modern Tetra and 1.5 in Modern Blob, Capsule and Fusion. | `DEFAULT_HANDLING` |
| **Do Classic's slower times stay?** | Not for people. Handling belongs to the player and is the same in every game, and Classic Tetra's interval of 6 frames is outside the ARR's range. A held piece now repeats faster in Classic (10 / 2 instead of 16 / 6 or 12 / 4). | `core/handling.ts` |
| CPUs | Have no handling. They play by the times of section 2, as before, so their strength and all balance results stay. | `matchHandling` |
| What does changing direction do while "Cancel DAS" is off? | The new direction takes over the DAS as far as it had come. If it was over, the piece goes on at the ARR after its first move. Letting go of both directions always ends it. | `FrameHandling` |
| Fractions of a frame | A move counts on the first frame at which it is due, and what is left over carries on. With an ARR below 1.0 there are several on one frame. | `FrameHandling` |
| What does DCD pause? | Automatic moves only, after a turn, and after a lock however it came about, because that is what lets the next piece slide off. A DAS that isn't over goes on. A new press moves at once. | `FrameHandling.notice` |
| **From when does DCD count after a lock?** | From the first frame on which the next piece can be played, and that frame is part of it. Blob, Capsule and Fusion settle for at least 18 frames in between, so counted from the lock a DCD of up to 18.0 did nothing there, nor one of up to 1.0 in Tetra. Tetra's clear delay of 20 frames (#105) counts the same way. A DAS that ends in the meantime is paused too. In Swap the next piece may be on another board. | `FrameHandling.takeMoves` |
| Soft drop above a row per frame | Falls several rows, also when speed has grown in long rounds. CPUs keep one row per frame. | `core/falling.ts`, `fall` |
| Fast soft drop on Classic, where a failed step locks | The piece never locks on the frame it lands on. With infinity it locks on the next one if soft drop is still held. | `fall` |
| When is speed "very high" for "Prefer soft drop"? | When soft drop is faster than a row per frame. Below that, a piece moves before it falls, as always. A piece on the ground moves first in any case, so it can go off a ledge. | `fallsFirst` |
| Which 6 frames block hard drops? | Those after the one with the lock, also on the next board in Swap. In Blob, Capsule and Fusion the board still settles then, and after a clear Tetra waits for longer too (#105), so it changes nothing there. A press in that time is lost. | `GUARD_FRAMES` |
| **When does a change count?** | From the next match on. A match keeps what its players had at its start, through all rounds, so one setup describes it, also for a replay. Playing alone, every round is a match. | `LocalRoom`, `HostRoom` |
| Does a change in the lobby take readiness away? | No. It is the player's own and changes nothing for the others. | `RoomState.handling` |
| A player whose computer sent nothing yet | Has the defaults | `HostRoom.startMatch` |
| Steps in the menu | Left and right change 0.1 frames or 1×, and selecting adds 1.0 frame or 5× and goes around, so that a mouse can reach the whole range | `handlingScreen.ts` |
| Profile files | Carry the handling, still as version 1, because older versions just leave it out. A wrong value becomes its default. A wrong shape refuses the file. | `shared/profileFile.ts` |
| Do older versions play along online? | No, `PROTOCOL_VERSION` was raised | `net/protocol.ts` |

## Issue 83: 180° turns in Fusion

| Question | Choice | Where |
| --- | --- | --- |
| What is a half turn of Panel's row of three? | The same as two turns in one direction, so 1 2 3 becomes 2 3 1. A row has only three places to turn to, and reversing it would add orders that turning can't reach. | `step` in `fusionBoard.ts` |
| And of a filler of two panels? | They trade places, as with any turn. Two turns would change nothing. | `step` in `fusionBoard.ts` |
| Rotate 180° together with another turn on the same frame | They add up, as in Modern Tetra and Blob. A full circle is no turn: clockwise and 180° for a row of three panels, either way and 180° for two of them. It makes no sound and wins no time on the ground. For a filler of one block every turn is a full circle. | `step` in `fusionBoard.ts` |
| Rotate 180° while Swap is held with an empty meter | Does nothing, like the other turns | `step` in `fusionBoard.ts` |
| Rotate 180° on the ready-made "Shared keyboard" | O, which also swaps panels, just as U turns and swaps | `shared/profiles.ts` |
| A saved profile that already uses Q or LT for something else in Fusion | It gets the default anyway, so one press does both. The bindings screen shows this, and either can be removed. | `shared/profiles.ts` |
| Do CPUs use it? | Not yet. They still tap twice, so their strength stays as measured. | `fusionPlanner.ts` |

## Issue 85: Raising in Panel while the button is held

| Question | Choice | Where |
| --- | --- | --- |
| How fast? | As before, 16 frames for a row, but only on frames with the button held. What rises beyond a whole row is kept, so holding on never jumps. | `panelBoard.ts`, `rise` |
| **A press during a clear or chain** | Does nothing by itself. Only a button that is still held afterwards raises then, and ends the pause. This replaces the remembered press of issue 60. | `rise` |
| **A button still held after its own row has cleared** | Goes on raising after the clear. Issue 60 wanted a new press, because a row came in whole. Now the player just lets go. | `rise` |
| A tap | Ends the pause and brings the stack up by a sixteenth of a row | `rise` |
| **How does the CPU raise?** | It keeps Raise down until the row is in, and thinks and swaps on meanwhile, as a person can. A first version waited for the row before it decided again: the others' share of the wins at levels 3 to 5 went from 51% to 60%. | `panelPlanner.ts`, `keepsHolding`; `cpuPlayer.ts`, `kept` |
| When does the CPU let go early? | When a clear begins, when the stack is held up, or when waiting garbage would bring it above `RAISE_LIMIT`. Before, a raise under way couldn't be stopped. | `keepsHolding` |
| Did the CPU get weaker? | No. `pnpm playtest balance --case panel --rounds 40`, the others' share of the wins at levels 3 to 5, before → after: Classic Tetra 49 → 43%, Blob 53 → 59%, Capsule 50 → 49%; Modern Tetra 59 → 62%, Blob 46 → 50%, Capsule 51 → 48%. Each has 240 rounds and is uncertain by about 6 points. | – |
| Other games | Capsule and Fusion still raise a whole row per press, and so do their CPUs | – |
| Do older versions play along? | No, `PROTOCOL_VERSION` was raised | `net/protocol.ts` |

## Issue 89: Numbers under the boards

| Question | Choice | Where |
| --- | --- | --- |
| Where are they counted? | In the seat's state. Events on the screen would count twice after an online repair, and be lost on reconnecting. | `SeatState.tally` |
| Are they in the checksum? | No. Nothing depends on them, and the recorded two-player rounds keep their checksums. | `comparableSeat` |
| What is an attack sent, for APM? | What goes out to others: after cancelling one's own waiting garbage and after the matchup percentage | `tally.sent` |
| What is garbage cleared, for VS Score? | What was cancelled while waiting and what was cleared off the board. A garbage row in Tetra is 6 units, a gray piece in Blob or Fusion 1, and Panel's block counts as it turns into panels. Capsule's landed garbage is ordinary halves and viruses, so only its cancelled garbage counts. | `countEvent` |
| What stands for pieces in Panel's VS Score? | Swaps. With no pieces it would always be 0.0. In Swap, pieces and swaps of all boards count together. | `statsOf` |
| Which pace has Swap? | That of the active board's kind, over the time spent on such boards. Otherwise time on Panel would lower PPS. | `countFrame` |
| Do panel swaps in Fusion count? | No, only pieces | `countEvent` |
| When do the numbers stop? | When the player is out. Each round starts at 0. | `stepSeat` |
| How are points given? | By the table in GDD 7. Tetra's are the usual ones without levels, Blob's its own from GDD 2.2, and the others are built alike. | `pointsFor` |
| Who sees them? | Only players at this computer. Since issue 100 they stand at the lower left of the board, beside the garbage bar, or in a line under it where that is too narrow to read. | `placeBoards` |
| What do the results after playing alone show? | The same score, for every game. Before, only Blob had one. | `soloResultsScreen.ts` |
| Do older versions play along? | No, `PROTOCOL_VERSION` was raised, because repaired boards carry the tally | `net/protocol.ts` |

## Issue 91: Replays

| Question | Choice | Where |
| --- | --- | --- |
| **What marks a replay as outdated?** | `RULES_VERSION`, a number of its own that is raised when a round with the same inputs would go differently. `PROTOCOL_VERSION` also changes with messages and percentages, which would throw replays away for nothing. A test plays random rounds of every game and fails when the rules have changed without it. | `core/replay/replay.ts`, `tests/replay/rules.test.ts` |
| What if a change slips through? | The replay plays, and says at the end of a round that it went differently. The list always shows the result as it was. | `replayScreen.ts` |
| Can an outdated replay be played with the old rules? | No. It stays in the list with the reason until it is deleted or pruned. | `replaysScreen.ts` |
| **What does a recording hold?** | Setup, seed, everyone's buttons, targeting choices, and online also who fell by order and which garbage came late. CPUs' buttons are recorded, so changes to CPUs don't matter. | `RoundRecording` |
| **Who records online?** | The host, when it judges each frame. A guest sees others late and can't know when garbage counted. | `OnlineRound.recording` |
| **What do guests and spectators save?** | The host's recording, once the match is over. They ask for it in parts of 32 KB, and hold the next question until a part is there. So the match is the same everywhere, only whose boards are large differs. | `net/recordings.ts` |
| Somebody who joined late | Gets every round from the first on | `HostRoom` |
| When does a guest get no replay? | If the game is quit before it has arrived, usually within a second of the end, if the connection breaks for good, or if they were away from the end of the match until after a rematch began | `GuestRoom.takeRecording` |
| **Somebody leaves right after the match, or the host closes the room** | The others see it at once, but the connection stays open until the guest has the replay and hangs up. That may take 3 seconds after leaving, and 2 after closing the room, which a new room of the same host waits for. | `HostRoom.leavers`, `GuestRoom.finishUp`, `RoomServer.close` |
| Matches that are broken off | Aren't saved, whoever left. A match that goes on without somebody and ends is. | `HostRoom`, `LocalRoom` |
| Is a replay right after a repaired board? | Yes, as long as the guest's copy was the damaged one. If a fault of the host's own copy was repaired, the replay shows the round without that fault. | `OnlineRound` |
| When is it saved? | With the last frame, not with the results a moment later. The main process writes it beside, flushes and renames it before anything else, so closing the game right then loses nothing. | `SimRecorded`, `replayStore.ts` |
| Which one goes at the 51st? | The one saved first. The new match is written before the oldest goes, and always counts as the newest, even if the clock was put back. Damaged files count too. | `ReplayStore.save` |
| Compressed files? | No. Two players take about 6 KB for a minute, eight about 10 KB and 99 at most 110 KB, so 50 long matches stay in the megabytes. Plain JSON can be read and mended. | `writeReplay` |
| How fast is going to another place? | States are kept every 5 seconds, and at most 60 of them: beyond that the gaps double. With 99 players a jump then takes under a fifth of a second. A thread makes them ahead of play, in about 3 seconds for 2 minutes of 99 players. | `ReplayRound` |
| How large may a file be? | 64 MB. Anything larger counts as damaged. | `replayStore.ts` |
| Keys | Menu keys: Enter or Space plays and pauses, ← → go 5 seconds, ↑ ↓ change the speed, Page Up and Down the round, Home starts it anew, Escape opens the menu. On a controller Ⓐ, D-pad, LB and RB, Ⓧ and Ⓑ. No profile's bindings count. | `replayScreen.ts` |
| What comes after a round? | The next one, at the same speed, without the score in between. After the last one it stops. | `replayScreen.ts` |
| Whose boards are large? | Those of the players who were at this computer. Whoever only watched has everyone alike. | `ReplayPlayer.isOwn` |
| Music and sounds | As in play and at normal pitch, whatever the speed. Music waits while the replay does. | `replayScreen.ts` |
| Do older versions play along online? | No, `PROTOCOL_VERSION` was raised | `net/protocol.ts` |

## Issue 99: The lobby in two halves, and side panels

| Question | Choice | Where |
| --- | --- | --- |
| **How do up and down move with two halves? (provisional)** | Through everything, as one ring: setup, the buttons that add players, the players, then "Start". So every device reaches every item without knowing about halves. | `lobbyScreen.ts`, `PARTS` |
| **How does one get across? (provisional)** | Tab and Shift+Tab, or LB and RB, go from part to part. Left and right also cross, on items that have no value. A guest at a setting that only the host changes stays there, or a second press would change their readiness. | `Menu.nextPart`, `onAcross` |
| Where does focus land in another part? | On the item that was focused there last. The buttons are the exception: always "Add a player" above the list and "Start" below it. | `MenuItem.landing` |
| Whom does focus follow when seats move up? | The player. People are known by their computer. CPUs are all alike, so the third CPU stays the third. | `ui/seatIds.ts` |
| What happens to a player's open panel? | It moves with them, takes their new name, and closes once they are gone | `seatScreen` |
| **Which level does a new CPU get? (provisional)** | The last CPU's in the list, or Medium for the first. "Add a CPU" is a button now, where left and right go to the buttons beside it, so it can't have a level of its own. | `newLevel` |
| Where is the room code? | At the bottom of the match setup, for the host only, as before | `invitationText` |
| What does a guest see beside "Start"? | The same count, and "The host starts the match" once everyone is ready | `readinessText` |
| Which screens are side panels? | Everything that opens over the lobby, a match, a replay or the results of a match. The results of a match, and of a round played alone, take the whole window. | `ScreenStack.push` |
| How does a replay's bar stay usable under its menu? | The panel ends above it, so the round can still be paused, moved and sped up by mouse. If play then reaches the end of the round, the next one waits until the menu is closed. | `styles.css`, `replayScreen.ts` |
| What does a row show when everyone plays the same? | The same icons and game in every row | `lobbyScreen.ts` |
| What is somebody on another computer called? | "player". A guest is a computer, and the row already says "Another computer". | `lobbyScreen.ts` |
| **How does garbage show that comes to less than a unit after a swap? (provisional)** | As the smallest part of the garbage bar, in the color of what can't land yet, and only if nothing else waits. It still counts for nothing in the rules, and CPUs don't go by it. | `BoardView.waitingFraction` |
| Is the list of players shown behind a panel? | Yes, dimmed and up to date, so a change in the panel can be seen in the row | `ScreenStack.changedOnTop` |

## Issue 90: CPU levels 0 to 6 and playstyles

| Question | Choice | Where |
| --- | --- | --- |
| What does each level do? | As the issue says. Levels 1, 2, 4, 5 and 6 have the speed, look-ahead and mistakes of the old 1 to 5. Levels 0 and 3 are new. A saved lobby keeps its number, so an old level 3 to 5 is now one step weaker. | `cpu/levels.ts` |
| **How are the traits rolled?** | Speed evenly between 85 and 115%. Aggression and variation more often near the middle than at the ends, so that extreme CPUs are rare. **[Start]** | `rollPersonality` |
| What does aggression change? | How high a stack may get before the CPU gives up on attacks, and what an attack is worth to it | `boldness` in each planner |
| What does variation change? | The more, the less its playstyle's own aims count, and the sooner it takes something else that the board offers | `devotion` in each planner |
| Who is a CPU in a tiebreak round? | The same as before. It goes by the lobby seat, because the round numbers its seats anew. | `RoundOfMatch` |
| **When does a CPU for 4-wides open with one?** | In every round. This replaces the 25% of rounds from issue 65, because the playstyle now makes the variety. | `cpu/tetraPlanner.ts`, `Opener` |
| A 4-wide on Classic | Only as an opening. Classic pays nothing for combos and shows one piece, so it clears a few lines in a row from a high stack and then plays for quads. | `TACTICS.cashIn` |
| **What is a DT cannon?** | A CPU that values slots for T-spin doubles and triples most, and quads least. It has no fixed order of pieces for an opening, so it makes far fewer triples than a person who knows one. | `CANNON` |
| Which levels take perfect clears and combos on Modern? | All that look ahead, if these send enough more. For the matching playstyle, much less is enough. | `styleOf` |
| Tetra at level 2 | It still looks at one piece. Its playstyle keeps the right column open, as levels 1 to 3 did before. Quads stay rare. Playing it like the higher levels made it weaker than level 1 on Classic. | `expandTidily` |
| Names | `CPU 2 (Medium)`. Where a level is chosen, `3 · Medium`. | `lobby.ts`, `ui/names.ts` |
| Do older versions play along? | No, `PROTOCOL_VERSION` was raised, because they refuse level 6 and 0 | `net/protocol.ts` |
| Do replays still play? | Yes. They hold the CPUs' buttons. | |
| Playtest targets for levels 3 to 5 | Now for 4 to 6, which are those levels. The step 8 trial knew nothing of the new steps 3 against 2 and 4 against 3, so they get the usual number of rounds. ADR 0002 wants targets only for the top level. That is left to issue 93. | `playtest/balance.ts`, `fusionUse.ts`, `step8.ts` |
| Panel's opener swaps | **Still 23, but `pnpm opener-swaps` now says 17,** because the new middle level is slower. It is a rule and part of the balance, so it wasn't changed here. | `core/tuning.ts` |

## Issue 105: Clears take time

Why they do is in [ADR 1](adr/0001-clears-take-time-in-the-rules.md). The numbers are **[Start]**, and the comparison before and after is in the [report](reports/clear-delays/README.md).

| Question | Choice | Where |
| --- | --- | --- |
| **How long?** | Tetra 20 frames for every clear. Blob 42 before every pop. Capsule 36 before a later link and before a clear made by landed garbage. The 18 before Capsule's first clear stays, and so does every wait in which nothing clears. | `CLEAR_FRAMES` in each game's rules |
| When are Tetra's 20 frames over? | On the 20th frame after the one with the lock, the rows go and the next piece appears together | `tetraBoard.ts`, `step` |
| When does the clear count? | On the lock frame, as before: lines, score, streaks and attack. Only the rows and the next piece wait. | `tetraBoard.ts`, `lock` |
| What do buttons do meanwhile in Tetra? | A held direction keeps its repeat. Everything else is lost, as while Blob settles. A button still held when the piece appears doesn't count as pressed anew. | `step` |
| Can the player hold a piece during it? | No, but the board already shows that hold is available for the next piece | `lock` |
| Do full rows count towards the stack's height meanwhile? | Yes, they are still there. Only targeting by height sees it, for a third of a second. | `stackHeight` |
| Garbage during Tetra's delay | Waits, as after any clear, and lands after the next placement that clears nothing | `lock` |
| **A board left mid-clear in Swap** | Finishes the clear. Its next piece comes on the first frame of its next turn, or after the delay if the player is back sooner. | `nextPiece` |
| Capsule: landed halves or a landed row of viruses | Both have 36 frames if they made a line | `capsuleBoard.ts`, `clearDelayOr` |
| CPUs in Tetra | Wait until the next piece is there. Without that, their first presses were lost. | `tetraPlanner.ts`, `steer` |
| Fusion | Keeps Blob's 18 and 24 frames for every link | `SETTLE_FRAMES`, `LINK_FRAMES` |
| Can older replays be watched, and older versions play along? | No, `RULES_VERSION` and `PROTOCOL_VERSION` were raised | `replay.ts`, `net/protocol.ts` |
| Golden two-player rounds | CPUs of levels 4 and 5 played the ones that changed anew, because with the old buttons most of a round would be random moves. Fusion's and those of Panel alone are untouched. | `tests/core/twoPlayers.test.ts` |

## Issue 93: 100% in same-game matches and balance at the top level

Why is in [ADR 2](adr/0002-same-game-baseline-and-top-cpu-balance.md), and the results are in the [balance report](reports/versus-balance/README.md). All numbers are **[Start]**.

| Question | Choice | Where |
| --- | --- | --- |
| **How does Capsule vs Capsule stay under 5 minutes at 100%?** | By a stronger attack. Its lines and the emptied bottle now send as much as against other games: 4 / 8 / 12 and 12. A virus sends 3 pieces instead of 1. That is about what 240% did, and more than 200%. | `capsuleAttack` |
| Why not by better CPUs? | Tried first. CPUs that raise more often or value attacks more still took about 7 to 9 minutes with the old attack, because a CPU that attacks better also defends better. | [Report](reports/versus-balance/README.md#capsule-against-itself) |
| Did any CPU change? | Not its code. A CPU that values attacks more won somewhat more often, 55–68% of 60 rounds, but that isn't a clear weakness. **Capsule CPUs still play a little differently:** they guess what a clear cancels as if against another Capsule player, and that is more now. The guess is right there, and too high against most other games. All percentages were measured with it. | `capsulePlanner.ts`, `runMove` |
| Why does a virus count 3 there and 2 elsewhere? | With 2, Classic rounds took 5:19 (50 rounds). Viruses are the ammunition, so they got the extra. | `capsuleAttack` |
| `GARBAGE_ROW_UNITS` | Still 8. At 6, rounds against every other game would have changed too, and it wasn't needed. | `capsuleRules.ts` |
| **Capsule sends 415% to Modern Tetra** | Up to 200%, even rounds took over 6 minutes. Only when both send much do they end in time: with Tetra at 25%, 400–415% did. | `DEFAULT_TUNING` |
| Percentages like 14% or 34% | Where 5% more or less moved the wins by 10 points or more. The host can pick them, as every default. | `TUNING_CHOICES` |
| Blob vs Blob and Panel vs Panel | At 100% they last 0:16 to 0:52. ADR 2 accepts that. | – |
| Panel's opener swaps | Still 23. Opener protection was to stay. | `PANEL_OPENER_SWAPS` |
| The provisional percentages of [issue 51](#issue-51-the-final-pass) | Two of them are same-game matchups, which are 100% now. `OPEN_PERCENTAGES` still lists all four, because it only splits plans for a repeat. | `step8.ts` |
| Fusion and Swap | Not balanced. Fusion's attack from Capsule clears is the one for other games, so it is the same. Swap uses the new percentages. | – |
| Golden two-player rounds | Only the two of Modern Capsule against itself changed. CPUs of levels 4 and 5 played them anew. | `tests/core/twoPlayers.test.ts` |
| Which saved tuning moves to the new defaults? | Any that equals an earlier set of defaults in every value, now also those of #68. `DEFAULTS_VERSION` is 5. **A host who changed any value keeps all of them,** also 240% or 200% for Capsule vs Capsule, which is much stronger with the new attack. | `renewTuning` |
| Older versions and replays | Don't fit: `PROTOCOL_VERSION` is 43 and `RULES_VERSION` 4 | `net/protocol.ts`, `replay.ts` |
| **The weakest Blob CPU against random buttons** | At 100%, level 0 loses 7 of 60 rounds in Classic Blob, and lost 4 of 60 before. Left as it is, because the issue changes no CPU for that. The test asks for 3 wins of 5 now instead of 2 of 3, which goes less by luck. | `tests/support/cpu.ts` |

## Issue 106: Animations

The looks come from the prototype on `prototype/issue-86-animations`. The owner was asleep, so the choices in bold are open for a second look.

| Question | Choice | Where |
| --- | --- | --- |
| **What does Reduced do with the line where a hard drop lands?** | It goes with the trail | `boardEffects.ts`, `at` |
| **What happens to an animation when a player tops out or the round ends?** | It ends at once, because no more frames come to count it on | `EffectTimeline.add` |
| **Do Swap's waiting boards animate?** | Yes, if their cells have 10 pixels. Clears go on there. They never shake. | `boardRenderer.ts`, `drawOthers` |
| **Whose board shakes in a replay?** | The boards of those who played at this computer | `playScreen.ts`, `effectsAt` |
| How fast is a long fall in Fusion? | One row per frame, or as fast as it takes to leave 8 frames for the flashes | `haste` |
| Crushed tiles that rain back and then clear | Fall in 10 frames instead of 14, for the same reason | `returnFrames` |
| **Another swap in Fusion while something is about to clear** | The rules begin the wait anew. The flashes go on from where they were, so there are never more than two and Reduced never gets darker. | `clearProgress` |
| What falls beside a sinking Tetra piece | Falls too. What lies on the piece only comes along with it. | `fusionBoard.ts`, `settleStep` |
| Something falls after a swap in Fusion | It slides into place first | `wait` |
| **Tiles above a clear in Blob and Fusion** | Fall while the cleared ones still shrink, as in the prototype | `BoardTimeline.at` |
| A clear that wasn't seen from its start, after a jump or a repair | Has the plain marks from before | `clearingLooks` |
| **An opponent's board online is late with a clear** | It keeps its last look for up to 15 frames. The plain marks would blink otherwise. | `LATE_FRAMES` |
| Can older replays be watched, and older versions play along? | Yes. No rule changed, and the new events never leave the computer. | |

The owner then tried them and asked for less shake, the other hard drop effects only in Tetra, Capsule clears in their own color, and faster swaps and clears in Panel. The choices in bold are ours.

| Question | Choice | Where |
| --- | --- | --- |
| How much does a hard drop shake? | A nudge down by 1/20 of a cell for 6 frames, instead of 1/6 down and 1/9 across for 12 | `SHAKE_DOWN` |
| **Which hard drops nudge?** | Those of every game, because only the other effects were said to be Tetra's | `shake` |
| **What about Fusion's pieces?** | Its Tetra pieces keep the trail and the line. The others have none. | `Drop.isTetra` |
| **In which color do Capsule tiles flash in Fusion?** | In their own, as in Capsule. All others flash white. Reduced and shrinking tiles do the same. | `boardRenderer.ts`, `detailTile` |
| **How much faster is Panel?** | A swap is in place on the third frame instead of the fourth, and starts faster. The first panel of a clear pops after 16 frames instead of 20, and the next ones 4 apart instead of up to 8. | `SLIDE_FRAMES`, `PANEL_POP_START` |
| **Do the rules wait for less time in Panel?** | No, that would change the balance. All panels of a clear are gone 13 frames before the rules go on. | `panelRules.ts` |

## Swap's display

The owner asked for four things after trying Swap: "Move the other boards to be below the next piece list", "Have one timer at the top center of the screen", a countdown in the middle of the board for the last 5 seconds because "the swap is way too sudden", and "an animation where the boards actually swap". The choices in bold are ours.

| Question | Choice | Where |
| --- | --- | --- |
| Can one clock be right for everyone? | Yes. The swap follows from the round frame alone, and nothing holds it up but a pause, which stops the clock too. Whoever is out no longer swaps, so the clock is that of somebody who still plays, those here first. | `playScreen.ts`, `clockNow` |
| **How much room do the other boards get?** | The column of the next pieces for one of them. Two and three stand side by side and reach further right, for which the active board is a little smaller where the window is narrow. They stay below the longest list, Modern Tetra's, whatever is active, so that a swap doesn't move them. | `OTHERS_UNITS`, `NEXT_UNITS` in `boardLayout.ts` |
| **Where does the swap combo go?** | Under hold with the streaks. Its old plate stood beside the clock. | `drawHoldAndStreaks` |
| **Which boards count down?** | All that are large enough for clear notices, opponents' too. A long notice pushes the number down. The red frame lasts as long, and still stands only around boards with their next pieces beside them. | `drawCountdown` |
| **Does play wait for the boards to trade places?** | No, that would be a rule. The new board takes input at once, and is at 70% of its way after 6 of the 18 frames. | `swapMotion.ts` |
| **What about boards whose others don't show, or under 10 pixels per cell?** | They change at once, as before | `drawPlayer` |
| **What if a player goes out or the round ends on the way?** | The boards are in their places at once, like all other animations. The same after a jump in a replay. | `EffectTimeline` |
