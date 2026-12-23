# Step 5 report: Capsule and Panel

2026-12-23. Covers tickets #15, #16 and #17. **The automated playtest passed: all four games finish rounds in all 16 matchups on every preset, and every CPU level clearly beats the one below it.** The benchmark with 99 mixed boards meets both targets.

**The main finding is balance: Capsule beat Panel in 78 of 80 CPU rounds.** No GDD number was changed. Nobody has played this step yet.

## What was built

- Capsule (GDD 2.3) with both presets: viruses, raising, stall protection and its own attack table.
- Panel (GDD 2.4) with both presets: swapping while panels clear, chains, manual raising and solid garbage blocks.
- CPU players at five levels for both, and both in local and online play.

## How to run it

| Command | Does |
| --- | --- |
| `pnpm install`, then `pnpm start` | The title screen has all four games to play alone. "Host" leads to matches |
| `pnpm playtest step-5` | Repeats the playtest: about 9 minutes on 8 threads |
| `pnpm test:app` | Plays the real app: about 4 minutes |
| `pnpm benchmark --lineup mixed` | 99 boards of all four games. Close other programs first |

## Playtest

6,848 rounds with fixed seeds, 9,834 simulated minutes. **None crashed, broke a rule check or differed when replayed, and all ended,** the longest after 13:42. The [full results](playtest.md) have every case.

These numbers come from a second run, after the code review let garbage land on a Panel board whose stack touches the top (GDD 3.3). Nobody's number of wins between equal levels changed, and two Panel level percentages moved by at most one point.

| Part | Rounds | Longest | Ended in 1st minute |
| --- | --- | --- | --- |
| CPUs of equal level, all 64 pairings of game and preset, 2 rounds per level | 640 | 12:07 | 34% |
| Each CPU level against the one below | 4,480 | 13:42 | 52% |
| Random buttons, all 64 pairings, 25 rounds each | 1,600 | 1:51 | 98% |
| Online over a poor connection (150–350 ms one way), level 4 CPUs, all 64 pairings, 2 rounds each | 128 | 9:39 | 43% |

The 64 pairings put every game and preset in each seat, so Capsule vs Panel was played both ways around. In the online rounds, both computers always agreed on boards, garbage and winner.

### Each level against the one below

The higher level's share of rounds, half of them in each seat, with its 95% confidence interval. Luck would give 50%.

| | Rounds per step | 2 vs 1 | 3 vs 2 | 4 vs 3 | 5 vs 4 |
| --- | --- | --- | --- | --- | --- |
| Tetra Classic | 80 | 83.8% (74–90) | 96.3% (90–99) | 95% (88–98) | 93.8% (86–97) |
| Tetra Modern | 80 | 83.8% (74–90) | 100% (95–100) | 97.5% (91–99) | 100% (95–100) |
| Blob Classic | 200 | 63% (56–69) | 94.5% (90–97) | 68% (61–74) | 78.5% (72–84) |
| Blob Modern | 200 | 73.5% (67–79) | 97.5% (94–99) | 76% (70–81) | 87% (82–91) |
| Capsule Classic | 80 | 92.5% (85–96) | 92.5% (85–96) | 88.8% (80–94) | 90% (82–95) |
| Capsule Modern | 80 | 95% (88–98) | 98.8% (93–100) | 87.5% (78–93) | 97.5% (91–99) |
| Panel Classic | 200 | 68.5% (62–74) | 73% (66–79) | 85% (79–89) | 73% (66–79) |
| Panel Modern | 200 | 65.5% (59–72) | 79.5% (73–84) | 76.5% (70–82) | 77% (71–82) |

The closest steps are Blob Classic and Panel Modern from level 1 to 2. Tetra and Blob do as in step 3.

### Every matchup at equal levels

Wins for A / B and the median length, with presets and both seat orders added up. A game against itself has 8 rounds per level, the others 16. Only large differences mean anything.

