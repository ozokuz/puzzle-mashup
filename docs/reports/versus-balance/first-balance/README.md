# Versus balance report

> This is the report of #24 and #56. #68 tuned every matchup again, with other rules and CPUs: see [its report](../per-preset/README.md). The current one is that of [#93](../README.md).

2026-12-23. Covers #24 and the balance part of #25. **Every matchup now has a median round of 1–5 minutes, but eight of the twenty still miss the target for wins.** Before, 3 of 20 matchups met all their targets. Now 12 do.

- **The changes are neither few nor small,** though #25 asks for that. 13 of the 16 matchup percentages changed, some of them hugely. No rule, landing limit or attack table did.
- The chain rule is **not adopted**. It missed the bar set beforehand, though not by much.
- **Wins got clearly less even in three Modern matchups:** Tetra vs Blob (62.2% to 76.2%), Blob vs Panel (70.2% to 76.5%) and Blob vs Capsule (58.8% to 80.8%). The last one met all its targets before.
- **CPUs of the same level aren't equally strong in different games** ([#53](https://github.com/ozokuz/puzzle-mashup/issues/53)). That probably explains a good part of what is left. Some of those matchups were tuned all the same, which #25 advises against. See [Tuned despite the CPUs](#tuned-despite-the-cpus).

These are CPU results. CPUs don't play like people, so every value is still a starting point to judge by playing.

## Results

CPUs of equal level on the same preset, levels 3–5 together, 600 rounds per row. Wins are the first game's share of rounds with one winner, with a 95% interval. The targets are 35–65% together and 20–80% at each level, and a median of 1–5 minutes. The intervals treat all rounds as independent, but levels 3–5 play the same seeds. If results on a seed are alike across levels, the real intervals are wider. The measured share decides, not the interval.

### Classic

| Matchup | Wins before | Target | Wins after | Target | Median before | Target | Median after | Target |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Tetra vs Tetra | – | – | – | – | 4:05 | met | 4:01 | met |
| Tetra vs Blob | 36.7% (32.9–40.6%) | met | 41.8% (38–45.8%) | met | 0:54 | **missed** | 1:34 | met |
| Tetra vs Capsule | 38.8% (35–42.8%) | **missed** | 40.1% (36.2–44%) | **missed** | 5:53 | **missed** | 3:40 | met |
| Tetra vs Panel | 85.8% (82.8–88.4%) | **missed** | 59.2% (55.2–63%) | met | 1:35 | met | 2:41 | met |
| Blob vs Blob | – | – | – | – | 0:43 | **missed** | 2:00 | met |
| Blob vs Capsule | 7.2% (5.4–9.5%) | **missed** | 46.2% (42.2–50.2%) | met | 0:47 | **missed** | 3:05 | met |
| Blob vs Panel | 30.7% (27.1–34.5%) | **missed** | 39.3% (35.5–43.3%) | **missed** | 0:37 | **missed** | 1:39 | met |
| Capsule vs Capsule | – | – | – | – | 8:11 | **missed** | 4:11 | met |
| Capsule vs Panel | 99.3% (98.3–99.7%) | **missed** | 57.7% (53.7–61.6%) | **missed** | 1:06 | met | 3:27 | met |
| Panel vs Panel | – | – | – | – | 0:52 | **missed** | 1:16 | met |

### Modern

| Matchup | Wins before | Target | Wins after | Target | Median before | Target | Median after | Target |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Tetra vs Tetra | – | – | – | – | 4:37 | met | 4:39 | met |
| Tetra vs Blob | 62.2% (58.2–66%) | **missed** | 76.2% (72.6–79.4%) | **missed** | 0:30 | **missed** | 1:14 | met |
| Tetra vs Capsule | 99.8% (99.1–100%) | **missed** | 100% (99.4–100%) | **missed** | 5:38 | **missed** | 2:40 | met |
| Tetra vs Panel | 100% (99.4–100%) | **missed** | 99.2% (98.1–99.6%) | **missed** | 0:49 | **missed** | 1:54 | met |
| Blob vs Blob | – | – | – | – | 0:23 | **missed** | 1:25 | met |
| Blob vs Capsule | 58.8% (54.9–62.7%) | met | 80.8% (77.5–83.8%) | **missed** | 1:49 | met | 2:15 | met |
| Blob vs Panel | 70.2% (66.4–73.7%) | **missed** | 76.5% (72.9–79.7%) | **missed** | 0:34 | **missed** | 1:25 | met |
| Capsule vs Capsule | – | – | – | – | 7:02 | **missed** | 2:34 | met |
| Capsule vs Panel | 99.3% (98.3–99.7%) | **missed** | 45.3% (41.4–49.3%) | met | 1:09 | met | 3:55 | met |
| Panel vs Panel | – | – | – | – | 0:54 | **missed** | 1:22 | met |

