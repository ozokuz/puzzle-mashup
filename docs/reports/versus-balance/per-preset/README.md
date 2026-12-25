# Versus balance report

> This is the report of #68. #93 set same-game matchups to 100% and measured the others again at the top CPU level only: see the [current report](../README.md).

2026-12-24, for #68. **12 of the 20 matchups between two games now meet every target. With the old percentages it was 6.**

A matchup percentage says how much of an attack arrives, for each pair of games. Two CPUs of equal level should win about equally often, in rounds of 1–5 minutes.

- **What changed:** 26 of the 32 percentages. Classic and Modern have their own now. No rule changed here, and the CPUs of #58 were already in place.
- **What got better:** the hopeless matchups. Classic Tetra and Blob won no round against Panel, and Capsule almost none on either preset. Each of these now wins about half of its rounds, 47–56% over levels 3–5.
- **Your wishes:** Capsule vs Capsule sends less, but only by 8% on Classic and 18% on Modern. Blob's percentage rose in 6 of 8 cases. In Modern Blob vs Blob and Blob vs Capsule, that wish went before the target: rounds last about 50 seconds. Blob vs Blob is the only matchup that met every target before and doesn't now.
- **What still misses:** those two by length, and six by wins, five of them with Tetra. Tetra's CPU gains more from level 3 to 5 than the others, and one percentage has to serve every level. Most miss only at level 3 or 5. Modern Tetra vs Capsule is the only one that also misses over all three levels, where Tetra wins 67%.

