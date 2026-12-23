# Step 3 report: CPU players

2026-12-23. Covers ticket #12. **The automated playtest passed: every level clearly beats the one below it, in Tetra and Blob, on both presets.** Nobody has played against the CPUs yet, so whether level 3 suits a person is still open.

## What was built

- CPU players for Tetra and Blob, with five levels (GDD 5.6). The middle one is the default.
- In the lobby, "Played by" gives either seat, or both, to a CPU. CPU seats and levels are remembered between sessions.
- With two CPUs, you watch and can still pause.
- One shared CPU framework, so that Capsule, Panel and Fusion only need a planner each.

## How to run it

| Command | Does |
| --- | --- |
| `pnpm install`, then `pnpm start` | "Host", then set "Played by" to CPU for player 2 |
| `pnpm playtest step-3` | Repeats the playtest: 3 to 4 minutes on 8 threads |
| `pnpm cpu-cost` | Measures planning time. Close other programs first |

## Levels

| | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- |
| Thinks before moving, in frames (±25%) | 48 | 34 | 24 | 15 | 8 |
| Frames from one press to the next | 12 | 9 | 6 | 4 | 2 |
| Pieces it looks at, the current one included | 1 | 1 | 2 | 2 | 3 |
| Placements it follows further | – | – | 3 | 5 | 4 |
| Decisions that go wrong | 30% | 16% | 8% | 3% | 0% |

- From level 3, CPUs use hold in Modern Tetra and build chains in Blob.
- Classic Tetra shows only one next piece, so CPUs never look at more than two there.
- CPUs press the same buttons as people and get the same rules and garbage. A test changes everything hidden, such as unseen pieces, and their play stays the same until the change comes into view.

## Playtest

4,200 rounds with fixed seeds, 5,472 simulated minutes. None crashed, broke a rule check or differed when replayed. All ended, the longest after 6:24. The [full results](playtest.md) have every case.

### Each level against the one below

The higher level's share of 200 rounds (seeds 1–200, 100 in each seat), with its 95% confidence interval. There were no draws. Luck would give 50%.

| | 2 vs 1 | 3 vs 2 | 4 vs 3 | 5 vs 4 |
| --- | --- | --- | --- | --- |
| Tetra Classic | 86.5% (81–91) | 95.5% (92–98) | 92% (87–95) | 94% (90–97) |
| Tetra Modern | 86.5% (81–91) | 100% (98–100) | 98% (95–99) | 99.5% (97–100) |
| Blob Classic | 63% (56–69) | 94.5% (90–97) | 68% (61–74) | 78.5% (72–84) |
| Blob Modern | 73.5% (67–79) | 97.5% (94–99) | 76% (70–81) | 87% (82–91) |

- **The step from 2 to 3 is the largest,** because looking ahead starts there. If level 2 is too easy and 3 too hard, change that first.
- Blob Classic's steps from 1 to 2 and 3 to 4 are the smallest, but still clear.

### Every pairing at equal levels

Wins for A / B in 20 rounds (seeds 1–20), and the median length. With 20 rounds, only large differences mean anything.

| A vs B | Level 1 | Level 2 | Level 3 | Level 4 | Level 5 |
| --- | --- | --- | --- | --- | --- |
| Tetra Classic vs Tetra Classic | 10 / 10, 1:29 | 11 / 9, 1:39 | 11 / 9, 2:50 | 8 / 12, 3:23 | 11 / 9, 4:53 |
| Tetra Classic vs Tetra Modern | 9 / 11, 1:26 | 5 / 15, 1:11 | 0 / 20, 1:12 | 0 / 20, 1:09 | 0 / 20, 0:36 |
| Tetra Classic vs Blob Classic | 2 / 18, 1:32 | 8 / 12, 1:45 | 2 / 18, 0:59 | 5 / 15, 0:56 | 11 / 9, 0:44 |
| Tetra Classic vs Blob Modern | 0 / 20, 1:22 | 0 / 20, 1:24 | 1 / 19, 0:26 | 0 / 20, 0:25 | 1 / 19, 0:20 |
| Tetra Modern vs Tetra Modern | 5 / 15, 1:29 | 8 / 12, 1:20 | 10 / 10, 4:36 | 6 / 14, 4:28 | 8 / 12, 5:01 |
| Tetra Modern vs Blob Classic | 5 / 15, 1:35 | 10 / 10, 1:29 | 20 / 0, 0:43 | 20 / 0, 0:30 | 20 / 0, 0:20 |
| Tetra Modern vs Blob Modern | 1 / 19, 1:30 | 2 / 18, 1:29 | 9 / 11, 0:55 | 11 / 9, 0:19 | 14 / 6, 0:19 |
| Blob Classic vs Blob Classic | 6 / 14, 1:39 | 6 / 14, 1:42 | 10 / 10, 0:38 | 11 / 9, 0:50 | 9 / 11, 0:48 |
| Blob Classic vs Blob Modern | 0 / 20, 1:23 | 0 / 20, 1:17 | 3 / 17, 0:22 | 0 / 20, 0:19 | 0 / 20, 0:14 |
| Blob Modern vs Blob Modern | 11 / 9, 1:41 | 9 / 11, 1:24 | 11 / 9, 0:23 | 13 / 7, 0:29 | 12 / 8, 0:24 |

