# Versus balance report

2026-12-25, for #93. **All 20 matchups meet every target between CPUs of the top level. With the old percentages, 12 of them missed one.**

- **Every game plays itself at 100% now,** on both presets.
- **Capsule's attack on another Capsule player is stronger.** Without that, their rounds took about 8 to 9 minutes at 100%.
- **The percentages between different games were measured again,** and 19 of 24 changed. Only level 6 counts, so lower levels can be uneven.
- **Every CPU level still beats the one below it,** in all four games.

**To play first:** Blob vs Blob, where half of the Modern rounds between top CPUs end within 16 seconds, and Modern Tetra vs Capsule, where Capsule's attacks count more than fourfold. CPUs don't play like people, so every value is a starting point.

## Results

CPUs of level 6 on the same preset, 200 rounds per row, 100 in each seat order. Wins are the first game's share, with a 95% interval. The targets are 40–60% of the wins, and a median of at most 5 minutes with no lower limit ([ADR 2](../../adr/0002-same-game-baseline-and-top-cpu-balance.md)).

"Before" has the percentages of #68 and Capsule's old attack. CPUs, clear delays and seeds are the same in both. The full reports are [before](before.md) and [after](after.md).

### Classic

| Matchup | Wins before | Wins after | Median before | Median after | Misses before |
| --- | --- | --- | --- | --- | --- |
| Tetra vs Tetra | – | – | 3:52 | 3:52 | none |
| Tetra vs Blob | 70.5% | 56.5% (49.6–63.2) | 1:34 | 1:49 | wins |
| Tetra vs Capsule | 71% | 51% (44.1–57.8) | 4:33 | 4:18 | wins |
| Tetra vs Panel | 34.5% | 46% (39.2–52.9) | 1:42 | 1:52 | wins |
| Blob vs Blob | – | – | 1:23 | 0:30 | none |
| Blob vs Capsule | 71.5% | 53% (46.1–59.8) | 1:52 | 1:45 | wins |
| Blob vs Panel | 9% | 48.5% (41.7–55.4) | 4:52 | 2:06 | wins |
| Capsule vs Capsule | – | – | 5:07 | 4:46 | length |
| Capsule vs Panel | 3.5% | 51.5% (44.6–58.3) | 2:34 | 4:02 | wins |
| Panel vs Panel | – | – | 2:19 | 0:52 | none |

### Modern

| Matchup | Wins before | Wins after | Median before | Median after | Misses before |
| --- | --- | --- | --- | --- | --- |
| Tetra vs Tetra | – | – | 4:36 | 4:36 | none |
| Tetra vs Blob | 99.5% | 47% (40.2–53.9) | 3:15 | 1:23 | wins |
| Tetra vs Capsule | 99% | 53.5% (46.6–60.3) | 4:27 | 4:01 | wins |
| Tetra vs Panel | 80% | 52% (45.1–58.8) | 4:27 | 4:17 | wins |
| Blob vs Blob | – | – | 1:29 | 0:16 | none |
| Blob vs Capsule | 51% | 51.5% (44.6–58.3) | 1:06 | 0:58 | none |
| Blob vs Panel | 8.5% | 45.5% (38.7–52.4) | 1:03 | 0:56 | wins |
| Capsule vs Capsule | – | – | 4:34 | 3:08 | none |
| Capsule vs Panel | 11% | 47% (40.2–53.9) | 2:57 | 2:43 | wins |
| Panel vs Panel | – | – | 2:11 | 0:46 | none |

**After:** no misses. All 8,000 rounds before and after ended without a crash, a broken rule or a different replay.

The intervals reach past 40–60% in some rows. Other seeds can put a matchup near the edge on the other side, most likely Classic Tetra vs Blob.

## Capsule against itself

At 100% with the old attack, the median was 8:44 on Classic and 7:58 on Modern (20 rounds each, seeds from 9310001).

**CPU play was tried first and wasn't enough.** 20 to 24 rounds per try, all with the old attack:

| Try | Classic | Modern |
| --- | --- | --- |
| Raises with fewer than 6 viruses left instead of 3 | 8:23 | 7:21 |
| With fewer than 10 | 7:49 | 7:13 |
| With fewer than 10, on a stack up to 9 high instead of 7 | 7:25 | not played |
| With fewer than 20, up to 8 high | 7:34 | not played |
| Values an attack twice as much | 8:54 | 7:51 |
| That, and raises with fewer than 10 | 8:13 | 7:24 |

The CPUs that attack more also cancel more. None of these changes is in the game.

**So the attack changed,** in pieces for another Capsule player:

| | 2 lines | 3 lines | 4+ lines | Each virus | Emptied bottle | Classic | Modern | Rounds |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Before | 2 | 3 | 4 | 1 | 4 | 8:44 | 7:58 | 20 |
| As against other games | 4 | 8 | 12 | 2 | 12 | 5:19 | 3:59 | 50 |
| **Chosen** | 4 | 8 | 12 | 3 | 12 | 4:40 | 2:38 | 200 |
| With fewer for lines | 4 | 6 | 8 | 3 | 12 | 4:45 | 3:17 | 200 |
| With 4 per virus | 4 | 8 | 12 | 4 | 12 | 4:05 | 2:01 | 60 |

The chosen one differs from the attack on other games only in the viruses, so there is little to remember. A garbage row still uses up 8. At 6, rounds were not clearly shorter, and those against other games would have changed too.

## Modern Tetra vs Capsule

This was the hardest to balance. While both sides send little, even rounds are too long:

| Tetra → Capsule | Capsule → Tetra | Tetra wins | Median | Rounds |
| --- | --- | --- | --- | --- |
| 10% | 200% | 45% | 7:49 | 40 |
| 15% | 300% | 50% | 5:31 | 40 |
| 20% | 350% | 50% | 5:16 | 50 |
| 25% | 400% | 57.5% | 4:25 | 80 |
| **25%** | **415%** | 52% | 3:57 | 200 |
| 25% | 440% | 37.5% | 3:56 | 80 |

## CPU levels

6,720 rounds, each level against the one below. The higher one wins in every step, and every 95% interval is above half. The closest is Classic Blob, level 3 against 2: 59.5% (52.6–66.1). [All steps](levels.md).

No planner changed, but Capsule's CPU guesses from the attack table how much a clear cancels, so it plays a little differently. That guess is right against Capsule and too high against most other games.

## Seeds

| Used for | Seeds |
| --- | --- |
| Tuning, with 20 to 200 rounds per try | From 9310001 to 9334200, not all of them |
| Results, played once with the final values | 9350001–9350200 |
| CPU levels | Those of the plan `step-5`, from 1 |

To repeat the results: `pnpm playtest balance`. For the levels: `pnpm playtest step-5 --case ", level"`. After a change, tune with `--seed` on other seeds.

## What it can't tell

- **How it feels.** Nobody has played with these values.
- **Lower levels and mixed presets.** Neither was measured between different games.
- **Swap and Fusion** aren't balanced here. A short Swap playtest (`swap`, 233 rounds) found nothing broken. Fusion's attack is unchanged.

## Earlier reports

- [#68](per-preset/README.md): a table for each preset, levels 3 to 5
- [#24](first-balance/README.md): the first balance
