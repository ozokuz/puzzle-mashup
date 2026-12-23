# Step 6 report: rough Fusion

2026-12-23. Covers tickets #18, #19, #20 and #23. **Whether Fusion is fun is still unanswered.** This step was built to find that out, and only playing it can. Nobody has played it yet, and CPUs can't tell.

**The automated playtest passes.** All 44 level steps are clear, and no round crashed, broke a rule check or replayed differently. It failed before #23, because in Blob + Panel CPU level 2 was no better than level 1.

## What was built

- Fusion (GDD 4.3) with every combination of 2–4 games on one 8 × 16 board: 11 in all, shared by the host or chosen per player.
- Tetra pieces that sink through loose ones, which rain back in; one shared chain; grey garbage.
- Each chosen game's own clear rule, with other games' pieces joining color matches.
- Viruses and raising with Capsule, and swapping within a meter with Panel.
- A basic CPU at all five levels for every combination. It presses the same buttons as a person and sees only the visible board, the next pieces and the chosen games.

Left out on purpose until step 9: shifter pieces, fillers, final looks and any tuning.

## How to run it

| Command | Does |
| --- | --- |
| `pnpm install`, then `pnpm start` | "Host", set "Match type" to Fusion, and "Played by" of player 2 to CPU |
| `pnpm playtest step-6` | Repeats the playtest: about 4 minutes on 18 threads |
| `pnpm test:app` | Plays the real app, with a whole Fusion match against a CPU |

Fusion can't be played alone without an opponent. The title screen lists only the single games.

## Playtest

2,836 rounds with fixed seeds, 7,472 simulated minutes. All ended, the longest after 11:40. The [full results](playtest.md) have every case.

| Part | Rounds | Longest | Ended in 1st minute |
| --- | --- | --- | --- |
| Equal levels, same combination | 110 | 11:40 | 5% |
| Equal levels, against the next combination | 55 | 10:39 | 27% |
| Each level against the one below | 2,440 | 10:34 | 20% |
| Random buttons | 220 | 0:38 | 100% |
| Online, poor link | 11 | 5:15 | 64% |

"The next combination" pairs every combination with another one, so that different boards meet too.

### Each level against the one below

The higher level's share of rounds, half of them in each seat, with its 95% confidence interval. Luck would give 50%. Level 2 against 1 has 200 rounds in Blob + Panel and in Blob + Capsule + Panel, and level 3 against 2 has 400 in Tetra + Capsule. The other steps have 40.

| | 2 vs 1 | 3 vs 2 | 4 vs 3 | 5 vs 4 |
| --- | --- | --- | --- | --- |
| Tetra + Blob | 100% (91–100) | 100% (91–100) | 100% (91–100) | 100% (91–100) |
| Tetra + Capsule | 75% (60–86) | 67% (62–71) | 77.5% (62–88) | 85% (71–93) |
| Blob + Capsule | 82.5% (68–91) | 95% (84–99) | 100% (91–100) | 92.5% (80–97) |
| Tetra + Panel | 100% (91–100) | 92.5% (80–97) | 92.5% (80–97) | 100% (91–100) |
| Blob + Panel | 71% (64–77) | 95% (84–99) | 100% (91–100) | 95% (84–99) |
| Capsule + Panel | 97.5% (87–100) | 100% (91–100) | 100% (91–100) | 92.5% (80–97) |
| Tetra + Blob + Capsule | 95% (84–99) | 92.5% (80–97) | 95% (84–99) | 85% (71–93) |
| Tetra + Blob + Panel | 100% (91–100) | 97.5% (87–100) | 100% (91–100) | 97.5% (87–100) |
| Tetra + Capsule + Panel | 95% (84–99) | 92.5% (80–97) | 92.5% (80–97) | 97.5% (87–100) |
| Blob + Capsule + Panel | 65% (58–71) | 97.5% (87–100) | 100% (91–100) | 95% (84–99) |
| Tetra + Blob + Capsule + Panel | 97.5% (87–100) | 90% (77–96) | 97.5% (87–100) | 95% (84–99) |

The rounds and the seeds, from 60001, were fixed before this run. It was the first and only run on them, and the seeds used for tuning are in the [decision log](../../decision-log.md).

#### What #23 changed