Garbage at level 3, in units per round:

| A vs B | Sent A / B | Landed on A / B | Cancelled by A / B | Ended in 1st minute | Longest in any round A / B |
| --- | --- | --- | --- | --- | --- |
| Tetra Classic vs Tetra Classic | 93 / 89 | 70 / 76 | 19 / 17 | 5% | combo – / combo – |
| Tetra Classic vs Tetra Modern | 33 / 111 | 102 / 24 | 8 / 8 | 25% | combo – / combo 6 |
| Tetra Classic vs Blob Classic | 15 / 101 | 83 / 12 | 7 / 3 | 55% | combo – / 6-chain |
| Tetra Classic vs Blob Modern | 5 / 168 | 102 / 3 | 4 / 2 | 100% | combo – / 9-chain |
| Tetra Modern vs Tetra Modern | 422 / 429 | 315 / 320 | 114 / 101 | 0% | combo 6 / combo 7 |
| Tetra Modern vs Blob Classic | 44 / 26 | 17 / 40 | 9 / 4 | 75% | combo 6 / 5-chain |
| Tetra Modern vs Blob Modern | 47 / 172 | 130 / 36 | 30 / 11 | 65% | combo 7 / 6-chain |
| Blob Classic vs Blob Classic | 43 / 41 | 23 / 23 | 17 / 18 | 75% | 5-chain / 6-chain |
| Blob Classic vs Blob Modern | 3 / 68 | 46 / 2 | 3 / 0 | 100% | 4-chain / 6-chain |
| Blob Modern vs Blob Modern | 54 / 51 | 21 / 24 | 18 / 13 | 100% | 7-chain / 7-chain |

**Balance, reported and not changed:**

- **Blob rounds are still short.** From level 3, median rounds with Blob last under a minute, as in step 2. Levels 1 and 2 don't build chains, and their rounds last about a minute and a half.
- **Tetra Modern now beats Blob Classic** in every round from level 3. In step 2 it won 28 of 40. Against Blob Modern it is about even at levels 3 and 4.
- **Classic loses to Modern** nearly always, from level 3 in Tetra and at every level in Blob.
- CPUs don't play like people. They never spin or slide pieces under overhangs on purpose, so Tetra may do better in human hands.

## Bug found and fixed

**Two level 5 CPUs at the same game never finished.** Both get the same pieces, and level 5 makes no mistakes. They played alike to the frame, so their attacks cancelled out, and rounds passed 30 minutes or ended in a draw. Thinking time now varies by up to a quarter, from each CPU's own seeded random numbers. The same Tetra rounds then took 4 to 6 minutes. A test covers this.

## Planning time

Planning runs in the simulation worker, not the UI thread, and is counted in simulation frames. A slow computer never changes a CPU's play.

99 CPUs on one thread of the reference machine, an i7-13700H, sharing Tetra and Blob on both presets ([full](cpu-cost.md)). Other programs may have been running.

| Level | Average per frame | 99% of frames within |
| --- | --- | --- |
| 1 | 0.30 ms | 0.66 ms |
| 3 | 1.91 ms | 6.78 ms |
| 5 | 5.19 ms | 22.98 ms |

- One or two CPUs cost next to nothing.
- **99 CPUs at level 5 don't always fit into a 16.7 ms frame yet.** The average does, but the CPUs start thinking at the same moment. Step 7, which has the 99-CPU test, should spread them out or use more threads.

## Screenshots

Taken by the app tests and inspected against GDD 7 and 8, also in the smallest window. Everything is readable, and nothing is clipped or overlapping.

| Lobby | Against a CPU | Two CPUs |
| --- | --- | --- |
| ![A CPU in the lobby](lobby-cpu.webp) | ![A person against a level 5 CPU](cpu-opponent.webp) | ![Two CPUs](cpu-vs-cpu.webp) |

## Gaps settled

All are in the [decision log](../../decision-log.md). These deserve a look first:

1. **The numbers in the level table.** They are tested only against each other, never against people.
2. **CPUs don't look at the opponent's board**, though a person could.
3. **"Only the host pauses"** falls away when a CPU sits in the host's seat.

## Missing or failing

- Nothing in step 3 is known to fail.
- Not tried on Windows.
- CPUs for Capsule, Panel and Fusion come with those games.

## What to judge by playing

1. **Level 3:** is it a fair default for you, in both games?
2. **Level 1:** can a beginner beat it?
3. **Levels 2 and 3:** is the jump too large?
4. **Do CPUs feel human enough,** or do their pauses and taps look mechanical?
