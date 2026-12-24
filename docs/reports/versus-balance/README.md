# Versus balance report

> **Draft.** Everything marked *pending* waits for the final runs. All other numbers come from the tuning, most of them from before Tetra's levels 1 to 3 learned to dig on Modern.

Covers #68. Classic and Modern have their own matchup percentages since #67, and this tunes both with the rules and CPUs of #58. The balance of #56 has its [own report](first-balance/README.md).

*Pending: how many of the 20 matchups meet every target, before and after.* In the tuning, 12 did. Since then a CPU fix probably added Modern Tetra vs Panel.

- **Capsule vs Capsule sends less, and Blob sends more in most matchups,** as you asked. For Blob, that costs a target in two Modern matchups: rounds end in about 50 seconds. See [Your two wishes](#your-two-wishes).
- **Most other misses come from the CPU levels.** Tetra gains far more from level 3 to 5 than the others, and one percentage has to serve all levels.
- **Only matchup percentages changed,** 26 of the 32.

These are rounds between CPUs, which don't play like people. Every value is still a starting point to judge by playing. **You approve the values before this is merged.**

## Results

CPUs of equal level on the same preset, levels 3–5 together, 600 rounds per row. Wins are the first game's share, with a 95% interval. The targets are 35–65% together, 20–80% at each level, and a median of 1–5 minutes.

"Before" is #56's percentages with today's rules and CPUs, on the same seeds. So the difference comes from the percentages alone.

**The receiver's preset alone decides which percentages count.** The Modern values also apply when only the receiver plays Modern: Classic Tetra sends 25% to Modern Capsule. The Classic values apply whenever the receiver plays Classic. The balance plan plays only rounds in which both use the same preset, so **mixed presets are neither tuned nor judged.**

### Classic

<!-- TABLE classic -->

### Modern

<!-- TABLE modern -->

### Garbage per minute

Units per minute of play, before → after, levels 3–5. "Landed" is what landed on that player's own board. In Capsule vs Capsule, the units are pieces.

**Classic**

<!-- TABLE classic-garbage -->

**Modern**

<!-- TABLE modern-garbage -->

### Levels 1 and 2

These have no targets. The first game's wins and the median:

**Classic**

<!-- TABLE classic-low -->

**Modern**

<!-- TABLE modern-low -->

## Your two wishes

| Wish | Outcome | Went before a target? |
| --- | --- | --- |
| **Capsule vs Capsule sends less than at 275%** | 240% on Classic and 200% on Modern. Each player sends only 7% and 17% less per minute, because lowering the percentage changes what is sent far less than expected. Why wasn't measured. | No, both meet their targets |
| **Blob sends more** | Its percentage rose in 6 of 8 cases. Modern Blob → Capsule stays, and Modern Blob → Tetra fell from 45% to 30%. | **Yes, in Modern Blob vs Blob and Modern Blob vs Capsule** |

- **Modern Blob vs Blob:** 12% sends 18% more than 10%, but the median is 0:48. At 10% it was 0:57 on the same rounds, so that missed too. 8% meets the target and sends less than today.
- **Modern Blob vs Capsule:** 33% keeps each Blob attack as strong as today, but the median is 0:50. 20% against 75% would meet every target, and Blob would send about a third less.
- **Modern Blob vs Tetra went the other way:** a target came before the percentage. At 45%, rounds lasted 0:27. Blob still sends more per minute, 137 instead of 108, because it lives longer.
- **Blob also sends less per minute in Modern Blob vs Capsule,** 110 instead of 139. Capsule is no longer overrun there, so Blob is under more pressure.

## What you can choose

Each row can be changed by itself, by one or two numbers. After that, its final rounds have to be played again. Percentages are first game → second / second → first. Wins are at levels 3 / 4 / 5, then together. **C** means 100 rounds per level on fresh seeds, and **S** a smaller scan of 24–60 rounds per level. The rows of Modern Tetra vs Blob and vs Panel are from before Tetra's fix, which lifts level 3.

| Matchup | Percentages | Wins | Median | |
| --- | --- | --- | --- | --- |
| **Classic Capsule vs Capsule** | **240** | – | 4:48 | C. Sends 7% less than 275%. |
| | 200 | – | **5:38** | C. Sends 12% less. |
| **Modern Capsule vs Capsule** | **200** | – | 4:38 | C. Sends 17% less. |
| | 225 | – | 3:58 | C. Sends 12% less. |
| **Modern Blob vs Blob** | **12** | – | **0:48** | C. Sends 18% more than 10%. |
| | 10 | – | **0:57** | C. As today. |
| | 8 | – | 1:20 | S. Sends less than today. |
| **Modern Blob vs Capsule** | **33 / 90** | 45 / 56 / 49, 50% | **0:50** | C. Blob sends 110 a minute. |
| | 20 / 75 | 40 / 59 / 60, 53% | 1:21 | C. **Meets every target.** Blob sends 75 a minute. |
| | 25 / 80 | 56 / 65 / 73, 65% | 1:15 | S. Blob sends 94 a minute. |
| **Modern Tetra vs Blob** | **15 / 30** | **5** / 49 / **97**, 50% | 1:14 | C. Blob sends 137 a minute. With the fix, Tetra wins 14% at level 3 and 53% together, in 1:34. |
| | 10 / 25 | **4** / 50 / **88**, 47% | 2:39 | S. Blob sends 143. |
| | 20 / 45 | **4** / 63 / **92**, 53% | **0:44** | S. Blob's percentage as today. It sends 148. |
| **Classic Tetra vs Blob** | **35 / 50** | **13** / 58 / 65, 45% | 1:01 | C. Blob sends 67 a minute, 61 before. |
| | 40 / 50 | 28 / 64 / **81**, 58% | 1:00 | C. Blob sends 58. |
| | 35 / 40 | **16** / 54 / **81**, 50% | 1:15 | C. Blob sends 53. |
| **Classic Blob vs Panel** | **20 / 10** | 78 / 53 / 33, 55% | 4:15 | C. Meets every target, but Panel's attacks count for little. |
| | 30 / 15 | **89** / 42 / 22, 51% | 2:06 | S. Livelier. |
| **Modern Tetra vs Capsule** | **25 / 200** | 20 / 70 / **100**, 63% | 4:42 | S, with the fix. Level 3 is right at its limit. |
| | 20 / 175 | **7** / 75 / **93**, 58% | **5:42** | S, with the fix. The choice before it. |
| | 20 / 200 | **10** / 63 / **98**, 57% | **5:10** | S, with the fix |
| | 25 / 175 | **15** / **92** / **98**, **68%** | **5:12** | S, with the fix |
| | 30 / 200 | 35 / **88** / **100**, **74%** | 4:00 | S, with the fix |
| **Classic Tetra vs Capsule** | **75 / 175** | **0** / 36 / 77, 38% | 3:24 | C |
| | 130 / 200 | **12** / 80 / **96**, 63% | 1:53 | C |
| **Classic Capsule vs Panel** | **150 / 45** | **89** / 58 / **6**, 51% | 3:53 | C |
| | 180 / 55 | **93** / 50 / **10**, 51% | 2:55 | S |
| | 200 / 45 | **96** / **88** / 42, **75%** | 2:08 | S. Meets level 5. |
| **Modern Tetra vs Panel** | **40 / 120** | **13** / 64 / 77, 51% | 4:29 | C. With the fix, Tetra wins 27% at level 3 and 56% together, in 4:49. That meets every target. |
| | 65 / 170 | 28 / 75 / **89**, 64% | 1:29 | C. Level 5 rounds last 0:45. |

In the first line of each matchup, bold is what is in the game now. Elsewhere it marks a missed target.

**Three choices about CPUs** are open too:

| Now | Alternative | What it takes |
| --- | --- | --- |
| **Blob CPUs save for long chains on a nearly full board.** About 15 variants were tried. None was clearly stronger and kept the long chains. | Blob starts surviving earlier. Modern Blob vs Blob at 10% then goes from 1:07 to 1:48, but chains of 6 and more fall from 23% to 12%. Not measured with higher percentages, for the level steps or for #54. | Tuning Blob's matchups again |
| **CPUs have no [preferences](../spec-58/cpu-preferences.md) in Fusion.** #58 leaves those CPUs out, and a Fusion test failed with them. | On, so that equal Fusion CPUs don't mirror each other | One switch, a test with more rounds, and `step-6` again |
| **Tetra's levels 1 to 3 dig on Modern only.** On Classic a trial seemed to make level 3 weaker against Panel: 20% instead of 32% in 100 rounds, which could be chance. | Undo the fix. At level 3, Tetra then falls from 27 to 13% against Panel, 14 to 8% against Blob and 13 to 6% against Capsule. The last one is with 20 / 175. | Playing the four Modern Tetra matchups again |
| **Panel CPUs trade two panels on a board sealed by garbage,** only to keep moving. A test asks for a press every 2 seconds. | They wait instead | The test would have to count only gaps where something useful was possible |

## What changed and why

First game → second / second → first. "Won" is the first game's share in the tuning, levels 3–5 together. The [decision log](../../decision-log.md#issue-68-versus-balance-per-rule-preset) has a reason for each single number.

### Classic

| Matchup | Old | New | Why |
| --- | --- | --- | --- |
| Tetra vs Tetra | 100 | 100 | Met every target |
| Tetra vs Blob | 35 / 45 | 35 / **50** | Blob should send more |
| Tetra vs Capsule | 75 / 200 | 75 / **175** | Tetra won 33%, under the target. This is the smallest step that lifts it over 35%. |
| Tetra vs Panel | 25 / 100 | **120 / 90** | Tetra won none of 300 rounds, because almost nothing it sent landed |
| Blob vs Blob | 10 | **15** | Blob should send more. The median is close to its limit: 1:04. |
| Blob vs Capsule | 33 / 60 | **45 / 45** | Blob won 15% and should send more |
| Blob vs Panel | 10 / 40 | **20 / 10** | Blob won no round and should send more. That alone wasn't enough, so Panel's attacks had to shrink. |
| Capsule vs Capsule | 275 | **240** | Capsule should send less. 230% took 5:02. |
| Capsule vs Panel | 40 / 60 | **150 / 45** | Capsule won under 1% |
| Panel vs Panel | 50 | **70** | The median was 5:06, now 3:55 |

### Modern

| Matchup | Old | New | Why |
| --- | --- | --- | --- |
| Tetra vs Tetra | 100 | 100 | Met every target |
| Tetra vs Blob | 35 / 45 | **15 / 30** | Tetra won 75%, in 0:27. Both have to send less for rounds to last. |
| Tetra vs Capsule | 75 / 200 | **25** / 200 | Tetra won 97%, in 0:56. 20 / 175 was chosen first. Once Tetra dug at level 3, those rounds took 5:32, so five pairs were played again. This one misses only level 5. |
| Tetra vs Panel | 25 / 100 | **40 / 120** | Tetra won 31%, in 5:54. More from both sides makes rounds shorter. |
| Blob vs Blob | 10 | **12** | Blob should send more |
| Blob vs Capsule | 33 / 60 | 33 / **90** | Blob won 87% |
| Blob vs Panel | 10 / 40 | **25 / 35** | Blob won 1% and should send more |
| Capsule vs Capsule | 275 | **200** | Capsule should send less. 185% took 5 minutes. |
| Capsule vs Panel | 40 / 60 | **170 / 50** | Capsule won no round |
| Panel vs Panel | 50 | **70** | The median was 5:21, now 4:02 |

Saved match tuning that equals earlier defaults moves to the new ones, and any other stays. All old and new defaults can be picked. `PROTOCOL_VERSION` is 14.

## Why some matchups miss

*Pending: check this list against the final run.*

| Matchup | Miss in the tuning | Reason |
| --- | --- | --- |
| Tetra vs Blob, Classic | Level 3: 13% | It was 14% before. The two values tried next to it bring level 5 over 80%. |
| Tetra vs Capsule, Classic | Level 3: 0% | Values that lift level 3 over 20% put level 5 at 100%, such as 60 / 50 |
| Capsule vs Panel, Classic | Levels 3 and 5: 89% and 6% | Capsule gets weaker over the levels with each of the 15 pairs tried, wherever it wins at all. Panel's CPU gets much faster. |
| Tetra vs Blob, Modern | Levels 3 and 5: 14% and 97% | None of 23 pairs met both. Level 3 was at 5–8% before Tetra's fix. |
| Tetra vs Capsule, Modern | Level 5: 100% | None of the five pairs played with the fix met level 5: 93% at best |
| Blob vs Blob, Modern | Length: 0:48 | Your wish came first |
| Blob vs Capsule, Modern | Length: 0:50 | Your wish came first |

Modern Tetra vs Panel missed level 3 too, at 13%. With Tetra's fix it wins 27% there, and the percentages stayed.

**Speed probably causes much of the difference between levels.** Per minute, Modern Tetra decides 70, 102 and 191 times at levels 3, 4 and 5, and Capsule 47, 56 and 64 times. At level 5, Modern Panel decides 215 times. [#53](https://github.com/ozokuz/puzzle-mashup/issues/53) stays open for this.

**Close to a limit:** Classic Tetra vs Blob (1:01), Classic Blob vs Blob (1:04), Classic Blob vs Panel (78% at level 3), Classic Capsule vs Capsule (4:48), Modern Tetra vs Capsule (20% at level 3, 4:42) and Modern Tetra vs Panel (4:49). Other seeds can put these on the other side.

## CPU play

Matchups that missed a target were inspected before they were tuned, with #56's percentages. **Two bad habits were found and fixed.** After Panel's, every matchup with Panel was tuned again. Tetra's was found after the tuning.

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

**The Panel bug:** with garbage between its panels, the CPU could swap the same two for up to 7.6 seconds, and often lost while doing it. At level 5, 11 of 19 losses to Classic Tetra ended that way. The fix made Panel stronger and Panel vs Panel longer. See [issue 61](../spec-58/issue-61.md#later-fix-the-same-two-panels-over-and-over).

**Tetra's habit, on Modern:** levels 1 to 3 kept saving up for a quad in the right column on top of garbage whose holes were elsewhere. At level 3 they passed up 31% of their chances to clear a line on a low stack. It showed when Tetra vs Panel and Panel vs Panel were inspected again after Panel's fix, 8 rounds per level and preset on seeds 6839700–6839707. `pnpm inspect` shows it in Modern Tetra vs Panel at level 3, seed 6839700, frame 2030, with the CPUs of `3a9d95d`.

| Modern Tetra at level 3, 200 rounds | Before the fix | After | Median |
| --- | --- | --- | --- |
| Against Panel, 40 / 120 | 13% | **27%** | 5:11 → 5:53 |
| Against Blob, 15 / 30 | 8% | **14%** | 2:12 → 3:37 |
| Against Capsule, 20 / 175 | 6% | **13%** | 4:36 → 5:57 |

Levels 4 and 5 and Classic play as before. More is in [issue 63](../spec-58/issue-63.md#levels-1-to-3-dig-on-modern).

**Panel after its fix:** no swap loop is left, and nothing found explains a miss. At level 3 it sometimes evens out its stack for seconds although a clear is one swap away. Without that it won no more often.

**What this doesn't show:**

- That CPUs play well where nothing stood out. Few boards were looked at.
- **Order:** Panel against Tetra and itself was only inspected again after those matchups were tuned.
- Why Classic Tetra digs out so little at level 3: 20 of 96 garbage rows. It wasn't found.
- Capsule vs Capsule and Tetra vs Tetra met their targets, so they weren't looked at again.

## What was tried

- **Percentages only.** Landing limits, travel time, opener protection and attack tables stay as they were. No rule changed.
- **Scans, then a confirmation.** Pairs were scanned with 24–60 rounds per level. The chosen ones were played with 100 per level on seeds not used for tuning, apart from Modern Tetra vs Capsule. That pair was chosen again from 60 rounds per level, and only the final run confirms it.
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
- [ ] **Modern Blob vs Blob and Blob vs Capsule:** are rounds of 50 seconds too short for people?
- [ ] **Modern Tetra vs Blob:** does Tetra's opening bury you before you can answer?
- [ ] **Classic Blob vs Panel:** Panel → Blob is only 10%. Do Panel's attacks still feel like anything?
- [ ] **Modern Tetra vs Capsule:** Tetra → Capsule is only 25%. The same question.
- [ ] **Capsule vs Panel at 150% and 170%:** does one Capsule clear hit Panel too hard?
- [ ] **Classic Tetra vs Panel at 120%:** it was 25%. Does Tetra now hit too hard?
- [ ] **Panel vs Panel at 70%:** do the garbage blocks have a good size?
- [ ] **Tetra against anyone, at your own strength:** does it grow with skill as much as it does for CPUs?

## CPU levels

*Pending: the level checks of all four games on the final commit.*

## Seeds

*Pending: the runs of the four Modern Tetra matchups.* The other 16 were played once with these values. The Modern Tetra ones were played before Tetra's fix too, and one percentage changed after that.

| Seeds | Used for |
| --- | --- |
| 6801000–6801039 | First look, before any tuning |
| 6810000–6815819 | Tuning and inspecting Blob. Confirmation: 6816000–6816399 |
| 6820000–6828007 | Tuning and inspecting Capsule. Confirmation: 6825000–6825099, 6826000–6826099 and 6829000–6829099 |
| 6830000–6839239 | Tuning and inspecting Tetra and Panel. Confirmation: 6833000–6833099 (Tetra vs Tetra) and 6839600–6839699 |
| 6834000–6834099, 6839700–6839999 | Inspecting Tetra and Panel again |
| 6845000–6846199 | Tetra's fix. 6846000–6846059 also for choosing Modern Tetra vs Capsule again |
| **6850001–6850200** | **Final run, before and after** |

Not every seed inside a range was used.

## How to run it

| Command | Does |
| --- | --- |
| `pnpm playtest balance` | Repeats the final run |

## Checks

*Pending: typecheck, `pnpm test`, `pnpm test:app`, `pnpm playtest balance`, the CPU level checks and `pnpm playtest step-6` on the final commit.*
