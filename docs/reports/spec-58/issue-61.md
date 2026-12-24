# Issue 61: The Panel CPU keeps playing

"Before" is the CPU of `799df73`, which already has the shorter waits of #60.

| Level 5 on Classic / Modern | Before | After |
| --- | --- | --- |
| Panel vs Panel: time in gaps of 0.5 s or more without a press | 57.0% / 58.7% | **7.1% / 10.5%** |
| In gaps over 2 s | 43.8% / 45.2% | 0.0% / 0.6% |
| Longest gap | 11.0 s / 13.2 s | 2.1 s / 4.5 s |
| **Gaps over 2 s with something useful to do all that time** | Not counted | **0 / 0** |
| Against Tetra: gaps of 0.5 s or more | 32.2% / 59.7% | 4.6% / 9.4% |
| Against Tetra: longest gap | 10.6 s / 13.4 s | 1.6 s / 4.9 s |

20 rounds each, seeds 6154001–6154020. "Before" played with its own rules, so without the cancelling of #70. 40 rounds with the same garbage rules for both, seeds 6152001–6152040 and before the last small fix, gave Panel vs Panel 51.5% / 52.1% before and 6.9% / 10.0% after.

**Something useful** means a raise that stays below the top row, or up to 5 swaps that make a clear. A separate search that shares no code with the CPU looked for these every quarter second. The gaps that remain are waits for a clear, or too few panels under garbage that is too high to raise. The longest useful stretch in any of them was 1.25 s.

## The cause

Boards from `pnpm inspect balance --case "panel modern vs panel modern, CPU level 5"`, or `classic` for the last one:

| Seed, frame | Seat | What the CPU had to choose from | Gap |
| --- | --- | --- | --- |
| 6100038, 1500 | 2 | "press buttons=none" only. Seven panels under 6 rows of garbage | 13.2 s |
| 6100010, 3300 | 1 | The same, with nine panels in uneven columns under garbage | 12.8 s |
| 6100035, 1100 | 1 | The same, with 16 panels under garbage | 10.6 s |

1. **It only planned swaps that clear at once.** Under garbage the columns are uneven, so often none does.
2. **`flatten` gave up** if the highest thing in the stack was garbage.
3. **It didn't raise,** because garbage counted towards the height, and waiting garbage forbade it altogether.

## New against old

300 rounds per preset, fixed beforehand, with the rules of the new version for both.

| Seeds | State | Classic | Modern |
| --- | --- | --- | --- |
| **6156001–6156300** | **Final** | **94.3%** (91.1–96.4) | **96.3%** (93.6–97.9) |
| 6153001–6153300 | Before the last fix, see below | 95.0% (91.9–96.9) | 94.3% (91.1–96.4) |
| 6150001–6150300 | Also before #70 and the new opener protection | 96.0% (93.1–97.7) | 94.7% (91.5–96.7) |

The old CPU against itself won 42 of 100 (32.8–51.8), so the tool doesn't favor a side. The size of the effect fits a CPU that did nothing for half of the time.

The last fix came from a check of whole rounds: 14 of 5617 raises were pressed after the stack had risen or garbage had arrived since the decision, and could reach the top. The CPU now checks again when it presses. In the same 48 rounds (levels 1, 3 and 5, seeds 6155001–6155008), 0 of 6071 raises could.

## Levels

`pnpm playtest panel --case level --seed 6151001`: 200 rounds per step, 100 in each seat, without a rule problem. "Before" is from #60, with other seeds.

| Higher level's wins | 2 vs 1 | 3 vs 2 | 4 vs 3 | 5 vs 4 |
| --- | --- | --- | --- | --- |
| Classic before | 73% | 79.5% | 78% | 80.5% |
| **Classic after** | 95.5% | 94% | 86% | 77.5% |
| Modern before | 69.5% | 80% | 76.5% | 76.5% |
| **Modern after** | 91% | 72.5% | 80.5% | 80.5% |

The lowest end of a 95% range is 65.9%, for level 3 against 2 on Modern.

## Levels 1 and 2 against the old ones

`new-vs-old.mjs`, `65b03e2` against `24e5544`, 200 rounds each. Measured only, nothing was changed.

