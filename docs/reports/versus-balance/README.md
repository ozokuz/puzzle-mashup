# Versus balance report

2026-12-23. Covers #24 and the balance part of #25. **Every matchup now has a median round of 1–5 minutes, but eight of the twenty still miss the target for wins.** Before, 3 of 20 matchups met all their targets. Now 12 do.

- 13 matchup percentages changed. No rule, landing limit or attack table did.
- The chain rule is **not adopted**. It missed the bar set beforehand, though not by much.
- **One matchup got worse:** Modern Blob vs Capsule met its targets before (58.8%), and Blob now wins 80.8%.
- What is left comes mostly from CPUs, which aren't equally strong in different games at the same level ([#53](https://github.com/ozokuz/puzzle-mashup/issues/53)).

These are CPU results. CPUs don't play like people, so every value is still a starting point to judge by playing.

## Results

CPUs of equal level on the same preset, levels 3–5 together, 600 rounds per row. Wins are the first game's share of rounds with one winner, with a 95% interval. The targets are 35–65% together and 20–80% at each level, and a median of 1–5 minutes. The measured share decides, not the interval.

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
| Tetra vs Panel, Modern | Tetra wins 99.2% | The same jump, from 10% to 98.5%. Even at Tetra → Panel 12%, Tetra won 81–92%, and Classic Tetra would lose far too often. |
| Tetra vs Blob, Modern | Tetra wins 76.2%, and 97.5% at level 5 | Weakening Tetra further tips Classic, where it wins 41.8% |
| Tetra vs Capsule, Classic | Level 3: 6% | Together it is 40.1%. Tetra gains from 6% to 78.4% between levels 3 and 5, so no single value fits all three. |
| Blob vs Panel, Classic | Level 5: 11% | Together it is 39.3%. Blob falls from 70.5% to 11% over the levels. |
| Capsule vs Panel, Classic | Level 3: 91%, level 5: 19% | Together it is 57.7%. Capsule falls over the levels. |
| Blob vs Panel, Modern | Blob wins 76.5% | One percentage serves both presets, and Classic Blob is already behind |
| Blob vs Capsule, Modern | Blob wins 80.8%, and 87.5% at level 4 | Traded for Classic, where Blob went from 7.2% to 46.2% |

Changing the CPUs or having percentages per preset would help, but both are outside this work.

### Side effects at levels 1 and 2

These levels have no targets. Weak CPUs now send too little to finish some Modern rounds quickly: Blob against itself takes 7:49 and 9:59 in the median, and Blob vs Panel 5:49 and 6:57.

## What changed

All are matchup percentages. The [decision log](../../decision-log.md#issue-24-versus-balance) has the reason for each.

| Sender | → Tetra | → Blob | → Capsule | → Panel |
| --- | --- | --- | --- | --- |
| Tetra | 100% | 50 → **35%** | 33 → **75%** | 50 → **25%** |
| Blob | 100 → **45%** | 75 → **10%** | 33% | 50 → **10%** |
| Capsule | 100 → **200%** | 100 → **60%** | 100 → **275%** | 100 → **40%** |
| Panel | 100% | 75 → **40%** | 33 → **60%** | 100 → **50%** |

- Match tuning saved with exactly the old defaults moves to the new ones. Anything else stays, and every old and new default can be picked.
- `PROTOCOL_VERSION` is 8, because older versions can't read the new percentages.
- Panel's opener protection wasn't measured again, because the default didn't change.

## The six findings of #24

| Finding | Answer |
| --- | --- |
| 1. Capsule nearly always beats Panel | **Changed.** From 99.3% on both presets to 57.7% on Classic and 45.3% on Modern. Classic still swings from 91% to 19% over the levels. |
| 2. Blob's rounds end within a minute | **Changed.** Medians against Tetra and Blob are now 1:14–2:00, where they were 0:23–0:54. The chain rule was tried and not adopted. |
| 3. Capsule beats everyone at low levels | **Not changed.** It still wins nearly every round against Tetra at levels 1 and 2, and against Classic Blob. Against Modern Blob it is now about even. The targets leave these levels out, and values that fix them would make Tetra's lead from level 3 worse. See #53. |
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
- [ ] **Modern Blob vs Capsule:** is Blob too strong now?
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

- **Against Tetra and Panel the gain is clear,** about 0.7 placements before the first hit. The pooled result is noisy because Capsule waits much longer for its garbage than the others.
- **With nearly final percentages it came close.** On seeds 380001–380040, A rose from 3.33 (2.79–3.89) to 4.71 (4.06–5.50), which passes. B rose from 6.47 (5.22–7.82) to 9.73 (7.60–12.66), where the intervals just overlap. This look wasn't part of the plan, so it doesn't decide.

The owner may weigh this differently. If the rule is wanted, the percentages need tuning again with it.

## CPU play

Rounds with bad results were checked with `pnpm inspect` before any number was tuned.

- **The Panel CPU idles under garbage.** It presses nothing in 39–76% of its decisions. Fixing that in a throwaway copy moved some matchups by up to 12 points and met no further target. Changes to how the Blob and Capsule CPUs weigh danger changed no verdict either. Part of [#53](https://github.com/ozokuz/puzzle-mashup/issues/53).
- **Blob CPUs from level 3 sometimes top out without being attacked,** in 2–6% of rounds against a player who does nothing: [#54](https://github.com/ozokuz/puzzle-mashup/issues/54). This was found after the final run, through an app test that failed now and then.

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

There was **one final attempt**, with no failed ones before it.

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
| 500001–500200 | "Before" results |
| 700001–700200 | **Final run** |
| 800001–800100 | **Final level checks** |
| 1–40 | Choosing fixed rounds for the app tests |

## How to run it

| Command | Does |
| --- | --- |
| `pnpm playtest balance` | Repeats the final run |
| `pnpm playtest step-5 --case ", level " --seed 800001` | Repeats the final level checks |

## Checks

The playtests of the single games ran on `d696963`. The rest ran on `693486f`, which differs from it only in an app test. Later commits change only documents.

| Check | Result |
| --- | --- |
| `pnpm typecheck` | Clean |
| `pnpm test` | 1,009 passed |
| `pnpm test:app` | 37 passed. An earlier run had one failure, from #54, and that test now has a fixed seed. |
| `pnpm playtest balance` | Passed, 20,000 rounds. Missed targets are shown and don't fail it. |
| CPU levels of all four single games | Passed, 4,480 rounds |
| `pnpm playtest step-6` | Passed, 2,836 rounds. The report is identical to the one from before this work, so Fusion didn't change. |

The rest of the step 5 plan, such as online rounds and random buttons, wasn't run.