"Before" is the old values on seeds 500001–500200. "After" is the final run. The full results have each level: [before](before.md), [after](playtest.md).

One of the 20,000 final rounds went over 30 simulated minutes: Classic Tetra vs Capsule at level 5, seed 700057. The playtest reports that and doesn't fail on it. No round crashed, broke a rule check or replayed differently.

### Why eight still miss

| Matchup | Miss | Reason |
| --- | --- | --- |
| Tetra vs Capsule, Modern | Tetra wins 100% | The Tetra CPU goes from 0.5% at level 2 to 100% at level 3, with the same percentages. Capsule → Tetra up to 200% didn't change that. |
| Tetra vs Panel, Modern | Tetra wins 99.2% | The same jump, from 10% to 98.5%. At Tetra → Panel 12%, Tetra still won 91.7%, and 80.6% with Panel → Tetra raised to 150% as well. Classic Tetra then won only 27.8% and 5.6%. |
| Tetra vs Blob, Modern | Tetra wins 76.2%, and 97.5% at level 5 | At Tetra → Blob 30%, Tetra won 63.3% on Modern, still 96.7% at level 5, but only 34.4% on Classic |
| Tetra vs Capsule, Classic | Level 3: 6% | Together it is 40.1%. Tetra gains from 6% to 78.4% between levels 3 and 5, so no single value fits all three. |
| Blob vs Panel, Classic | Level 5: 11% | Together it is 39.3%. Blob falls from 70.5% to 11% over the levels. |
| Capsule vs Panel, Classic | Level 3: 91%, level 5: 19% | Together it is 57.7%. Capsule falls over the levels. |
| Blob vs Panel, Modern | Blob wins 76.5% | One percentage serves both presets. Panel → Blob 65% met everything on Modern, but Classic Blob then won 16.1%, in 39 seconds. |
| Blob vs Capsule, Modern | Blob wins 80.8%, and 87.5% at level 4 | The same. Traded for Classic, where Blob went from 7.2% to 46.2%. |

Percentages per preset would help with several of these, but #25 rules them out. CPU play is outside this work too.

### Where wins got less even

| Modern matchup | Wins | At level 5 | What was gained | Why not avoided |
| --- | --- | --- | --- | --- |
| Tetra vs Blob | 62.2% → 76.2% | 89.5% → 97.5% | The median went from 0:30 to 1:14. On Classic it went from 0:54 to 1:34, and the wins from 36.7% to 41.8%. | Blob has to send Tetra much less for rounds to last a minute, which helps Tetra. Weakening Tetra more evens Modern and tips Classic. |
| Blob vs Panel | 70.2% → 76.5% | 63.5% → 78% | The median went from 0:34 to 1:25. On Classic it went from 0:37 to 1:39, and the wins from 30.7% to 39.3%. | Panel → Blob had to drop for Classic, where Blob is behind |
| Blob vs Capsule | 58.8% → 80.8% | 63% → 79.5% | Nothing on Modern, which met its targets. On Classic the wins went from 7.2% to 46.2%, and the median from 0:47 to 3:05. | Classic Blob needs a weaker Capsule → Blob. With Blob → Capsule also lowered to 25%, Modern Blob still won 81.9%. |

Modern Tetra vs Capsule went from 99.8% to 100%, which is within the noise.

### Side effects at levels 1 and 2

These levels have no targets. Some Modern rounds got long: Blob against itself takes 7:49 and 9:59 in the median, and Blob vs Panel 5:49 and 6:57.

## What changed

