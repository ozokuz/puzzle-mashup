# Issue 59: Capsule's garbage alternates

Blob vs Capsule, both CPUs at level 5 on the same preset with the default tuning. 100 rounds per preset, seeds 5950000–5950099, seats swapped every other round. Seeds and rounds were fixed before the run, and it ran once. "Before" is `acd6e17` with the same seeds and script.

| Preset | More than 24 waiting, before | After | Median round, before | After | Median peak of the queue, before | After | Capsule won, before | After |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Classic | 29.1% | 3.6% | 2:38 | 2:18 | 59.5 | 34 | 54 | 50 |
| Modern | 73.1% | 15.0% | 1:56 | 0:50 | 178.5 | 58 | 21 | 15 |

- The share is of all frames of all rounds in which the Capsule player's waiting garbage is above 24. No round reached the limit of 30 minutes.
- **The median Modern round is now below the target of 1–5 minutes,** and Capsule wins few of them. #58 expected that this rule doesn't balance the matchup. The percentages are tuned again in its third part.
- The CPU doesn't know about garbage rows yet.

**Fusion is unchanged:** all 11 combinations at level 3 against themselves, seeds 5900100–5900101, give the same length, winner and final checksum before and after (22 rounds).

**Board checks:** every Capsule case of `step-5` for one round each (212 rounds, online ones included) finished without a broken rule, a differing replay or a computer that disagreed. The plan itself says "failed", because one round per seat can't rank CPU levels. Its "raises" included garbage rows. They are counted apart since.

Tuning seeds used: 5900000–5900009 (trying the script), 5900100–5900101 (Fusion) and 5900200 (one round of every Capsule case in `step-5`).

## Not run

- The complete `step-5` and `step-6` playtests and Capsule's level comparison (`capsule-levels`)
- The app tests outside `capsule.test.ts` and `capsuleVsPanel.test.ts`, which pass