| A vs B | Level 1 | Level 2 | Level 3 | Level 4 | Level 5 | All |
| --- | --- | --- | --- | --- | --- | --- |
| Tetra vs Tetra | 6 / 2, 1:36 | 3 / 5, 1:39 | 4 / 4, 1:56 | 2 / 6, 1:21 | 4 / 4, 2:43 | 19 / 21, 1:34 |
| Tetra vs Blob | 2 / 14, 1:38 | 4 / 12, 2:00 | 7 / 9, 0:34 | 5 / 11, 0:32 | 8 / 8, 0:19 | 26 / 54, 1:03 |
| Tetra vs Capsule | 0 / 16, 1:32 | 0 / 16, 2:02 | 8 / 8, 4:25 | 10 / 6, 5:15 | 13 / 3, 4:20 | 31 / 49, 3:04 |
| Tetra vs Panel | 2 / 14, 1:37 | 5 / 11, 1:48 | 15 / 1, 1:50 | 14 / 2, 1:25 | 13 / 3, 0:45 | 49 / 31, 1:37 |
| Blob vs Blob | 2 / 6, 2:06 | 4 / 4, 1:16 | 4 / 4, 0:30 | 5 / 3, 0:30 | 5 / 3, 0:19 | 20 / 20, 0:44 |
| Blob vs Capsule | 0 / 16, 1:20 | 1 / 15, 1:14 | 5 / 11, 1:42 | 8 / 8, 2:08 | 6 / 10, 1:27 | 20 / 60, 1:30 |
| Blob vs Panel | 8 / 8, 1:28 | 8 / 8, 1:45 | 12 / 4, 0:38 | 10 / 6, 0:39 | 2 / 14, 0:18 | 40 / 40, 0:53 |
| Capsule vs Capsule | 4 / 4, 5:37 | 3 / 5, 7:31 | 6 / 2, 7:00 | 4 / 4, 6:57 | 6 / 2, 6:10 | 23 / 17, 6:33 |
| Capsule vs Panel | 15 / 1, 1:41 | 16 / 0, 0:56 | 16 / 0, 1:16 | 15 / 1, 1:03 | 16 / 0, 1:23 | 78 / 2, 1:12 |
| Panel vs Panel | 6 / 2, 0:51 | 3 / 5, 1:13 | 4 / 4, 1:11 | 1 / 7, 0:51 | 4 / 4, 0:39 | 18 / 22, 0:58 |

<details>
<summary>The same by preset, with 2 or 4 rounds per level</summary>

