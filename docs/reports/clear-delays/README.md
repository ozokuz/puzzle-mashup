# Clear delays report

2026-12-25, for #105. **Clears now take time in Tetra, Blob and Capsule. All 20,000 rounds before and all 20,000 after ended without a crash, a broken rule or a disagreement.**

- **Pace:** strong Tetra CPUs lose the most. Modern level 5 places 24% fewer pieces per second, because it clears so often. Blob loses 13% there, Capsule 4%, and Panel, whose rules didn't change, at most 2%.
- **Rounds:** they last 1 to 38 seconds longer in most matchups. Modern Tetra vs Blob grew the most, from 1:34 to 2:12. Two with Classic Tetra got slightly shorter.
- **Balance:** Tetra wins less against every other game, by 3 to 15 points. It loses over 10 points in three matchups: Modern Tetra vs Capsule and vs Panel, and Classic Tetra vs Panel. Against Classic Capsule it is 7. The 3 points against Blob can be chance.
- **Targets:** 11 of 20 matchups meet every target of #25, and 12 did before. Classic Tetra vs Panel now misses by wins. Three pass 5:00, by 1 to 24 seconds: Classic Capsule vs Capsule, and Modern Tetra vs Capsule and vs Panel. Modern Blob vs Blob reaches a minute again.

No percentage was changed here. That is #93.

## Results

The plan is `balance`: CPUs of equal level on the same preset. "Before" is commit 4d5703e. Both runs have the same cases and seeds, so the difference comes from the delays and from Tetra's CPU waiting for its next piece. Wins are the first game's share over levels 3–5 together, 600 rounds, with a 95% interval. "Median" is the length of those rounds. The targets are 35–65% together, 20–80% at each level, and 1–5 minutes.

### Classic

| Matchup | Wins before | Wins after | Levels 3 / 4 / 5 before | after | Median before | after | Misses before | after |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Tetra vs Tetra | – | – | – | – | 3:03 | 3:03 | none | none |
| Tetra vs Blob | 47.7% (43.7–51.7) | 44.8% (40.9–48.8) | 18 / 50 / 76 | 16 / 53 / 66 | 1:05 | 1:11 | wins | wins |
| Tetra vs Capsule | 36.8% (33.1–40.8) | 30.2% (26.6–34) | 0 / 30 / 80 | 1 / 20 / 70 | 3:06 | 3:05 | wins | wins |
| Tetra vs Panel | 43.2% (39.3–47.2) | 31.3% (27.8–35.2) | 24 / 48 / 57 | 26 / 38 / 30 | 2:31 | 2:22 | none | wins |
| Blob vs Blob | – | – | – | – | 1:04 | 1:11 | none | none |
| Blob vs Capsule | 55.7% (51.7–59.6) | 58% (54–61.9) | 49 / 58 / 60 | 54 / 52 / 68 | 1:33 | 1:40 | none | none |
| Blob vs Panel | 56% (52–59.9) | 54.5% (50.5–58.4) | 80 / 56 / 32 | 76 / 60 / 28 | 3:57 | 4:15 | none | none |
| Capsule vs Capsule | – | – | – | – | 4:49 | 5:01 | none | length |
| Capsule vs Panel | 49.3% (45.3–53.3) | 47.7% (43.7–51.7) | 84 / 57 / 6 | 87 / 51 / 5 | 3:52 | 4:03 | wins | wins |
| Panel vs Panel | – | – | – | – | 4:03 | 4:03 | none | none |

### Modern

| Matchup | Wins before | Wins after | Levels 3 / 4 / 5 before | after | Median before | after | Misses before | after |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Tetra vs Tetra | – | – | – | – | 4:07 | 4:32 | none | none |
| Tetra vs Blob | 54.2% (50.2–58.1) | 51.5% (47.5–55.5) | 14 / 50 / 98 | 10 / 50 / 95 | 1:34 | 2:12 | wins | wins |
| Tetra vs Capsule | 67.2% (63.3–70.8) | 54.5% (50.5–58.4) | 20 / 82 / 99 | 12 / 58 / 94 | 4:59 | 5:24 | wins | wins and length |
| Tetra vs Panel | 60.7% (56.7–64.5) | 46% (42.1–50) | 28 / 68 / 86 | 18 / 52 / 69 | 4:48 | 5:10 | wins | wins and length |
| Blob vs Blob | – | – | – | – | 0:51 | 1:01 | length | none |
| Blob vs Capsule | 54% (50–57.9) | 48.3% (44.4–52.3) | 50 / 54 / 58 | 43 / 54 / 48 | 0:51 | 0:56 | length | length |
| Blob vs Panel | 49% (45–53) | 42.7% (38.8–46.7) | 58 / 46 / 44 | 54 / 47 / 26 | 1:24 | 1:49 | none | none |
| Capsule vs Capsule | – | – | – | – | 4:38 | 4:49 | none | none |
| Capsule vs Panel | 47.7% (43.7–51.7) | 43.5% (39.6–47.5) | 63 / 42 / 38 | 62 / 42 / 26 | 4:01 | 4:03 | none | none |
| Panel vs Panel | – | – | – | – | 4:09 | 4:09 | none | none |

## Pieces per second

For Panel, swaps per second. Each is over all of a CPU's rounds in the plan.

| Game | Level 1 | Level 2 | Level 3 | Level 4 | Level 5 | Change at 1 / 3 / 5 |
| --- | --- | --- | --- | --- | --- | --- |
| Tetra Classic | 0.56 → 0.54 | 0.71 → 0.68 | 0.91 → 0.84 | 1.11 → 1.01 | 1.42 → 1.28 | −2% / −8% / −10% |
| Blob Classic | 0.43 → 0.41 | 0.50 → 0.47 | 0.57 → 0.54 | 0.65 → 0.61 | 0.73 → 0.68 | −4% / −5% / −7% |
| Capsule Classic | 0.46 → 0.46 | 0.55 → 0.54 | 0.64 → 0.62 | 0.74 → 0.72 | 0.86 → 0.83 | −1% / −2% / −3% |
| Panel Classic | 0.57 → 0.58 | 0.93 → 0.93 | 1.42 → 1.42 | 2.07 → 2.06 | 3.37 → 3.35 | 0% / 0% / −1% |
| Tetra Modern | 0.61 → 0.60 | 0.84 → 0.80 | 1.17 → 1.05 | 1.71 → 1.47 | 3.20 → 2.43 | −2% / −10% / −24% |
| Blob Modern | 0.58 → 0.53 | 0.72 → 0.65 | 0.91 → 0.83 | 1.15 → 1.03 | 1.45 → 1.26 | −8% / −9% / −13% |
| Capsule Modern | 0.53 → 0.52 | 0.65 → 0.64 | 0.79 → 0.77 | 0.97 → 0.93 | 1.19 → 1.14 | −1% / −3% / −4% |
| Panel Modern | 0.59 → 0.59 | 0.91 → 0.91 | 1.31 → 1.30 | 1.91 → 1.90 | 3.14 → 3.08 | 0% / 0% / −2% |

The runs save no pieces per second. These are the pieces of each case, divided by its simulated minutes, which are rounded to whole ones.

## What it can't tell

- CPUs don't feel a pause the way people do, and wait it out exactly. Whether the clears are easy to follow and still quick enough is for playing.
- The numbers are **[Start]**.
- A round's course changes with its first clear, so the same seed soon gives different rounds. Differences of a few points can be chance.

The full reports have every case: [before](before.md) and [after](after.md). To repeat a run: `pnpm playtest balance`.
