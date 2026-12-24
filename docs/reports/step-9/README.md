# Step 9 report: full Fusion

2026-12-24. Covers tickets #42, #43, #44 and #45. **Automated playtests can't tell whether Fusion is fun.** They show that it works, that CPU levels are in order and how long rounds take. Only playing it can answer the rest, and the owner hasn't judged this version yet.

- **The playtest passed.** No round crashed, broke a rule check or replayed differently, and all ended within 30 simulated minutes.
- **Every CPU level clearly beats the one below, in every combination.**
- **Round length is off in 5 of 11 combinations.** Tetra + Blob takes too long, and the four combinations without Tetra are too short. #46 tried other numbers and [proposes no change](../fusion-tuning/README.md), so this stays open for the owner to judge by playing.

The numbers count only for CPUs.

## Three questions for the owner

GDD 11 leaves these open until all games are built. They are now, and the values so far only make Fusion run:

| Question | Now | What to know |
| --- | --- | --- |
| How many viruses does a Fusion board start with, with Capsule? | 4, one of each color | Only this value was played |
| What does raising do without Capsule? | Nothing | A button without use in 4 of 11 combinations |
| What else removes grey garbage without Tetra? | Nothing else: only a clear beside it | **This matters for the length.** In sampled rounds with Tetra, sinking pieces crushed about 70–80% of the garbage that landed. Without Tetra nothing does, and all four combinations are too short. |

## What was built