| A vs B | Level 1 | Level 2 | Level 3 | Level 4 | Level 5 | All |
| --- | --- | --- | --- | --- | --- | --- |
| Tetra Classic vs Tetra Classic | 2 / 0, 1:36 | 1 / 1, 1:46 | 1 / 1, 2:23 | 0 / 2, 2:43 | 2 / 0, 4:57 | 6 / 4, 2:21 |
| Tetra Classic vs Tetra Modern | 2 / 2, 1:30 | 3 / 1, 1:56 | 0 / 4, 1:08 | 0 / 4, 1:01 | 0 / 4, 0:42 | 5 / 15, 1:12 |
| Tetra Classic vs Blob Classic | 0 / 4, 1:42 | 1 / 3, 1:53 | 1 / 3, 0:56 | 0 / 4, 1:20 | 1 / 3, 1:00 | 3 / 17, 1:23 |
| Tetra Classic vs Blob Modern | 0 / 4, 1:39 | 0 / 4, 2:07 | 0 / 4, 0:23 | 0 / 4, 0:26 | 0 / 4, 0:14 | 0 / 20, 0:31 |
| Tetra Classic vs Capsule Classic | 0 / 4, 1:31 | 0 / 4, 2:23 | 0 / 4, 4:10 | 1 / 3, 5:15 | 4 / 0, 7:51 | 5 / 15, 3:58 |
| Tetra Classic vs Capsule Modern | 0 / 4, 1:26 | 0 / 4, 1:45 | 0 / 4, 3:07 | 1 / 3, 4:30 | 1 / 3, 4:49 | 2 / 18, 3:27 |
| Tetra Classic vs Panel Classic | 1 / 3, 1:48 | 1 / 3, 1:48 | 3 / 1, 2:06 | 4 / 0, 1:42 | 2 / 2, 1:15 | 11 / 9, 1:48 |
| Tetra Classic vs Panel Modern | 0 / 4, 1:27 | 1 / 3, 1:50 | 4 / 0, 2:59 | 2 / 2, 2:27 | 3 / 1, 2:18 | 10 / 10, 2:04 |
| Tetra Modern vs Tetra Modern | 0 / 2, 1:36 | 1 / 1, 0:57 | 1 / 1, 4:30 | 0 / 2, 2:57 | 0 / 2, 5:41 | 2 / 8, 2:56 |
| Tetra Modern vs Blob Classic | 1 / 3, 1:39 | 2 / 2, 1:52 | 4 / 0, 0:56 | 4 / 0, 0:29 | 4 / 0, 0:19 | 15 / 5, 0:59 |
| Tetra Modern vs Blob Modern | 1 / 3, 1:35 | 1 / 3, 1:54 | 2 / 2, 0:30 | 1 / 3, 0:22 | 3 / 1, 0:17 | 8 / 12, 0:36 |
| Tetra Modern vs Capsule Classic | 0 / 4, 1:37 | 0 / 4, 1:58 | 4 / 0, 4:51 | 4 / 0, 6:28 | 4 / 0, 2:27 | 12 / 8, 2:38 |
| Tetra Modern vs Capsule Modern | 0 / 4, 1:39 | 0 / 4, 1:55 | 4 / 0, 6:49 | 4 / 0, 5:35 | 4 / 0, 2:44 | 12 / 8, 3:12 |
| Tetra Modern vs Panel Classic | 1 / 3, 1:31 | 2 / 2, 1:46 | 4 / 0, 1:00 | 4 / 0, 0:41 | 4 / 0, 0:23 | 15 / 5, 0:56 |
| Tetra Modern vs Panel Modern | 0 / 4, 1:31 | 1 / 3, 1:54 | 4 / 0, 1:05 | 4 / 0, 1:10 | 4 / 0, 0:31 | 13 / 7, 1:21 |
| Blob Classic vs Blob Classic | 1 / 1, 2:12 | 0 / 2, 1:55 | 1 / 1, 0:45 | 1 / 1, 0:43 | 1 / 1, 0:55 | 4 / 6, 1:07 |
| Blob Classic vs Blob Modern | 1 / 3, 1:47 | 0 / 4, 1:16 | 0 / 4, 0:28 | 0 / 4, 0:23 | 0 / 4, 0:19 | 1 / 19, 0:30 |
| Blob Classic vs Capsule Classic | 0 / 4, 1:10 | 0 / 4, 1:08 | 0 / 4, 1:24 | 2 / 2, 2:06 | 0 / 4, 1:04 | 2 / 18, 1:08 |
| Blob Classic vs Capsule Modern | 0 / 4, 1:09 | 0 / 4, 0:47 | 0 / 4, 1:35 | 0 / 4, 0:57 | 0 / 4, 0:23 | 0 / 20, 0:46 |
| Blob Classic vs Panel Classic | 2 / 2, 1:39 | 0 / 4, 1:41 | 3 / 1, 1:13 | 2 / 2, 0:54 | 0 / 4, 0:19 | 7 / 13, 1:10 |
| Blob Classic vs Panel Modern | 0 / 4, 2:12 | 0 / 4, 1:46 | 2 / 2, 0:38 | 0 / 4, 0:34 | 0 / 4, 0:19 | 2 / 18, 0:51 |
| Blob Modern vs Blob Modern | 0 / 2, 2:33 | 2 / 0, 0:55 | 1 / 1, 0:37 | 2 / 0, 0:30 | 2 / 0, 0:24 | 7 / 3, 0:43 |
| Blob Modern vs Capsule Classic | 0 / 4, 2:10 | 1 / 3, 5:54 | 3 / 1, 2:28 | 3 / 1, 2:35 | 3 / 1, 2:15 | 10 / 10, 2:35 |
| Blob Modern vs Capsule Modern | 0 / 4, 2:22 | 0 / 4, 1:21 | 2 / 2, 1:30 | 3 / 1, 2:26 | 3 / 1, 2:40 | 8 / 12, 2:05 |
| Blob Modern vs Panel Classic | 4 / 0, 1:09 | 4 / 0, 1:55 | 4 / 0, 0:34 | 4 / 0, 0:42 | 2 / 2, 0:22 | 18 / 2, 0:46 |
| Blob Modern vs Panel Modern | 2 / 2, 1:48 | 4 / 0, 1:35 | 3 / 1, 0:33 | 4 / 0, 0:35 | 0 / 4, 0:12 | 13 / 7, 0:42 |
| Capsule Classic vs Capsule Classic | 1 / 1, 6:56 | 1 / 1, 6:00 | 2 / 0, 7:20 | 1 / 1, 8:38 | 2 / 0, 10:42 | 7 / 3, 7:35 |
| Capsule Classic vs Capsule Modern | 2 / 2, 4:29 | 2 / 2, 7:55 | 1 / 3, 5:48 | 1 / 3, 6:57 | 0 / 4, 5:54 | 6 / 14, 6:05 |
| Capsule Classic vs Panel Classic | 4 / 0, 1:00 | 4 / 0, 0:49 | 4 / 0, 1:22 | 4 / 0, 0:59 | 4 / 0, 1:00 | 20 / 0, 0:59 |
| Capsule Classic vs Panel Modern | 4 / 0, 1:57 | 4 / 0, 2:25 | 4 / 0, 1:35 | 3 / 1, 3:57 | 4 / 0, 3:22 | 19 / 1, 2:37 |
| Capsule Modern vs Capsule Modern | 1 / 1, 5:00 | 0 / 2, 6:42 | 1 / 1, 8:52 | 0 / 2, 4:45 | 2 / 0, 7:15 | 4 / 6, 6:32 |
| Capsule Modern vs Panel Classic | 4 / 0, 1:03 | 4 / 0, 0:52 | 4 / 0, 0:49 | 4 / 0, 0:44 | 4 / 0, 0:52 | 20 / 0, 0:51 |
| Capsule Modern vs Panel Modern | 3 / 1, 3:38 | 4 / 0, 2:08 | 4 / 0, 1:27 | 4 / 0, 3:07 | 4 / 0, 1:26 | 19 / 1, 1:55 |
| Panel Classic vs Panel Classic | 2 / 0, 0:44 | 1 / 1, 1:27 | 1 / 1, 1:08 | 0 / 2, 1:15 | 2 / 0, 0:54 | 6 / 4, 1:08 |
| Panel Classic vs Panel Modern | 0 / 4, 0:42 | 0 / 4, 1:00 | 0 / 4, 1:08 | 2 / 2, 0:37 | 3 / 1, 0:38 | 5 / 15, 0:48 |
| Panel Modern vs Panel Modern | 2 / 0, 1:08 | 0 / 2, 1:47 | 1 / 1, 1:57 | 1 / 1, 0:51 | 1 / 1, 0:56 | 5 / 5, 1:09 |

