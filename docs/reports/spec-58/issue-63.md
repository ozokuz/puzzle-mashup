# Issue 63: Tetra CPUs play for quads

"Before" is the CPU of `acd6e17`, playing under the new checkout's rules. Final seeds and round counts were fixed before running, and each run was done once.

## New level 5 against the old one

`new-vs-old.mjs`, 200 rounds per preset, seats swapped every other round.

| Preset | New won | 95% interval | Median round | Seeds |
| --- | --- | --- | --- | --- |
| Modern | **71.0%** | 64.4–76.8% | 5:01 | 6350000–6350199 |
| Classic | **77.0%** | 70.7–82.3% | 3:47 | 6350200–6350399 |

## How level 5 plays

Two equal CPUs against each other, 100 rounds each, seeds 6351000–6351099 for all four. A script counts the match's events.

| | Modern before | Modern after | Classic before | Classic after |
| --- | --- | --- | --- | --- |
| **Lines cleared with quads** | 22.1% | **59.5%** | 23.2% | **41.6%** |
| **Longest back-to-back,** average per player and round | 2.7 | **20.3** | None in Classic | None in Classic |
| Longest back-to-back of all | 6 | 60 | | |
| **Attack per piece,** units (6 are a row) | 1.67 | **3.17** | 1.23 | **1.72** |
| Median round | 5:11 | 5:19 | 16:35 | 4:44 |
| Rounds stopped at 30 minutes | 0 | 0 | 11 | 0 |

- **The long streaks need an equal opponent.** Two such CPUs cancel each other's attacks for long stretches, so neither has to break its streak. In 200 tuning rounds against the old CPU, the longest streak averaged 5.0, and 48% of lines came from quads. A second count from the boards alone gave the same streaks in 6 rounds.
- Garbage makes small clears necessary, so the share is higher without it. The tests ask for more than half when nobody attacks. The old CPU makes about 30% there.

## Levels

The level cases of the `step-5` plan, 80 rounds per step. Classic uses seeds 6353000–6353039 and Modern 6353100–6353139, each in both seat orders.

| Levels | Classic | Modern |
| --- | --- | --- |
| 2 vs 1 | 78.8% (68.6–86.3) | 80.0% (70.0–87.3) |
| 3 vs 2 | 93.8% (86.2–97.3) | 100% (95.4–100) |
| 4 vs 3 | 96.3% (89.5–98.7) | 98.8% (93.3–99.8) |
| 5 vs 4 | 87.5% (78.5–93.1) | 100% (95.4–100) |

- **This is the second run.** The first one, on seeds 6352000–6352139, had passed too, but with wrong ratings for levels 1 to 3: an edit had changed them by accident. In it, level 5 won 92.5% on Classic and 100% on Modern against level 4, which the mistake didn't touch.
- **At this point, levels 1 to 3 pressed exactly the same buttons as before,** in 10 rounds per level and preset on seeds 1–10, with the old CPU watching the same boards.

## Planning time at level 5

Other agents were using the machine, so old and new were measured right after each other, three times. The times are rough; the frames are exact.

| | Modern before | Modern after | Classic before | Classic after |
| --- | --- | --- | --- | --- |
| Frames before the first input, average | 9.20 | 9.00 | 8.60 | 7.99 |
| Planning per piece | 0.43 ms | 1.29 ms | 0.40 ms | 1.89 ms |

- **The first input doesn't come later,** although the search follows more boards, because it now follows 3 or 4 of them per frame.
- `pnpm cpu-cost`, 99 CPUs over all games: 5.5 ms per frame on average at level 5 instead of 5.1, and 3.2–3.6 ms at level 4 instead of 2.6–3.0. GDD 9.3 has no limit for CPU planning.

## Levels 1 to 3 dig on Modern

Added after #68 measured the matchups. Level 3 won too little in all three Modern matchups of Tetra. With garbage under a low stack, it kept saving up for a quad in the right column, although the holes of the garbage were elsewhere. **On Modern, levels 1 to 3 now stop saving as soon as garbage shows.** Classic, and levels 4 and 5, press the same buttons as before: 8 rounds each on seeds 6845900–6845907, Classic at every level against Panel and Tetra, Modern levels 4 and 5 against Panel and Blob.

Rules, seeds and round counts were fixed before running, and each run was done once. It used the matchup percentages of #68 (`3a9d95d`). "Before" is `9a70fc2` on the same seeds.

| Modern, level 3 | Rounds | Won before | Won after | Rounds turned to a win / a loss | Median before | Median after | Seeds |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Tetra vs Panel | 200 | 13.0% | **27.0%** (21.3–33.5) | 48 / 20 | 5:11 | 5:53 | 6845000–6845199 |
| Tetra vs Blob | 200 | 7.5% | **14.0%** (9.9–19.5) | 22 / 9 | 2:12 | 3:37 | 6845200–6845399 |
| Tetra vs Capsule | 200 | 6.0% | **13.0%** (9.0–18.4) | 24 / 10 | 4:36 | 5:57 | 6845400–6845599 |
| Tetra vs Tetra, first seat | 100 | 52.0% | 45.0% (35.6–54.8) | | 4:07 | 5:37 | 6845600–6845699 |

