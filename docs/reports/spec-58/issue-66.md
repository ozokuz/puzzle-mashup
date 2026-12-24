# Issue 66: Blob CPUs choose their attack

**The first section is the current state.** The ones after it are the first final run, before the review.

## After the review: the size of a 3-chain counts

A chain of 3 counts as large from 16 blobs on, the smallest has 12. Three versions are compared: "old" is `24e5544`, without #66. "First" is `65b03e2`, with #66 as described further down. "Now" is this change. Seeds and round counts were fixed before running.

### Level 5 against level 5

400 rounds each, seats swapped every other round.

| Now against | Preset | Won | 95% interval | Median round | Seeds |
| --- | --- | --- | --- | --- | --- |
| **Old** | Classic | **265, 66.3%** | 61.5–70.7% | 1:22 | 5827000–5827399 |
| **Old** | Modern | **305, 76.3%** | 71.8–80.2% | 0:51 | the same |
| First | Classic | 190, 47.5% | 42.7–52.4% | 1:32 | 5827400–5827799 |
| First | Modern | 233, 58.3% | 53.4–63.0% | 0:58 | the same |

**On Classic, the choice by size makes the CPU no stronger,** and possibly a little weaker. On Modern it does make it stronger.

### Chains, two equal level 5 CPUs

100 rounds each, seeds 5828600–5828699. One Modern round of the old CPU was undecided after 30 minutes.

| | Classic old | First | Now | Modern old | First | Now |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 16.1% | 17.5% | 17.5% | 11.9% | 11.4% | 10.5% |
| 2 | 6.2% | 8.0% | 4.6% | 4.2% | 2.8% | 2.5% |
| 3 | 23.5% | 11.1% | 10.1% | 19.9% | 4.7% | 3.5% |
| of them large | 12.9% | 8.0% | 8.8% | 11.4% | 4.0% | 3.0% |
| 4 | 22.0% | 17.0% | 9.8% | 22.1% | 10.5% | 3.6% |
| 5 | 17.8% | 20.0% | 20.4% | 21.1% | 23.7% | 14.2% |
| 6 | 9.8% | 17.5% | 23.4% | 13.7% | 29.3% | 36.0% |
| 7 | 3.6% | 6.4% | 10.8% | 5.7% | 13.3% | 21.7% |
| 8 and more | 1.0% | 2.4% | 3.3% | 1.5% | 4.4% | 8.0% |
| **4 and 5** | 39.8% | 37.0% | **30.2%** | 43.2% | 34.2% | **17.8%** |
| **6 and more** | 14.4% | 26.3% | **37.5%** | 20.8% | 46.9% | **65.7%** |
| **Large among the 3-chains** | 55% | 72% | **87%** | 57% | 85% | **86%** |
| Attack per minute, before scaling | 299 | 377 | 429 | 698 | 942 | 1090 |
| Garbage sent per minute | 26.1 | 33.7 | 38.3 | 45.2 | 59.3 | 67.8 |

### Chains of 4 and 5 on Classic

Most went off when the spawn column was 8 high (52% of them on Classic, 77% on Modern). That counted as danger, where any clear is welcome. For levels 4 and 5 it now takes 10. **They fell from 37% to 30%,** and going further cost strength:

| Tried on Classic (tuning) | Won against "first" |
| --- | --- |
| **Chosen:** 4 and 5 cost 1000 points, size counts 300 either way | 73 of 150 |
| 4 and 5 cost 2000, size counts 600 | 41 of 90 |
| Chosen, and hurrying and surviving start with a fuller board | 38 of 90 |

Costs alone, other limits for garbage and height, and other weights for the average outcome changed the share less or lost more. The rest of these chains go off to survive, or because garbage would bury them.

### Against Tetra, level 5

200 rounds, seeds 5828600–5828799, against the Tetra CPU of `65b03e2`.

| Blob won | Old | First | Now |
| --- | --- | --- | --- |
| Classic | 58 (29.0%) | 41 (20.5%) | 45 (22.5%) |
| Modern | 0 | 0 | 0 |

**#66 doesn't help against the new Tetra CPU.** On Classic the old Blob CPU even won a little more, though the ranges overlap. On Modern a round lasts 13 seconds. #67 has to set these percentages.

### Unattacked (#54)

400 rounds per level, seeds 5828200–5828599. Rounds that Blob lost at levels 3, 4 and 5:

| | Old | First | Now |
| --- | --- | --- | --- |
| Classic | 21, 21, 20 | 1, 0, 0 | **1, 0, 0** |
| Modern | 7, 6, 9 | 0, 0, 0 | **0, 0, 0** |

**Level 3 was corrected after the final run.** It lost 4 on Classic and 5 on Modern at first, because the later danger limit applied to it too. Now that limit is for levels 4 and 5 only. Levels 1 to 3 press the same buttons as "first" again (12 rounds per level and preset, seeds 5820000–5820011, no different frame), and levels 4 and 5 the same as in the final run. The level 3 numbers above are from the same seeds, run again.

### Levels

200 rounds per step. The two steps with level 3 were played again after the correction, on seeds 5829200–5829399. The others use 5828000–5828199.

| Higher level's wins | 2 vs 1 | 3 vs 2 | 4 vs 3 | 5 vs 4 |
| --- | --- | --- | --- | --- |
| Classic | 57.5% (50.6–64.1) | 98.5% (95.7–99.5) | 79.0% (72.8–84.1) | 85.0% (79.4–89.3) |
| Modern | 77.5% (71.2–82.7) | 98.5% (95.7–99.5) | 96.5% (93.0–98.3) | 97.0% (93.6–98.6) |

### Tests and seeds

- **A prepared board** has a small and a large 3-chain within reach. Levels 4 and 5 now make the large one, on both presets. The first version set off the small one with its first pair.
- Tuning used seeds 5820000–5821599, not all of them.

## The first version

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

The new CPU loses none of the five at levels 3, 4 and 5. `tests/core/cpu/blobAttacks.test.ts` checks that.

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
- The final runs again after the last merges of `feat/58-cpus`, which brought #61 and #63. They change nothing in Blob against Blob: 60 rounds on seeds 6616000–6616059 gave the same result before and after. Blob against the new Tetra CPU is measured in the first section.
- People playing against it.