</details>

**Balance, reported and not changed:**

- **Capsule nearly always beats Panel,** at every level and on every preset. Capsule's attacks arrive at 100% and Panel's at 33%. At levels 3 to 5, Capsule sent 70 units per round and Panel 43.
- **Capsule also wins at levels 1 and 2 against everyone:** 32 of 32 against Tetra and 31 of 32 against Blob. From level 3, Tetra Modern beats it every time (24 of 24), while Tetra Classic still mostly loses.
- **Capsule against itself takes long,** 6:33 in the median. All other matchups have medians between 0:44 and 3:04.
- **Tetra beats Panel from level 3** (42 of 48), but loses at levels 1 and 2 (7 of 32).
- **Rounds with Blob are still short,** as in steps 2 to 4, except against Capsule.
- CPU strength differs between games at the same level, so part of this may be the CPUs and not the rules.

## Opener protection in Panel

It lasts **18 swaps**, measured again with Capsule included. Other games take 1018 frames for 14 placements in the median, and level 3 Panel CPUs swap 18 times in that. It was 989 frames and also 18 swaps without Capsule. `pnpm opener-swaps` repeats this.

## Benchmark

Same reference machine and rules as step 1: all four games on both presets, 1,200 frames, nothing else running.

| 99 mixed boards | Simulated, average | 99% of frames within | Target: under 4 ms | On screen | Target: 60 fps |
| --- | --- | --- | --- | --- | --- |
| 1920 × 1080, no window ([full](benchmark-mixed.md)) | 0.18 ms | 0.33 ms | **Met** | 60 fps, none late | **Met** |
| 3072 × 1920, fullscreen window ([full](benchmark-mixed-window.md)) | 0.18 ms | 0.30 ms | **Met** | 60 fps, none late | **Met** |