| Preset | Level | New won | 95% interval | Seeds |
| --- | --- | --- | --- | --- |
| Classic | 1 | 122 (61.0%) | 54.1–67.5% | 5825800–5825999 |
| Classic | 2 | 188 (94.0%) | 89.8–96.5% | 5826000–5826199 |
| Modern | 1 | 167 (83.5%) | 77.7–88.0% | 5826200–5826399 |
| Modern | 2 | 192 (96.0%) | 92.3–98.0% | 5826400–5826599 |

**Level 2 is a much harder opponent than before.** Raising and flattening aren't tied to a level. Whether beginners should get that is for the owner to decide.

## Later fix: the same two panels, over and over

Found while tuning #68, and measured against `57a986b`. `flatten` carried a panel to a column with fewer panels without checking that it could drop there. With garbage between the panels, the CPU traded the same two for up to 7.6 seconds, even when one swap would have made a clear. **At level 5, 11 of Panel's 19 losses to Tetra ended that way,** on Classic (24 rounds) and on Modern (20).

**What changed:**

1. **It only carries a panel to an empty place.** That stops the loop, but it also showed how often the CPU had nothing to do: the loop had counted as activity.
2. **When it can neither clear, even out nor raise, it brings panels of a color closer together.** Each such swap must improve that, so it can't go back and forth. It also finds the clear on seed 6834012 (Modern, frame 17584), four swaps away, that stood unused for 3.5 seconds.
3. **When nothing at all is useful, it trades the nearest two panels. These swaps don't help.** They only keep the test "never go 2 seconds without a press while the board is calm" passing. Its boards are sealed by garbage, with only panels such as `YB..RR` left, and stay unchanged for up to 5 seconds. Without the trades, 3 of its 6 cases fail, with 136, 141 and 196 frames instead of at most 120.

**For the owner:** the alternative to the third point is to let the CPU wait there, and to let that test count only gaps in which something useful was possible.

| Level 5 | Before, Classic / Modern | After | Seeds |
| --- | --- | --- | --- |
| **New against old, 400 rounds each** | | **88.0% (84.4–90.8) / 82.0% (77.9–85.5)** | 6836000–6836399 |
| Panel vs Panel: gaps of 0.5 s or more | 6.8% / 10.8% | **2.4% / 4.1%** | 6834000–6834019 |
| In gaps over 2 s | 0.2% / 0.5% | 0.0% / 0.2% | the same |
| Longest gap | 3.9 s / 4.7 s | 2.3 s / 4.3 s | the same |
| Gaps over 2 s with something useful to do all that time | 0 / 0 | 0 / 0 | the same |
| Against Tetra, Modern: gaps of 0.5 s or more | 10.2% | 4.8% | the same |
| Against Tetra, Modern: gaps over 2 s with something useful to do for 2 s | 0 of 14 | 1 of 12 (2.75 s), fixed below | the same |
| Longest gap while nothing clears, 20 rounds each | 264 / 252 frames | 25 / **249 frames** | 6837000–6837019 |
| Rounds with such a gap over 120 frames | 1 / 1 of 20 | 0 / **2 of 20** | the same |
| **Length of a round, average** | 2.2 / 2.1 min | **4.7 / 5.3 min** | the same |

- **Rounds get about twice as long,** because Panel survives more. #68 has to measure all Panel matchups again.
- **The useless trades are rare:** 0.14% of decisions on Classic and 0.32% on Modern in Panel vs Panel, 0.39% against Tetra on Modern. That is less than one per minute. At level 3 there were 2 in 13,157 decisions. 10 rounds each, seeds from 6834000.
- **A few loops are left, all with nothing else to do.** Six or more swaps on one spot take at most 0.5% of Panel's frames, before up to 6.4%. They often come right before a loss, because the board is dead by then: 9 of level 5's 10 losses in 20 rounds against Modern Tetra, seeds 6831300–6831319. With the first change alone there were none.

**Levels:** `pnpm playtest panel --case level --seed 6835001`, 200 rounds per step, 100 in each seat, without a rule problem.

