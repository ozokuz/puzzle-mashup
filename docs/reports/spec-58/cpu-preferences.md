# CPU preferences: equal CPUs stop mirroring each other

**It works.** With two equal level 5 CPUs, nothing had landed by 3:00 in up to 100 of 100 rounds. Now that happens in at most 3 of 100, in every preset of the four single games. Every level still beats the one below.

- **A small cost can't be ruled out.** Against the same CPU without a preference, Modern Blob and both Capsules won about 48%.
- **The owner accepted that cost,** and decided how two unlucky Tetra tests are checked.
- **Fusion has no preference,** because its CPUs are out of scope in #58. They press the same buttons as at `2b88c9c`.
- **Level 4's T-spin and quad streaks** average about 3 clears, where a test asked for 4. They missed it without a preference too, so the owner set 2.5 for level 4. See [Two Tetra tests](#two-tetra-tests-that-now-use-averages).

"Before" is `2b88c9c`, the tip of `feat/58-cpus`. "After" is the same with preferences. Final seeds and round counts were fixed before each run. How it works is in the [decision log](../../decision-log.md#cpu-preferences).

## Equal CPUs, the same pieces for both

100 rounds per row, seeds 5837400–5837499 for both sides. The last column gives player 2 other pieces, by the method of [issue-70.md](issue-70.md), with the CPUs of "after": 60 rounds, seeds 5837400–5837459. There, something landed by 3:00 in every round.

| | Level | Nothing landed by 3:00 | Median round | Median with different pieces |
| --- | --- | --- | --- | --- |
| **Tetra, Classic** | 3 | 0 → 0 | 2:20 → 2:33 | 2:13 |
| | 4 | 0 → 0 | 2:55 → 2:48 | 2:07 |
| | **5** | **98 → 3** | 4:48 → 4:08 | 3:26 |
| **Tetra, Modern** | 3 | 0 → 0 | 4:30 → 4:09 | 3:50 |
| | 4 | 0 → 0 | 2:50 → 3:17 | 3:09 |
| | **5** | **7 → 0** | 3:38 → 3:16 | 2:48 |
| **Blob, Classic** | 3 | 0 → 0 | 1:51 → 1:34 | 1:48 |
| | 4 | 1 → 0 | 1:35 → 1:02 | 1:07 |
| | **5** | **100 → 0** | 6:26 → 1:20 | 1:04 |
| **Blob, Modern** | 3 | 0 → 0 | 1:39 → 1:42 | 1:40 |
| | 4 | 0 → 0 | 1:06 → 0:56 | 0:51 |
| | **5** | **100 → 0** | 4:48 → 1:10 | 0:46 |
| **Capsule, Classic** | 3 | 0 → 0 | 4:22 → 4:17 | 3:50 |
| | 4 | 0 → 0 | 4:16 → 4:31 | 4:10 |
| | **5** | **100 → 0** | 5:44 → 4:35 | 4:18 |
| **Capsule, Modern** | 3 | 0 → 0 | 3:25 → 3:11 | 3:09 |
| | 4 | 0 → 0 | 3:23 → 3:02 | 2:44 |
| | **5** | **100 → 0** | 5:02 → 3:02 | 2:37 |
| **Panel, Classic** | 3, 4, 5 | 0, 0, 0, unchanged | 5:04, 4:46, 2:07 | 4:56, 4:18, 2:11 |
| **Panel, Modern** | 3, 4, 5 | 0, 0, 0, unchanged | 5:30, 4:21, 2:27 | 5:21, 4:30, 2:14 |

- **Level 5 rounds last a little longer than with different pieces,** because the boards only differ after a while. Classic Tetra takes the longest: the first garbage lands after about 40 to 55 seconds (median of tuning rounds).
- **Panel's CPU presses exactly the same buttons as before.** Checked in 344,343 frames of 40 rounds, all levels, seeds 5830700–5830703.

## Is a preference a handicap?

Level 5 with a preference against level 5 without, seats swapped every other round. The goal was an interval that includes 50% and starts above 45%.

| | 400 rounds, seeds 5837000–5837399 | 1200 more, seeds 5838400–5839599 | Together |
| --- | --- | --- | --- |
| Tetra, Classic | 52.8% (47.9–57.6) | | |
| Tetra, Modern | 50.7% (45.9–55.6) | | |
| Blob, Classic | 54.0% (49.1–58.8) | | |
| **Blob, Modern** | 47.2% (42.4–52.1) | 47.8% (44.9–50.6) | 47.6% (45.2–50.1) |
| **Capsule, Classic** | 49.2% (44.4–54.1) | 48.4% (45.6–51.2) | 48.6% (46.2–51.1) |
| **Capsule, Modern** | 48.5% (43.6–53.4) | 47.8% (44.9–50.6) | 47.9% (45.5–50.4) |

- **In the 400 rounds that were asked for, three of six miss the lower limit.** With 400 rounds, even a CPU that wins exactly half only just reaches it (45.1%). That is why those three got more rounds, decided after seeing the first result.
- All three together stay within the goal, but a loss of about 2 points is likely.
- **An earlier version followed the preference all round long.** In Modern Tetra it won 46.0% (41.2–50.9) of 400 rounds, seeds 5835000–5835399, and 48.0% of 1000 tuning rounds. That is why a preference now ends after 200 decisions. The other five won 49.0–50.7% in that run, against `65b03e2`.

**Modern Tetra against `3a76acf`, for #65:** level 5 won 62.5% (57.7–67.1) of 400 rounds, seeds 5857000–5857399.

## Levels

Won by the higher level, with preferences on both sides. 120 rounds per step and 200 for 5 vs 4, from seed 5838000.

| | 2 vs 1 | 3 vs 2 | 4 vs 3 | 5 vs 4 |
| --- | --- | --- | --- | --- |
| Tetra, Classic | 75.8% (67.4–82.6) | 97.5% | 96.7% | 95.0% |
| Tetra, Modern | 83.3% (75.7–88.9) | 100% | 100% | 99.0% |
| Blob, Classic | 68.3% (59.6–76.0) | 99.2% | 81.7% (73.8–87.6) | 79.0% (72.8–84.1) |
| Blob, Modern | 80.8% (72.9–86.9) | 99.2% | 95.0% | 95.5% |
| Capsule, Classic | 90.0% | 95.0% | 95.8% | 86.0% (80.5–90.1) |
| Capsule, Modern | 90.8% | 97.5% | 97.5% | 98.0% |
| Panel, Classic | 95.8% | 93.3% | 86.7% (79.4–91.6) | 79.0% (72.8–84.1) |
| Panel, Modern | 95.0% | 82.5% (74.7–88.3) | 75.0% (66.6–81.9) | 77.0% (70.7–82.3) |

## Fusion doesn't have it

- **Same buttons as `2b88c9c`:** in all 11 combinations, one round each of level 1 to 5 against itself and of 1 against 5, seed 1. That is 66 rounds and 869,459 frames. Turning the preference off wasn't enough: of exactly equal ends, the new search took another one than the old. That had changed 1 of the first 55 rounds, so Fusion keeps the old rule.
- **Its equal level 5 CPUs still mirror each other.** In 7 combinations, nothing had landed by 3:00 in 8 to 20 of 20 rounds each. With a preference it was 0 of 20 in all of them (seeds 5830900–5830919, with an earlier version). So the test that garbage gets through leaves Fusion out. Fusion has the older, weaker test back, that the two don't press the same buttons on every frame.
- `outlasts someone pressing random buttons` for Blob and Panel passes unchanged. With a preference, level 1 lost seed 1.

**The single games play as at `c639d57`,** the last version before Fusion was left out: the same buttons in 80 rounds and 930,953 frames. Every game and preset, levels 1 to 5 against themselves, seeds 1 and 2.

## How often it changes a decision

- In 12 rounds at level 5, 22 of 5,960 decisions took an option with a lower score, always by less than 4 points. Other changes are exact ties. Seeds 5833510–5833512, Tetra (both presets), Modern Blob and Modern Capsule. In each, `pnpm inspect` showed a score and preference that explain the choice, among the options it lists.
- **Prepared boards with 18 other preferences,** 67 tests of Tetra, Blob and Capsule each. Two boards were sometimes played differently:
  - The hole under an overhang wasn't closed within two pieces in 4 of 18. It was always closed by the third, with 200 preferences. This happens even with a preference of 1 point, so the planner sees a tie.
  - The 4-wide with little garbage waiting, in 1 of 18.
- With 12 points instead of 4, the first garbage landed sooner, but the 4-wide board changed in 3 of 8.

## Two Tetra tests that now use averages

Both rested on a few fixed seeds, and failed on level 4 with a preference. The owner decided to keep their numbers and check the average over more rounds. Both now play 10 rounds, a number chosen by the time they take: about 1 second per round on a busy machine. Seeds count up from 1; the opener test takes the first 10 that open with a 4-wide.

| Test | Asks for, on average | Level 4 | Level 5 |
| --- | --- | --- | --- |
| `tetraSpins`: T-spin doubles per round | 3 | 3.2 | passes |
| **`tetraSpins`: longest streak with both T-spins and quads** | 4, now 2.5 at level 4 | 3.3 | passes |
| `tetraOpener`: placements after the combo | more than 30 | 46.8 | 48.4 |

- **The streak isn't bad luck.** Over 80 rounds, seeds 1–80, level 4 averages 2.9 with a preference and 3.2 without (standard error 0.2 each). A round without such a streak counts as 0. More rounds won't make it pass. Before, 3 rounds passed without a preference because seeds 1–3 happened to be good ones.
- The doubles average 3.3 with a preference and 3.4 without, over the same 80 rounds.
- That the CPU plays as usual once its combo is over is still checked in every round, for all 10.
- **The owner decided** to ask 2.5 of level 4 and to keep 4 at level 5.

`tests/app/capsuleVsPanel.test.ts` waits for a fixed CPU round, which now lasts too long. It got seed 44 instead of 2, as after earlier changes. That round took 86 seconds. The seed has changed again since: see [issue-61.md](issue-61.md).

## Other checks

- `pnpm typecheck` passes. `pnpm test`, in four parts: 1271 passed and 1 failed, level 4's streaks above, before the owner's number. 22 are skipped, the check that garbage gets through in the 11 Fusion combinations.
- `pnpm test:app`: 36 of 37 passed. The other was the test above, which passes with its new seed. It ran at `c639d57`, not again after Fusion was left out.

## Tuning seeds

5830000–5833999, in parts. Final runs of earlier versions used 5835000–5835499 and 5836000–5836199.

**Not run:** `pnpm cpu-cost`, the `balance` and `step-5` playtests, and rounds against people.
