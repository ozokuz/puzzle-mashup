# Issue 64: Tetra CPUs make T-spins

"Before" is the CPU of `ad62b45`. Final seeds and round counts were fixed before running, and each run was done once. "After" is `5f6f909`. Merging #66 afterwards changed nothing in Tetra.

## New level 5 against the old one, Modern

`new-vs-old.mjs`, 200 rounds, seats swapped every other round, seeds 6450000–6450199.

**The new one won 69.0%** (95% interval 62.3–75.0%). The median round took 5:01.

## How levels 4 and 5 play on Modern

Two equal CPUs against each other, 60 rounds each, seeds 6451000–6451059. A script counts the match's events, averaged per player and round.

| | Level 5 before | Level 5 after | Level 4 before | Level 4 after |
| --- | --- | --- | --- | --- |
| **T-spin doubles** | 0 | **42.6** | 0 | **16.7** |
| **T-spin singles** | 0 | **7.7** | 0 | **3.7** |
| T-spin triples | 0 | 0 | 0 | 0 |
| Minis, and spins with other pieces | 0 | 2.4 | 0 | 1.9 |
| Quads | 89.9 | 52.7 | 32.9 | 19.8 |
| Lines cleared with quads / T-spins | 57% / 0% | 47% / 21% | 41% / 0% | 34% / 16% |
| Longest back-to-back | 17.6 | 20.2 | 3.7 | 4.9 |
| **Attack per piece,** units (6 are a row) | 3.08 | **4.23** | 2.60 | **3.57** |
| Attack per minute, units | 648 | 791 | 280 | 362 |
| Pieces | 1148 | 853 | 544 | 390 |
| Median round | 5:37 | 4:51 | 5:04 | 4:11 |

- **T-spin triples never happen.** The CPU doesn't build slots for them.
- **Every slide and spin arrived as planned:** 58 per player and round at level 5 and 27 at level 4, with none missed. The game's own rules judged where each piece locked and which spin it was.

## Levels

`new-vs-old.mjs` with the new CPU on both sides, 80 rounds per step, seats swapped every other round. Modern uses seeds 6453000–6453079 and Classic 6453100–6453179.

| Levels | Classic | Modern |
| --- | --- | --- |
| 2 vs 1 | 76.3% (65.9–84.2) | 85.0% (75.6–91.2) |
| 3 vs 2 | 96.3% (89.5–98.7) | 100% (95.4–100) |
| 4 vs 3 | 96.3% (89.5–98.7) | 100% (95.4–100) |
| 5 vs 4 | 86.3% (77.0–92.1) | 100% (95.4–100) |

**Classic at every level, and levels 1 to 3 on Modern, press exactly the same buttons as before.** The old CPU watched the same boards for up to 2 minutes per round, 10 rounds per level and preset, seeds 1–10. This was checked again after merging #66.

## Planning time

Measured in the rounds above, on a machine that others were using. The frames are exact, the times are rough.

| | Level 5 before | Level 5 after | Level 4 before | Level 4 after |
| --- | --- | --- | --- | --- |
| **Frames before the first input,** average | 9.00 | 9.00 | 17.98 | 17.99 |
| Planning and steering per piece | 0.80 ms | 1.23 ms | 0.76 ms | 1.18 ms |

`pnpm cpu-cost`, 99 CPUs over all games, two runs each in turns: 2.7 ms per frame on average at level 5 instead of 2.6, and 1.7 ms at level 4 instead of 1.6.

## Tuning

`TACTICS` was tuned by hand: first alone under growing garbage (seeds 6400100–6400207), then against the old CPU (6400000–6400059, 6401000–6401039 and 6402000–6402039). The chosen numbers won 61 of 80 rounds there. Neighboring settings won 53–85% in 40 rounds each, too few to tell them apart.

## Not run

`pnpm test:app`, the online and random parts of `step-5`, and the balance plan. Modern Tetra attacks about a fifth more per minute at level 5 and more than a quarter at level 4, so #68 has to measure its matchups again.
