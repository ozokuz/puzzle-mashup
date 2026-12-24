# Issue 65: Tetra CPUs take perfect clears and long combos

"Before" is the CPU of `3a76acf`, "after" is `0b6cd5c`. Final seeds and round counts were fixed before running.

**The CPU in use is newer.** Its results against `3a76acf` are under [A higher limit](#a-higher-limit): level 5 won 57.5% of 400 rounds. It also [opens 25% of its rounds with a 4-wide](four-wide-opener.md).

**The tables up to the review are from the second final run.** After the first one, on `d445e64`, a prepared 4-wide showed that level 5 sometimes didn't start its combo. That was fixed, and everything was measured again on fresh seeds. The first run is at the end.

## New against old, Modern

`new-vs-old.mjs`, 200 rounds each, seats swapped every other round.

| Level | New won | 95% interval | Median round | Seeds |
| --- | --- | --- | --- | --- |
| **5** | **60.5%** | 53.6–67.0% | 4:12 | 6560000–6560199 |
| 4 | 46.5% | 39.7–53.4% | 3:52 | 6564000–6564199 |

Level 5 is stronger. Level 4 isn't: over both final runs it won 200 of 400.

## How levels 4 and 5 play on Modern

Two equal CPUs against each other, 60 rounds each, seeds 6561000–6561059. A script counts the match's events, averaged per player and round.

| | Level 5 before | Level 5 after | Level 4 before | Level 4 after |
| --- | --- | --- | --- | --- |
| **Perfect clears** | 0.25 | **2.85** | 0.05 | **0.54** |
| **Longest combo,** average | 4.4 | **9.4** | 4.3 | **8.7** |
| Longest combo of all | 7 | 16 | 8 | 16 |
| Combos of 7 or more | 0.03 | 2.67 | 0.03 | 1.85 |
| T-spin doubles | 42.3 | 22.6 | 16.7 | 7.5 |
| Quads | 52.8 | 35.0 | 20.1 | 11.1 |
| Lines cleared with quads / T-spins | 47% / 21% | 43% / 16% | 34% / 16% | 26% / 10% |
| Longest back-to-back | 21.0 | 20.2 | 4.7 | 3.9 |
| Attack per piece, units (6 are a row) | 4.21 | 4.18 | 3.54 | 3.34 |
| Attack per minute, units | 788 | 792 | 360 | 343 |
| Pieces | 850 | 653 | 395 | 296 |
| Median round | 4:41 | 3:44 | 4:10 | 3:25 |

- **It doesn't attack more, but in bursts.** A 4-wide sends nothing while it is built and then up to 4 rows with every piece. That probably explains the shorter rounds.
- Combos count every clear, so a combo of 9 is nine clears in a row.

## Does building a 4-wide pay off?

Yes. These are tuning rounds against the old level 5, with few rounds each and earlier versions of the other numbers.

| It builds one | Won |
| --- | --- |
| Never (perfect clears only) | 26 of 48 |
| Only with garbage showing and no back-to-back | 33 of 48 |
| Whenever there is no back-to-back | 35 of 48 |
| **Always** | **41 of 48** |

**Always building won the most, but it isn't what the CPU does.** It then made about 14 quads and 6 T-spin doubles per round instead of 55 and 43, and failed the tests of #63 and #64 for quads and T-spins. So it builds one only while garbage shows and with a back-to-back of at most 3.

## Prepared boards

- **Perfect clears** with 2, 4 and 6 pieces are made with exactly that many placements.
- **A 4-wide of 12 rows** with 3 blocks in it: in 10 of 12 random piece orders, both levels cleared 12 times in a row, as many as it has rows. In the other two, straight drops allow only 6 and 1. There the CPUs made 6, and 9 or 11 with the pieces after them.

## Levels

`new-vs-old.mjs` with the new CPU on both sides, 80 rounds per step. Modern uses seeds 6563000–6563079 and Classic 6563100–6563179.

| Levels | Classic | Modern |
| --- | --- | --- |
| 2 vs 1 | 80.0% (70.0–87.3) | 88.8% (80.0–94.0) |
| 3 vs 2 | 96.3% (89.5–98.7) | 100% (95.4–100) |
| 4 vs 3 | 96.3% (89.5–98.7) | 100% (95.4–100) |
| 5 vs 4 | 95.0% (87.8–98.0) | 98.8% (93.3–99.8) |

Classic at every level, and levels 1 to 3 on Modern, press exactly the same buttons as before: 10 rounds per level and preset, seeds 1–10.

## Planning time

| | Level 5 before | Level 5 after | Level 4 before | Level 4 after |
| --- | --- | --- | --- | --- |
| **Frames before the first input,** average | 8.99 | 8.99 | 17.98 | 17.97 |
| Planning and steering per piece | 0.74 ms | 1.20 ms | 0.78 ms | 1.17 ms |
| `pnpm cpu-cost`, 99 CPUs over all games, average per frame | 2.50 ms | 2.78 ms | 1.55 ms | 1.78 ms |

`cpu-cost` ran twice for each, in turns, just before the fix. The longest frame at level 5 was 9.2 and 9.3 ms before, and 10.7 and 14.1 ms after.

## After the review: every board counts

The search for combos has a limit of 60 boards per frame. What a combo may send after the last visible piece was left out of that count. It now counts as seven boards, one for each piece that may come.

| Boards in one frame, level 5 on Modern | Before | After |
| --- | --- | --- |
| Median | 14 | 16 |
| 99% are at most | 84 | 66 |
| Most | 396 | **68** |

6 rounds, seeds 5820000–5820005. The most can still be a little over 60, because a board that was begun is finished.

`new-vs-old.mjs` on Modern against `65b03e2`, 200 rounds each, seeds 5829000–5829199:

| Level | With the count won | 95% interval | Median round |
| --- | --- | --- | --- |
| 5 | 90 (45.0%) | 38.3–51.9% | 3:54 |
| 4 | 85 (42.5%) | 35.9–49.4% | 3:23 |

Together that is 175 of 400 (43.8%), after 125 of 240 in tuning rounds. It looked as if keeping to the limit cost a little strength. **Most of that was chance:** the same two versions played 500 more rounds, and the one with the count won 250 of them (level 5: 148 of 300, seeds 5850300–5850599; level 4: 102 of 200, seeds 5850700–5850899).

## A higher limit

**The limit is now 90 boards per frame, and every board still counts.** With 60, the search for combos finished in 99.9% of decisions, but the one for perfect clears, which comes after it, in only 95%.

| Same boards, 15,599 decisions | `65b03e2` | Count, limit 60 | **Limit 90** |
| --- | --- | --- | --- |
| Choices that differ from a search without a limit | 17 | 19 | **8** |
| Planning per piece, level 5 | 1.35 ms | 1.45 ms | 1.33 ms |
| Planning per piece, level 4 | 1.24 ms | 1.33 ms | 1.21 ms |
| Most boards in one frame, level 5 | 551 | 68 | 102 |

Seeds 5856570–5856589 for the first three rows, with the versions taking turns on the same boards, and 5856560–5856565 for the last.

- **It costs no more time than `65b03e2`,** because each board that is rated is now measured once instead of up to three times. That changes no choice.
- With a limit of 120, a few percent more time found hardly anything more.

`new-vs-old.mjs`'s rounds on Modern, seeds fixed before running:

| New CPU against | Level | Won | 95% interval | Median round | Seeds |
| --- | --- | --- | --- | --- | --- |
| **`3a76acf`,** with openings, as in use | **5** | **230 of 400 (57.5%)** | 52.6–62.3% | 4:11 | 5855000–5855399 |
| | 4 | 108 of 200 (54.0%) | 47.1–60.8% | 4:03 | 5855400–5855599 |
| `65b03e2`, without openings | 5 | 190 of 400 (47.5%) | 42.7–52.4% | 3:58 | 5855600–5855999 |
| | 4 | 209 of 400 (52.3%) | 47.4–57.1% | 3:05 | 5856000–5856399 |

- **Level 5 is stronger than the CPU before this ticket,** as the ticket asks. Level 4 is at least about as strong.
- **Against `65b03e2` it is even:** 399 of 800 (49.9%, 46.4–53.3%).
- **The first input isn't later:** 9.00 frames on average at level 5 and 17.97–17.99 at level 4, like the older CPUs in the same rounds.

Levels and Classic were checked together with the openings, in [their report](four-wide-opener.md#in-use-checked-again). Tuning used seeds 5850000–5850899.

## Two older tests changed

- **"Clears at once with much garbage waiting" (#63):** its board of two rows and an O is a perfect clear on Modern, which the CPU now has to take. The board got one more block, so that it isn't one. What the test asks for is the same, and the old CPU passes it too.
- **"Tells its options" (`cpuDecisions.test.ts`):** a CPU that follows a perfect clear or combo no longer takes the option with the best look-ahead score. Such decisions now say so in `sequence`. They were left out of that comparison at first. **Now they are in it:** the best score has to be among the first two options, because the CPU puts its own choice first. Prepared boards test a perfect clear and a combo.

## Tuning

`TACTICS` was tuned by hand against the old CPU, on seeds 6500000–6504147, not all of them. Neighboring settings won 42–79% in 24 rounds each, too few to tell most of them apart.

## First final run

`d445e64`, seeds as listed. It differs only in when a finished 4-wide starts its combo.

| Check | Result | Seeds |
| --- | --- | --- |
| Level 5 against the old one | 60.0% (53.1–66.5) | 6550000–6550199 |
| Level 4 against the old one | 53.5% (46.6–60.3) | 6554000–6554199 |
| Perfect clears, level 5 / 4 | 2.28 / 0.51 | 6551000–6551059 |
| Longest combo on average, level 5 / 4 | 9.3 / 9.1 | 6551000–6551059 |
| Levels on Modern | 85.0%, 100%, 100%, 98.8% | 6553000–6553079 |
| Levels on Classic | 78.8%, 97.5%, 95.0%, 95.0% | 6553100–6553179 |

## Not run

`pnpm test:app`, the online and random parts of `step-5`, and the balance plan. Modern Tetra now attacks in bursts, so #68 has to measure its matchups again.