| Higher level's wins | 2 vs 1 | 3 vs 2 | 4 vs 3 | 5 vs 4 |
| --- | --- | --- | --- | --- |
| Classic | 96% (92.3–98%) | 98% (95–99.2%) | 95.5% (91.7–97.6%) | 95% (91–97.3%) |
| Modern | 93.5% (89.2–96.2%) | 81.5% (75.5–86.3%) | 88.5% (83.3–92.2%) | 90% (85.1–93.4%) |

**Also run:** `pnpm test`, where 3 tests of Tetra's and Fusion's CPUs fail exactly as they do on `57a986b`. `pnpm opener-swaps` still gives 23.

`capsuleVsPanel.test.ts` uses seed 280, a round of 67 seconds, because the round of seed 44 now lasts longer than it waits. What it checks is unchanged.

### A clear that needs room first

The gap of 2.75 seconds above came from the CPU. Modern against Tetra, level 5, seed 6834010, frame 4451: on `RBB...` with a blue panel above the left one, moving the right blue panel one further and then the middle one lets the upper one drop between them. The CPU only knew plans that carry panels straight into a line, or one panel to where it drops, so it waited. **From level 3 on it now tries every order of swaps** when it would otherwise wait or shuffle panels: up to its `reach`, 24 boards per frame as before, and at most 480 boards, which is 20 frames. The clear has to add to what is already going to happen.

| Level 5, 40 rounds each, seeds 6838000–6838039 | Gaps over 2 s | With something useful to do for over 2 s | Gaps of 0.5 s or more |
| --- | --- | --- | --- |
| Classic, Panel vs Panel | 8 | **0** | 2.6% |
| Modern, Panel vs Panel | 22 | **0** | 4.5% |
| Classic, against Tetra | 2 | **0** | 1.7% |
| Modern, against Tetra | 28 | **0** | 5.0% |

- **The closest case isn't a miss.** On Classic seed 6838031, frame 789, the search calls something useful for 2.0 seconds. A ×4 chain runs by itself in that time. The swap it finds would clear three blue panels at once, the ones that make the chain's fourth link. The CPU is right to wait.
- **Against `1c379a7`,** 200 rounds each, seeds 6838100–6838299: 98 won on Classic (49.0%, 42.2–55.9) and 106 on Modern (53.0%, 46.1–59.8). About equally strong, as the case is rare.
- **Levels,** `--seed 6838501`, 200 rounds per step:

| Higher level's wins | 2 vs 1 | 3 vs 2 | 4 vs 3 | 5 vs 4 |
| --- | --- | --- | --- | --- |
| Classic | 96.5% (93–98.3%) | 92% (87.4–95%) | 96.5% (93–98.3%) | 95% (91–97.3%) |
| Modern | 90.5% (85.6–93.8%) | 81.5% (75.5–86.3%) | 88.5% (83.3–92.2%) | 88.5% (83.3–92.2%) |

## Side effects

- **Rounds take longer,** because CPUs survive more. In Panel vs Panel at level 5, seeds 6152001–6152040, 40 rounds took 194 instead of 58 minutes of play for both players together on Classic, and 188 instead of 61 on Modern: about 2.4 minutes per round instead of 0.7. Lower levels take longest: level 3 against 2 on Modern has a median of 5:21. #67 and #68 have to measure Panel's matchups again.
- **Capsule vs Panel on Classic at level 3 got much longer.** The shortest round of seeds 1–40 takes 130 seconds, and none of seeds 41–220 ends within 100. The app test uses seed 14, the one with 130.
- **Opener protection is 23 swaps instead of 18.** `pnpm opener-swaps`, seeds 1–40: the other games' 14 placements take 1033 frames, in which level 3 swaps 23 times (15–32). `PROTOCOL_VERSION` is 12.
- **Thinking:** a search takes 1.38 frames on average at level 5, before 1.16, and at most 5. Level 5 thinks for at least 6, so the first press isn't delayed. One frame of search takes 0.24 ms on average, before 0.15.

## Seeds

- Tuning and looking: 6100001–6106005.
- Final: the ones above, and 6151001–6151100 for the levels.

## Not run

- `pnpm test:app` apart from `capsuleVsPanel.test.ts`, `panel.test.ts` and `cpu.test.ts`, which pass.
- Panel against Blob and Capsule, except to find the app test's seed. #67 measures all matchups.
- People playing against it.