**To decide after playing.** The game has a provisional value for each of these for now, and more options are [below](#what-you-can-choose). Apart from the 10%, the numbers under "Otherwise" are from smaller runs.

| Question | In the game now | Otherwise |
| --- | --- | --- |
| Modern Blob vs Blob: more garbage, or longer rounds? | 12%: rounds of 0:50 | 10%, as before: 1:00, exactly at the limit |
| Modern Blob vs Capsule: strong Blob attacks, or longer rounds? | Blob sends 33%: rounds of 0:51 | 20%, with 75% back: 1:21 and every target met, but Blob sends about a third less |
| Classic Capsule vs Capsule: is 8% less enough? | 240%: 4:48 | 200%: 12% less, but 5:38 |
| Modern Tetra vs Capsule: which miss is better? | Tetra sends 25%: it wins 67%, in 4:59 | 20%: 57%, but 5:10 and only 10% at level 3 |

**To play first:** Capsule vs Capsule, Modern Blob vs Blob and Modern Tetra vs Capsule. The whole list is [here](#to-judge-by-playing). CPUs don't play like people, so every value is a starting point.

## Results

CPUs of equal level on the same preset, levels 3–5 together, 600 rounds per row. Wins are the first game's share, with a 95% interval. The targets are 35–65% together, 20–80% at each level, and a median of 1–5 minutes.

"Before" is the percentages of #56, with the same rules, CPUs and seeds as "after". So the difference comes from the percentages alone. The full reports have each level: [before](before.md) and [after](after.md). The four Modern matchups with Tetra have other seeds than the other 16. See [Seeds](#seeds).

**The receiver's preset alone decides which percentages count.** The Modern values also apply when only the receiver plays Modern: Classic Tetra sends 25% to Modern Capsule. The Classic values apply whenever the receiver plays Classic. The balance plan plays only rounds in which both use the same preset, so **mixed presets are neither tuned nor judged.**

### Classic

| Matchup | Wins before | Wins after | Levels 3 / 4 / 5 after | Median before | Median after | Misses before | Misses after |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Tetra vs Tetra | – | – | – | 3:02 | 3:02 | none | none |
| Tetra vs Blob | 48% | 47.7% (43.7–51.7%) | 18 / 50 / 76 | 1:06 | 1:04 | **level 3** | **level 3** |
| Tetra vs Capsule | 28.7% | 36.8% (33.1–40.8%) | 1 / 31 / 80 | 2:25 | 3:05 | **together, level 3, level 4** | **level 3** |
| Tetra vs Panel | 0% | 47.3% (43.4–51.3%) | 35 / 51 / 57 | 1:55 | 2:16 | **together, level 3, level 4, level 5** | none |
| Blob vs Blob | – | – | – | 1:19 | 1:04 | none | none |
| Blob vs Capsule | 17.2% | 55.7% (51.7–59.6%) | 49 / 58 / 61 | 1:11 | 1:33 | **together, level 3, level 4, level 5** | none |
| Blob vs Panel | 0% | 56% (52–59.9%) | 73 / 63 / 33 | 0:47 | 4:04 | **together, level 3, level 4, level 5, length** | none |
| Capsule vs Capsule | – | – | – | 4:22 | 4:48 | none | none |
| Capsule vs Panel | 1% | 51.2% (47.2–55.1%) | 86 / 60 / 8 | 3:12 | 3:51 | **together, level 3, level 4, level 5** | **level 3, level 5** |
| Panel vs Panel | – | – | – | 5:16 | 3:58 | **length** | none |

### Modern

| Matchup | Wins before | Wins after | Levels 3 / 4 / 5 after | Median before | Median after | Misses before | Misses after |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Tetra vs Tetra | – | – | – | 4:06 | 4:06 | none | none |
| Tetra vs Blob | 76.8% | 54.2% (50.2–58.1%) | 14 / 51 / 98 | 0:27 | 1:33 | **together, level 4, level 5, length** | **level 3, level 5** |
| Tetra vs Capsule | 98.5% | 67.2% (63.3–70.8%) | 20 / 83 / 99 | 0:54 | 4:59 | **together, level 3, level 4, level 5, length** | **together, level 4, level 5** |
| Tetra vs Panel | 34.8% | 60% (56–63.8%) | 22 / 75 / 84 | 6:07 | 4:51 | **together, level 3, length** | **level 5** |
| Blob vs Blob | – | – | – | 1:00 | 0:50 | none | **length** |
| Blob vs Capsule | 85.8% | 54% (50–57.9%) | 50 / 55 / 58 | 0:54 | 0:51 | **together, level 3, level 4, level 5, length** | **length** |
| Blob vs Panel | 1.3% | 45.2% (41.2–49.2%) | 56 / 46 / 35 | 1:33 | 1:20 | **together, level 3, level 4, level 5** | none |
| Capsule vs Capsule | – | – | – | 3:10 | 4:38 | none | none |
| Capsule vs Panel | 0% | 50.5% (46.5–54.5%) | 66 / 46 / 40 | 2:15 | 3:41 | **together, level 3, level 4, level 5** | none |
| Panel vs Panel | – | – | – | 5:17 | 4:02 | **length** | none |

### Garbage per minute

Units per minute of play, before → after, levels 3–5. "Landed" is what landed on that player's own board. In Capsule vs Capsule, the units are pieces.

**Classic**

| Matchup | Player | Sent | Cancelled | Landed |
| --- | --- | --- | --- | --- |
| Tetra vs Tetra | Each | 77 → 77 | 21 → 21 | 56 → 56 |
| Tetra vs Blob | Tetra | 19 → 20 | 6 → 7 | 50 → 55 |
|  | Blob | 61 → 67 | 3 → 3 | 17 → 17 |
| Tetra vs Capsule | Tetra | 55 → 55 | 23 → 22 | 68 → 56 |
|  | Capsule | 92 → 79 | 21 → 19 | 33 → 34 |
| Tetra vs Panel | Tetra | 5 → 68 | 13 → 29 | 92 → 63 |
|  | Panel | 106 → 93 | 2 → 11 | 3 → 57 |
| Blob vs Blob | Each | 16 → 23 | 4 → 6 | 12 → 16 |
| Blob vs Capsule | Blob | 32 → 63 | 3 → 2 | 25 → 14 |
|  | Capsule | 28 → 17 | 5 → 6 | 25 → 47 |
| Blob vs Panel | Blob | 5 → 48 | 2 → 2 | 32 → 9 |
|  | Panel | 34 → 11 | 1 → 3 | 4 → 45 |
| Capsule vs Capsule | Each | 53 → 49 | 19 → 18 | 32 → 30 |
| Capsule vs Panel | Capsule | 9 → 54 | 8 → 18 | 49 → 38 |
|  | Panel | 57 → 56 | 3 → 7 | 6 → 48 |
| Panel vs Panel | Each | 60 → 73 | 11 → 13 | 48 → 59 |

**Modern**

| Matchup | Player | Sent | Cancelled | Landed |
| --- | --- | --- | --- | --- |
| Tetra vs Tetra | Each | 253 → 253 | 113 → 113 | 138 → 138 |
| Tetra vs Blob | Tetra | 54 → 25 | 18 → 18 | 95 → 119 |
|  | Blob | 117 → 139 | 8 → 5 | 45 → 20 |
| Tetra vs Capsule | Tetra | 112 → 56 | 27 → 41 | 53 → 101 |
|  | Capsule | 80 → 142 | 34 → 24 | 62 → 31 |
| Tetra vs Panel | Tetra | 63 → 83 | 57 → 56 | 121 → 112 |
|  | Panel | 178 → 169 | 18 → 20 | 45 → 63 |
| Blob vs Blob | Each | 36 → 42 | 10 → 13 | 25 → 28 |
| Blob vs Capsule | Blob | 145 → 107 | 5 → 9 | 18 → 33 |
|  | Capsule | 23 → 42 | 14 → 17 | 100 → 72 |
| Blob vs Panel | Blob | 25 → 87 | 7 → 8 | 39 → 31 |
|  | Panel | 46 → 39 | 4 → 9 | 20 → 78 |
| Capsule vs Capsule | Each | 66 → 54 | 27 → 21 | 38 → 33 |
| Capsule vs Panel | Capsule | 10 → 85 | 10 → 26 | 60 → 43 |
|  | Panel | 72 → 69 | 4 → 13 | 6 → 73 |
| Panel vs Panel | Each | 74 → 89 | 15 → 17 | 59 → 72 |

### Levels 1 and 2

These have no targets. The first game's wins and the median. Some rounds are very short or long here: Classic Capsule beats Panel in 0:35 at level 1, and Modern Blob vs Blob takes 6 to 7 minutes.

**Classic**

| Matchup | Level 1 before | after | Level 2 before | after |
| --- | --- | --- | --- | --- |
| Tetra vs Tetra | 1:33 | 1:33 | 1:34 | 1:34 |
| Tetra vs Blob | 19%, 1:49 | 15%, 1:53 | 46%, 2:06 | 46%, 2:06 |
| Tetra vs Capsule | 0%, 1:04 | 0%, 1:10 | 1%, 1:05 | 0%, 1:10 |
| Tetra vs Panel | 42%, 1:06 | 58%, 1:01 | 0%, 1:57 | 27%, 1:36 |
| Blob vs Blob | 2:41 | 2:32 | 2:40 | 2:40 |
| Blob vs Capsule | 0%, 1:24 | 2%, 1:42 | 0%, 1:09 | 1%, 1:28 |
| Blob vs Panel | 55%, 1:16 | 88%, 1:26 | 1%, 2:03 | 10%, 3:48 |
| Capsule vs Capsule | 3:09 | 4:00 | 4:03 | 4:11 |
| Capsule vs Panel | 96%, 1:13 | 100%, 0:35 | 40%, 5:32 | 96%, 1:23 |
| Panel vs Panel | 0:48 | 0:42 | 4:20 | 2:57 |

**Modern**

| Matchup | Level 1 before | after | Level 2 before | after |
| --- | --- | --- | --- | --- |
| Tetra vs Tetra | 1:28 | 1:28 | 1:37 | 1:37 |
| Tetra vs Blob | 1%, 1:54 | 0%, 2:01 | 2%, 2:44 | 1%, 3:11 |
| Tetra vs Capsule | 0%, 1:06 | 0%, 1:03 | 0%, 1:08 | 0%, 1:03 |
| Tetra vs Panel | 1%, 1:37 | 1%, 1:30 | 0%, 2:31 | 0%, 2:21 |
| Blob vs Blob | 6:07 | 6:00 | 7:55 | 7:02 |
| Blob vs Capsule | 26%, 2:48 | 8%, 1:09 | 11%, 2:19 | 1%, 0:53 |
| Blob vs Panel | 7%, 4:06 | 30%, 3:56 | 0%, 6:02 | 5%, 5:54 |
| Capsule vs Capsule | 2:44 | 3:32 | 3:15 | 4:08 |
| Capsule vs Panel | 18%, 4:39 | 84%, 1:09 | 3%, 6:51 | 73%, 3:57 |
| Panel vs Panel | 2:59 | 1:44 | 6:20 | 5:22 |

## Your two wishes

| Wish | Outcome | Went before a target? |
| --- | --- | --- |
| **Capsule vs Capsule sends less than at 275%** | 240% on Classic and 200% on Modern. Each player sends only 8% and 18% less per minute, because lowering the percentage changes what is sent far less than expected. Why wasn't measured. | No, both meet their targets |
| **Blob sends more** | Its percentage rose in 6 of 8 cases. Modern Blob → Capsule stays, and Modern Blob → Tetra fell from 45% to 30%. | **Yes, in Modern Blob vs Blob and Modern Blob vs Capsule** |

- **Modern Blob vs Blob:** 12% gives up a target that 10% meets. Each player sends 16% more, and the median falls from 1:00 to 0:50. 10% is exactly at the limit: a smaller run on other seeds had 0:57. 8% has more room (1:20) and sends less than before.
- **Modern Blob vs Capsule:** 33% keeps each Blob attack as strong as before, but the median is 0:51. It was 0:54 before, so that missed too. 20% against 75% would meet every target, and Blob would send about a third less.
- **Modern Blob vs Tetra went the other way:** a target came before the percentage. At 45%, rounds lasted 0:27. Blob still sends more per minute, 139 instead of 117, because it lives longer.
- **Blob also sends less per minute in Modern Blob vs Capsule,** 107 instead of 145. Capsule is no longer overrun there, so Blob is under more pressure.

## What you can choose

Each matchup can be changed by itself, by one or two numbers. After that, its final rounds have to be played again.

- Percentages are first game → second / second → first. Wins are the first game's at levels 3 / 4 / 5, then together. **Bold** misses a target.
- **How it was played:** "Final" is 200 rounds per level, "100" is 100 per level, and "scan" is 24–60. They use different seeds, so small differences between rows mean little.
- **Old Tetra** means that the row is from before Tetra's CPU learned to dig on Modern. With the fix, level 3 wins more and rounds take longer.

| Matchup | Percentages | Wins | Median | Played | |
| --- | --- | --- | --- | --- | --- |
| Classic Capsule vs Capsule | 240, now | – | 4:48 | Final | Sends 8% less than 275% |
| | 200 | – | **5:38** | 100 | Sends 12% less |
| Modern Capsule vs Capsule | 200, now | – | 4:38 | Final | Sends 18% less |
| | 225 | – | 3:58 | 100 | Sends 12% less |
| Modern Blob vs Blob | 12, now | – | **0:50** | Final | Each sends 42 a minute |
| | 10 | – | 1:00 | Final | Each sends 36, as before. 0:57 in a run of 100. |
| | 8 | – | 1:20 | Scan | Sends less than before |
| Modern Blob vs Capsule | 33 / 90, now | 50 / 55 / 58, 54% | **0:51** | Final | Blob sends 107 a minute |
| | 20 / 75 | 40 / 59 / 60, 53% | 1:21 | 100 | Meets every target. Blob sends 75. |
| | 25 / 80 | 56 / 65 / 73, 65% | 1:15 | Scan | Blob sends 94 |
| Modern Tetra vs Blob | 15 / 30, now | **14** / 51 / **98**, 54% | 1:33 | Final | Blob sends 139 a minute |
| | 10 / 25 | **4** / 50 / **88**, 47% | 2:39 | Scan, old Tetra | Blob sends 143 |
| | 20 / 45 | **4** / 63 / **92**, 53% | **0:44** | Scan, old Tetra | Blob's percentage as before. It sends 148. |
| Classic Tetra vs Blob | 35 / 50, now | **18** / 50 / 76, 48% | 1:04 | Final | Blob sends 67 a minute, 61 before |
| | 40 / 50 | 28 / 64 / **81**, 58% | 1:00 | 100 | Blob sends 58 |
| | 35 / 40 | **16** / 54 / **81**, 50% | 1:15 | 100 | Blob sends 53 |
| Classic Blob vs Panel | 20 / 10, now | 73 / 63 / 33, 56% | 4:04 | Final | Meets every target, but Panel's attacks count for little |
| | 30 / 15 | **89** / 42 / 22, 51% | 2:06 | Scan | Livelier |
| Modern Tetra vs Capsule | 25 / 200, now | 20 / **83** / **99**, **67%** | 4:59 | Final | Its scan had 20 / 70 / 100, 63% and 4:42 |
| | 20 / 200 | **10** / 63 / **98**, 57% | **5:10** | Scan | |
| | 20 / 175 | **7** / 75 / **93**, 58% | **5:42** | Scan | |
| | 25 / 175 | **15** / **92** / **98**, **68%** | **5:12** | Scan | |
| | 30 / 200 | 35 / **88** / **100**, **74%** | 4:00 | Scan | |
| Classic Tetra vs Capsule | 75 / 175, now | **1** / 31 / 80, 37% | 3:05 | Final | |
| | 130 / 200 | **12** / 80 / **96**, 63% | 1:53 | 100 | |
| Classic Capsule vs Panel | 150 / 45, now | **86** / 60 / **8**, 51% | 3:51 | Final | |
| | 180 / 55 | **93** / 50 / **10**, 51% | 2:55 | Scan | |
| | 200 / 45 | **96** / **88** / 42, **75%** | 2:08 | Scan | Meets level 5 |
| Modern Tetra vs Panel | 40 / 120, now | 22 / 75 / **84**, 60% | 4:51 | Final | Misses only at level 5 |
| | 65 / 170 | 28 / 75 / **89**, 64% | 1:29 | 100, old Tetra | Level 5 rounds last 0:45 |

**Four choices about CPUs** are open too:

| Now | Alternative | What it takes |
| --- | --- | --- |
| **Blob CPUs save for long chains on a nearly full board.** About 15 variants were tried. None was clearly stronger and kept the long chains. | Blob starts surviving earlier. Modern Blob vs Blob at 10% then goes from 1:07 to 1:48, but chains of 6 and more fall from 23% to 12%. Not measured with higher percentages, for the level steps or for #54. | Tuning Blob's matchups again |
| **CPUs have no [preferences](../../spec-58/cpu-preferences.md) in Fusion.** #58 leaves those CPUs out, and a Fusion test failed with them. | On, so that equal Fusion CPUs don't mirror each other | One switch, a test with more rounds, and `step-6` again |
| **Tetra's levels 1 to 3 dig on Modern only.** On Classic a trial seemed to make level 3 weaker against Panel: 20% instead of 32% in 100 rounds, which could be chance. | Undo the fix. At level 3, Tetra then falls from 27 to 13% against Panel, 14 to 8% against Blob and 13 to 6% against Capsule. The last one is with 20 / 175. | Playing the four Modern Tetra matchups again |
| **Panel CPUs trade two panels on a board sealed by garbage,** only to keep moving. A test asks for a press every 2 seconds. | They wait instead | The test would have to count only gaps where something useful was possible |

## What changed and why

First game → second / second → first. The numbers are what the old percentages gave in the final run, levels 3–5 together, unless a row says otherwise. The [decision log](../../../decision-log.md#issue-68-versus-balance-per-rule-preset) has a reason for each single number.

### Classic

| Matchup | Old | New | Why |
| --- | --- | --- | --- |
| Tetra vs Tetra | 100 | 100 | Met every target |
| Tetra vs Blob | 35 / 45 | 35 / **50** | Blob should send more |
| Tetra vs Capsule | 75 / 200 | 75 / **175** | Tetra won 29%, under the target. This was the smallest step that lifted it over 35%. |
| Tetra vs Panel | 25 / 100 | **120 / 90** | Tetra won none of 600 rounds, because almost nothing it sent landed |
| Blob vs Blob | 10 | **15** | Blob should send more. The median is close to its limit: 1:04. |
| Blob vs Capsule | 33 / 60 | **45 / 45** | Blob won 17% and should send more |
| Blob vs Panel | 10 / 40 | **20 / 10** | Blob won no round and should send more. That alone wasn't enough, so Panel's attacks had to shrink. |
| Capsule vs Capsule | 275 | **240** | Capsule should send less. 230% took 5:02 in a scan. |
| Capsule vs Panel | 40 / 60 | **150 / 45** | Capsule won 1% |
| Panel vs Panel | 50 | **70** | The median was 5:16, now 3:58 |

### Modern

| Matchup | Old | New | Why |
| --- | --- | --- | --- |
| Tetra vs Tetra | 100 | 100 | Met every target |
| Tetra vs Blob | 35 / 45 | **15 / 30** | Tetra won 77%, in 0:27. Both have to send less for rounds to last. |
| Tetra vs Capsule | 75 / 200 | **25** / 200 | Tetra won 99%, in 0:54. 20 / 175 was chosen first. Once Tetra dug at level 3, those rounds took 5:32, so five pairs were scanned again. This one looked best: 63%, with only level 5 missing. **The final run was worse, at 67%.** It wasn't chosen again on those seeds, because that would fit the value to them. |
| Tetra vs Panel | 25 / 100 | **40 / 120** | Tetra won 35%, in 6:07. More from both sides makes rounds shorter. |
| Blob vs Blob | 10 | **12** | Blob should send more |
| Blob vs Capsule | 33 / 60 | 33 / **90** | Blob won 86% |
| Blob vs Panel | 10 / 40 | **25 / 35** | Blob won 1% and should send more |
| Capsule vs Capsule | 275 | **200** | Capsule should send less. 185% took 5 minutes in a scan. |
| Capsule vs Panel | 40 / 60 | **170 / 50** | Capsule won no round |
| Panel vs Panel | 50 | **70** | The median was 5:17, now 4:02 |

Saved match tuning that equals earlier defaults moves to the new ones, and any other stays. All old and new defaults can be picked. `PROTOCOL_VERSION` is 14.

## Why some matchups miss

These are the eight misses of the final run. The numbers of tried pairs are from the tuning.

| Matchup | Miss | Reason |
| --- | --- | --- |
| Tetra vs Blob, Classic | Level 3: 18% | 17% before. The two values tried next to it bring level 5 to 81%. |
| Tetra vs Capsule, Classic | Level 3: 1% | Values that lift level 3 over 20% put level 5 at 100%, such as 60 / 50 |
| Capsule vs Panel, Classic | Levels 3 and 5: 86% and 8% | Capsule gets weaker over the levels with each of the 15 pairs tried, wherever it wins at all. Panel's CPU gets much faster. |
| Tetra vs Blob, Modern | Levels 3 and 5: 14% and 98% | None of 23 pairs met both |
| Tetra vs Capsule, Modern | Together 67%, levels 4 and 5: 82.5% and 99% | None of the five pairs scanned with the fixed CPU met every target. Less from Tetra makes rounds longer than 5 minutes. |
| Tetra vs Panel, Modern | Level 5: 83.5% | The interval is 78–88%, so other seeds may meet it. 65 / 170 made level 5 worse. |
| Blob vs Blob, Modern | Length: 0:50 | Your wish came first. 10% meets it, at 1:00. |
| Blob vs Capsule, Modern | Length: 0:51 | Your wish came first. It was 0:54 before. |

**Speed probably causes much of the difference between levels.** Per minute, Modern Tetra decides 70, 102 and 191 times at levels 3, 4 and 5, and Capsule 47, 56 and 64 times. At level 5, Modern Panel decides 215 times. [#53](https://github.com/ozokuz/puzzle-mashup/issues/53) stays open for this.

**Met, but close to a limit:**

- **Length:** Classic Tetra vs Blob (1:04), Classic Blob vs Blob (1:04), Classic Capsule vs Capsule (4:48), Modern Tetra vs Panel (4:51) and Modern Tetra vs Capsule (4:59).
- **Wins:** Modern Tetra at level 3 against Capsule (20%) and Panel (22%), and Classic Tetra at level 5 against Capsule (79.5%).

Other seeds can put these on the other side.

## CPU play

Matchups that missed a target were inspected before they were tuned, with #56's percentages. **Two bad habits were found and fixed.** After Panel's, every matchup with Panel was tuned again. Tetra's was found after the tuning. A third problem, losing moves of Tetra, came from a code review.

| Matchups | Rounds and seeds | What it showed |
| --- | --- | --- |
| Blob vs Tetra, Blob and Capsule | 40 per level, 6810400–6810439 | **Blob holds too much for a long chain,** which is behind most of its losses. A losing Blob has 33–57 of its own blobs on the board, often with little garbage landed. |
| Blob vs Panel | 20 per level, 6815800–6815819 | The same. At 10%, 28–83% of Blob's chains sent and cancelled nothing. |
| Tetra vs Capsule | Every decision: 6824000–6824003. Whole rounds: 96 on 6824100–6824115. | Neither stalls. A full column (#55) explains 1 of 14 losses on Classic and 5 of 46 on Modern. |
| Capsule vs Panel | 48 on 6828000–6828007 | Capsule lost all 48, 6 of them with a full column. Panel's loops took at most 0.23% of its frames. Neither explains the misses. |
| Tetra vs Panel | 8 per level and preset, 6830000–6830007, with the Panel CPU from before the fix | Panel hardly idles any more. No habit explained Tetra's 0% on Classic. **This look missed the bug below,** because swapping to and fro counts as activity. |

Rounds worth a look with `pnpm inspect`. These were played with other percentages than the game has now:

- **Modern Tetra vs Blob, level 5, seeds 6810001, 6810003 and 6810004:** Tetra's opening buries Blob in 8 to 18 seconds.
- **Modern Blob vs Blob, level 4, seed 6810005:** the second Blob waits for its chain on a board 8–9 rows high, and loses after 10 garbage in all.
- **Modern Tetra vs Capsule, level 5, seed 6824000:** Tetra has a low, clean board and a back-to-back of 9. Capsule has 68 units waiting.
- **Classic Tetra vs Capsule, level 5, seed 6824000:** Tetra loses with an open shaft beside 10 rows and never gets the piece for it.

**The Panel bug:** with garbage between its panels, the CPU could swap the same two for up to 7.6 seconds, and often lost while doing it. At level 5, 11 of 19 losses to Classic Tetra ended that way. The fix made Panel stronger and Panel vs Panel longer. See [issue 61](../../spec-58/issue-61.md#later-fix-the-same-two-panels-over-and-over).

**Tetra's habit, on Modern:** levels 1 to 3 kept saving up for a quad in the right column on top of garbage whose holes were elsewhere. At level 3 they passed up 31% of their chances to clear a line on a low stack. It showed when Tetra vs Panel and Panel vs Panel were inspected again after Panel's fix, 8 rounds per level and preset on seeds 6839700–6839707. `pnpm inspect` shows it in Modern Tetra vs Panel at level 3, seed 6839700, frame 2030, with the CPUs of `3a9d95d`.

| Modern Tetra at level 3, 200 rounds | Before the fix | After | Median |
| --- | --- | --- | --- |
| Against Panel, 40 / 120 | 13% | **27%** | 5:11 → 5:53 |
| Against Blob, 15 / 30 | 8% | **14%** | 2:12 → 3:37 |
| Against Capsule, 20 / 175 | 6% | **13%** | 4:36 → 5:57 |

Levels 4 and 5 and Classic play as before. More is in [issue 63](../../spec-58/issue-63.md#levels-1-to-3-dig-on-modern).

**Tetra's losing moves:** at levels 4 and 5, on both presets, it could pick a move that loses at once although a safe one existed, mostly against Tetra. The fix hardly changes the balance: Modern Tetra vs Panel at level 5 went from 80.5 to 83.5%, and Modern Tetra vs Tetra from 3:55 to 4:06. The same eight matchups miss as before it. See [issue 63](../../spec-58/issue-63.md#losing-moves).

**Panel after its fix:** no swap loop is left, and nothing found explains a miss. At level 3 it sometimes evens out its stack for seconds although a clear is one swap away. Without that it won no more often.

**What this doesn't show:**

- That CPUs play well where nothing stood out. Few boards were looked at.
- **Order:** Panel against Tetra and itself was only inspected again after those matchups were tuned.
- Why Classic Tetra digs out so little at level 3: 20 of 96 garbage rows. It wasn't found.
- Capsule vs Capsule and Tetra vs Tetra met their targets, so they weren't looked at again.

## What was tried

- **Percentages only.** Landing limits, travel time, opener protection and attack tables stay as they were. No rule changed.
- **Scans, then a confirmation.** Pairs were scanned with 24–60 rounds per level. The chosen ones were played with 100 per level on seeds not used for tuning, apart from Modern Tetra vs Capsule. That pair was chosen again from a scan of 60 rounds per level, and the final run didn't confirm it.
- **How sure is that?** With 100 rounds, one share is good to about ±10 points, and three levels together to about ±6.

| Matchup | Classic: other values tried | Modern: other values tried |
| --- | --- | --- |
| Tetra vs Blob | 30–45 / 40–75 | 5–40 / 15–200 |
| Tetra vs Capsule | 50–160 / 50–200 | 10–45 / 100–200 |
| Tetra vs Panel | 90–140 / 60–100 | 30–70 / 80–200 |
| Blob vs Blob | 12 met the length with more room (1:14), 20 missed it (0:57) | 5, 7, 8, 10, 15, 20, 30: from 15 up, 0:41 or less |
| Blob vs Capsule | 33–80 / 30–60. 50 / 45 met everything too (61%, 1:44). | 15–40 / 50–180 |
| Blob vs Panel | 15–60 / 10–20 | 15–60 / 15–40. 20 / 30 met everything too (45%, 2:10). |
| Capsule vs Capsule | 100–250. 215–230 took 5:02 to 5:18. | 100–250. 175 and 185 took 5:00. |
| Capsule vs Panel | 60–200 / 35–80 | 100–180 / 35–60. 150 / 45 met everything too (45%, 4:35). |
| Panel vs Panel | 60 took 4:29 to 5:03 per level | 60 took 4:13 to 5:11 per level, 80 only 1:52 at level 5 |

**Blob CPUs plan with the lowest of Blob's percentages for their preset,** so these change how Blob plays: 15% on Classic and 12% on Modern now, 10% before. In a trial with 0, 10 and 200, it hardly mattered.

## To judge by playing

- [ ] **Capsule vs Capsule at 240% and 200%:** is it still far too much? 200% on Classic is the next step.
- [ ] **Blob vs Blob at 15% and 12%:** does a chain feel worth building now?
- [ ] **Modern Blob vs Blob and Blob vs Capsule:** are rounds of 50 seconds too short for people? If so, 10%, and 20 / 75, are ready.
- [ ] **Modern Tetra vs Blob:** does Tetra's opening bury you before you can answer?
- [ ] **Classic Blob vs Panel:** Panel → Blob is only 10%. Do Panel's attacks still feel like anything?
- [ ] **Modern Tetra vs Capsule:** Tetra → Capsule is only 25%. Do Tetra's attacks still feel like anything? And does Tetra still win too often?
- [ ] **Capsule vs Panel at 150% and 170%:** does one Capsule clear hit Panel too hard?
- [ ] **Classic Tetra vs Panel at 120%:** it was 25%. Does Tetra now hit too hard?
- [ ] **Panel vs Panel at 70%:** do the garbage blocks have a good size?
- [ ] **Tetra against anyone, at your own strength:** does it grow with skill as much as it does for CPUs?

## CPU levels

**Every level still clearly beats the one below it,** for all four games on both presets. This is the higher level's share of the rounds in `step-5`, with the final percentages. Tetra and Capsule played 80 rounds per step, Blob and Panel 200.

| Game | 2 vs 1 | 3 vs 2 | 4 vs 3 | 5 vs 4 |
| --- | --- | --- | --- | --- |
| Classic Tetra | 78.8% | 95% | 95% | 92.5% |
| Modern Tetra | 83.8% | 100% | 100% | 100% |
| Classic Blob | 67.5% | 99% | 77% | 80.5% |
| Modern Blob | 79.5% | 99.5% | 94% | 98.5% |
| Classic Panel | 90.5% | 93.5% | 95.5% | 99% |
| Modern Panel | 93.5% | 82% | 89% | 94.5% |
| Classic Capsule | 87.5% | 98.8% | 97.5% | 91.3% |
| Modern Capsule | 91.3% | 98.8% | 100% | 100% |

## Seeds

The final run has 200 rounds per matchup, preset and level, before and after. Tetra's CPU was fixed twice in between, and only the rounds that a fix could change were played again:

| Rounds | Seeds | CPUs of |
| --- | --- | --- |
| The 12 matchups without Tetra, and Classic Tetra at levels 1 and 2 | 6850001–6850200 | `3a9d95d` |
| Modern Tetra at levels 1 and 2 | 6860001–6860200 | `42a506b`, where levels 1 to 3 dig |
| Tetra at levels 3 to 5 | 6850001–6850200 on Classic, 6860001–6860200 on Modern | `173240d`, where levels 4 and 5 avoid losing moves |

- **New seeds after the first fix:** Modern Tetra had been played on 6850001–6850200 before, and those results had been looked at.
- **The same seeds after the second fix:** it changed no percentage. All level 3 results stayed exactly the same, and so did all wins on Classic.

| Seeds | Used for |
| --- | --- |
| 6801000–6801039 | First look, before any tuning |
| 6810000–6815819 | Tuning and inspecting Blob. Confirmation: 6816000–6816399 |
| 6820000–6828007 | Tuning and inspecting Capsule. Confirmation: 6825000–6825099, 6826000–6826099 and 6829000–6829099 |
| 6830000–6839239 | Tuning and inspecting Tetra and Panel. Confirmation: 6833000–6833099 (Tetra vs Tetra) and 6839600–6839699 |
| 6834000–6834099, 6839700–6839999 | Inspecting Tetra and Panel again |
| 6845000–6846199 | Tetra's fix. 6846000–6846059 also for choosing Modern Tetra vs Capsule again |
| **6850001–6850200, 6860001–6860200** | **Final run, before and after** |

Not every seed inside a range was used.

## How to run it

| Command | Does |
| --- | --- |
| `pnpm playtest balance` | Repeats "after" |

## Checks

The final run had no problems: no round crashed, broke a rule check, replayed differently or went over 30 minutes.

On `600d9b8`, after which only this report changed:

| Check | Result |
| --- | --- |
| `pnpm typecheck` | Passed |
| `pnpm test`, in five parts | 1,326 passed. 22 skipped: they check for mirroring in Fusion, whose CPUs have no preferences. |
| `pnpm test:app` | 38 passed |
| `pnpm playtest step-4` | Passed, 960 rounds |
| `pnpm playtest step-5` | Passed, 6,848 rounds |
| `pnpm playtest step-6` | Passed, 2,836 rounds |