- Small fillers and shifter pieces, each about 1 in 10 pieces (#42, #43).
- A look for Fusion: what sinks, is crushed and comes back, the shared chain's time, the swap meter, and small boards on which the games still differ (#44).
- For this playtest, three flaws of Fusion's CPUs were fixed first (below).

## How to run it

| Command | Does |
| --- | --- |
| `pnpm install`, then `pnpm start` | "Host", set "Match type" to Fusion, and "Played by" of player 2 to CPU |
| `pnpm playtest step-9` | Repeats the playtest: about an hour on 4 threads of the server used here |
| `pnpm playtest step-9 --part 1/8 --out <folder>` | One eighth of it, 3 to 13 minutes on 4 threads. `pnpm playtest --join <folder>` puts all parts together |

## Playtest

6,860 rounds, 14,249 simulated minutes, on commit `78dc218`. Rounds and seeds, from 9000001, were fixed before the run, and it was the first and only one on them. It ran in 8 parts on a server. Merges since then changed Tetra's own planner, which Fusion doesn't use, and how CPUs share out their thinking to threads. A slice of these rounds played again gives the same results. The [full results](playtest.md) have every case.

| Part | Rounds | Longest | Ended in 1st minute |
| --- | --- | --- | --- |
| Equal levels, same combination | 1,540 | 12:36 | 31% |
| Each level against the one below | 4,700 | 11:15 | 30% |
| Equal levels, against the next combination | 220 | 8:00 | 31% |
| Random buttons | 330 | 0:40 | 100% |
| Online, poor link (150–350 ms one way), level 4 | 44 | 4:50 | 50% |
| 4 players with different combinations, level 4 | 22 | 5:28 | 0% |
| 12 players, levels 1 to 5 | 3 | 4:44 | 0% |
| 99 players, level 3 | 1 | 15:14 | 0% |

In the online rounds, both computers always agreed on boards, garbage and winner.

**Versus percentages don't count here.** With all of them changed, 172 rounds of the plan gave exactly the same results.

### Each level against the one below

The higher level's share of rounds, half of them in each seat, with its 95% confidence interval. Luck would give 50%. Every step has 100 rounds, and level 3 against 2 in Tetra + Capsule has 400.

| | 2 vs 1 | 3 vs 2 | 4 vs 3 | 5 vs 4 |
| --- | --- | --- | --- | --- |
| Tetra + Blob | 97% (92–99) | 99% (95–100) | 100% (96–100) | 96% (90–98) |
| Tetra + Capsule | 86% (78–92) | 71.8% (67–76) | 80% (71–87) | 82% (73–88) |
| Blob + Capsule | 95% (89–98) | 99% (95–100) | 100% (96–100) | 94% (88–97) |
| Tetra + Panel | 100% (96–100) | 99% (95–100) | 100% (96–100) | 99% (95–100) |
| Blob + Panel | 81% (72–88) | 100% (96–100) | 100% (96–100) | 85% (77–91) |
| Capsule + Panel | 100% (96–100) | 100% (96–100) | 100% (96–100) | 96% (90–98) |
| Tetra + Blob + Capsule | 95% (89–98) | 94% (88–97) | 98% (93–99) | 95% (89–98) |
| Tetra + Blob + Panel | 99% (95–100) | 99% (95–100) | 100% (96–100) | 94% (88–97) |
| Tetra + Capsule + Panel | 99% (95–100) | 97% (92–99) | 99% (95–100) | 96% (90–98) |
| Blob + Capsule + Panel | 85% (77–91) | 99% (95–100) | 100% (96–100) | 93% (86–97) |
| Tetra + Blob + Capsule + Panel | 96% (90–98) | 94% (88–97) | 99% (95–100) | 97% (92–99) |

The closest step is level 3 against 2 in Tetra + Capsule. Both levels mostly lose there to their own stack, and level 3 gets there sooner because it is faster.

### How long rounds take

Both players have the same combination and level. The aim of #46 is a median of 1–5 minutes over levels 3–5 together, from 120 rounds here. The interval is at 95%. Levels 1 and 2 have 10 rounds each, so only large differences mean anything there.

| | Levels 3–5 together | Aim | Level 1 | Level 2 | Level 3 | Level 4 | Level 5 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Tetra + Blob | 6:13 (5:44–6:53) | **too long** | 2:21 | 9:00 | 9:38 | 5:58 | 4:40 |
| Tetra + Capsule | 1:42 (1:30–1:53) | met | 1:14 | 2:03 | 2:00 | 1:40 | 1:24 |
| Blob + Capsule | 0:49 (0:41–0:53) | **too short** | 2:15 | 3:31 | 1:35 | 0:45 | 0:29 |
| Tetra + Panel | 4:27 (3:34–4:52) | met | 1:53 | 7:24 | 7:15 | 4:28 | 2:09 |
| Blob + Panel | 0:37 (0:34–0:49) | **too short** | 1:54 | 3:07 | 2:29 | 0:33 | 0:26 |
| Capsule + Panel | 0:39 (0:34–0:45) | **too short** | 1:32 | 2:45 | 1:58 | 0:34 | 0:26 |
| Tetra + Blob + Capsule | 2:14 (1:38–2:52) | met | 2:21 | 4:22 | 5:41 | 2:09 | 0:54 |
| Tetra + Blob + Panel | 2:08 (1:52–3:35) | met | 2:59 | 7:08 | 5:58 | 2:00 | 1:03 |
| Tetra + Capsule + Panel | 1:55 (1:30–2:16) | met | 1:40 | 4:31 | 4:39 | 1:41 | 1:04 |
| Blob + Capsule + Panel | 0:43 (0:38–0:50) | **too short** | 1:28 | 4:25 | 1:39 | 0:42 | 0:24 |
| Tetra + Blob + Capsule + Panel | 1:48 (1:25–2:09) | met | 2:24 | 5:11 | 4:13 | 1:32 | 0:52 |

**The better the CPUs, the shorter the round,** from level 3 on. So the short rounds don't come from weak play.

### Chains, fillers and shifters

Levels 3–5 in the same rounds, all combinations added up: 381,787 pieces. The [full results](playtest.md#helpers-and-chains-in-fusion) have each combination.

| Chains of | 1 | 2 | 3 | 4 | 5 or more | Longest |
| --- | --- | --- | --- | --- | --- | --- |
| Share | 64.5% | 23.3% | 7.5% | 2.8% | 2.0% | 16 |

| | Share of all pieces | Cleared something at once | Changed in play |
| --- | --- | --- | --- |
| Fillers | 9.7% | 26% | – |
| Shifters | 10.4% | 53% | 56% |

**CPUs use shifters a lot.** They change more than half of them, and up to 74% with all four games. A shifter clears something twice as often as a filler.

### Different combinations against each other

Levels 1 to 5 with 4 rounds each, for information only: #46 reports these and doesn't tune them. Combinations are far from equal, and Fusion has no percentages between them.

| A | B | Wins A / B |
| --- | --- | --- |
| Tetra + Blob | Tetra + Capsule | 20 / 0 |
| Tetra + Capsule | Blob + Capsule | 0 / 20 |
| Blob + Capsule | Tetra + Panel | 11 / 9 |
| Tetra + Panel | Blob + Panel | 3 / 17 |
| Blob + Panel | Capsule + Panel | 13 / 7 |
| Capsule + Panel | Tetra + Blob + Capsule | 19 / 1 |
| Tetra + Blob + Capsule | Tetra + Blob + Panel | 0 / 20 |
| Tetra + Blob + Panel | Tetra + Capsule + Panel | 18 / 2 |
| Tetra + Capsule + Panel | Blob + Capsule + Panel | 2 / 18 |
| Blob + Capsule + Panel | Tetra + Blob + Capsule + Panel | 18 / 2 |
| Tetra + Blob + Capsule + Panel | Tetra + Blob | 13 / 7 |

## Bugs found and fixed

All three were in the planner of Fusion's CPUs and made rounds longer.

1. **Equal CPUs mirrored each other.** With the same pieces they made the same moves, so all garbage cancelled. Between level 5 CPUs, nothing landed in the first 3 minutes in 9 of 11 combinations. They now differ in small preferences, like the CPUs of the other games.
2. **They ignored a running chain.** A clear in time to extend it counted no more than any other.
3. **They pressed buttons that were lost** while a swap's clear settled. Up to 9% of pieces landed somewhere else than planned.

In small samples, the median of Tetra + Blob went from 8:12 to 6:11, and that of Blob + Panel from 2:47 to 0:39.

## Screenshots

From the app tests. All of these were inspected at 1280 × 800 and in the smallest window, 960 × 600. Everything is readable, and nothing is clipped or overlapping.

| A match against a CPU | All four games, with a chain on the left |
| --- | --- |
| ![Player 1 against a level 3 CPU](against-cpu.webp) | ![Two boards with pieces of all four games](four-games.webp) |

| A Tetra piece sinks | Shifters, with their other shapes |
| --- | --- |
| ![Arrows on the sinking piece, and crushed pieces waiting above the board](sinking.webp) | ![Shifters in play and in the next pieces](shifters.webp) |

| Fillers | Swapping, with the meter running low on the right |
| --- | --- |
| ![Fillers in play, in hold and next](fillers.webp) | ![A frozen piece and the cursor](swapping.webp) |

| The shared chain and its time | Eight players |
| --- | --- |
| ![Chains of 1 and 2 with their bars](chain.webp) | ![One large board and seven small ones](eight-players.webp) |

## Gaps settled

All are in the [decision log](../../decision-log.md), under tickets 42 to 45. The first four are provisional and wait for you:

1. **A shifter starts with any of its shapes,** evenly, and changes in the order of the chosen games.
2. **A changed shifter comes in unturned,** at the same height, and moves in from a wall if it has to.
3. **The look** of sinking, rain, chains, meter, fillers and shifters.
4. **CPUs extend a running chain** if they can get there in time.
5. **Fusion's CPUs have preferences,** like those of the other games. You decided this on 24 December, after this playtest had shown that equal ones mirror each other. All numbers here are with preferences.

## Missing or failing

- **Round length in 5 combinations** (above): Tetra + Blob is too long, and Blob + Capsule, Blob + Panel, Capsule + Panel and Blob + Capsule + Panel are too short. #46 found no value that fixes them without breaking another one.
- CPUs don't build long chains on purpose, and plan one swap at a time.
- Few rounds with many players: 22 with 4, 3 with 12 and 1 with 99.
- **Online, only two CPUs per round were played,** over a simulated connection and not between two copies of the app.
- Nobody has judged yet whether Fusion is fun.

## What to judge by playing

1. **Is Fusion fun?** Start with Tetra + Blob, the closest to the original.
2. **Does it get better with three or four games,** or a mess?
3. **Are rounds without Tetra too short for people too?** If so, should something else remove garbage there?
4. **Shifters:** do you change them in time, and is 1 in 10 right?
5. **Fillers:** do they help, or only break the rhythm?
6. **The shared chain:** is half a second enough to extend one?
7. **Sinking and rain:** can you follow what happens?
8. **Do CPUs feel fair** at the level you play?
