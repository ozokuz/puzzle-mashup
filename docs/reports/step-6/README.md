# Step 6 report: rough Fusion

2026-12-23. Covers tickets #18, #19 and #20. **Whether Fusion is fun is still unanswered.** This step was built to find that out, and only playing it can. Nobody has played it yet, and CPUs can't tell.

**The automated playtest failed on one point: in Blob + Panel, CPU level 2 is no better than level 1.** The other 43 of 44 level steps are clear, counting one that needed more rounds, and no round crashed, broke a rule check or replayed differently.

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
| `pnpm playtest step-6` | Repeats the playtest: 10 minutes on 8 threads while other programs ran |
| `pnpm test:app` | Plays the real app, with a whole Fusion match against a CPU |

Fusion can't be played alone without an opponent. The title screen lists only the single games.

## Playtest

1,364 rounds with fixed seeds, 3,381 simulated minutes. All ended, the longest after 11:40. The [full results](playtest.md) have every case.

| Part | Rounds | Longest | Ended in 1st minute |
| --- | --- | --- | --- |
| Equal levels, same combination | 110 | 11:40 | 5% |
| Equal levels, against the next combination | 55 | 10:29 | 33% |
| Each level against the one below | 968 | 10:22 | 15% |
| Random buttons | 220 | 0:38 | 100% |
| Online, poor link | 11 | 6:07 | 45% |

"The next combination" pairs every combination with another one, so that different boards meet too.

### Each level against the one below

The higher level's share of rounds, half of them in each seat, with its 95% confidence interval. Luck would give 50%. Level 2 against 1 has 40 rounds per combination, and the others 16.

| | 2 vs 1 | 3 vs 2 | 4 vs 3 | 5 vs 4 |
| --- | --- | --- | --- | --- |
| Tetra + Blob | 95% (84–99) | 93.8% (72–99) | 100% (81–100) | 100% (81–100) |
| Tetra + Capsule | 85% (71–93) | 75% (51–90) | 100% (81–100) | 75% (51–90) |
| Blob + Capsule | 85% (71–93) | 100% (81–100) | 100% (81–100) | 93.8% (72–99) |
| Tetra + Panel | 100% (91–100) | 100% (81–100) | 93.8% (72–99) | 93.8% (72–99) |
| Blob + Panel | 60% (45–74) (not clear) | 93.8% (72–99) | 100% (81–100) | 81.3% (57–93) |
| Capsule + Panel | 95% (84–99) | 100% (81–100) | 100% (81–100) | 100% (81–100) |
| Tetra + Blob + Capsule | 87.5% (74–95) | 81.3% (57–93) | 93.8% (72–99) | 100% (81–100) |
| Tetra + Blob + Panel | 100% (91–100) | 93.8% (72–99) | 100% (81–100) | 93.8% (72–99) |
| Tetra + Capsule + Panel | 100% (91–100) | 93.8% (72–99) | 87.5% (64–97) | 100% (81–100) |
| Blob + Capsule + Panel | 62.5% (47–76) (not clear) | 100% (81–100) | 100% (81–100) | 100% (81–100) |
| Tetra + Blob + Capsule + Panel | 100% (91–100) | 93.8% (72–99) | 93.8% (72–99) | 100% (81–100) |

#### The two unclear steps, played again

The two steps marked "not clear" were played again with 200 new rounds each, seeds 10001–10100 in both seats. The number of rounds was fixed beforehand.

| Level 2 vs 1 | Higher level's share | 95% interval | |
| --- | --- | --- | --- |
| Blob + Panel | 52.5% | 45.6–59.3 | **Not better** |
| Blob + Capsule + Panel | 59% | 52.1–65.6 | Better |

In Blob + Panel, level 2 plays more pieces than level 1 but sends less: about 180 units a round against 250. Level 2 is where hold and swapping start, so the likely cause is that these spend blobs on small Panel clears that would have become chains. That hasn't been tested. `pnpm playtest step-6 --case "fusion blob+panel, level 2 vs 1" --rounds 100 --seed 10001` repeats it.

### Median length at equal levels

Both players have the same combination. There are only 2 rounds per value, so only large differences mean anything.

| | Level 1 | Level 2 | Level 3 | Level 4 | Level 5 |
| --- | --- | --- | --- | --- | --- |
| Tetra + Blob | 2:09 | 9:32 | 11:40 | 7:23 | 8:33 |
| Tetra + Capsule | 1:01 | 1:39 | 3:35 | 3:56 | 4:35 |
| Blob + Capsule | 6:18 | 7:46 | 6:46 | 1:42 | 3:43 |
| Tetra + Panel | 1:38 | 8:41 | 9:04 | 3:55 | 4:35 |
| Blob + Panel | 3:28 | 6:38 | 5:44 | 1:04 | 4:01 |
| Capsule + Panel | 3:12 | 8:39 | 5:38 | 1:46 | 3:31 |
| Tetra + Blob + Capsule | 1:50 | 6:54 | 5:28 | 3:27 | 4:43 |
| Tetra + Blob + Panel | 2:59 | 10:25 | 8:04 | 3:24 | 5:34 |
| Tetra + Capsule + Panel | 1:28 | 3:12 | 3:52 | 3:02 | 4:04 |
| Blob + Capsule + Panel | 3:47 | 6:25 | 5:04 | 1:29 | 3:22 |
| Tetra + Blob + Capsule + Panel | 2:25 | 9:12 | 5:22 | 3:27 | 4:06 |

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

**The shared chain lasted too long.** Its half second stood still while later pieces settled, so slow play kept a chain alive. It now runs on every frame once the last clear has settled. The playtest above was run after the fix.

## Gaps settled

All are in the [decision log](../../decision-log.md). GDD section 11 leaves the first three open for you, and the values only make the prototype run:

1. **Starting viruses:** 4, one of each color.
2. **Raising without Capsule:** the button does nothing.
3. **Grey garbage without Tetra:** only a clear beside it removes it.
4. **Panel's piece always stays a row.** Turning it moves the colors along.
5. **The next piece waits** until sinking, rain and clears are over. The original lets you play on.

## Missing or failing

- The CPU is basic. It doesn't build long chains on purpose, and swaps only when one swap clears something at once.
- **CPU level 2 is no better than level 1 in Blob + Panel.** Ticket #20 stays open for it.
- The random and online parts have few rounds: 20 and 1 per combination.

## What to judge by playing

1. **Is Fusion fun at all?** Start with Tetra + Blob, the closest to the original.
2. **Does every added game make it better,** or do three and four games become a mess?
3. **Sinking and rain:** can you follow what happens, and plan with it?
4. **The shared chain:** can you extend one within half a second?
5. **Swapping:** is the meter long enough to be useful?
6. **Viruses with Tetra:** they block full lines. Is that interesting or just annoying?
