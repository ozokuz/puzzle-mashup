# Issue 62: Capsule CPUs and full columns

"Before" is the CPU of `cb77802`, "after" is this one. Both play under the same rules, with #59, #60 and #70 merged. Seeds and rounds were fixed before the final runs, and each ran once.

## Why the CPU lost to one column

The counts of #55 came out the same again: 10 of 30 losses on the Modern mirror at `f8c15e0` (seeds 500001–500010), and 7 of 30 with the percentages of #56 (700001–700010).

| Round | What the boards show |
| --- | --- |
| Modern mirror, level 3, seed 500007, seat 2, `f8c15e0` | At frame 23333 the column is 12 high: seven halves of changing colors on a blue virus in row 5. The CPU plays on the other seven columns until it is 18 high. |
| Modern mirror, level 4, seed 500006, seat 1, `f8c15e0` | The same over a blue virus in row 7. Three yellow halves lie under the top one, and the CPU never digs down to them. |
| Modern mirror, level 5, seed 6200001, seat 1, `cb77802` | A left column over a blue virus stands from frame 3337 to 11448. The others are 0–4 high at the end. |

- **Digging looked bad to the CPU.** A line on top of the column makes it higher first, and height above row 7 cost more points than the run was worth.
- **It didn't know the point of no return.** Once a line on the top no longer fits below row 17, only lines across the column lower it, one row at a time. With changing colors, that is from 14 rows on.
- **Placements that lose at once weren't avoided for certain.** When looking further ahead, the scores of later capsules hid the loss.

## Losses with a full column

Counted as in #55: at the loser's last decision, one column is at least 6 rows above the next. Levels 3–5, 40 rounds each, seeds 6251000–6251039, with Capsule in the first seat.

| Matchup | Before | After | With the rest at most 4 high, before | After |
| --- | --- | --- | --- | --- |
| Capsule vs Capsule, Classic | 37 of 120 losses | 11 of 120 | 2 | 0 |
| Capsule vs Capsule, Modern | 30 of 120 | 17 of 120 | 4 | 0 |
| Capsule vs Panel, Classic | 19 of 72 | 7 of 52 | 1 | 0 |
| Capsule vs Panel, Modern | 20 of 97 | 6 of 83 | 0 | 0 |
| All | 106 of 409 (26%) | 41 of 375 (11%) | 7 | 0 |

**The ones that remain are mostly another kind of loss.** In the rounds looked at, the rest of the board was crowded too, often 8–12 high, and the column usually filled up shortly before the end. The Modern mirror improved least.

## New level 5 against old level 5

200 rounds per preset, seeds 6250000–6250199, with `new-vs-old.mjs`:

| Preset | New won | 95% interval | Median round |
| --- | --- | --- | --- |
| Classic | 169 (84.5%) | 78.8–88.9% | 4:03 |
| Modern | 167 (83.5%) | 77.7–88.0% | 2:11 |

## Levels

`pnpm playtest capsule-levels --seed 6252000`, 80 rounds per step, seeds 6252000–6252039 in both seat orders. It passed, so every 95% interval is above half.

| Preset | 2 vs 1 | 3 vs 2 | 4 vs 3 | 5 vs 4 |
| --- | --- | --- | --- | --- |
| Classic | 91% | 98% | 96% | 85% |
| Modern | 94% | 96% | 98% | 100% |

## Garbage rows

- **Room for a row:** tests with a prepared board, levels 3–5 on both presets. The old CPU takes a stronger attack and loses to the row, the new one makes room.
- **Viruses from rows:** the tests pass with the old CPU as well. In the rounds of the table above, the share of all viruses that were cleared stayed about the same: 82% before and 80% after on the Classic mirror, 86% and 84% on Modern, 65% and 64% against Panel on Classic, 62% and 63% on Modern. Viruses from rows can't be told apart from others once they are on the board.

## Thinking time

| Level | First input, before | After | Planning per CPU and frame, before | After |
| --- | --- | --- | --- | --- |
| 3 | 23.94 frames | 23.90 | 17 µs | 28 µs |
| 4 | 14.98 | 14.99 | 27 µs | 47 µs |
| 5 | 8.59 | 8.59 | 59 µs | 79 µs |

Modern mirror, 10 rounds of up to 3000 frames, seeds 6200100–6200109, while other work ran on the computer. `pnpm cpu-cost` over all games was too uneven at that time to compare.

## How the points were found

Tuned by playing against the old CPU, with the cross-entropy method, then rounded and compared by hand. That used seeds 6200000–6221039, but not all of them. Tuned with the percentages of #56, before #70 was merged.

After the final runs, #61, #63, #64 and #66 were merged. 30 rounds of the Modern mirror (seeds 6250000–6250009, levels 3–5) gave the same lists and totals with the CPU from before that merge and after it.

## Tests

Type checking, `pnpm test` (1,204 tests) and the app tests (37) pass with everything merged. The app test with a whole match between a Capsule and a Panel CPU has a new fixed seed, 2 instead of 14: the CPU plays differently now, so the old round took 276 seconds instead of 130, longer than the test waits. What it checks is unchanged.

## Not run

- The complete `step-5` and `step-6` playtests and the balance plan. Capsule wins more against Panel now (68 of 120 on Classic instead of 48, and 37 instead of 23 on Modern), so its matchups need the new percentages of #58's third part.
- Full columns against Tetra and Blob