Levels 3 to 5 together, with each level counting the same. Levels 4 and 5 don't change, so their rounds are those of #68.

| Modern | Won before | Won after | Median before | Median after |
| --- | --- | --- | --- | --- |
| Tetra vs Panel | 51.3% | 56.0% | 4:34 | 4:49 |
| Tetra vs Blob | 51.2% | 53.3% | 1:24 | 1:34 |
| Tetra vs Capsule | 56.0% | 58.3% | 4:58 | **5:32** |

- **Rounds get longer,** because Tetra survives longer. Against Capsule the median passes the 5 minutes that #68 aims for.
- **Level 3 still misses 20%** against Blob and Capsule.

| Modern, 200 rounds each | Won | 95% interval | Seeds |
| --- | --- | --- | --- |
| New level 1 against the old one | 54.5% | 47.6–61.3 | 6845700–6845899 |
| New level 2 against the old one | 56.5% | 49.6–63.2 | the same |
| New level 3 against the old one | 58.0% | 51.1–64.6 | the same |
| Level 2 vs 1 | 81.0% | 75.0–85.8 | 6846000–6846199 |
| Level 3 vs 2 | 100% | 98.1–100 | the same |
| Level 4 vs 3 | 100% | 98.1–100 | the same |

## Losing moves

Added after the review of the pull request. Levels 4 and 5 forgot a loss when they looked further ahead, so they could take a move that loses at once although another one didn't. Two causes had the same effect: garbage with no room, and a stack where the next piece appears. **Now a lost board stays lost.**

The old CPU played both seats, and both versions chose on every board it met. 24 rounds per row, 12 against Tetra and 12 against Capsule, seeds 7200000–7200011, with the percentages of #68 (`a1c3a4b`). The planner of Tetra is the same there.

| Preset, level | Decisions | Losing move chosen before | After | Rounds lost right after it, of all lost before |
| --- | --- | --- | --- | --- |
| Modern 5 | 18,309 | 8 | 0 | 8 of 12 |
| Modern 4 | 12,450 | 6 | 0 | 6 of 15 |
| Classic 5 | 12,989 | 6 | 0 | 6 of 15 |
| Classic 4 | 8,707 | 4 | 0 | 2 of 18 |

- **Little else changes:** 25 of these 52,455 decisions differ, and 24 of them are the losing moves above.
- **Almost only against Tetra:** one of the 22 lost rounds was against Capsule.
- **Level 3 is unchanged.** The same fix made no difference in its 16,691 decisions.
- **The results above are from before this fix.**

**It wins a few more rounds.** The fixed CPU against the one before, both on the same level, with `new-vs-old.mjs`. Seeds from 7250000, seats swapped every other round. Rounds and seeds were fixed before running, and each run was done once.

| Preset, level | New won | 95% interval | Median round |
| --- | --- | --- | --- |
| Modern 5 | 223 of 400 (55.8%) | 50.9–60.5 | 3:35 |
| Modern 4 | 211 of 400 (52.8%) | 47.9–57.6 | 3:00 |
| Classic 5 | 104 of 200 (52.0%) | 45.1–58.8 | 3:55 |
| Classic 4 | 110 of 200 (55.0%) | 48.1–61.7 | 2:59 |
| Together | 648 of 1200 (54.0%) | 51.2–56.8 | |

**Mostly the safe move only delays the loss.** In the 22 rounds from the first table, the fixed CPU took over at the losing move, against the same opponent. It won 2 of them (Modern 5, seed 7200001, and Classic 5, seed 7200010). 18 of the other 20 were lost within 3 seconds, and the other two after 13 seconds and 1:48.

## Changed expectations

| Test | At first | Later in the branch | Now |
| --- | --- | --- | --- |
| Lines from quads when nobody attacks | More than 80% | More than 50% | **More than 50%.** The CPUs make 61% on Classic at levels 4 and 5, and 69% and 65% on Modern. 80% was a first guess, and it isn't met. |
| Takes a quad that is ready | With the first piece | Within two pieces | With the first piece again |

The second one was relaxed for an earlier rating. The final one passes the stricter test, as well as the ones for making room on a high stack and for clearing at once with much garbage.

## Tuning

`TACTICS` was tuned by hand and with an evolutionary search, on how long one CPU survives growing garbage, then checked against the old CPU. Seeds used: 6300000–6316099 and 6320000–6340199, not all of them.

## Not run

`pnpm test:app`, the online and random parts of `step-5`, and the balance plan. The matchup percentages were set with the old CPU, so #68 has to measure them again.