- Inside the app, 99% of frames took up to 1.1 ms to simulate. Drawing takes 3.8 ms on average in the window, of 16.7 ms available.
- One of the 99 boards topped out before the end.
- Attacks between 99 players and CPU thinking aren't measured. Both belong to step 7.

![One large board and 98 small ones](99-mixed-boards.webp)

## The real app

Every game has completed a local, a CPU and an online match in the app tests. Tetra and Blob did so in steps 2 to 4 and again now. New tests play whole Capsule vs Panel matches: two people at one keyboard, two CPUs, and two copies of the app online, with Panel as the host. The two copies ran on one computer.

The screenshots were inspected against GDD 7 and 8, also in the smallest window. Everything is readable, and nothing is clipped or overlapping.

| Lobby | Capsule's four lines arrive at Panel | Two CPUs |
| --- | --- | --- |
| ![Capsule and Panel in the lobby](lobby.webp) | ![Two garbage blocks fall on Panel](capsule-attacks-panel.webp) | ![A Capsule CPU against a Panel CPU](cpu-vs-cpu.webp) |

| Online, the host's view | Online, the guest's view | Online result |
| --- | --- | --- |
| ![The host plays Panel](online-host.webp) | ![The guest plays Capsule](online-guest.webp) | ![The host has won](online-results.webp) |

| Capsule against Tetra | Panel against Tetra |
| --- | --- |
| ![Capsule attacks Tetra](capsule-attacks-tetra.webp) | ![Panel and Tetra CPUs](panel-vs-tetra.webp) |

## Tests

`pnpm test` takes 42 s on the reference machine instead of 105. The long files are split by game and run side by side. Random play has 10 seeds per setup instead of 25, and online CPU pairings 1 instead of 2. Every pairing is still tested, and the playtest plays the larger numbers.

New tests check Capsule vs Panel both ways: strength, shape and landing limits.

## Bugs found and fixed

None. Ticket 17 changed tests, tools and documents, and no game code.

## Gaps settled

All are in the [decision log](../../decision-log.md). These deserve a look first:

1. **Panel's rise pauses after a clear,** not during it.
2. **Garbage reaching past Panel's top** doesn't lose at once. It counts as touching the top.
3. **Panel takes new garbage 60 frames after the last has landed,** because it has no placements to wait for.
4. **What hangs over gaps after a Capsule raise** falls when the next capsule locks.

## Missing or failing

- Nothing in step 5 is known to fail.
- With 2 rounds per case, the pairing results show only large differences.
- Not tried: two computers, Windows, or a real controller.
- Sounds were checked for playing, not listened to.

## What to judge by playing

1. **Capsule vs Panel:** is Panel as helpless for people as for CPUs?
2. **Capsule vs Capsule:** are rounds of 6 minutes or more too long?
3. **Panel:** can you build chains by hand, and are the clear and swap times right?
4. **Raising in Capsule:** is it worth using, and is one second between raises right?
5. **Level 3 in both games:** is it a fair default?
