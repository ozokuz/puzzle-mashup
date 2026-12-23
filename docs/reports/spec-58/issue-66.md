# Issue 66: Blob CPUs choose their attack

"Before" is the Blob CPU of `acd6e17`, "after" the one of this change. Both play under the rules with #59, #60 and #70 merged, on the same seeds. Seeds and round counts were fixed before the final runs, which were played once.

## New against old

`new-vs-old.mjs`, level 5 against level 5, 400 rounds per preset, seeds 6650000–6650399, seats swapped every other round.

| Preset | New wins | 95% interval | Median round |
| --- | --- | --- | --- |
| Classic | 226 of 400, 56.5% | 51.6–61.3% | 1:29 |
| Modern | 301 of 400, 75.3% | 70.8–79.2% | 1:10 |

**The Classic lead is small.** Tuning runs of 80–120 rounds had shown 60–75%, so those were partly luck. Classic has five colors and shows one pair less, so fewer long chains come together.

## Chains and garbage, level 5

200 rounds per column, seeds 6652000–6652199. The share of chains that ended at each length, then amounts per player. A script counted the events of the match.

Blob against Blob, both seats with the same CPU:

| | Classic before | Classic after | Modern before | Modern after |
| --- | --- | --- | --- | --- |
| 1 | 16.3% | 16.3% | 12.7% | 10.5% |
| 2 | 5.9% | 6.9% | 4.8% | 2.7% |
| 3 | 23.4% | 11.2% | 19.9% | 5.1% |
| 4 | 21.6% | 17.3% | 21.9% | 10.5% |
| 5 | 18.0% | 21.9% | 20.0% | 22.6% |
| 6 | 10.2% | 17.6% | 13.6% | 30.3% |
| 7 | 3.6% | 6.7% | 5.5% | 13.8% |
| 8 and more | 1.0% | 2.2% | 1.5% | 4.5% |
| **6 and more** | **14.8%** | **26.5%** | **20.6%** | **48.6%** |
| Chains per minute | 4.1 | 3.7 | 7.8 | 6.1 |
| Attack per minute, before scaling | 298 | 373 | 696 | 946 |
| Garbage sent per minute | 25.1 | 32.0 | 44.1 | 60.9 |
| Garbage cancelled per minute | 22.1 | 28.2 | 37.4 | 54.1 |
| Median round | 5:41 | 6:29 | 4:40 | 4:51 |

Blob against the level 5 Tetra CPU from before #63, Blob only:

| | Classic before | Classic after | Modern before | Modern after |
| --- | --- | --- | --- | --- |
| 1 | 35.8% | 41.9% | 39.1% | 42.5% |
| 2 | 14.9% | 15.6% | 14.9% | 14.3% |
| 3 | 19.1% | 14.8% | 18.5% | 15.6% |
| 4 | 16.2% | 11.9% | 14.6% | 13.3% |
| 5 | 8.8% | 9.5% | 8.7% | 8.6% |
| 6 | 3.7% | 4.7% | 3.1% | 4.2% |
| 7 | 1.1% | 1.3% | 0.8% | 1.1% |
| 8 and more | 0.2% | 0.3% | 0.1% | 0.3% |
| **6 and more** | **5.1%** | **6.3%** | **4.0%** | **5.6%** |
| Chains per minute | 5.4 | 5.5 | 11.0 | 10.7 |
| Attack per minute, before scaling | 180 | 189 | 327 | 344 |
| Garbage sent per minute | 80.2 | 82.6 | 129.1 | 136.3 |
| Garbage cancelled per minute | 3.4 | 3.5 | 18.9 | 18.5 |
| Median round | 1:43 | 1:25 | 1:00 | 0:54 |
| Rounds won | 90 | 109 | 10 | 19 |

What the board looked like when a chain was set off against Tetra, 40 rounds per preset, seeds 6618000–6618039, both presets together. "Danger" is more than 44 blobs or a spawn column 8 high.

| | Before | After |
| --- | --- | --- |
| Single pops and 2-chains | 476 | 477 |
| of them with garbage waiting or in danger | 341 (72%) | **448 (94%)** |
| of them with room and no garbage | 12 | **0** |
| Chains of 3 to 5 | 401 | 271 |
| of them with room and no garbage | 99 (25%) | **0** |

- **Tetra leaves little time.** Small clears stay as common there, but they are for defending now. The share of long chains rises only a little.
- Chains of 4 and 5 still happen: they go off when time is short and nothing longer is ready.

## Unattacked (#54)

The setup of #54: a Tetra seat of the same preset that never presses a button. 400 rounds per level, the same number as there, seeds 6651000–6651399. Rounds that Blob lost:

| Preset | | Level 3 | Level 4 | Level 5 |
| --- | --- | --- | --- | --- |
| Classic | Before | 29 | 19 | 18 |
| Classic | After | **3** | **0** | **0** |
| Modern | Before | 15 | 8 | 15 |
| Modern | After | **1** | **0** | **0** |

The five Modern seeds listed in #54 were looked at decision by decision with the old CPU. In all five, it kept a board worth thousands of points for a chain it couldn't set off any more:

- **420084, 420091, 420145:** towers in the middle beside one or two almost empty columns, which no pair could get to.
- **420123, 420047:** the board filled up while it waited for one color. Its spawn column was among the lowest until the last pairs went there.

The new CPU loses none of the five at levels 3, 4 and 5. `tests/core/blobCpu.test.ts` checks that.

## Levels

`pnpm playtest step-5 --case "blob classic, level"`, and the same for Modern: 200 rounds per step, first seed 6653001.

| Higher level's wins | 2 vs 1 | 3 vs 2 | 4 vs 3 | 5 vs 4 |
| --- | --- | --- | --- | --- |
| Classic | 62.5% (55.6–68.9) | 99.5% (97.2–99.9) | 85.5% (80–89.7) | 85% (79.4–89.3) |
| Modern | 80% (73.9–85) | 100% (98.1–100) | 95.5% (91.7–97.6) | 94.5% (90.4–96.9) |

Level 3 now beats level 2 almost always, so that step is large.

## Thinking time

Look-ahead, breadth and search steps are unchanged. The first input at level 5 comes 8.6 frames after a pair appears, before and after. Planning for one level 5 CPU took 221 and 248 µs per frame, before 290 and 231 µs, measured in turns on a busy machine: no clear difference.

## Seeds used

- Tuning: ranges starting at 6600000, 6601000, 6602000, 6603000, 6604000, 6606000, 6608000, 6610000, 6612000, 6614000, 6616000 and 6618000, at most 300 each.
- Final: 6650000–6650399, 6651000–6651399, 6652000–6652199, and 6653001–6653200.

## Not run

- `pnpm cpu-cost`, because other work kept the machine busy. The measurement above covers Blob alone.
- `pnpm test:app` apart from `cpu.test.ts` and `blob.test.ts`.
- The final runs again after the last merges of `feat/58-cpus`, which brought #61 and #63. They change nothing in Blob against Blob: 60 rounds on seeds 6616000–6616059 gave the same result before and after. Blob against the new Tetra CPU was not measured.
- People playing against it.