The CPU took any swap that cleared something. In Blob + Panel, those small swaps used up better placements and cost level 2 its lead. It now compares the best placement after the swap with the best one without it, and swaps only when that is better, or when every placement without it loses. The seeds differ because a final check needs fresh ones. For the same rounds with swaps turned off, see [#23](https://github.com/ozokuz/puzzle-mashup/issues/23).

| Level 2 vs 1, 200 rounds each | Before, seeds 10001–10100 | Now, seeds 60001–60200 |
| --- | --- | --- |
| Blob + Panel | 52.5% (45.6–59.3) | 71% (64.4–76.8) |
| Blob + Capsule + Panel | 59% (52.1–65.6) | 65% (58.2–71.3) |

Level 2 still swaps, about 10 times a round in Blob + Panel instead of 20.

**The CPU doesn't think slower.** Both planners decided on the same boards, from rounds of the seven combinations with Panel:

| Level | Work per decision, before | Now | Frames of thinking per piece placed, before | Now |
| --- | --- | --- | --- | --- |
| 1 | 0.171 ms | 0.131 ms | 47.2 | 47.2 |
| 2 | 0.275 ms | 0.245 ms | 39.4 | 37.5 |
| 3 | 0.624 ms | 0.513 ms | 28.2 | 26.4 |
| 4 | 0.832 ms | 0.693 ms | 17.3 | 15.9 |
| 5 | 1.152 ms | 0.924 ms | 9.9 | 9.1 |

The comparison itself takes no extra frame. At level 5 only, a placement chosen over a swap needs the usual look-ahead, which a swap skipped. That adds 0.02 frames to the average wait for the first input of a decision (8.55 to 8.57). With fewer swaps there are fewer decisions, so each piece still gets less thinking time. The frames per piece come from separate rounds with each planner. A temporary script measured all this on seeds 90001–90006. It isn't in the repo.

### Median length at equal levels

Both players have the same combination. There are only 2 rounds per value, so only large differences mean anything.

| | Level 1 | Level 2 | Level 3 | Level 4 | Level 5 |
| --- | --- | --- | --- | --- | --- |
| Tetra + Blob | 2:09 | 9:32 | 11:40 | 7:23 | 8:33 |
| Tetra + Capsule | 1:01 | 1:39 | 3:35 | 3:56 | 4:35 |
| Blob + Capsule | 6:18 | 7:46 | 6:46 | 1:42 | 3:43 |
| Tetra + Panel | 1:38 | 7:11 | 7:59 | 4:28 | 5:09 |
| Blob + Panel | 3:28 | 7:01 | 5:16 | 0:44 | 3:41 |
| Capsule + Panel | 3:12 | 5:36 | 4:38 | 1:34 | 1:19 |
| Tetra + Blob + Capsule | 1:50 | 6:54 | 5:28 | 3:27 | 4:43 |
| Tetra + Blob + Panel | 2:59 | 6:45 | 6:52 | 5:22 | 4:57 |
| Tetra + Capsule + Panel | 1:28 | 8:38 | 5:10 | 3:53 | 4:05 |
| Blob + Capsule + Panel | 3:47 | 7:44 | 4:10 | 1:08 | 1:43 |
| Tetra + Blob + Capsule + Panel | 2:25 | 10:21 | 5:52 | 3:55 | 3:52 |

## The real app

An app test plays a Fusion match against a level 3 CPU from setup to results, with all four games on both boards. The screenshots were inspected at 1280 × 800 and in the smallest window. Everything is readable, and nothing is clipped or overlapping.

| Match setup | The CPU clears its first virus |
| --- | --- |
| ![Fusion against a CPU in the match setup](cpu-lobby.webp) | ![Player 1 against a level 3 CPU](cpu-later.webp) |

| Early in the match | The result |
| --- | --- |
| ![Both boards have viruses and pieces of all four games](cpu-play.webp) | ![The CPU wins the match](cpu-results.webp) |

A headless test also plays Fusion with all four games online, over a simulated slow connection. Both computers agreed on boards, garbage and winner. Fusion was not tried online between two copies of the app.

## Bug found and fixed

**The shared chain lasted too long.** Its half second stood still while later pieces settled, so slow play kept a chain alive. It now runs on every frame once the last clear has settled. Every playtest in this report was run after the fix.

## Gaps settled

All are in the [decision log](../../decision-log.md). GDD section 11 leaves the first three open for you, and the values only make the prototype run:

1. **Starting viruses:** 4, one of each color.
2. **Raising without Capsule:** the button does nothing.
3. **Grey garbage without Tetra:** only a clear beside it removes it.
4. **Panel's piece always stays a row.** Turning it moves the colors along.
5. **The next piece waits** until sinking, rain and clears are over. The original lets you play on.

## Missing or failing

- The CPU is basic. It doesn't build long chains on purpose, and swaps only when one swap clears something at once and leads to a better placement, or puts off a loss.
- The random and online parts have few rounds: 20 and 1 per combination.

## What to judge by playing

1. **Is Fusion fun at all?** Start with Tetra + Blob, the closest to the original.
2. **Does every added game make it better,** or do three and four games become a mess?
3. **Sinking and rain:** can you follow what happens, and plan with it?
4. **The shared chain:** can you extend one within half a second?
5. **Swapping:** is the meter long enough to be useful?
6. **Viruses with Tetra:** they block full lines. Is that interesting or just annoying?
