# Issue 65: Tetra CPUs take perfect clears and long combos

"Before" is the CPU of `3a76acf`, "after" is `d445e64`. Final seeds and round counts were fixed before running, and each run was done once. Merging #62 afterwards changed only Capsule's planner.

## New against old, Modern

`new-vs-old.mjs`, 200 rounds each, seats swapped every other round.

| Level | New won | 95% interval | Median round | Seeds |
| --- | --- | --- | --- | --- |
| **5** | **60.0%** | 53.1–66.5% | 4:18 | 6550000–6550199 |
| 4 | 53.5% | 46.6–60.3% | 3:45 | 6554000–6554199 |

Level 5 is stronger. At level 4 the difference is too small to tell.

## How levels 4 and 5 play on Modern

Two equal CPUs against each other, 60 rounds each, seeds 6551000–6551059. A script counts the match's events, averaged per player and round.

| | Level 5 before | Level 5 after | Level 4 before | Level 4 after |
| --- | --- | --- | --- | --- |
| **Perfect clears** | 0.34 | **2.28** | 0.06 | **0.51** |
| **Longest combo,** average | 4.3 | **9.3** | 4.5 | **9.1** |
| Longest combo of all | 7 | 16 | 7 | 16 |
| Combos of 7 or more | 0.01 | 2.58 | 0.03 | 2.02 |
| T-spin doubles | 41.5 | 23.4 | 15.7 | 8.1 |
| Quads | 52.6 | 36.3 | 19.4 | 12.2 |
| Lines cleared with quads / T-spins | 48% / 21% | 46% / 16% | 35% / 16% | 26% / 10% |
| Longest back-to-back | 20.6 | 20.9 | 5.0 | 4.4 |
| Attack per piece, units (6 are a row) | 4.20 | 4.22 | 3.57 | 3.36 |
| Attack per minute, units | 787 | 799 | 363 | 347 |
| Pieces | 843 | 658 | 373 | 323 |
| Median round | 4:38 | 3:46 | 4:02 | 3:39 |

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
- **A 4-wide of 12 rows** with 3 blocks in it: in 10 of 12 random piece orders, both levels cleared with 12 pieces in a row, as many as it has rows. In the other two they made 7, and 9 or 11. In one of those, no order of straight drops does better than 6.

## Levels

`new-vs-old.mjs` with the new CPU on both sides, 80 rounds per step. Modern uses seeds 6553000–6553079 and Classic 6553100–6553179.

| Levels | Classic | Modern |
| --- | --- | --- |
| 2 vs 1 | 78.8% (68.6–86.3) | 85.0% (75.6–91.2) |
| 3 vs 2 | 97.5% (91.3–99.3) | 100% (95.4–100) |
| 4 vs 3 | 95.0% (87.8–98.0) | 100% (95.4–100) |
| 5 vs 4 | 95.0% (87.8–98.0) | 98.8% (93.3–99.8) |

Classic at every level, and levels 1 to 3 on Modern, press exactly the same buttons as before: 10 rounds per level and preset, seeds 1–10.

## Planning time

| | Level 5 before | Level 5 after | Level 4 before | Level 4 after |
| --- | --- | --- | --- | --- |
| **Frames before the first input,** average | 9.00 | 9.00 | 17.97 | 17.98 |
| Planning and steering per piece | 0.74 ms | 1.22 ms | 0.78 ms | 1.08 ms |
| `pnpm cpu-cost`, 99 CPUs over all games, average per frame | 2.50 ms | 2.78 ms | 1.55 ms | 1.78 ms |

`cpu-cost` ran twice for each, in turns. The longest frame at level 5 was 9.2 and 9.3 ms before, and 10.7 and 14.1 ms after.

## Two older tests changed

- **"Clears at once with much garbage waiting" (#63):** its board of two rows and an O is a perfect clear on Modern, which the CPU now has to take. The board got one more block, so that it isn't one. What the test asks for is the same, and the old CPU passes it too.
- **"Tells its options" (`cpuDecisions.test.ts`):** a CPU that follows a perfect clear or combo no longer takes the option with the best look-ahead score. Such decisions now say so in `sequence` and are left out of that one comparison. Another test covers them.

## Tuning

`TACTICS` was tuned by hand against the old CPU, on seeds 6500000–6504147, not all of them. Neighboring settings won 42–79% in 24 rounds each, too few to tell most of them apart.

## Not run

`pnpm test:app`, the online and random parts of `step-5`, and the balance plan. Modern Tetra now attacks in bursts, so #68 has to measure its matchups again.
