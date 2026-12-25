# Tetra CPUs that open with a 4-wide

**Changed by [issue 90](../../decision-log.md#issue-90-cpu-levels-0-to-6-and-playstyles):** now only CPUs whose playstyle is the 4-wide open with one, in every round. Levels 4 and 5 below are 5 and 6 today.

**In use: CPUs of level 4 and 5 open 25% of their Modern rounds with a 4-wide.** The owner decided this for variety, after seeing the numbers below (`TACTICS.openerPercent`).

**What it costs:** an opener won no more rounds at any share, and it takes away many quads and T-spins, long after it is over. The experiment itself had recommended against it. With 0, every CPU presses the same buttons as before.

In the experiment, "old" is `65b03e2` and "today" is the CPU without openings. All rounds are Modern. Final seeds and round counts were fixed before running. [The end](#in-use-checked-again) has the checks of the version in use.

## What was built

- Each CPU of level 4 or 5 decides once per round, from the round's seed and its seat, whether it opens with a 4-wide.
- It then builds one from the empty board on, garbage or not. Everything else about a 4-wide is as in #65: up to 15 rows, and the combo starts at 12 rows or as soon as garbage waits.
- It ends for good when a combo of 2 or more is over, or when the stack and the waiting garbage pass 15 rows.

## Against the old CPU

200 rounds each, seats swapped every other round.

| Level | Opens in | Won | 95% interval | Median round | Seeds |
| --- | --- | --- | --- | --- | --- |
| 5 | every round | 53.0% | 46.1–59.8 | 3:08 | 5845000–5845199 |
| 5 | 25% | 51.5% | 44.6–58.3 | 3:57 | 5845400–5845599 |
| 5 | 50% | 45.0% | 38.3–51.9 | 3:32 | 5845800–5845999 |
| 4 | every round | 44.0% | 37.3–50.9 | 2:37 | 5845200–5845399 |
| 4 | 25% | 48.0% | 41.2–54.9 | 2:50 | 5845600–5845799 |

None differs measurably from 50%. An effect of a few points either way can't be ruled out.

## What happens to the opener

The rounds above in which every round opens, 200 per level.

| | Level 5 | Level 4 |
| --- | --- | --- |
| **Combo started with 8 or more rows ready** | 4% | 5% |
| Combo started with 4–7 rows ready | 38% | 35% |
| Other clears ended it, with fewer than 4 rows ready | 47% | 45% |
| Given up because of the height | 12% | 16% |
| Lost while building | 0 | 0 |
| **Combo length** with 4 or more rows ready, average | 7.3 | 6.4 |
| Attack of that combo, units (6 are a row) | 71 | 59 |
| It starts after, median | 4.1 s | 7.8 s |
| First garbage sent to the opponent, median | 4.5 s | 8.9 s |

- **The old CPU attacks before the 4-wide is finished,** so it is mostly used up early.
- **It isn't late.** Today's CPU first sends garbage after 5.1 s at level 5 and 8.2 s at level 4.
- **It pays off briefly, then costs.** At level 5 it sent 150 units in the first 15 seconds and 625 in the first minute. Today's CPU, against itself, sends 143 and 749.

If both CPUs open, they leave each other alone. At level 5, 46% then start with 8 or more rows, and the combo is 9.4 long and sends 111 units.

## The mix over whole rounds

Two equal CPUs, 100 rounds, the same seeds for every share. Averages per player and round.

| | L5 today | L5 25% | L5 50% | L5 100% | L4 today | L4 25% |
| --- | --- | --- | --- | --- | --- | --- |
| **Quads** | 35.1 | **26.2** | 28.0 | 32.8 | 13.0 | 10.5 |
| **T-spin doubles** | 22.1 | **17.8** | 17.9 | 21.9 | 8.7 | 7.1 |
| Perfect clears | 2.5 | 1.9 | 1.9 | 2.6 | 0.45 | 0.42 |
| **Longest back-to-back** | 18.1 | **10.6** | 11.4 | 17.1 | 4.0 | 3.5 |
| Longest combo | 9.5 | 10.1 | 10.5 | 10.9 | 8.6 | 8.6 |
| Combos of 7 or more | 3.1 | 3.7 | 3.9 | 3.6 | 2.0 | 1.9 |
| Attack per piece, units | 4.10 | 3.88 | 3.89 | 4.07 | 3.38 | 3.31 |
| Median round | 3:42 | 3:13 | 3:23 | 3:42 | 3:36 | 3:14 |
| Frames before the first input | 8.99 | 8.99 | 8.99 | 8.99 | 17.97 | 17.97 |

Seeds 5846000–5846099 for level 5 and 5846200–5846299 for level 4.

**One opener changes the rest of the round, for both players.** At 25%, even the CPUs that don't open fall from 35 quads to 28. If both open, the mix stays close to today's.

It isn't that the CPU keeps opening. After the opener, over 16 rounds, it pressed exactly what an old CPU shown the same boards would press. Handing the seat to a fresh old CPU at that moment didn't bring long back-to-backs back either: 2.5 and 4.9 in two sets of 8 rounds. So it comes from the state of the match. A likely reason is that garbage stays on the board: it showed in about 70% of the decisions after an opener, and in 34–43% without one. That reason wasn't tested by itself.

## Against the other games

Level 5, 100 rounds each with seats swapped, today's percentages, the same seeds 5847000–5847099 for every share.

| Tetra against | Today | 25% | Every round |
| --- | --- | --- | --- |
| Blob | 100% | 100% | 100% |
| Capsule | 100% | 100% | 100% |
| Panel | 76% (66.8–83.3) | 75% (65.7–82.5) | 64% (54.2–72.7) |

- Against Blob and Capsule, Tetra wins every round anyway, so these show nothing about the opener. #68 balances them.
- Against Panel, an opener in every round may be worse. 100 rounds aren't enough to be sure.

## Levels

With 25%, both CPUs new, 80 rounds per step, seeds 5848000–5848079.

| Levels | Won by the higher |
| --- | --- |
| 2 vs 1 | 88.8% (80.0–94.0) |
| 3 vs 2 | 100% (95.4–100) |
| 4 vs 3 | 98.8% (93.3–99.8) |
| 5 vs 4 | 98.8% (93.3–99.8) |

With 25%, Classic at every level and levels 1–3 on Modern press the same buttons as the old CPU. With 0, so do levels 4 and 5 on Modern. 10 rounds each, seeds 1–10.

## Tests of #63 and #64

With 25%, three existing tests fail, because their rounds from an empty board happen to open with a 4-wide:

- "Clears mostly quads while nobody attacks" at level 5: 49.5% of lines, and it asks for more than 50%.
- "Builds T-spin slots itself, and mixes T-spins and quads in one back-to-back streak" at levels 4 and 5: 6 T-spin doubles, and it asks for 9.

Now they play rounds without an opening, with the same thresholds. So does the test of #65 that CPUs build a 4-wide under attack, so that it still tests that. `tetraOpener.test.ts` tests the openings.

## Tuning

Every round opens, level 5 against the old one, 60 rounds each, seeds 5840200–5840259.

| Variant | Won | Longest back-to-back |
| --- | --- | --- |
| **As built** | 60.0% | 4.4 |
| Builds on with up to 4 rows waiting | 56.7% | 4.5 |
| The same, and as reluctant to clear as without garbage | 58.3% | 4.8 |
| After it, no other 4-wide until a back-to-back of 4 | 46.7% | 5.4 |

No variant was clearly better, so the simplest one stayed. Other tuning seeds: 5840000–5840023, 5840100–5840111 and 5840300–5840315.

## In use, checked again

With the higher limit for the second search from [issue-65.md](issue-65.md#a-higher-limit), and 25% on both sides where both CPUs are new:

| Levels, 80 rounds each | Modern | Classic |
| --- | --- | --- |
| 2 vs 1 | 80.0% (70.0–87.3) | 71.3% (60.5–80.0) |
| 3 vs 2 | 100% (95.4–100) | 97.5% (91.3–99.3) |
| 4 vs 3 | 100% (95.4–100) | 97.5% (91.3–99.3) |
| 5 vs 4 | 97.5% (91.3–99.3) | 92.5% (84.6–96.5) |

- Seeds 5856400–5856479 for Modern and 5856480–5856559 for Classic.
- **Classic is unchanged:** all five levels, and levels 1–3 on Modern, press the same buttons as at `a98a4fe`. 10 rounds each, seeds 1–10, the first two minutes. Measured on the branch up to `2b88c9c`, before [CPU preferences](cpu-preferences.md) were merged in `dfd596e`. With those, the buttons differ.
- **The first input isn't later:** 9.00 frames on average at level 5 and 17.97 at level 4. The CPU of `3a76acf` needs 9.00 and 18.00 in the same rounds.
- Not every opening gets its long combo. In 2 of the 5 level 4 rounds of the test, an early perfect clear or a short combo used it up first.

## Not run

`pnpm test:app`, `pnpm cpu-cost`, playtest plans, Fusion rounds, and rounds against people. The mix of quads and T-spins wasn't measured again with the higher limit.