All are matchup percentages. The [decision log](../../../decision-log.md#issue-24-versus-balance) has the reason for each.

| Sender | → Tetra | → Blob | → Capsule | → Panel |
| --- | --- | --- | --- | --- |
| Tetra | 100% | 50 → **35%** | 33 → **75%** | 50 → **25%** |
| Blob | 100 → **45%** | 75 → **10%** | 33% | 50 → **10%** |
| Capsule | 100 → **200%** | 100 → **60%** | 100 → **275%** | 100 → **40%** |
| Panel | 100% | 75 → **40%** | 33 → **60%** | 100 → **50%** |

- Match tuning saved with exactly the old defaults moves to the new ones. Anything else stays, and every old and new default can be picked.
- `PROTOCOL_VERSION` is 8, because older versions can't read the new percentages.
- **Old values picked again after the update stay.** Settings are saved with a version of the defaults, so only tuning saved before the update moves. A host who sets everything back to the old values keeps them.
- Panel's opener protection wasn't measured again, because the default didn't change.

### Why not fewer or smaller changes

The old values missed targets in 17 of 20 matchups, 14 of them by length. Every percentage counts in only one matchup, so none of them could fix several at once. The runs behind this are in the [tuning results](tuning.md). They are small, so values near each other can't be told apart reliably.

| Changed | Smaller changes that were tried |
| --- | --- |
| Tetra → Blob, Blob → Tetra | With Tetra → Blob left at 50%, no value of Blob → Tetra got Modern rounds to a minute. At 35% and 50% the lengths and Classic were met too, so 45% isn't clearly needed. |
| Tetra → Capsule, Capsule → Tetra | **50% and 150% already met both lengths** in the larger run (4:45 and 4:06). 75% and 200% were taken to bring Classic Tetra below 80% at level 5: 77.5% instead of 87.5%. In the final run it was 78.4%. |
| Tetra → Panel | 30% met Classic in 36 rounds (61.1%, 2:16) and wasn't played again |
| Blob → Blob | 15% missed on Modern twice (0:55, 0:59). **12% met both** in 72 rounds (1:44, 1:08). 10% leaves more room. |
| Capsule → Blob | 70% met Classic twice (41.7%, 37.8%), but 65% missed it twice (27.8%, 34.2%). 60% met it all three times (41.7–47.2%). |
| Blob → Panel, Panel → Blob | At Blob → Panel 20%, Modern rounds stayed under a minute, and at 15% they were right at it (0:56–1:08) |
| Capsule → Capsule | 200% and 225% missed on Classic (5:08–5:33). **250% missed once (5:14) and met once (4:20).** |
| Capsule → Panel, Panel → Capsule | At 40% and 50%, Classic Capsule won 64.4%, just inside the target, and 93.3% at level 3. 60% gave 57.2% and 86.7%. |
| Panel → Panel | **75% and 60% met both, but only just** (1:02 and 1:02, 1:00 and 1:15) |

So a few numbers could be closer to the old ones and probably still meet the same targets. They were chosen to be clear of the limits. The owner may prefer the smaller changes.

### What else could have changed

| Setting | Tried? | Result |
| --- | --- | --- |
| Travel time | Yes, 60 and 120 frames instead of 20, with the old percentages | At 120 frames, the most a host can pick, a few medians passed a minute. Blob vs Blob stayed at 0:53 and 0:27, and lopsided matchups stayed lopsided. |
| Opener protection | Yes, 40 placements instead of 14, alone and with 120 frames of travel | Hardly any effect alone. Together about the same as travel time alone. |
| Capsule's landing limit | Yes, 8 and 16 instead of 4, only for Capsule against itself | No faster: 5:20 and 5:52 on Classic at 200%, where the old limit gave 5:08 |
| Tetra's and Panel's landing limits | **No** | – |
| Capsule's attack table | **No.** #25 prefers percentages, because Fusion shares part of the table. | – |

Travel time and opener protection had 48 rounds per matchup and preset. They weren't tried again with the new percentages.

### Tuned despite the CPUs

#25 says not to tune a matchup around bad CPU play, and to look for it first. **Nine of the 17 matchups that missed a target were only inspected after the tuning.** This report and #53 name the CPUs as a cause in Tetra vs Capsule, Tetra vs Panel and Classic Blob vs Panel. The Panel CPU's idling affects every matchup with Panel, Blob CPUs hold back chains in all four Blob matchups inspected afterwards, and Capsule CPUs lose to a single full column ([#55](https://github.com/ozokuz/puzzle-mashup/issues/55)). **All of these were tuned.** See [CPU play](#cpu-play).

- **The reason at the time:** no single bad habit that was found explained a result. Correcting the Panel CPU's idling in a copy left nearly every matchup as lopsided as before, so the numbers were tuned.
- **What that leaves open:** that CPUs of one level differ in strength between games became clear from the tuning itself. The new values partly make up for it. If the CPUs change, these matchups need measuring again, and some of the changes may turn out to be unneeded.
- **Blob:** that Blob CPUs sometimes top out by themselves ([#54](https://github.com/ozokuz/puzzle-mashup/issues/54)) wasn't known while Blob was tuned. It was found after the final run. How much it affects the numbers wasn't measured.
- **Capsule:** the full columns of #55 weren't known either. They end rounds that could have gone on, so once they are fixed, Capsule against itself at 275% may last longer. That wasn't measured.

## The six findings of #24

| Finding | Answer |
| --- | --- |
| 1. Capsule nearly always beats Panel | **Changed.** From 99.3% on both presets to 57.7% on Classic and 45.3% on Modern. Classic still swings from 91% to 19% over the levels. |
| 2. Blob's rounds end within a minute | **Changed.** Medians against Tetra and Blob are now 1:14–2:00, where they were 0:23–0:54. The chain rule was tried and not adopted. |
| 3. Capsule beats everyone at low levels | **Not changed.** It still wins nearly every round against Tetra at levels 1 and 2, and against Classic Blob. Against Modern Blob it is now about even. The targets leave these levels out, so no values were tried for them. See #53. |
| 4. Capsule against itself is slow | **Changed.** From 8:11 to 4:11 on Classic and from 7:02 to 2:34 on Modern. |
| 5. Modern beats Classic in the same game | **Accepted** as it is, by the owner in #25 |
| 6. Modern Blob played alone can go on too long | **Accepted** as it is, by the owner in #25 |

## To judge by playing

- [ ] **Blob vs Blob at 10%:** most chains now send very little. Does a big chain still feel worth building?
- [ ] **Blob vs Panel at 10%:** the same question.
- [ ] **Capsule vs Capsule at 275%:** is it exciting, or does one good clear decide the round?
- [ ] **Capsule vs Panel:** does Panel now have a fair chance for people?
- [ ] **Tetra vs Blob:** can each side survive a big attack and hit back?
- [ ] **Modern Tetra against Capsule and Panel:** is it as one-sided for people as for CPUs?
- [ ] **Modern Blob against Capsule and Panel, and Modern Tetra against Blob:** CPUs got less even here. Do people see that too?
- [ ] **Panel vs Panel at 50%:** do the smaller garbage blocks still feel right?
- [ ] **The chain rule:** would you rather have garbage wait until the chain ends? See below.

## The chain rule

**Should a chain's garbage wait until the chain ends?** By the bar below, no: defenders got 0.8 more placements before the first hit where at least one was asked for, 0.4 more per unit where half of one was, and both intervals overlap. Its code isn't on the branch.

### How it was judged

Written before any round with the rule was played.

**Compared:** today's rule and the chain rule, with all other values as today. Every same-preset matchup with Blob or Panel in it, CPU levels 3–5, 40 rounds per level and preset, half in each seat order. Seeds 310001–310040 for both.

**A chance to answer** is one placement of the defender (one swap in Panel) that is finished while garbage from the attack is waiting and hasn't landed. Only attacks count that come from a chain of two or more links.

| Measure | What it says |
| --- | --- |
| A. Placements before the first hit | Per chain: from the frame its first garbage shows until any of it lands. Chains of which nothing lands are left out |
| B. Placements per unit | Per unit that lands: from the frame that unit shows until it lands. The last links send the most, so this asks about the bulk of a chain |
| C. Share cancelled | Of a chain's units that reach the defender, how many the defender cancels |

**Adopt the rule if all of this holds** for chains by Blob, over all four defenders and both presets, with 95% intervals from resampling whole rounds:

1. A rises by at least one placement and B by at least half of one, and neither pair of intervals overlaps.
2. A isn't clearly lower for any single defender.
3. C isn't clearly lower.

Panel's chains are reported separately. Wins and lengths are reported, but don't decide this.

### Result

Chains by Blob, with the old percentages:

| Defender | A off | A on | B off | B on | C off | C on |
| --- | --- | --- | --- | --- | --- | --- |
| **All** | 5.36 (4.31–6.50) | 6.19 (5.10–7.38) | 6.69 (5.21–8.27) | 7.07 (5.66–8.39) | 22.4% (20.8–23.9) | 23.6% (22.1–25.4) |
| Tetra | 1.46 (1.32–1.59) | 2.23 (2.10–2.38) | 1.09 (0.99–1.20) | 1.82 (1.68–1.99) | 13.6% (12.0–15.4) | 14.6% (12.9–16.5) |
| Blob | 2.22 (2.01–2.44) | 2.58 (2.38–2.79) | 1.32 (1.25–1.39) | 1.88 (1.78–1.99) | 42.7% (38.9–46.0) | 43.6% (40.5–46.7) |
| Capsule | 10.54 (8.29–12.69) | 11.63 (9.58–13.86) | 18.65 (15.37–21.91) | 19.15 (16.10–21.84) | 18.7% (17.6–19.8) | 19.2% (18.1–20.3) |
| Panel | 0.94 (0.80–1.09) | 1.59 (1.36–1.86) | 1.03 (0.79–1.25) | 1.50 (1.21–1.88) | 7.8% (6.3–9.2) | 9.8% (8.1–11.7) |

Chains by Panel, all defenders: A 1.50 (1.43–1.57) → 2.15 (2.04–2.27), B 0.84 (0.79–0.89) → 1.10 (1.02–1.18), C 24.6% (23.0–26.1) → 28.8% (27.3–30.5).

Wins and lengths hardly moved. These are 120 rounds per row, levels 3–5:

| Matchup | Preset | Wins off | Wins on | Median off | Median on |
| --- | --- | --- | --- | --- | --- |
| Tetra vs Blob | Classic | 36.7% (28.6–45.6%) | 32.5% (24.8–41.3%) | 0:51 | 0:52 |
| Tetra vs Panel | Classic | 85.0% (77.5–90.3%) | 88.3% (81.4–92.9%) | 1:30 | 1:45 |
| Blob vs Blob | Classic | – | – | 0:42 | 0:43 |
| Blob vs Capsule | Classic | 6.7% (3.4–12.6%) | 7.5% (4.0–13.6%) | 0:49 | 0:49 |
| Blob vs Panel | Classic | 28.3% (21.0–37.0%) | 29.2% (21.8–37.8%) | 0:37 | 0:35 |
| Capsule vs Panel | Classic | 97.5% (92.9–99.1%) | 96.7% (91.7–98.7%) | 1:06 | 1:07 |
| Panel vs Panel | Classic | – | – | 0:56 | 0:56 |
| Tetra vs Blob | Modern | 60.8% (51.9–69.1%) | 63.3% (54.4–71.4%) | 0:31 | 0:33 |
| Tetra vs Panel | Modern | 100.0% (96.9–100.0%) | 100.0% (96.9–100.0%) | 0:45 | 0:47 |
| Blob vs Blob | Modern | – | – | 0:23 | 0:25 |
| Blob vs Capsule | Modern | 68.3% (59.6–76.0%) | 65.0% (56.1–72.9%) | 1:53 | 2:05 |
| Blob vs Panel | Modern | 76.7% (68.3–83.3%) | 76.7% (68.3–83.3%) | 0:33 | 0:31 |
| Capsule vs Panel | Modern | 99.2% (95.4–99.9%) | 97.5% (92.9–99.1%) | 1:07 | 1:08 |
| Panel vs Panel | Modern | – | – | 0:58 | 1:01 |

### What speaks for it

- **Against Tetra and Panel the gain is clear,** about 0.7 placements before the first hit.
- **For Blob defenders, B rose clearly,** from 1.32 to 1.88.
- **For Panel's own chains, A, B and C all rose clearly.** Defenders also cancelled more of them: 28.8% instead of 24.6%. The bar looked only at Blob's chains.
- The pooled result is noisy because Capsule waits much longer for its garbage than the others.
- **With nearly final percentages it came close.** On seeds 380001–380040, A rose from 3.33 (2.79–3.89) to 4.71 (4.06–5.50), which passes. B rose from 6.47 (5.22–7.82) to 9.73 (7.60–12.66), where the intervals just overlap. This look wasn't part of the plan, so it doesn't decide.

Results per defender for both looks are in the [chain rule results](chain-rule.md). The owner may weigh this differently. If the rule is wanted, the percentages need tuning again with it.

## CPU play

`pnpm inspect` was used with the old values on all 17 matchups that missed a target, but **on only 8 of them before the values were chosen**. The other 9 were inspected after the final run, so they had no part in the tuning. The first small runs with other numbers came before any of this.

**Bad CPU play was found in all nine, but it wasn't shown to cause any of the misses.** Panel's idling was known. That Blob holds back chains was only suspected, in #54. Capsule's full columns are new.

### Before the values were chosen

Seeds from 330001. "Totals" are what each CPU did per round: decisions, garbage sent and cancelled. Boards were looked at in only two rounds.

| Matchup | Inspected | What it showed |
| --- | --- | --- |
| Capsule vs Panel, Modern | Levels 3 and 5, 10 rounds each. Boards of seed 330001 at level 3. | **Panel idles under garbage:** no press in 67% and 63% of its decisions, 53% of its frames |
| Tetra vs Panel, Modern | Levels 3 and 5, 10 rounds each. Totals only. | The same: 65% and 76% of its decisions, 51% and 66% of its frames |
| Blob vs Panel, Classic | Level 5, 10 rounds. Totals only. | Panel idles less, in 39% of its decisions. It sent 50 units per round and Blob 6. |
| Tetra vs Capsule, Modern | Levels 3 and 5, 6 rounds each. Boards of seed 330001 at level 5. | Tetra places far more: 902 pieces per round against 290 at level 5. No bad habit found. |
| Tetra vs Capsule, Classic | Level 3, 6 rounds. Totals only. | Capsule sent 174 units per round and Tetra 54. No bad habit found. |
| Blob vs Capsule, Classic | Level 5, 10 rounds. Totals only. | No bad habit found. Both sent about as much, 67 and 60 units. |
| Blob vs Blob, Modern | Level 4, 10 rounds. Totals only. | Rounds end after about 24 decisions each. No bad habit found. |
| Capsule vs Capsule, Classic | Level 3, 6 rounds. Totals only. | About 300 decisions each. No bad habit found. |

"No bad habit found" from totals is weak evidence. It doesn't show that the CPUs play these well.

### After the tuning

Old values, levels 3–5, seeds 500001–500010 for each level and seat order. That is 60 rounds per matchup, or 30 where a game plays itself. Every round has totals, and the boards were looked at near the end of the rounds named here.

| Matchup | Boards | What it showed |
| --- | --- | --- |
| Tetra vs Blob, Classic | Level 3 seed 500001, level 5 seed 500010 | **Blob holds back chains.** At level 5 it had 56 blobs and a chain of 6 ready. It waited for a slightly better one, and the next garbage ended the round. That was the only one of its 28 losses with a chain of 2 or more left unused in the last 4 decisions. Tetra lost to big attacks: 120 units were waiting at once at level 3. |
| Tetra vs Panel, Classic | Levels 3–5, seed 500002 | **Panel idles** for 44–59% of its frames, and 86% of the last 10 seconds before it loses. It lost 53 of 60. |
| Blob vs Blob, Classic | Level 3 seed 500010, level 4 seed 500002 | **Blob holds back chains.** In 7 of 30 losses it left a chain of 2 or more unused in the last 4 decisions, and in 6 it never popped anything. In both rounds the other side set off its chain first. |
| Capsule vs Panel, Classic | Level 4 seed 500001, level 5 seed 500003 | **Panel idles** for 54–59% of its frames, and 86% before losing. It lost 58 of 60. In both of Capsule's losses one column was full. |
| Panel vs Panel, Classic | Level 3 seed 500001, level 5 seed 500002 | **Both idle** for 43–54% of their frames, and the loser for 84% before losing |
| Tetra vs Blob, Modern | Level 3 seed 500002, level 5 seed 500008 | **Blob holds back chains,** in 4 of 36 losses. In 5 it never popped anything, as in the level 5 round. Tetra lost to big attacks here too. |
| Blob vs Panel, Modern | Level 3 seed 500001, level 5 seed 500006 | **Panel idles** for 39–52% of its frames, and 83% before losing. **Blob holds back chains** in 5 of 18 losses. At level 5 it had a chain of 3 ready with 13 units about to land, and didn't use it. |
| Capsule vs Capsule, Modern | Levels 3–5 seed 500001, level 3 seeds 500002 and 500007, level 4 seed 500006, level 5 seed 500003 | **One full column loses the round** in 10 of 30, once more than 3 minutes after the column stood out. Otherwise both clear steadily, and nothing else bad stood out. |
| Panel vs Panel, Modern | Level 4 seed 500001, level 5 seed 500003 | **Both idle** for 45–60% of their frames, and the loser for 89% before losing |

Three of these still miss a target. They were also inspected with the new values, on seeds 700001–700010, and 700101–700110 with the seats swapped:

| Matchup | Boards | What it showed |
| --- | --- | --- |
| Capsule vs Panel, Classic | Level 3 seed 700002, level 5 seed 700010 | Panel still idles, for 27–42% of its frames. At level 5, where Capsule wins only 19%, 4 of its 19 losses came from a full column. |
| Tetra vs Blob, Modern | Level 4 seed 700010, level 5 seeds 700001 and 700002 | Blob left a chain of 2 or more unused in 5 of 47 losses. In 7 it lost with at most 20 units landed, so mostly to its own blobs. |
| Blob vs Panel, Modern | Level 3 seed 700001, level 5 seed 700002 | Panel still idles, for 45–56% of its frames, and 89% before losing |

**What this doesn't show:**

- **That fixing the CPUs would meet the targets.** The trials below changed Panel's raising and Blob's caution, and with the old values none of these nine then met all its targets. With Panel raising more, Panel vs Panel even got shorter.
- **That holding back a chain was wrong each time.** Whether using it would have saved the round wasn't played out.
- **What full columns do to the results.** No changed Capsule CPU was tried against them.
- **That the Tetra CPU plays well.** Nothing bad stood out, but only a few of its boards were looked at.

No loser topped out without garbage in these rounds. The least that landed on one was 12 units with the old values and 10 with the new.

### Trials with changed CPUs

These were made during the tuning, each in a throwaway copy. The [numbers](tuning.md#changed-cpus) are with the tuning results.

- **Panel raises although garbage lies on it:** wins moved by up to 10 points with the old values and 12 with the new. A few results close to a limit crossed it, in both directions. Modern Tetra still won 98–100%.
- **Blob sees danger sooner, or accepts shorter chains:** Classic Tetra vs Blob passed a minute with one of three changes (1:12), and its wins got less even. No other miss was fixed.
- **Capsule values attacks more, or fears height sooner:** no miss got fixed, apart from Modern Blob vs Capsule moving from 68.3% to 65% in 60 rounds.
- The Tetra CPU wasn't varied.

Three issues came out of this: [#53](https://github.com/ozokuz/puzzle-mashup/issues/53) on strength between games, with Panel's idling, [#54](https://github.com/ozokuz/puzzle-mashup/issues/54) on Blob CPUs that top out without being attacked, and [#55](https://github.com/ozokuz/puzzle-mashup/issues/55) on Capsule CPUs that lose to one full column. The third came from the inspections after the tuning. The second was found after the final run, through an app test that failed now and then: from level 3, it happens in 2–6% of rounds against a player who does nothing.

CPU play itself wasn't changed.

## CPU levels

Every level must clearly beat the one below in the single games, and does. The share is the higher level's wins, seeds 800001–800100. [Full results](levels.md).

| Game | 2 vs 1 | 3 vs 2 | 4 vs 3 | 5 vs 4 |
| --- | --- | --- | --- | --- |
| Tetra Classic | 76.3% (65.9–84.2%) | 92.5% (84.6–96.5%) | 95% (87.8–98%) | 97.5% (91.3–99.3%) |
| Tetra Modern | 90% (81.5–94.8%) | 100% (95.4–100%) | 100% (95.4–100%) | 98.8% (93.3–99.8%) |
| Blob Classic | 64% (57.1–70.3%) | 87.5% (82.2–91.4%) | 72.5% (65.9–78.2%) | 70% (63.3–75.9%) |
| Blob Modern | 80.5% (74.5–85.4%) | 90% (85.1–93.4%) | 80.5% (74.5–85.4%) | 76% (69.6–81.4%) |
| Panel Classic | 73% (66.5–78.7%) | 81.5% (75.5–86.3%) | 82.5% (76.6–87.1%) | 76% (69.6–81.4%) |
| Panel Modern | 72.5% (65.9–78.2%) | 84% (78.3–88.4%) | 85% (79.4–89.3%) | 78.5% (72.3–83.6%) |
| Capsule Classic | 92.5% (84.6–96.5%) | 97.5% (91.3–99.3%) | 98.8% (93.3–99.8%) | 82.5% (72.7–89.3%) |
| Capsule Modern | 98.8% (93.3–99.8%) | 97.5% (91.3–99.3%) | 92.5% (84.6–96.5%) | 96.3% (89.5–98.7%) |

## Seeds and attempts

There was **one final attempt**, with no failed ones before it. The final values had been played once at the same size on the tuning seeds 400001–400200, with [much the same result](tuning.md#all-new-values-together).

- **Balance:** `pnpm playtest balance`, 200 rounds per matchup, preset and level, so 600 over levels 3–5. Different games play half in each seat order. Seeds 700001–700200.
- **CPU levels:** `pnpm playtest step-5 --case ", level " --seed 800001`, with that plan's rounds. Seeds 800001–800100.

Neither range was played before this was committed. There is one attempt with these values, whatever it shows.

| Seeds | Used for |
| --- | --- |
| 300001–300040 | First look at the old values |
| 310001–310040 | Chain rule, off and on |
| 320001–320016, 321001–321024, 340001–340012, 350001–350024, 360001–360060, 370001–370060, 390001–390002, 400001–400200 | Tuning |
| 330001–330040, 331001–331020, 331101–331160 | Checking CPU play |
| 380001–380040 | Second look at the chain rule |
| 410001–410100 | Level checks before the final run |
| 420001–420400 | Blob CPUs against a waiting player |
| 500001–500200 | "Before" results. 500001–500010 also for checking CPU play after the tuning |
| 700001–700200 | **Final run**. 700001–700010 and 700101–700110 also for checking CPU play afterwards |
| 800001–800100 | **Final level checks** |
| 1–40 | Choosing fixed rounds for the app tests |

## How to run it

| Command | Does |
| --- | --- |
| `pnpm playtest balance` | Repeats the final run |
| `pnpm playtest step-5 --case ", level " --seed 800001` | Repeats the final level checks |

## Checks

All of these ran on the code of `391dea8` in #56, the last commit that changes the game. After it, only how the `balance` report judges changed: a matchup needs both seat orders at each level, and shares are compared with the targets before they are rounded. Neither changes a verdict here, so the rounds weren't played again. `pnpm typecheck` and `pnpm test` were repeated on the final code: clean, and 1,012 passed.

| Check | Result |
| --- | --- |
| `pnpm typecheck` | Clean |
| `pnpm test` | 1,010 passed |
| `pnpm test:app` | 37 passed. An earlier run had one failure, from #54, and that test now has a fixed seed. |
| `pnpm playtest balance` | Passed, 20,000 rounds. Missed targets are shown and don't fail it. |
| CPU levels of all four single games | Passed, 4,480 rounds |
| Step 5's rounds online over a poor link | Passed, 128 rounds |
| Step 5's rounds with random buttons | Passed, 1,600 rounds |
| `pnpm playtest step-6` | Passed, 2,836 rounds. The report is identical to the one from before this work, so Fusion didn't change. |

The balance plan and the level checks first ran on the code of `93bd867`, which was the final attempt. Playing the same seeds again on that of `391dea8` gave the same results.
